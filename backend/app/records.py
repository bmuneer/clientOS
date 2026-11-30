import csv
import io
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Body, HTTPException, Query, Request, Response
from fastapi.encoders import jsonable_encoder
from pydantic import ValidationError
from sqlalchemy import func, or_, select, update
from sqlalchemy.exc import IntegrityError

from .config import get_settings
from .models import Record, Workspace, now, utc_iso
from .schemas import SCHEMAS, STATUSES, Review, WorkspaceSettings
from .security import Actor, DB, audit, require_role

router = APIRouter(tags=["Workspace records"])
settings = get_settings()
ADMIN_KINDS = {"integrations", "agents", "suppressions"}
SERVER_FIELDS = {
    "approvals": {"reviewed_by", "reviewed_at", "resource_version"},
    "campaigns": {"sent", "replies", "meetings"},
    "agents": {"runs"},
    "knowledge": {"filename", "size"},
    "workflows": {"last_run"},
}
SENDER_BLOCKERS = {"Missing sender details", "Configure a sender email and postal address in outreach settings"}


def current_blockers(record: Record, workspace: Workspace) -> list[str]:
    blockers = [entry for entry in record.data.get("blockers", []) if entry not in SENDER_BLOCKERS]
    content = str(record.data.get("content", ""))
    if not content.strip():
        blockers.append("Add the content that is being reviewed")
    if "[needs review]" in content.lower() or "{{" in content:
        blockers.append("Resolve all unverified facts and template placeholders before approving")
    if record.data.get("type") == "Outreach" and (
        not workspace.settings.get("sender_email") or not workspace.settings.get("postal_address")
    ):
        blockers.append("Configure a sender email and postal address in outreach settings")
    return blockers


def serialize(record: Record) -> dict:
    from .ssi_prospecting import WORKFLOW_KEY, STAGES, SERVICES, SERVICE_SITE
    managed = {"research_stages": STAGES, "service_sources": [{"name": n, "url": SERVICE_SITE + p} for n, p, _ in SERVICES]} if record.kind == "workflows" and record.unique_key == WORKFLOW_KEY else {}
    if record.kind == "leads" and "_employer_evidence" in record.data:
        managed["employer_evidence"] = record.data["_employer_evidence"]
    return {**managed, **{k: v for k, v in record.data.items() if not k.startswith("_")},
            "id": record.id, "name": record.name, "status": record.status, "version": record.version,
            "created_at": utc_iso(record.created_at), "updated_at": utc_iso(record.updated_at)}


def ensure_kind(kind):
    if kind not in SCHEMAS:
        raise HTTPException(404, "Resource not found")


def validate_document(kind: str, payload: dict) -> dict:
    ensure_kind(kind)
    try:
        result = SCHEMAS[kind].model_validate(payload).model_dump(mode="json")
    except ValidationError as exc:
        raise HTTPException(422, jsonable_encoder(exc.errors(include_context=False, include_input=False)))
    status = next((s for s in STATUSES[kind] if s.lower() == result["status"].lower()), None)
    if status is None:
        raise HTTPException(422, f"Invalid status for {kind}. Use one of: {', '.join(sorted(STATUSES[kind]))}")
    result["status"] = status
    if "email" in result and result["email"]:
        result["email"] = result["email"].lower()
    return result


async def get_record(kind: str, record_id: str, user, db, *, lock: bool = False) -> Record:
    ensure_kind(kind)
    statement = select(Record).where(Record.id == record_id,
                Record.workspace_id == user.workspace_id, Record.kind == kind)
    if lock:
        statement = statement.with_for_update()
    record = (await db.execute(statement)).scalar_one_or_none()
    if record is None:
        raise HTTPException(404, "Record not found")
    return record


def writable(kind, user):
    require_role(user, "owner", "admin", "manager", "member")
    if kind == "runs":
        raise HTTPException(403, "Run history is written only by workflow execution")
    if kind in ADMIN_KINDS:
        require_role(user, "owner", "admin")


