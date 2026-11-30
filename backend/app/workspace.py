from datetime import timedelta
from typing import Any, Literal

from fastapi import APIRouter, Body, HTTPException, Query, Request
from fastapi.encoders import jsonable_encoder
from pydantic import EmailStr, Field, ValidationError
from sqlalchemy import Float, and_, case, cast, func, select

from .models import AuditEvent, ContactRequest, Record, User, Workspace, now, utc_iso
from .records import serialize
from .schemas import StrictModel, WorkspaceSettings
from .security import Actor, DB, audit, rate_limit, require_role, verify_origin

router = APIRouter(tags=["Workspace"])


def source_aggregate_statements(criteria):
    # Reuse the very same JSON expression so PostgreSQL's positional bind parameters
    # are identical in SELECT and GROUP BY (separate expressions generate distinct binds).
    source_expr = Record.data["source"].as_string()
    value_expr = cast(Record.data["value"].as_string(), Float)
    leads = select(source_expr, func.count(), func.sum(case((Record.status == "Qualified", 1), else_=0)))\
        .where(criteria, Record.kind == "leads").group_by(source_expr)
    deals = select(source_expr, func.coalesce(func.sum(value_expr), 0))\
        .where(criteria, Record.kind == "deals", Record.status.not_in(["Won", "Lost"]))\
        .group_by(source_expr)
    return leads, deals


@router.get("/settings")
async def get_workspace_settings(user: Actor, db: DB):
    workspace = await db.get(Workspace, user.workspace_id)
    return {**WorkspaceSettings().model_dump(mode="json"), **workspace.settings, "workspace_name": workspace.name}


@router.patch("/settings")
async def update_settings(user: Actor, db: DB, payload: dict[str, Any] = Body(...)):
    require_role(user, "owner", "admin")
    workspace = (await db.execute(select(Workspace).where(Workspace.id == user.workspace_id).with_for_update())).scalar_one()
    try:
        data = WorkspaceSettings.model_validate({**workspace.settings, **payload}).model_dump(mode="json")
    except ValidationError as exc:
        raise HTTPException(422, jsonable_encoder(exc.errors(include_context=False, include_input=False)))
    if "plan" in payload and payload["plan"] != workspace.settings.get("plan", "Growth"):
        raise HTTPException(409, "Billing is not connected. No plan change or charge has been made.")
    workspace.settings, workspace.name = data, data["workspace_name"]
    audit(db, user, "workspace.settings_updated", fields=list(payload))
    await db.commit()
    return data


@router.get("/members")
async def members(user: Actor, db: DB):
    users = (await db.execute(select(User).where(User.workspace_id == user.workspace_id)
                             .order_by(User.created_at).limit(200))).scalars().all()
    return {"items": [{"id": person.id, "name": person.name, "email": person.email,
                       "role": person.role, "status": "Active"} for person in users], "total": len(users)}


class MemberRole(StrictModel):
    role: Literal["admin", "manager", "member", "viewer"]


@router.patch("/members/{member_id}")
async def update_member(member_id: str, payload: MemberRole, user: Actor, db: DB):
    require_role(user, "owner")
    member = (await db.execute(select(User).where(User.id == member_id,
                             User.workspace_id == user.workspace_id))).scalar_one_or_none()
    if member is None:
        raise HTTPException(404, "Member not found")
    if member.role == "owner":
        raise HTTPException(409, "Workspace ownership cannot be changed here")
    member.role = payload.role
    audit(db, user, "member.role_updated", member.id, role=payload.role)
    await db.commit()
    return {"id": member.id, "name": member.name, "email": member.email, "role": member.role, "status": "Active"}


@router.get("/audit")
async def audit_log(user: Actor, db: DB, page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=100)):
    require_role(user, "owner", "admin", "manager")
    criteria = AuditEvent.workspace_id == user.workspace_id
    total = (await db.execute(select(func.count()).select_from(AuditEvent).where(criteria))).scalar_one()
    events = (await db.execute(select(AuditEvent).where(criteria).order_by(AuditEvent.created_at.desc())
                .offset((page-1)*page_size).limit(page_size))).scalars().all()
    return {"items": [{"id": event.id, "action": event.action, "actor_id": event.actor_id,
                      "resource_id": event.resource_id, "details": event.details,
                      "created_at": utc_iso(event.created_at)} for event in events], "total": total,
            "page": page, "page_size": page_size}


