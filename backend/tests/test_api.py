from httpx import ASGITransport, AsyncClient
from sqlalchemy import select

from app.config import Settings
from app.db import SessionFactory
from app.main import app
from app.models import AuditEvent, ContactRequest, User
from conftest import register
import pytest


async def test_auth_session_csrf_and_logout(client):
    assert (await client.get("/api/v1/leads")).status_code == 401
    result = await register(client)
    me = await client.get("/api/v1/auth/me")
    assert me.json()["user"]["id"] == result["user"]["id"]
    token = client.headers.pop("X-CSRF-Token")
    assert (await client.post("/api/v1/leads", json={"name":"Lead"})).status_code == 403
    client.headers["X-CSRF-Token"] = token
    assert (await client.post("/api/v1/leads", json={"name":"Lead"}, headers={"Origin":"https://evil.example"})).status_code == 403
    assert (await client.post("/api/v1/auth/logout")).status_code == 204
    assert (await client.get("/api/v1/auth/me")).status_code == 401


async def test_login_invalid_and_valid(client):
    await register(client)
    await client.post("/api/v1/auth/logout")
    bad = await client.post("/api/v1/auth/login", json={"email":"owner@example.com", "password":"wrong"})
    assert bad.status_code == 401
    good = await client.post("/api/v1/auth/login", json={"email":"owner@example.com", "password":"A-test-password-123!"})
    assert good.status_code == 200
    assert "HttpOnly" in good.headers.get_list("set-cookie")[0]
    assert "samesite=lax" in good.headers.get_list("set-cookie")[0].lower()


async def test_tenant_isolation(owner):
    lead = (await owner.post("/api/v1/leads", json={"name":"Private lead", "email":"private@example.com"})).json()
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as other:
        await register(other, "other@example.com")
        assert (await other.get("/api/v1/leads")).json()["total"] == 0
        assert (await other.get(f"/api/v1/leads/{lead['id']}")).status_code == 404
        assert (await other.patch(f"/api/v1/leads/{lead['id']}", json={"name":"Hacked"})).status_code == 404
        assert (await other.delete(f"/api/v1/leads/{lead['id']}")).status_code == 404


async def test_validated_crud_pagination_and_concurrency(owner):
    assert (await owner.post("/api/v1/leads", json={"name":"Lead", "workspace_id":"other"})).status_code == 422
    assert (await owner.post("/api/v1/leads", json={"name":"Lead", "score":101})).status_code == 422
    assert (await owner.post("/api/v1/leads", json={"name":"Lead", "status":"unrecognized"})).status_code == 422
    item = (await owner.post("/api/v1/leads", json={"name":"Alpha", "email":"ALPHA@example.com"})).json()
    assert item["email"] == "alpha@example.com"
    assert (await owner.post("/api/v1/leads", json={"name":"Duplicate", "email":"alpha@example.com"})).status_code == 409
    update = await owner.patch(f"/api/v1/leads/{item['id']}", json={"status":"qualified"}, headers={"If-Match":"1"})
    assert update.status_code == 200
    assert update.json()["status"] == "Qualified"
    assert update.json()["version"] == 2
    stale = await owner.patch(f"/api/v1/leads/{item['id']}", json={"name":"Stale"}, headers={"If-Match":"1"})
    assert stale.status_code == 409
    listing = (await owner.get("/api/v1/leads", params={"search":"Al", "status":"Qualified", "page_size":1})).json()
    assert listing["total"] == 1 and len(listing["items"]) == 1
    assert (await owner.get("/api/v1/leads", params={"page_size":1000})).status_code == 422
    assert (await owner.delete(f"/api/v1/leads/{item['id']}")).status_code == 204
    assert (await owner.get(f"/api/v1/leads/{item['id']}")).status_code == 404


async def test_approval_cannot_bypass_review(owner):
    assert (await owner.post("/api/v1/approvals", json={"name":"Bypass", "status":"Approved"})).status_code == 409
    item = (await owner.post("/api/v1/approvals", json={"name":"Proposal review", "type":"Proposal", "content":"Reviewed scope"})).json()
    assert (await owner.patch(f"/api/v1/approvals/{item['id']}", json={"status":"Approved"})).status_code == 409
    approved = await owner.post(f"/api/v1/approvals/{item['id']}/review", json={"expected_version":1, "decision":"Approved", "note":"Scope checked"})
    assert approved.status_code == 200, approved.text
    assert approved.json()["reviewed_by"] == "Test Owner"
    assert (await owner.post(f"/api/v1/approvals/{item['id']}/review", json={"expected_version":1, "decision":"Approved"})).status_code == 409
    edit = await owner.patch(f"/api/v1/approvals/{item['id']}", json={"content":"Changed text"})
    assert edit.json()["status"] == "Pending"
    assert edit.json()["reviewed_by"] is None