async def guard_fields(kind: str, raw: dict, data: dict, db, user, existing: Record | None = None):
    if SERVER_FIELDS.get(kind, set()) & raw.keys():
        raise HTTPException(422, "This payload contains server-managed fields")
    if kind == "deals":
        data["stage"] = data["status"]
    if kind == "approvals":
        if data.get("type") == "Proposal" and data.get("resource_id") and (
            existing is None or existing.data.get("type") != "Proposal"
        ):
            raise HTTPException(409, "Use the proposal's request-review action to bind its exact content")
        if existing and any(k in raw for k in ["resource_id", "type"]) and existing.data.get("resource_id"):
            raise HTTPException(409, "An approval's source cannot be changed")
        if existing and existing.data.get("type") == "Proposal" and existing.data.get("resource_id") and "content" in raw:
            raise HTTPException(409, "Edit the original proposal and request a new review")
        if data["status"] in {"Approved", "Rejected", "Changes requested"} and (
            existing is None or existing.status != data["status"]
        ):
            raise HTTPException(409, "Use the review action to change approval decisions")
        if existing and existing.status == "Approved":
            data.update(status="Pending", reviewed_by=None, reviewed_at=None)
    if kind == "integrations" and data["status"] == "Connected":
        raise HTTPException(409, "Connect the provider using its verified OAuth flow. Provider credentials are not configured.")
    if kind == "catalog" and data.get("sync_status") == "Synced":
        raise HTTPException(409, "Catalog synchronization requires a connected commerce provider")
    if kind == "campaigns" and data["status"] == "Active" and (not existing or existing.status != "Active"):
        raise HTTPException(409, "An authenticated email integration is required before starting a campaign")
    if kind == "agents" and data["status"] == "Active" and (not existing or existing.status != "Active"):
        if not settings.llm_base_url or not settings.llm_model:
            raise HTTPException(409, "Configure an AI provider before activating an agent")
    if kind == "proposals" and data["status"] == "Sent" and (not existing or existing.status != "Sent"):
        raise HTTPException(409, "An authenticated delivery integration is required to send a proposal")
    if kind == "proposals" and data["status"] == "Approved" and (not existing or existing.status != "Approved"):
        raise HTTPException(409, "An exact-version approval is required")
    if kind == "proposals" and existing and existing.status == "Approved" and any(k != "status" for k in raw):
        data["status"] = "Draft"
    if kind == "leads" and data["status"] == "Suppressed":
        data["consent"] = False
    if kind == "leads" and data.get("email"):
        suppressed = (await db.execute(select(Record.id).where(
            Record.workspace_id == user.workspace_id, Record.kind == "suppressions",
            Record.unique_key == data["email"],
        ))).scalar_one_or_none()
        if suppressed:
            data["status"] = "Suppressed"
            data["consent"] = False


async def enforce_suppression(email: str, user, db):
    leads = (await db.execute(select(Record).where(Record.workspace_id == user.workspace_id,
              Record.kind == "leads", Record.unique_key == email).with_for_update())).scalars().all()
    for lead in leads:
        lead.status = "Suppressed"
        lead.data = {**lead.data, "status": "Suppressed", "consent": False}
        lead.version += 1


async def commit_or_conflict(db):
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, "This record already exists")


@router.post("/approvals/{record_id}/review")
async def review_approval(record_id: str, payload: Review, user: Actor, db: DB):
    require_role(user, "owner", "admin", "manager")
    record = await get_record("approvals", record_id, user, db)
    if record.version != payload.expected_version:
        raise HTTPException(409, "This draft changed since you opened it. Reload and review the updated version.")
    if record.status not in {"Pending", "Blocked", "Changes requested"}:
        raise HTTPException(409, "This approval has already been reviewed")
    if payload.decision == "Approved":
        workspace = await db.get(Workspace, user.workspace_id)
        blockers = current_blockers(record, workspace)
        if record.data.get("type") == "Outreach":
            recipient = record.data.get("recipient")
            if not recipient:
                blockers.append("A valid recipient email is required")
            elif (await db.execute(select(Record.id).where(Record.workspace_id == user.workspace_id,
                Record.kind == "suppressions", Record.unique_key == recipient.lower()))).scalar_one_or_none():
                blockers.append("This recipient is on the suppression list")
            elif not (await db.execute(select(Record.id).where(Record.workspace_id == user.workspace_id,
                Record.kind == "leads", Record.unique_key == recipient.lower(),
                Record.status != "Suppressed",
                Record.data["consent"].as_boolean().is_(True)))).first():
                blockers.append("This recipient has no recorded consent")
        if blockers:
            raise HTTPException(409, {"message": "Resolve the review blockers before approving", "blockers": blockers})
    if record.data.get("type") == "Proposal" and record.data.get("resource_id"):
        proposal = await get_record("proposals", record.data["resource_id"], user, db)
        if proposal.version != record.data.get("resource_version"):
            raise HTTPException(409, "The proposal changed after this review was requested. Request a new review.")
        decision_status = "Approved" if payload.decision == "Approved" else "Draft"
        updated = await db.execute(update(Record).where(Record.id == proposal.id, Record.version == proposal.version)
            .values(status=decision_status, data={**proposal.data, "status":decision_status},
                    version=proposal.version + 1, updated_at=now()))
        if updated.rowcount != 1:
            raise HTTPException(409, "The proposal changed. Request a new review.")
    data = {**record.data, "status": payload.decision, "reviewed_by": user.name,
            "reviewed_at": now().isoformat(), "review_note": payload.note}
    result = await db.execute(update(Record).where(Record.id == record.id, Record.version == record.version)
        .values(status=payload.decision, data=data, version=record.version + 1, updated_at=now()))
    if result.rowcount != 1:
        raise HTTPException(409, "This approval changed. Reload and try again.")
    audit(db, user, f"approval.{payload.decision.lower().replace(' ', '_')}", record.id)
    await db.commit()
    await db.refresh(record)
    return serialize(record)


