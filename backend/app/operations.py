import csv
import io
import time
from typing import Annotated

from fastapi import APIRouter, File, Header, HTTPException, Query, UploadFile
from pydantic import Field
from sqlalchemy import select

from .models import Record, now
from .records import get_record, serialize, validate_document
from .ssi_prospecting import WORKFLOW_KEY, discover
from .schemas import Approval, Run, StrictModel, Task
from .security import Actor, DB, audit, digest, require_role

router = APIRouter(tags=["Operations"])


@router.post("/leads/import")
async def import_leads(user: Actor, db: DB, file: UploadFile = File(...), dry_run: bool = Query(True)):
    require_role(user, "owner", "admin", "manager", "member")
    raw = await file.read(2 * 1024 * 1024 + 1)
    await file.close()
    if len(raw) > 2 * 1024 * 1024:
        raise HTTPException(413, "CSV imports are limited to 2 MB and 1,000 rows")
    try:
        reader = csv.DictReader(io.StringIO(raw.decode("utf-8-sig")))
    except UnicodeError:
        raise HTTPException(422, "Use a UTF-8 encoded CSV file")
    if not reader.fieldnames or "name" not in reader.fieldnames:
        raise HTTPException(422, "CSV must include a name column; optional columns match the lead schema")
    existing = set((await db.execute(select(Record.unique_key).where(Record.workspace_id == user.workspace_id,
                                                                    Record.kind == "leads"))).scalars().all())
    suppressed = set((await db.execute(select(Record.unique_key).where(Record.workspace_id == user.workspace_id,
                                                                      Record.kind == "suppressions"))).scalars().all())
    items, errors, duplicates = [], [], 0
    for index, row in enumerate(reader, start=2):
        if index > 1001:
            raise HTTPException(413, "CSV imports are limited to 1,000 rows")
        values = {k: v for k, v in row.items() if v not in (None, "")}
        # Import is never proof of consent. Callers must provide a true/false consent column explicitly.
        try:
            data = validate_document("leads", values)
        except HTTPException as exc:
            errors.append({"row":index, "detail":exc.detail})
            continue
        email = data.get("email")
        if email and email in existing:
            duplicates += 1
            continue
        if email:
            existing.add(email)
        if email in suppressed:
            data["status"], data["consent"] = "Suppressed", False
        items.append(data)
    if not dry_run:
        for data in items:
            db.add(Record(workspace_id=user.workspace_id, kind="leads", name=data["name"],
                          status=data["status"], data=data, unique_key=data.get("email")))
        audit(db, user, "leads.imported", count=len(items), skipped=duplicates, errors=len(errors))
        await db.commit()
    return {"dry_run":dry_run, "valid":len(items), "imported":0 if dry_run else len(items),
            "duplicates":duplicates, "errors":errors, "preview":items[:20]}


class WorkflowRunRequest(StrictModel):
    lead_ids: list[Annotated[str, Field(max_length=36)]] = Field(default_factory=list, max_length=100)


@router.post("/workflows/{workflow_id}/run", status_code=201)
async def run_workflow(workflow_id: str, user: Actor, db: DB, payload: WorkflowRunRequest,
                       idempotency_key: Annotated[str | None, Header(max_length=100)] = None):
    require_role(user, "owner", "admin", "manager", "member")
    started = time.monotonic()
    workflow = await get_record("workflows", workflow_id, user, db, lock=True)
    if workflow.status != "Active":
        raise HTTPException(409, "Activate the workflow before running it")
    unique_key = digest(f"{workflow_id}:{idempotency_key}") if idempotency_key else None
    if unique_key:
        existing = (await db.execute(select(Record).where(Record.workspace_id == user.workspace_id,
                       Record.kind == "runs", Record.unique_key == unique_key))).scalar_one_or_none()
        if existing:
            return serialize(existing)
    if workflow.unique_key == WORKFLOW_KEY:
        processed, output = await discover(db, user, workflow)
    else:
        processed, output = await execute_steps(workflow, payload, user, db)
    document = Run(name=workflow.name, workflow_id=workflow.id, processed=processed,
                   duration_ms=int((time.monotonic()-started)*1000), output=output).model_dump(mode="json")
    run = Record(workspace_id=user.workspace_id, kind="runs", name=document["name"],
                 status="Completed", data=document, unique_key=unique_key)
    db.add(run)
    workflow.data = {**workflow.data, "last_run":now().isoformat()}
    workflow.version += 1
    await db.flush()
    audit(db, user, "workflow.completed", run.id, workflow_id=workflow.id, processed=processed)
    await db.commit()
    return serialize(run)


async def execute_steps(workflow, payload, user, db):
    workflow_id = workflow.id
    conditions = [Record.workspace_id == user.workspace_id, Record.kind == "leads",
                  Record.status.not_in(["Suppressed", "Won", "Lost"])]
    if payload.lead_ids:
        conditions.append(Record.id.in_(payload.lead_ids))
    leads = (await db.execute(select(Record).where(*conditions).order_by(Record.created_at.desc())
                              .limit(100).with_for_update())).scalars().all()
    steps = workflow.data.get("steps", [])
    if not steps:
        raise HTTPException(422, "Add at least one step to this workflow")
    changed, tasks_created, reviews_created = 0, 0, 0
    for lead in leads:
        data = {**lead.data}
        for step in steps:
            if step["type"] == "qualify":
                score = sum(weight for field, weight in [("company",20), ("title",15), ("email",25),
                    ("industry",20), ("country",10), ("consent",10)] if data.get(field))
                data["score"] = score
                if score >= 70 and lead.status == "New":
                    data["status"] = "Qualified"
                changed += 1
            elif step["type"] in {"create_task", "require_approval"}:
                kind = "tasks" if step["type"] == "create_task" else "approvals"
                key = digest(f"{workflow_id}:{lead.id}:{kind}")
                existing = (await db.execute(select(Record.id).where(Record.workspace_id == user.workspace_id,
                    Record.kind == kind, Record.unique_key == key))).scalar_one_or_none()
                if existing:
                    continue
                if kind == "tasks":
                    document = Task(name=f"Follow up with {lead.name}"[:250], company=data.get("company", ""),
                                    owner=user.name, type="Follow-up").model_dump(mode="json")
                    tasks_created += 1
                else:
                    document = Approval(name=f"Review outreach for {lead.name}"[:250], company=data.get("company", ""),
                                        recipient=data.get("email"), resource_id=lead.id,
                                        content="Add a reviewed message before approving outreach.",
                                        blockers=["Write and verify the outreach draft"]).model_dump(mode="json")
                    reviews_created += 1
                db.add(Record(workspace_id=user.workspace_id, kind=kind, name=document["name"],
                              status=document["status"], data=document, unique_key=key))
        lead.data, lead.status, lead.version = data, data["status"], lead.version + 1
    output = f"Evaluated {changed} leads; created {tasks_created} follow-up tasks and {reviews_created} reviews. No external messages were sent."
    return len(leads), output
