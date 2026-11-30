"""Exercise the running stack using disposable, isolated demo data.

Usage: backend/.venv/bin/python scripts/smoke_test.py --base-url http://127.0.0.1:8080
Requires local DEMO_MODE=true. Does not send external messages or modify real workspaces.
"""
import argparse
import re
import uuid

import httpx

parser = argparse.ArgumentParser()
parser.add_argument("--base-url", default="http://127.0.0.1:8080")
args = parser.parse_args()
base = args.base_url.rstrip("/")
checks = []


def expect(response, status=200):
    assert response.status_code == status, f"{response.request.method} {response.request.url.path}: {response.status_code} {response.text[:500]}"
    return response.json() if response.content and "json" in response.headers.get("content-type", "") else response


with httpx.Client(base_url=base, headers={"Origin": base}, timeout=30) as client:
    expect(client.get("/health"))
    checks.append("Gateway/database readiness")
    page = expect(client.get("/"))
    assert "ClientOS" in page.text
    assert page.headers["x-content-type-options"] == "nosniff"
    policy = page.headers.get("content-security-policy", "")
    nonce = re.search(r"'nonce-([^']+)'", policy)
    assert nonce and "'unsafe-eval'" not in policy
    for tag in re.findall(r"<script\b[^>]*>", page.text):
        assert f'nonce="{nonce.group(1)}"' in tag, f"Script missing matching CSP nonce: {tag[:120]}"
    checks.append("Next.js homepage, script nonces, and security headers")
    auth = expect(client.post("/api/v1/auth/demo"), 201)
    client.headers["X-CSRF-Token"] = auth["csrf_token"]
    assert expect(client.get("/api/v1/auth/me"))["user"]["workspace"]["name"] == "AcmeStudio"
    checks.append("Cookie authentication through reverse proxy")
    dashboard = expect(client.get("/api/v1/dashboard"))
    assert dashboard["stats"]["qualified_leads"] == 248
    assert dashboard["stats"]["pipeline_value"] == 124800
    checks.append("PostgreSQL JSON aggregates and seeded dashboard")
    first = expect(client.get("/api/v1/leads", params={"page_size": 15}))
    second = expect(client.get("/api/v1/leads", params={"page_size": 15, "page": 2}))
    assert first["total"] == 248 and len(first["items"]) == 15
    assert {r["id"] for r in first["items"]}.isdisjoint(r["id"] for r in second["items"])
    checks.append("Bounded, stable pagination")
    token = uuid.uuid4().hex[:12]
    lead = expect(client.post("/api/v1/leads", json={"name": "Smoke Test Contact", "email": f"{token}@example.com", "company": "Test Company", "title": "Operations", "industry": "Software", "country": "PK", "consent": True}), 201)
    edited = expect(client.patch(f"/api/v1/leads/{lead['id']}", headers={"If-Match": str(lead["version"])}, json={"notes": "Verified persistence"}))
    assert expect(client.get(f"/api/v1/leads/{lead['id']}"))["notes"] == "Verified persistence"
    expect(client.patch(f"/api/v1/leads/{lead['id']}", headers={"If-Match": str(lead["version"])}, json={"notes": "Stale"}), 409)
    checks.append("CRUD persistence and stale-write conflict")
    csrf = client.headers.pop("X-CSRF-Token")
    expect(client.post("/api/v1/leads", json={"name": "Must not exist"}), 403)
    client.headers["X-CSRF-Token"] = csrf
    checks.append("CSRF rejection")
    upload = expect(client.post("/api/v1/knowledge/upload", files={"file": ("smoke-test.txt", b"ClientOS smoke test", "text/plain")}), 201)
    downloaded = expect(client.get(f"/api/v1/knowledge/{upload['id']}/download"))
    assert downloaded.content == b"ClientOS smoke test"
    checks.append("Persistent knowledge upload and authorized download")
    workflow = expect(client.post("/api/v1/workflows", json={"name": "Smoke qualification", "status": "Active", "steps": [{"name": "Qualify", "type": "qualify", "config": {}}, {"name": "Follow up", "type": "create_task", "config": {}}]}), 201)
    headers = {"Idempotency-Key": uuid.uuid4().hex}
    run = expect(client.post(f"/api/v1/workflows/{workflow['id']}/run", headers=headers, json={"lead_ids": [lead["id"]]}), 201)
    repeated = expect(client.post(f"/api/v1/workflows/{workflow['id']}/run", headers=headers, json={"lead_ids": [lead["id"]]}), 201)
    assert run["id"] == repeated["id"] and run["processed"] == 1
    checks.append("Workflow execution and idempotent retry")
    expect(client.post("/api/v1/suppressions", json={"name": "Test opt-out", "email": lead["email"], "reason": "Unsubscribed"}), 201)
    suppressed = expect(client.get(f"/api/v1/leads/{lead['id']}"))
    assert suppressed["status"] == "Suppressed" and suppressed["consent"] is False
    checks.append("Suppression propagation")
    expect(client.post("/api/v1/auth/logout"), 204)
    expect(client.get("/api/v1/auth/me"), 401)
    checks.append("Session revocation")

print(f"PASS: {len(checks)} running-stack checks")
for check in checks:
    print(f"  - {check}")