async def test_suppression_enforced_on_lead_and_review(owner):
    lead = (await owner.post("/api/v1/leads", json={"name":"Opt out", "email":"out@example.com", "consent":True})).json()
    suppression = await owner.post("/api/v1/suppressions", json={"name":"Opt out", "email":"out@example.com", "reason":"Unsubscribed"})
    assert suppression.status_code == 201
    updated = (await owner.get(f"/api/v1/leads/{lead['id']}")).json()
    assert updated["status"] == "Suppressed" and updated["consent"] is False
    attempt = (await owner.patch(f"/api/v1/leads/{lead['id']}", json={"status":"Qualified", "consent":True})).json()
    assert attempt["status"] == "Suppressed"
    await owner.patch("/api/v1/settings", json={"sender_email":"sender@example.com", "postal_address":"123 Example Street"})
    approval = (await owner.post("/api/v1/approvals", json={"name":"Outreach", "recipient":"out@example.com"})).json()
    review = await owner.post(f"/api/v1/approvals/{approval['id']}/review", json={"expected_version":1, "decision":"Approved"})
    assert review.status_code == 409
    assert "suppression list" in review.text


async def test_outreach_requires_consent_and_sender(owner):
    approval = (await owner.post("/api/v1/approvals", json={"name":"Outreach", "recipient":"someone@example.com", "content":"A reviewed business introduction."})).json()
    result = await owner.post(f"/api/v1/approvals/{approval['id']}/review", json={"expected_version":1, "decision":"Approved"})
    assert result.status_code == 409
    assert "sender" in result.text and "consent" in result.text
    await owner.patch("/api/v1/settings", json={"sender_email":"sender@example.com", "postal_address":"123 Example Street"})
    await owner.post("/api/v1/leads", json={"name":"Someone", "email":"someone@example.com", "consent":True})
    assert (await owner.post(f"/api/v1/approvals/{approval['id']}/review", json={"expected_version":1, "decision":"Approved"})).status_code == 200


async def test_viewer_cannot_mutate_or_read_audit(owner):
    async with SessionFactory() as db:
        user = (await db.execute(select(User))).scalar_one()
        user.role = "viewer"
        await db.commit()
    assert (await owner.get("/api/v1/leads")).status_code == 200
    assert (await owner.post("/api/v1/leads", json={"name":"Forbidden"})).status_code == 403
    assert (await owner.patch("/api/v1/settings", json={"workspace_name":"Forbidden"})).status_code == 403
    assert (await owner.get("/api/v1/audit")).status_code == 403


async def test_integrations_and_billing_do_not_fake_connection(owner):
    assert (await owner.post("/api/v1/integrations", json={"name":"Gmail", "status":"Connected"})).status_code == 409
    assert (await owner.post("/api/v1/campaigns", json={"name":"Launch", "status":"Active"})).status_code == 409
    assert (await owner.patch("/api/v1/settings", json={"plan":"Scale"})).status_code == 409


async def test_upload_validation_download_and_tenancy(owner):
    invalid = await owner.post("/api/v1/knowledge/upload", files={"file":("fake.pdf", b"bad data", "application/pdf")})
    assert invalid.status_code == 415
    result = await owner.post("/api/v1/knowledge/upload", files={"file":("../notes.txt", b"Our approved business facts", "text/plain")})
    assert result.status_code == 201, result.text
    item = result.json()
    assert item["filename"] == "notes.txt" and item["content"] == "Our approved business facts"
    assert "_storage_file" not in item
    response = await owner.get(f"/api/v1/knowledge/{item['id']}/download")
    assert response.content == b"Our approved business facts"
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as other:
        await register(other, "other@example.com")
        assert (await other.get(f"/api/v1/knowledge/{item['id']}/download")).status_code == 404


async def test_export_prevents_csv_formula_injection(owner):
    await owner.post("/api/v1/leads", json={"name":"=1+1"})
    exported = await owner.get("/api/v1/leads/export")
    assert exported.status_code == 200 and "'=1+1" in exported.text