@router.get("/dashboard")
@router.get("/analytics")
async def dashboard(user: Actor, db: DB, days: int | None = Query(default=None, ge=1, le=365)):
    criteria = Record.workspace_id == user.workspace_id
    if days:
        criteria = and_(criteria, Record.created_at >= now() - timedelta(days=days))
    rows = (await db.execute(select(Record.kind, Record.status, func.count()).where(criteria)
                             .group_by(Record.kind, Record.status))).all()
    counts: dict[str, int] = {}
    statuses: dict[str, dict[str, int]] = {}
    for kind, status, count in rows:
        counts[kind] = counts.get(kind, 0) + count
        statuses.setdefault(kind, {})[status] = count
    value_expr = cast(Record.data["value"].as_string(), Float)
    deal_rows = (await db.execute(select(Record.status, func.count(), func.coalesce(func.sum(value_expr), 0))
        .where(criteria, Record.kind == "deals").group_by(Record.status))).all()
    deal_metrics = {stage: {"count": count, "value": round(value, 2)} for stage, count, value in deal_rows}
    open_deals = sum(count for stage, count, value in deal_rows if stage not in {"Won", "Lost"})
    pipeline_value = sum(value for stage, count, value in deal_rows if stage not in {"Won", "Lost"})
    won_deal_value = sum(value for stage, count, value in deal_rows if stage == "Won")
    opportunities_value = (await db.execute(select(func.coalesce(func.sum(value_expr), 0))
        .where(criteria, Record.kind == "opportunities", Record.status.not_in(["Lost", "Won"])))).scalar_one()
    pending = (await db.execute(select(Record).where(criteria, Record.kind == "approvals", Record.status.in_(["Pending", "Blocked"]))
                                .order_by(Record.created_at.desc()).limit(5))).scalars().all()
    tasks = (await db.execute(select(Record).where(criteria, Record.kind == "tasks", Record.status != "Completed")
                              .order_by(Record.created_at.desc()).limit(5))).scalars().all()
    events = (await db.execute(select(AuditEvent).where(AuditEvent.workspace_id == user.workspace_id)
                               .order_by(AuditEvent.created_at.desc()).limit(8))).scalars().all()
    day_expr = func.date(Record.created_at)
    trend_rows = (await db.execute(select(day_expr, func.count()).where(criteria,
        Record.kind == "leads", Record.created_at >= now() - timedelta(days=days or 30))
        .group_by(day_expr).order_by(day_expr))).all()
    source_leads, source_deals = source_aggregate_statements(criteria)
    source_rows = (await db.execute(source_leads)).all()
    source_values = dict((await db.execute(source_deals)).all())
    source_stats = {source: {"source": source or "Manual", "leads": count, "qualified": qualified,
                            "pipeline_value": source_values.get(source, 0)} for source, count, qualified in source_rows}
    for source, value in source_values.items():
        if source not in source_stats:
            source_stats[source] = {"source": source or "Manual", "leads": 0, "qualified": 0, "pipeline_value": value}
    return {
        "period_days": days,
        "sources": [{"source": source or "Manual", "count": count} for source, count, qualified in source_rows],
        "source_stats": list(source_stats.values()),
        "counts": counts, "statuses": statuses,
        "stats": {
            "total_leads": counts.get("leads", 0),
            "qualified_leads": statuses.get("leads", {}).get("Qualified", 0),
            "active_campaigns": statuses.get("campaigns", {}).get("Active", 0),
            "pending_approvals": sum(statuses.get("approvals", {}).get(s, 0) for s in ["Pending", "Blocked"]),
            "pipeline_value": round(pipeline_value, 2),
            "pipeline_deal_value": round(pipeline_value, 2),
            "open_deals": open_deals,
            "won_deal_value": round(won_deal_value, 2),
            "opportunities_value": round(opportunities_value, 2),
            "opportunities": counts.get("opportunities", 0),
            "proposals": counts.get("proposals", 0),
            "tasks": counts.get("tasks", 0),
            "replies": counts.get("inbox", 0),
            "meetings": (await db.execute(select(func.count()).select_from(Record).where(criteria,
                Record.kind == "tasks", Record.data["type"].as_string() == "Meeting"))).scalar_one(),
        },
        "pipeline": [{"stage": stage, **deal_metrics.get(stage, {"count": 0, "value": 0})}
                     for stage in ["New", "Qualified", "Contacted", "Proposal", "Negotiation", "Won", "Lost"]],
        "lead_trend": [{"date": str(date), "count": count} for date, count in trend_rows],
        "approvals": [serialize(row) for row in pending], "tasks": [serialize(row) for row in tasks],
        "activity": [{"id": event.id, "action": event.action, "created_at": utc_iso(event.created_at)} for event in events],
        "demo": user.email.endswith("@demo.clientos.invalid"),
    }


class Contact(StrictModel):
    name: str = Field(min_length=2, max_length=160)
    company: str = Field(default="", max_length=250)
    email: EmailStr
    industry: str = Field(default="", max_length=150)
    team_size: str = Field(default="", max_length=100)
    goal: str = Field(default="", max_length=2000)
    message: str = Field(default="", max_length=5000)
    marketing_consent: bool = False


@router.post("/public/contact", status_code=201)
async def contact(payload: Contact, request: Request, db: DB):
    verify_origin(request)
    await rate_limit(db, request, "contact", limit=5, seconds=3600)
    receipt = ContactRequest(email=str(payload.email).lower(), data=payload.model_dump(mode="json"))
    db.add(receipt)
    await db.commit()
    return {"id": receipt.id, "status": "received", "message": "Your request has been saved. Thank you for contacting ClientOS."}


@router.get("/public/config")
async def public_config(request: Request):
    from .config import get_settings
    from .local_demo import LOCAL_DEMO_EMAIL, local_demo_allowed
    settings = get_settings()
    config = {"demo_enabled": settings.demo_mode, "registration_enabled": settings.allow_registration,
            "email_verification_enabled": False, "password_reset_enabled": False,
            "integrations_configured": False}
    if local_demo_allowed(request, settings):
        config["local_sign_in"] = {"email": LOCAL_DEMO_EMAIL, "password": settings.local_demo_password}
    return config
