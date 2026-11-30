"""Create an isolated sales workspace for a visitor exploring SSI's U.S. market."""
from .ssi_prospecting import install_ssi_workflow
from .models import Record, User, Workspace, now, uid
from .schemas import Knowledge, Lead, Onboarding, OnboardingValues, Task, WorkspaceSettings

COMPANY = "Strategic Systems International"
TARGETS = [
    ("Figma", "AI Engineer, Internal Tools", "https://boards.greenhouse.io/figma/jobs/6233043004", "Internal AI tooling"),
    ("Affirm", "Manager, Machine Learning Engineering", "https://job-boards.greenhouse.io/affirm/jobs/8205742003", "Machine learning engineering"),
    ("Samsara", "AI Engineer, Customer Success", "https://www.samsara.com/company/careers/roles/8024110", "AI for customer success"),
]


async def create_ssi_workspace(db, password_hash):
    offer = "Custom software engineering, enterprise AI, cloud services, and data engineering."
    target = "U.S. software and technology companies hiring for AI, machine learning or data engineering."
    profile = OnboardingValues(workspace_name=COMPANY, website="https://ssidecisions.com/",
                               target_regions="United States", target_industry="Software and technology",
                               company_size="Any size", contact_roles="Engineering, AI and data leaders",
                               offering=offer, exclusions="Companies without a U.S. engineering opportunity")
    settings = WorkspaceSettings(workspace_name=COMPANY, sender_name=COMPANY,
                                 onboarding=Onboarding(completed=True, step=4, values=profile))
    workspace = Workspace(name=COMPANY, settings=settings.model_dump(mode="json"))
    db.add(workspace)
    await db.flush()
    admin = User(workspace_id=workspace.id, name="SSI Demo Admin", email=f"ssi-{uid()}@demo.clientos.invalid",
                 role="owner", password_hash=password_hash)
    db.add(admin)

    def add(kind, document):
        db.add(Record(workspace_id=workspace.id, kind=kind, name=document.name, status=document.status,
                      data=document.model_dump(mode="json")))

    add("knowledge", Knowledge(name="SSI services and U.S. target profile", type="Website",
                               url=profile.website, content=f"{COMPANY}. {offer} Target market: {target}"))
    for company, title, url, fit in TARGETS:
        add("leads", Lead(name=title, title=title, company=company, industry="Technology",
                          country="United States", source=url, owner=admin.name, tags=["U.S. target", fit],
                          notes=f'Employer posting observed on November 30, 2026: “{title}”. Recheck this employer posting for availability. '
                                f'SSI service fit: {fit}. Vendor interest and contact details are unverified. {url}'))
        add("tasks", Task(name=f"Review {company} hiring signal", company=company, owner=admin.name,
                          due_date=now(), description=f"Check {url} and research the appropriate engineering team."))
    await db.flush()
    await install_ssi_workflow(db, workspace.id)
    return admin