async def test_demo_is_isolated_and_aggregates_actual_records(client):
    response = await client.post("/api/v1/auth/demo")
    assert response.status_code == 201, response.text
    assert response.json()["user"]["demo"] is True
    dashboard = (await client.get("/api/v1/dashboard")).json()
    assert dashboard["stats"]["qualified_leads"] == 248
    assert dashboard["stats"]["pipeline_value"] == 124800
    assert dashboard["stats"]["meetings"] == 18
    assert dashboard["stats"]["pending_approvals"] == 12
    assert dashboard["stats"]["replies"] == 64


async def test_contact_request_persisted(client):
    result = await client.post("/api/v1/public/contact", json={"name":"Contact Owner", "email":"contact@example.com", "message":"A demo please"})
    assert result.status_code == 201
    async with SessionFactory() as db:
        contact = await db.get(ContactRequest, result.json()["id"])
        assert contact.data["message"] == "A demo please"


async def test_audit_records_changes_without_storing_content(owner):
    await owner.post("/api/v1/leads", json={"name":"Sensitive Person"})
    result = (await owner.get("/api/v1/audit")).json()
    assert any(e["action"] == "leads.created" for e in result["items"])
    assert "Sensitive Person" not in str(result)


def test_production_config_fails_closed():
    with pytest.raises(ValueError):
        Settings(app_env="production", demo_mode=True)
    with pytest.raises(ValueError):
        Settings(app_env="production", database_url="postgresql+asyncpg://u:p@db/test", cookie_secure=False, demo_mode=False)


async def test_import_preview_deduplicates_and_only_commits_when_requested(owner):
    csv = b"name,email,company\nAlice,alice@example.com,Acme\nDuplicate,alice@example.com,Acme\nBad,not-an-email,Acme\n"
    preview = await owner.post("/api/v1/leads/import", files={"file":("leads.csv", csv, "text/csv")})
    assert preview.status_code == 200, preview.text
    assert preview.json()["valid"] == 1 and preview.json()["duplicates"] == 1
    assert len(preview.json()["errors"]) == 1
    assert (await owner.get("/api/v1/leads")).json()["total"] == 0
    result = await owner.post("/api/v1/leads/import?dry_run=false", files={"file":("leads.csv", csv, "text/csv")})
    assert result.json()["imported"] == 1
    assert (await owner.get("/api/v1/leads")).json()["total"] == 1


async def test_workflow_executes_and_deduplicates_idempotent_retries(owner):
    await owner.post("/api/v1/leads", json={"name":"Lead", "email":"lead@example.com", "company":"Acme", "industry":"Software", "title":"CEO"})
    workflow = (await owner.post("/api/v1/workflows", json={"name":"Qualify", "status":"Active",
        "steps":[{"name":"Qualify", "type":"qualify"}, {"name":"Next step", "type":"create_task"}]})).json()
    result = await owner.post(f"/api/v1/workflows/{workflow['id']}/run", json={}, headers={"Idempotency-Key":"first-run"})
    assert result.status_code == 201, result.text
    assert result.json()["processed"] == 1 and result.json()["status"] == "Completed"
    retried = await owner.post(f"/api/v1/workflows/{workflow['id']}/run", json={}, headers={"Idempotency-Key":"first-run"})
    assert retried.json()["id"] == result.json()["id"]
    assert (await owner.get("/api/v1/tasks")).json()["total"] == 1
    assert (await owner.post("/api/v1/runs", json={"name":"Fake success"})).status_code == 403


async def test_proposal_review_is_atomic_and_binds_exact_version(owner):
    proposal = (await owner.post("/api/v1/proposals", json={"name":"Engagement", "content":"Original scope"})).json()
    requested = await owner.post(f"/api/v1/proposals/{proposal['id']}/request-review")
    assert requested.status_code == 201, requested.text
    approval = requested.json()
    current = (await owner.get(f"/api/v1/proposals/{proposal['id']}")).json()
    assert current["status"] == "In review" and current["version"] == approval["resource_version"]
    await owner.patch(f"/api/v1/proposals/{proposal['id']}", json={"content":"Changed scope"})
    stale = await owner.post(f"/api/v1/approvals/{approval['id']}/review", json={"expected_version":1, "decision":"Approved"})
    assert stale.status_code == 409
    approval = (await owner.post(f"/api/v1/proposals/{proposal['id']}/request-review")).json()
    approved = await owner.post(f"/api/v1/approvals/{approval['id']}/review", json={"expected_version":1, "decision":"Approved"})
    assert approved.status_code == 200, approved.text
    assert (await owner.get(f"/api/v1/proposals/{proposal['id']}")).json()["status"] == "Approved"


