"""Employer-sourced research for SSI. Job openings are signals for human review."""
import asyncio
import re

import httpx
from fastapi import HTTPException
from sqlalchemy import select

from .models import Record, Workspace, now
from .schemas import Knowledge, Lead, Task, Workflow

SERVICE_SITE = "https://ssidecisions.com/"
WORKFLOW_KEY = "ssi-us-employer-discovery-v1"
SERVICES = (
    ("Artificial Intelligence", "ai", r"\b(AI|machine learning|artificial intelligence)\b"),
    ("Data & Analytics", "data-analytics", r"\b(data engineer|analytics engineer|data platform)"),
    ("Cloud Services", "cloud-engineered", r"\b(cloud|infrastructure engineer|site reliability)"),
    ("Software Development & QA", "software-delivered", r"\b(software engineer|quality assurance|test automation)"),
    ("Digital Consulting", "consulting-delivered", r"\bdigital transformation\b"),
    ("Industry 4.0", "industry-4-0", r"\b(industrial automation|manufacturing systems|industrial IoT)\b"),
)
BOARDS = {"figma": "Figma", "affirm": "Affirm", "samsara": "Samsara"}
US_LOCATION = re.compile(r"\b(United States|USA|US|New York, NY|San Francisco, CA|Austin|Chicago|Dallas|Seattle|Houston)\b", re.I)
STAGES = ["Read the three employer hiring boards", "Filter U.S. locations and match titles to SSI services",
          "Save employer evidence and assign research", "Review the source and generate an outreach draft in Leads"]


def record(workspace_id, kind, document, key):
    return Record(workspace_id=workspace_id, kind=kind, name=document.name, status=document.status,
                  data=document.model_dump(mode="json"), unique_key=key)


async def install_ssi_workflow(db, workspace_id):
    workspace = await db.get(Workspace, workspace_id, with_for_update=True)
    exists = await db.scalar(select(Record.id).where(Record.workspace_id == workspace.id,
                           Record.kind == "workflows", Record.unique_key == WORKFLOW_KEY))
    if exists:
        return
    offer = ", ".join(name for name, _, _ in SERVICES)
    profile = workspace.settings["onboarding"]
    workspace.settings = {**workspace.settings, "onboarding": {**profile, "values": {
        **profile["values"], "offering": offer}}}
    for service, path, _ in SERVICES:
        url = f"https://ssidecisions.com/{path}"
        db.add(record(workspace.id, "knowledge", Knowledge(name=service, type="Website", url=url,
                      content=f"SSI service: {service}. Official service description: {url}"), path))
    workflow = Workflow(name="Find U.S. prospects for SSI", status="Active", trigger="Employer hiring boards",
                        description="Check open roles at Figma, Affirm and Samsara for U.S. work aligned with SSI services. Review buyer interest before outreach.")
    db.add(record(workspace.id, "workflows", workflow, WORKFLOW_KEY))
    await db.flush()


async def read_board(client, board):
    response = await client.get(f"https://boards-api.greenhouse.io/v1/boards/{board}/jobs")
    response.raise_for_status()
    jobs = response.json()["jobs"]
    if not isinstance(jobs, list):
        raise ValueError("Invalid board")
    matches = {}
    for job in jobs:
        title, location, url = job["title"], job["location"]["name"], job["absolute_url"]
        if not US_LOCATION.search(location) or not url.startswith("https://"):
            continue
        for service, path, pattern in SERVICES:
            if re.search(pattern, title, re.I):
                matches.setdefault(service, (str(job["id"]), title, location, url, service, path))
                break
    return list(matches.values())


async def discover(db, user):
    async with httpx.AsyncClient(timeout=6) as client:
        results = await asyncio.gather(*(read_board(client, b) for b in BOARDS), return_exceptions=True)
    unavailable = []
    verified = created = tasks = 0
    rows = (await db.scalars(select(Record).where(Record.workspace_id == user.workspace_id,
                                                  Record.kind == "leads"))).all()
    by_url = {(r.data.get("company"), (r.data.get("source") or "").split("?")[0].rstrip("/")): r for r in rows}
    by_key = {r.unique_key: r for r in rows if r.unique_key}
    checked = now().strftime("%Y-%m-%d %H:%M UTC")
    for (board, company), result in zip(BOARDS.items(), results):
        if isinstance(result, Exception):
            unavailable.append(company)
            continue
        for job_id, title, location, url, service, path in result:
            key = f"ssi:{board}:{job_id}"
            lead = by_key.get(key) or by_url.get((company, url.split("?")[0].rstrip("/")))
            if lead and lead.status in {"Suppressed", "Won", "Lost"}:
                continue
            verified += 1
            evidence = (f'Employer posting: “{title}”. Location: {location}. Checked {checked}. {url}\n'
                        f'Potential SSI service fit (title match): {service}. https://ssidecisions.com/{path}\n'
                        'Vendor interest, budget and decision maker are unverified.')
            if not lead:
                lead = record(user.workspace_id, "leads", Lead(name=title, company=company, title=title,
                              source=url, country="United States", tags=[service], notes=evidence), key)
                db.add(lead)
                created += 1
            lead.data = {**lead.data, "_employer_evidence": {
                "title": title, "location": location, "url": url, "checked": checked,
                "service": service, "service_url": SERVICE_SITE + path,
            }}
            if lead.id:
                lead.version += 1
            task_key = key + ":research"
            if not await db.scalar(select(Record.id).where(Record.workspace_id == user.workspace_id,
                                   Record.kind == "tasks", Record.unique_key == task_key)):
                db.add(record(user.workspace_id, "tasks", Task(name=f"Research {company}: {title}"[:250],
                              company=company, type="Review", owner=user.name, description=evidence), task_key))
                tasks += 1
    if len(unavailable) == len(BOARDS):
        raise HTTPException(503, "Employer boards could not be verified. Try again later.")
    output = f"Verified {verified} U.S. hiring signals. Added {created} leads and {tasks} research tasks. Checked {checked}."
    if unavailable:
        output += " Unavailable boards: " + ", ".join(unavailable) + "."
    return verified, output