@router.post("/proposals/{record_id}/request-review", status_code=201)
async def request_proposal_review(record_id: str, user: Actor, db: DB):
    writable("proposals", user)
    from .schemas import Approval
    proposal = await get_record("proposals", record_id, user, db)
    if proposal.status in {"Accepted", "Sent", "Viewed", "Expired"}:
        raise HTTPException(409, "Only draft proposals can be submitted for review")
    existing = (await db.execute(select(Record).where(Record.workspace_id == user.workspace_id,
        Record.kind == "approvals", Record.status == "Pending",
        Record.data["resource_id"].as_string() == proposal.id,
        Record.data["resource_version"].as_integer() == proposal.version))).scalar_one_or_none()
    if existing:
        return serialize(existing)
    next_version = proposal.version + 1
    data = Approval(name=f"Review: {proposal.name}"[:250], type="Proposal", company=proposal.data.get("company", ""),
        content=proposal.data.get("content", ""), resource_id=proposal.id, resource_version=next_version,
        checks=["Confirm scope and deliverables", "Verify price and commercial terms"]).model_dump(mode="json")
    approval = Record(workspace_id=user.workspace_id, kind="approvals", name=data["name"], status="Pending", data=data)
    db.add(approval)
    result = await db.execute(update(Record).where(Record.id == proposal.id, Record.version == proposal.version)
        .values(status="In review", data={**proposal.data, "status":"In review"}, version=next_version, updated_at=now()))
    if result.rowcount != 1:
        raise HTTPException(409, "The proposal changed. Reload and try again.")
    await db.flush()
    audit(db, user, "proposal.review_requested", proposal.id, approval_id=approval.id, version=next_version)
    await db.commit()
    return serialize(approval)