async def test_ai_unconfigured_is_honest_and_writes_no_run(owner):
    response = await owner.post("/api/v1/drafts/generate", json={"lead_id":"missing"})
    assert response.status_code == 503
    assert (await owner.get("/api/v1/runs")).json()["total"] == 0


@pytest.mark.parametrize(("kind", "model", "max_tokens", "thinking"), [
    ("Outreach", "claude-haiku", 500, "disabled"),
    ("Proposal", "claude-sonnet-5-5", 1100, "between_tools"),
])
async def test_litellm_routes_grounded_drafts_to_review(owner, monkeypatch, kind, model, max_tokens, thinking):
    import json

    import httpx
    from pydantic import SecretStr

    from app import ai

    monkeypatch.setattr(ai.settings, "litellm_api_key", SecretStr("test-token"))
    monkeypatch.setattr(ai.settings, "llm_base_url", "https://other-provider.invalid/v1")
    monkeypatch.setattr(ai.settings, "llm_model", "other-model")
    client_class = httpx.AsyncClient

    def completion(request):
        assert request.url == "https://apissidevbuddy-qa.ssidecisions.com/litellm/v1/chat/completions"
        assert request.headers["Authorization"] == "Bearer test-token"
        body = json.loads(request.content)
        assert body["model"] == model and body["max_tokens"] == max_tokens
        assert body["thinking"] == {"type": thinking}
        prompt = json.loads(body["messages"][1]["content"])
        assert prompt["lead"]["country"] == "United States"
        assert prompt["lead"]["notes"] == "Hiring an AI integration engineer"
        assert "email" not in prompt["lead"]
        assert prompt["workspace_knowledge"] == ["We build AI integrations."]
        return httpx.Response(200, json={"choices": [{"message": {"content": "Draft for review"}, "finish_reason": "stop"}]})

    monkeypatch.setattr(ai.httpx, "AsyncClient", lambda **kwargs: client_class(transport=httpx.MockTransport(completion), **kwargs))
    lead = (await owner.post("/api/v1/leads", json={
        "name": "Test Lead", "email": "lead@example.com", "country": "United States",
        "notes": "Hiring an AI integration engineer",
    })).json()
    assert (await owner.post("/api/v1/knowledge", json={"name": "Services", "content": "We build AI integrations."})).status_code == 201
    result = await owner.post("/api/v1/drafts/generate", json={"lead_id": lead["id"], "kind": kind})
    assert result.status_code == 201, result.text
    approval = result.json()
    assert approval["status"] == "Pending" and approval["content"] == "Draft for review"
    assert model in approval["description"]
    assert (await owner.get("/api/v1/runs")).json()["total"] == 1


async def test_litellm_quota_error_does_not_retry_or_save_a_draft(owner, monkeypatch):
    import httpx
    from pydantic import SecretStr

    from app import ai

    monkeypatch.setattr(ai.settings, "litellm_api_key", SecretStr("test-token"))
    client_class = httpx.AsyncClient
    requests = []

    def quota_exhausted(request):
        requests.append(request)
        return httpx.Response(429, text="private provider details")

    monkeypatch.setattr(ai.httpx, "AsyncClient", lambda **kwargs: client_class(transport=httpx.MockTransport(quota_exhausted), **kwargs))
    lead = (await owner.post("/api/v1/leads", json={"name": "Test Lead"})).json()
    result = await owner.post("/api/v1/drafts/generate", json={"lead_id": lead["id"]})
    assert result.status_code == 503 and "usage limit" in result.json()["detail"]
    assert "private provider details" not in result.text
    assert len(requests) == 1
    for resource in ("runs", "approvals"):
        assert (await owner.get(f"/api/v1/{resource}")).json()["total"] == 0


async def test_contact_rate_limit_shared_database_counter(client):
    for index in range(5):
        assert (await client.post("/api/v1/public/contact", json={"name":"Name", "email":f"contact{index}@example.com"})).status_code == 201
    limited = await client.post("/api/v1/public/contact", json={"name":"Name", "email":"six@example.com"})
    assert limited.status_code == 429 and "retry-after" in limited.headers


