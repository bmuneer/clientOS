"""Fictional sample data, created only in an explicitly enabled isolated demo workspace."""
from datetime import timedelta
from zoneinfo import ZoneInfo

from .models import AuditEvent, Record, User, Workspace, now
from .schemas import SCHEMAS


async def seed_workspace(db, workspace: Workspace, user: User):
    records = []

    def add(kind, **fields):
        date_offset = fields.pop("_days_ago", 0)
        data = SCHEMAS[kind].model_validate(fields).model_dump(mode="json")
        row = Record(workspace_id=workspace.id, kind=kind, name=data["name"], status=data["status"],
                     data=data, unique_key=data.get("email") if kind in {"leads", "suppressions"} else None,
                     created_at=now() - timedelta(days=date_offset))
        records.append(row)
        return row

    companies = ["Northstar Technologies", "Atlas Commerce", "Evergreen Supply Co.", "Meridian Labs",
                 "Orbit Systems", "Nova Retail", "BrightPath Logistics", "Summit Digital"]
    names = ["Sarah Johnson", "Michael Chen", "Emma Wilson", "James Anderson", "Olivia Martinez",
             "David Kim", "Sophie Turner", "Alex Thompson"]
    for i in range(248):
        add("leads", name=names[i % len(names)] if i < 8 else f"{names[i % 8].split()[0]} {['Bennett','Parker','Reed','Morgan'][i%4]} {i+1}",
            company=companies[i % len(companies)], email=f"contact{i+1}@example.com", title=["CEO", "Head of Operations", "CTO", "Procurement Manager"][i%4],
            industry=["Software & Technology", "E-commerce", "Trading", "Professional Services"][i%4],
            country=["United States", "United Kingdom", "United Arab Emirates", "Pakistan"][i%4],
            source=["Manual import", "Company website", "Trade directory"][i%3], score=95-i%30,
            status="Qualified", consent=True, owner="Bilawal Muneer", value=(i%7+1)*1500,
            notes="Fictional sample record for exploring ClientOS.", _days_ago=i%29)
    for i, (name, stage, value) in enumerate([
        ("Northstar platform modernization", "Qualified", 24000),
        ("Atlas Commerce automation", "Contacted", 18500),
        ("Evergreen supplier partnership", "Qualified", 12000),
        ("Meridian customer portal", "Proposal", 28000),
        ("Orbit Systems AI implementation", "Negotiation", 18000),
        ("Nova Retail product launch", "Proposal", 14800),
        ("Summit workflow optimization", "Contacted", 9500),
    ]):
        fields = dict(name=name, status=stage, company=companies[i%8], value=value, probability=25+i*10,
                      source=["Manual import", "Company website", "Trade directory"][i%3],
                      owner="Bilawal Muneer", description="Sample opportunity with an upcoming next step.",
                      deadline=(now()+timedelta(days=i+5)).isoformat())
        add("opportunities", **fields)
        add("deals", **fields, stage=stage, next_step="Schedule a discovery call")
    for i, name in enumerate(["SaaS founders · Q4 outreach", "E-commerce growth partners", "Trading & supply partnerships", "Warm lead follow-up"]):
        add("campaigns", name=name, status=["Active", "Active", "Paused", "Draft"][i],
            audience=["Software founders, US & UK", "E-commerce brands", "Trading companies", "Qualified leads"][i],
            leads=[124,86,52,35][i], sent=[84,62,28,0][i], replies=[28,21,15,0][i], meetings=[8,6,4,0][i],
            description="Fictional sample campaign. No email has been sent by this application.",
            sequence=[{"type":"Email", "subject":"A quick idea for {{company}}", "body":"Hi {{first_name}},\n\nWe help teams streamline their operations. Would a brief conversation be useful?\n\nBest,\nBilawal", "delay_days":0},
                      {"type":"Wait", "delay_days":3},
                      {"type":"Email", "subject":"Following up", "body":"Hi {{first_name}}, just checking whether this is a priority for your team.", "delay_days":0}])
    for i, (name, category, price, image) in enumerate([
        ("AI Document Processing", "Software & Services", 2500, "catalog-document-stack.png"),
        ("Custom Software Development", "Software & Services", 5000, "catalog-laptop.png"),
        ("Premium Desk Organizer", "Physical Products", 49, "catalog-desk-organizer.png"),
        ("Global Sourcing & Trading", "Trading", 1500, "catalog-shipping-container.png"),
        ("Workflow Automation", "Software & Services", 1200, "catalog-laptop.png"),
        ("B2B Commerce Solutions", "Software & Services", 3800, "catalog-document-stack.png"),
    ]):
        add("catalog", name=name, category=category, price=price, status="Active", sku=f"COS-{1001+i}",
            image=f"/assets/catalog/{image}", features=["Tailored to your business", "Dedicated implementation support", "Flexible engagement"],
            description=["Turn unstructured documents into reliable, actionable data.",
                         "Purpose-built software that works the way your business does.",
                         "A thoughtfully crafted home for your everyday essentials.",
                         "Connect your business with reliable global suppliers."][i%4])
    for i in range(12):
        add("approvals", name=["Outreach to Northstar Technologies", "Proposal for Atlas Commerce", "Follow-up with Evergreen Supply"][i%3],
            status="Pending" if i != 2 else "Blocked", type="Proposal" if i%3==1 else "Outreach",
            company=companies[i%8], recipient=f"contact{i+1}@example.com",
            subject="A smarter way to grow your operations",
            content=f"Hi {names[i%8].split()[0]},\n\nI noticed the exciting work your team is doing at {companies[i%8]}. We help teams reduce manual work with thoughtful software and AI automation.\n\nWould you be open to a 15-minute conversation next week?\n\nBest,\nBilawal Muneer\nAcmeStudio",
            checks=["Recipient matched", "No unsupported claims", "Human review required"],
            blockers=["Missing sender details"] if i == 2 else [])
    for i, name in enumerate(["AI Automation Proposal", "E-commerce Platform Development", "Supply Chain Optimization", "Customer Portal Redesign", "Document Intelligence Pilot"]):
        add("proposals", name=name, company=companies[i], contact=names[i], value=[24000,18500,12000,28000,8500][i],
            status=["Draft", "In review", "Sent", "Accepted", "Draft"][i], owner="Bilawal Muneer",
            due_date=(now()+timedelta(days=i+3)).isoformat(),
            content="Project overview\n\nA tailored engagement to streamline operations and support sustainable growth.\n\nScope\nDiscovery, implementation, quality assurance, and handover.\n\nTimeline\nSix to eight weeks after scope approval.\n\nCommercial terms\nFinal scope and terms require mutual review.")
    local_now = now().astimezone(ZoneInfo("Asia/Karachi"))
    week_start = (local_now - timedelta(days=local_now.weekday())).replace(hour=9, minute=0, second=0, microsecond=0)
    for i in range(18):
        add("tasks", name=["Discovery call with Northstar", "Atlas Commerce project review", "Evergreen partnership introduction"][i%3],
            type="Meeting", company=companies[i%8], due_date=(week_start+timedelta(days=i%5,hours=(i//5)*2,minutes=(i%2)*30)).isoformat(),
            priority="High" if i<3 else "Medium", owner="Bilawal Muneer", duration_minutes=30)
    for name, typ in [("Review proposal for Atlas Commerce", "Review"), ("Follow up with Sarah Johnson", "Follow-up"), ("Update Q4 product catalog", "Task")]:
        add("tasks", name=name, type=typ, due_date=now().isoformat(), priority="High", owner="Bilawal Muneer")
    for name, typ, desc in [("Company overview.pdf", "Document", "AcmeStudio capabilities and company profile."),
                             ("Service & pricing guide.pdf", "Document", "Service offerings and pricing guidance."),
                             ("Brand voice & messaging", "Note", "Write clearly and warmly. Use specific, substantiated claims."),
                             ("Ideal customer profile", "Note", "Growing B2B businesses with manual processes and a defined project owner.")]:
        add("knowledge", name=name, type=typ, content=desc, description=desc, status="Ready")
    for name, category in [("Gmail", "Email"), ("Microsoft Outlook", "Email"), ("Google Calendar", "Calendar"),
                            ("HubSpot", "CRM"), ("Salesforce", "CRM"), ("Shopify", "Commerce"),
                            ("OpenAI", "AI"), ("Anthropic", "AI"), ("Ollama", "AI")]:
        add("integrations", name=name, provider=name.lower().replace(" ", "-"), category=category,
            status="Needs attention" if name=="Gmail" else "Not connected",
            description="Connect your own account to enable this integration.")
    for name, desc in [("Discovery", "Find businesses that match your ideal customer profile."),
                        ("Research", "Bring company context and evidence together."),
                        ("Qualification", "Prioritize the right opportunities for your team."),
                        ("Outreach", "Prepare thoughtful, personalized outreach drafts."),
                        ("Proposal", "Turn your knowledge into clear, relevant proposals."),
                        ("Follow-up", "Keep relationships moving with timely next steps.")]:
        add("agents", name=name, role=desc, description=desc, status="Paused", requires_approval=True)
    add("workflows", name="Qualify new leads", description="Score leads by available business information. Manual execution; no external messages.",
        status="Active", steps=[{"name":"Evaluate lead completeness", "type":"qualify", "config":{}},
                                {"name":"Require human review", "type":"require_approval", "config":{}}])
    add("workflows", name="Create follow-up tasks", description="Create a manual follow-up task for qualified leads.",
        status="Draft", steps=[{"name":"Create follow-up", "type":"create_task", "config":{}}])
    for i in range(64):
        add("inbox", name=names[i%8], company=companies[i%8], email=f"contact{i+1}@example.com",
            subject=["Re: Let's explore working together", "Interested in learning more", "A quick question about your services"][i%3],
            content="Thanks for reaching out. This looks relevant to what we're working on. Could you share a little more about the process and next steps?",
            status="Unread" if i<3 else "Read", intent="Interested", received_at=(now()-timedelta(hours=i)).isoformat())
    for name, msg, href in [("12 drafts are ready for review", "Review outreach and proposals before they move forward.", "/app/approvals"),
                            ("Gmail needs your attention", "Connect an email account to enable outbound delivery.", "/app/integrations"),
                            ("3 proposal follow-ups are due", "Keep momentum with your prospects.", "/app/tasks")]:
        add("notifications", name=name, message=msg, href=href)
    db.add_all(records)
    db.add(AuditEvent(workspace_id=workspace.id, actor_id=user.id, action="demo.workspace_created",
                      details={"message":"Isolated fictional sample data. No external actions have been performed."}))
    await db.flush()