@router.get("/{kind}/export")
async def export_records(kind: str, user: Actor, db: DB):
    ensure_kind(kind)
    result = (await db.execute(select(Record).where(Record.workspace_id == user.workspace_id, Record.kind == kind)
                               .order_by(Record.created_at.desc()).limit(10000))).scalars().all()
    stream = io.StringIO()
    writer = csv.writer(stream)
    writer.writerow(["id", "name", "status", "created_at"])
    def safe(value):
        text = str(value)
        return "'" + text if text.startswith(("=", "+", "-", "@", "\t", "\r")) else text
    for item in result:
        writer.writerow([item.id, safe(item.name), safe(item.status), item.created_at.isoformat()])
    return Response(stream.getvalue(), media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="clientos-{kind}.csv"'})


@router.get("/{kind}")
async def list_records(kind: str, user: Actor, db: DB,
                       page: int = Query(default=1, ge=1, le=100000),
                       page_size: int = Query(default=50, ge=1, le=100),
                       search: str = Query(default="", max_length=250),
                       status: str | None = Query(default=None, max_length=40),
                       category: str | None = Query(default=None, max_length=100),
                       type: str | None = Query(default=None, max_length=100),
                       reason: str | None = Query(default=None, max_length=100)):
    ensure_kind(kind)
    clauses = [Record.workspace_id == user.workspace_id, Record.kind == kind]
    if search:
        escaped = search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        pattern = f"%{escaped}%"
        clauses.append(or_(Record.name.ilike(pattern, escape="\\"),
                           Record.data["email"].as_string().ilike(pattern, escape="\\"),
                           Record.data["company"].as_string().ilike(pattern, escape="\\")))
    if status and status.lower() != "all":
        clauses.append(func.lower(Record.status) == status.lower())
    if category and category.lower() != "all":
        clauses.append(Record.data["category"].as_string() == category)
    if type and type.lower() != "all":
        clauses.append(Record.data["type"].as_string() == type)
    if reason and reason.lower() != "all":
        clauses.append(Record.data["reason"].as_string() == reason)
    total = (await db.execute(select(func.count()).select_from(Record).where(*clauses))).scalar_one()
    result = (await db.execute(select(Record).where(*clauses).order_by(Record.created_at.desc(), Record.id)
                               .offset((page - 1) * page_size).limit(page_size))).scalars().all()
    items = [serialize(row) for row in result]
    if kind == "approvals":
        workspace = await db.get(Workspace, user.workspace_id)
        for item, record in zip(items, result):
            item["blockers"] = current_blockers(record, workspace)
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.get("/{kind}/{record_id}")
async def read_record(kind: str, record_id: str, user: Actor, db: DB):
    record = await get_record(kind, record_id, user, db)
    item = serialize(record)
    if kind == "approvals":
        item["blockers"] = current_blockers(record, await db.get(Workspace, user.workspace_id))
    return item


@router.post("/{kind}", status_code=201)
async def create_record(kind: str, user: Actor, db: DB, payload: dict[str, Any] = Body(...)):
    ensure_kind(kind)
    writable(kind, user)
    data = validate_document(kind, payload)
    await guard_fields(kind, payload, data, db, user)
    record = Record(workspace_id=user.workspace_id, kind=kind, name=data["name"], status=data["status"], data=data,
                    unique_key=data.get("email") if kind in {"leads", "suppressions"} else None)
    db.add(record)
    await db.flush()
    if kind == "suppressions":
        await enforce_suppression(data["email"], user, db)
    audit(db, user, f"{kind}.created", record.id)
    await commit_or_conflict(db)
    return serialize(record)


@router.patch("/{kind}/{record_id}")
async def update_record(kind: str, record_id: str, user: Actor, db: DB, request: Request,
                        payload: dict[str, Any] = Body(...)):
    writable(kind, user)
    record = await get_record(kind, record_id, user, db)
    expected_version = request.headers.get("if-match")
    if expected_version and expected_version.strip('"') != str(record.version):
        raise HTTPException(409, "This record changed. Reload before saving.")
    data = validate_document(kind, {**{k:v for k,v in record.data.items() if not k.startswith("_")}, **payload})
    await guard_fields(kind, payload, data, db, user, record)
    data.update({k:v for k,v in record.data.items() if k.startswith("_")})
    result = await db.execute(update(Record).where(Record.id == record.id, Record.version == record.version)
        .values(name=data["name"], status=data["status"], data=data, version=record.version + 1,
                updated_at=now(), unique_key=data.get("email") if kind in {"leads", "suppressions"} else record.unique_key))
    if result.rowcount != 1:
        raise HTTPException(409, "This record changed. Reload before saving.")
    if kind == "suppressions":
        await enforce_suppression(data["email"], user, db)
    audit(db, user, f"{kind}.updated", record.id, fields=list(payload))
    await commit_or_conflict(db)
    await db.refresh(record)
    return serialize(record)


@router.delete("/{kind}/{record_id}", status_code=204)
async def delete_record(kind: str, record_id: str, user: Actor, db: DB):
    writable(kind, user)
    record = await get_record(kind, record_id, user, db)
    if kind == "suppressions":
        require_role(user, "owner", "admin")
    await db.delete(record)
    audit(db, user, f"{kind}.deleted", record.id)
    await db.commit()
    if kind == "knowledge" and record.data.get("_storage_file"):
        from pathlib import Path
        (Path(settings.upload_directory).resolve() / Path(record.data["_storage_file"]).name).unlink(missing_ok=True)