async def test_oversized_json_rejected_before_validation(owner):
    response = await owner.post("/api/v1/knowledge", json={"name":"Oversized", "content":"a" * (1024*1024)})
    assert response.status_code == 413


async def test_onboarding_progress_is_persistent(owner):
    response = await owner.patch("/api/v1/settings", json={"workspace_name":"New company", "vertical":"software", "currency":"USD",
        "onboarding":{"version":1, "step":2, "completed":False, "values":{"workspace_name":"New company", "offering":"Software services"}}})
    assert response.status_code == 200, response.text
    saved = (await owner.get("/api/v1/settings")).json()
    assert saved["onboarding"]["step"] == 2 and saved["workspace_name"] == "New company"


async def test_review_rejects_draft_changed_since_reviewer_opened_it(owner):
    draft = (await owner.post("/api/v1/approvals", json={"name":"Original", "type":"Proposal", "content":"Original text"})).json()
    await owner.patch(f"/api/v1/approvals/{draft['id']}", json={"content":"Unreviewed edit"})
    response = await owner.post(f"/api/v1/approvals/{draft['id']}/review", json={"decision":"Approved", "expected_version":draft["version"]})
    assert response.status_code == 409
    current = (await owner.get(f"/api/v1/approvals/{draft['id']}")).json()
    assert current["status"] == "Pending"


async def test_editing_suppression_enforces_new_recipient_and_lead_status(owner):
    original = (await owner.post("/api/v1/leads", json={"name":"Original", "email":"original@example.com", "consent":True})).json()
    replacement = (await owner.post("/api/v1/leads", json={"name":"Replacement", "email":"replacement@example.com", "consent":True})).json()
    suppression = (await owner.post("/api/v1/suppressions", json={"name":"Suppressed", "email":"original@example.com"})).json()
    updated = await owner.patch(f"/api/v1/suppressions/{suppression['id']}", json={"email":"replacement@example.com"})
    assert updated.status_code == 200
    for lead in [original, replacement]:
        current = (await owner.get(f"/api/v1/leads/{lead['id']}")).json()
        assert current["status"] == "Suppressed" and current["consent"] is False
    forced = await owner.patch(f"/api/v1/leads/{original['id']}", json={"status":"Suppressed", "consent":True})
    assert forced.json()["consent"] is False


async def test_editing_workflow_task_preserves_deduplication_key(owner):
    await owner.post("/api/v1/leads", json={"name":"L" * 250})
    workflow = (await owner.post("/api/v1/workflows", json={"name":"Follow-up", "status":"Active",
        "steps":[{"name":"Next step", "type":"create_task"}]})).json()
    first = await owner.post(f"/api/v1/workflows/{workflow['id']}/run", json={})
    assert first.status_code == 201, first.text
    task = (await owner.get("/api/v1/tasks")).json()["items"][0]
    assert len(task["name"]) == 250
    assert (await owner.patch(f"/api/v1/tasks/{task['id']}", json={"status":"Completed"})).status_code == 200
    assert (await owner.post(f"/api/v1/workflows/{workflow['id']}/run", json={})).status_code == 201
    assert (await owner.get("/api/v1/tasks")).json()["total"] == 1


async def test_uploaded_active_content_is_only_downloaded_as_attachment(owner):
    payload = b'<script>fetch("https://evil.example/steal")</script>'
    result = await owner.post("/api/v1/knowledge/upload", files={"file":("C:\\uploads\\unsafe.txt", payload, "text/plain")})
    assert result.status_code == 201, result.text
    assert result.json()["filename"] == "unsafe.txt"
    download = await owner.get(f"/api/v1/knowledge/{result.json()['id']}/download")
    assert download.headers["content-type"] == "application/octet-stream"
    assert download.headers["content-disposition"].startswith("attachment;")
    assert download.headers["x-content-type-options"] == "nosniff"
    assert download.content == payload


async def test_chunked_body_is_bounded_without_content_length(owner):
    async def chunks():
        for _ in range(18):
            yield b"a" * 65536
    response = await owner.post("/api/v1/knowledge", content=chunks(), headers={"Content-Type":"application/json"})
    assert response.status_code == 413


async def test_server_pagination_and_email_company_filters(owner):
    for index in range(7):
        await owner.post("/api/v1/leads", json={"name":f"Lead {index}", "email":f"person{index}@example.com", "company":"Example Inc"})
    seen = []
    for page in range(1, 4):
        response = (await owner.get("/api/v1/leads", params={"page":page, "page_size":3})).json()
        assert response["total"] == 7
        seen.extend(item["id"] for item in response["items"])
    assert len(seen) == 7 and len(set(seen)) == 7
    assert (await owner.get("/api/v1/leads", params={"search":"person3@"})).json()["total"] == 1
    assert (await owner.get("/api/v1/leads", params={"search":"Example Inc"})).json()["total"] == 7
    assert (await owner.get("/api/v1/leads", params={"search":"%"})).json()["total"] == 0
    await owner.post("/api/v1/tasks", json={"name":"Meeting", "type":"Meeting"})
    await owner.post("/api/v1/tasks", json={"name":"Task", "type":"Task"})
    assert (await owner.get("/api/v1/tasks", params={"type":"Meeting"})).json()["total"] == 1


async def test_ai_proposal_has_a_real_version_bound_proposal_source(owner, monkeypatch):
    from app import ai
    monkeypatch.setattr(ai.settings, "llm_base_url", "https://provider.invalid/v1")
    monkeypatch.setattr(ai.settings, "llm_model", "test-model")
    async def fake_provider(prompt, kind):
        return "Draft scope for the human reviewer to verify.", "test-model"
    monkeypatch.setattr(ai, "call_provider", fake_provider)
    lead = (await owner.post("/api/v1/leads", json={"name":"Person", "company":"Acme"})).json()
    result = await owner.post("/api/v1/drafts/generate", json={"lead_id":lead["id"], "kind":"Proposal"})
    assert result.status_code == 201, result.text
    approval = result.json()
    assert approval["status"] == "Pending" and approval["resource_id"] != lead["id"]
    proposal = (await owner.get(f"/api/v1/proposals/{approval['resource_id']}")).json()
    assert proposal["content"] == approval["content"] and proposal["version"] == approval["resource_version"]
    reviewed = await owner.post(f"/api/v1/approvals/{approval['id']}/review", json={"decision":"Approved", "expected_version":approval["version"]})
    assert reviewed.status_code == 200, reviewed.text


async def test_ai_discards_results_if_source_is_suppressed_during_generation(owner, monkeypatch):
    from app import ai
    from app.models import Record
    monkeypatch.setattr(ai.settings, "llm_base_url", "https://provider.invalid/v1")
    monkeypatch.setattr(ai.settings, "llm_model", "test-model")
    lead = (await owner.post("/api/v1/leads", json={"name":"Person"})).json()
    async def changed_source(prompt, kind):
        async with SessionFactory() as db:
            row = await db.get(Record, lead["id"])
            row.status = "Suppressed"
            row.version += 1
            await db.commit()
        return "A draft that must not be used", "test-model"
    monkeypatch.setattr(ai, "call_provider", changed_source)
    response = await owner.post("/api/v1/drafts/generate", json={"lead_id":lead["id"]})
    assert response.status_code == 409
    assert (await owner.get("/api/v1/approvals")).json()["total"] == 0


def test_postgresql_json_grouping_reuses_identical_bind_parameters():
    import re
    from sqlalchemy.dialects.postgresql.asyncpg import dialect
    from app.models import Record
    from app.workspace import source_aggregate_statements
    for statement in source_aggregate_statements(Record.workspace_id == "workspace"):
        compiled = statement.compile(dialect=dialect())
        sql = str(compiled)
        json_binds = re.findall(r"records\.data ->> \$(\d+)::TEXT", sql)
        assert json_binds[0] == json_binds[-1], sql
        assert list(compiled.params.values()).count("source") == 1


async def test_dashboard_deal_totals_do_not_depend_on_list_page_or_opportunities(owner):
    for status, value in [("Qualified", 1000), ("Proposal", 2000), ("Won", 500), ("Lost", 700)]:
        response = await owner.post("/api/v1/deals", json={"name":status, "status":status, "value":value})
        assert response.status_code == 201
        assert response.json()["stage"] == status
    await owner.post("/api/v1/opportunities", json={"name":"Separate opportunity", "value":100000})
    assert len((await owner.get("/api/v1/deals", params={"page_size":1})).json()["items"]) == 1
    dashboard = (await owner.get("/api/v1/dashboard")).json()
    assert dashboard["stats"]["open_deals"] == 2
    assert dashboard["stats"]["pipeline_value"] == dashboard["stats"]["pipeline_deal_value"] == 3000
    assert dashboard["stats"]["won_deal_value"] == 500
    assert dashboard["stats"]["opportunities_value"] == 100000
    assert next(item for item in dashboard["pipeline"] if item["stage"] == "Proposal")["value"] == 2000
    assert sum(item["pipeline_value"] for item in dashboard["source_stats"]) == 3000


async def test_approval_requires_content_and_resolved_placeholders(owner):
    for content in ["", "Hello {{first_name}}", "Our price is [needs review]"]:
        approval = (await owner.post("/api/v1/approvals", json={"name":"Incomplete", "type":"Proposal", "content":content})).json()
        result = await owner.post(f"/api/v1/approvals/{approval['id']}/review", json={"decision":"Approved", "expected_version":1})
        assert result.status_code == 409


async def test_ssi_demo_seeds_private_target_accounts_and_reuses_session(client, monkeypatch):
    from app.security import settings
    monkeypatch.setattr(settings, "demo_mode", False)
    monkeypatch.setattr(settings, "public_ssi_demo", True)
    response = await client.post("/api/v1/auth/ssi-demo")
    assert response.status_code == 201
    user = response.json()["user"]
    assert user["role"] == "owner"
    assert user["workspace"]["name"] == "Strategic Systems International"
    leads = (await client.get("/api/v1/leads")).json()["items"]
    assert {lead["company"] for lead in leads} == {"Figma", "Affirm", "Samsara"}
    assert all(lead["country"] == "United States" and not lead["consent"] for lead in leads)
    client.headers["X-CSRF-Token"] = response.json()["csrf_token"]
    assert (await client.post("/api/v1/auth/ssi-demo")).json()["user"]["id"] == user["id"]
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as visitor:
        other = (await visitor.post("/api/v1/auth/ssi-demo")).json()["user"]
        assert other["workspace"]["id"] != user["workspace"]["id"]
        assert (await visitor.get(f"/api/v1/leads/{leads[0]['id']}")).status_code == 404


async def test_ssi_discovery_records_verified_sources_without_duplicate_leads(client, monkeypatch):
    from app import ssi_prospecting
    async def board(_, name):
        if name == "affirm":
            raise ValueError("Source unavailable")
        if name == "samsara":
            return []
        return [("123", "Data Engineer", "United States", "https://example.com/jobs/123",
                 "Data & Analytics", "data-analytics")]
    from app import ai
    async def prioritize(*args):
        return "ssi:figma:123", "claude-haiku"
    monkeypatch.setattr(ai, "call_provider", prioritize)
    monkeypatch.setattr(ssi_prospecting, "read_board", board)
    auth = (await client.post("/api/v1/auth/ssi-demo")).json()
    client.headers["X-CSRF-Token"] = auth["csrf_token"]
    workflow = (await client.get("/api/v1/workflows")).json()["items"][0]
    for i in range(2):
        result = await client.post(f"/api/v1/workflows/{workflow['id']}/run", json={})
        assert result.status_code == 201, result.text
        assert f"Added {1-i} leads" in result.json()["output"]
        assert "Unavailable boards: Affirm" in result.json()["output"]
    rows = (await client.get("/api/v1/leads")).json()["items"]
    saved = [r for r in rows if r["source"] == "https://example.com/jobs/123"]
    assert len(saved) == 1 and saved[0]["employer_evidence"]["location"] == "United States"
    update = await client.patch("/api/v1/leads/" + saved[0]["id"],
                                headers={"If-Match": str(saved[0]["version"])}, json={"notes": "Reviewed"})
    assert update.status_code == 200 and update.json()["employer_evidence"]["service"] == "Data & Analytics"
    team = {a["name"]: a for a in (await client.get("/api/v1/agents")).json()["items"]}
    assert len(team) == 6 and team["Qualification"]["runs"] == 1 and team["Discovery"]["runs"] == 2
    assert team["Outreach"]["runs"] == 0
    agent = team["Discovery"]
    await client.patch("/api/v1/agents/" + agent["id"], headers={"If-Match": str(agent["version"])}, json={"status": "Paused"})
    assert (await client.post(f"/api/v1/workflows/{workflow['id']}/run", json={})).status_code == 409
