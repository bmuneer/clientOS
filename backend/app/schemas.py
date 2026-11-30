from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, HttpUrl, field_validator

Name = Annotated[str, Field(min_length=1, max_length=250)]
Text = Annotated[str, Field(max_length=20000)]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Registration(StrictModel):
    name: Annotated[str, Field(min_length=2, max_length=160)]
    email: EmailStr
    password: Annotated[str, Field(min_length=12, max_length=128)]
    workspace_name: Annotated[str, Field(min_length=2, max_length=160)] = "My workspace"


class Login(StrictModel):
    email: EmailStr
    password: Annotated[str, Field(min_length=1, max_length=128)]


class Document(StrictModel):
    name: Name
    status: Annotated[str, Field(max_length=40)] = "Draft"
    description: Text = ""
    owner: Annotated[str, Field(max_length=160)] = ""
    tags: list[Annotated[str, Field(max_length=50)]] = Field(default_factory=list, max_length=30)


class Lead(Document):
    status: str = "New"
    company: Annotated[str, Field(max_length=250)] = ""
    email: EmailStr | None = None
    title: Annotated[str, Field(max_length=250)] = ""
    industry: Annotated[str, Field(max_length=100)] = ""
    country: Annotated[str, Field(max_length=100)] = ""
    source: Annotated[str, Field(max_length=250)] = "Manual"
    score: int = Field(default=0, ge=0, le=100)
    value: float = Field(default=0, ge=0, le=1e12)
    consent: bool = False
    notes: Text = ""
    last_contacted: datetime | None = None


class SequenceStep(StrictModel):
    type: Literal["Email", "Wait", "Task"] = "Email"
    subject: Annotated[str, Field(max_length=500)] = ""
    body: Text = ""
    delay_days: int = Field(default=0, ge=0, le=365)


class Campaign(Document):
    channel: Literal["Email", "Manual"] = "Email"
    audience: Annotated[str, Field(max_length=500)] = ""
    leads: int = Field(default=0, ge=0)
    sent: int = Field(default=0, ge=0)
    replies: int = Field(default=0, ge=0)
    meetings: int = Field(default=0, ge=0)
    sequence: list[SequenceStep] = Field(default_factory=list, max_length=20)
    daily_limit: int = Field(default=50, ge=1, le=500)
    stop_on_reply: bool = True


class Catalog(Document):
    category: Literal["Software & Services", "Physical Products", "Trading", "Services", "Software", "Products"] = "Software & Services"
    sku: Annotated[str, Field(max_length=100)] = ""
    price: float = Field(default=0, ge=0, le=1e12)
    currency: Literal["USD", "EUR", "GBP", "PKR", "AED"] = "USD"
    unit: Annotated[str, Field(max_length=100)] = "project"
    image: Annotated[str, Field(max_length=500)] = ""
    features: list[Annotated[str, Field(max_length=500)]] = Field(default_factory=list, max_length=50)
    availability: Annotated[str, Field(max_length=100)] = "Available"
    minimum_order: int = Field(default=1, ge=1)
    sync_status: Literal["Not synced", "Synced"] = "Not synced"


class Approval(Document):
    status: str = "Pending"
    type: Literal["Outreach", "Proposal", "Campaign", "Catalog"] = "Outreach"
    company: Annotated[str, Field(max_length=250)] = ""
    recipient: EmailStr | None = None
    subject: Annotated[str, Field(max_length=500)] = ""
    content: Text = ""
    resource_id: Annotated[str, Field(max_length=36)] | None = None
    resource_version: int | None = Field(default=None, ge=1)
    checks: list[Annotated[str, Field(max_length=250)]] = Field(default_factory=list, max_length=30)
    blockers: list[Annotated[str, Field(max_length=250)]] = Field(default_factory=list, max_length=30)
    reviewed_by: str | None = None
    reviewed_at: datetime | None = None
    review_note: Annotated[str, Field(max_length=2000)] = ""


class Proposal(Document):
    company: Annotated[str, Field(max_length=250)] = ""
    contact: Annotated[str, Field(max_length=250)] = ""
    value: float = Field(default=0, ge=0, le=1e12)
    currency: str = Field(default="USD", max_length=3)
    due_date: datetime | None = None
    content: Text = ""
    version_label: str = Field(default="v1", max_length=20)


class Opportunity(Lead):
    status: str = "Qualified"
    deadline: datetime | None = None
    probability: int = Field(default=25, ge=0, le=100)
    source_url: HttpUrl | None = None


class Task(Document):
    status: str = "To do"
    due_date: datetime | None = None
    priority: Literal["Low", "Medium", "High", "Urgent"] = "Medium"
    type: Literal["Task", "Meeting", "Follow-up", "Review"] = "Task"
    company: str = Field(default="", max_length=250)
    duration_minutes: int = Field(default=30, ge=5, le=1440)


class Knowledge(Document):
    status: str = "Ready"
    type: Literal["Document", "Website", "Note"] = "Note"
    content: Text = ""
    url: HttpUrl | None = None
    size: int = Field(default=0, ge=0)
    filename: str = Field(default="", max_length=250)


class Integration(Document):
    status: str = "Not connected"
    provider: str = Field(default="", max_length=100)
    category: Literal["Email", "Calendar", "CRM", "AI", "Commerce", "Data"] = "CRM"
    account: str = Field(default="", max_length=250)


class Agent(Document):
    status: str = "Paused"
    role: str = Field(default="", max_length=250)
    provider: str = Field(default="", max_length=100)
    model: str = Field(default="", max_length=100)
    instructions: Text = ""
    requires_approval: bool = True
    runs: int = Field(default=0, ge=0)


class Suppression(Document):
    status: str = "Suppressed"
    email: EmailStr
    reason: Literal["Unsubscribed", "Bounced", "Complaint", "Manual", "No consent"] = "Manual"


class Deal(Opportunity):
    stage: str = Field(default="Qualified", max_length=40)
    next_step: str = Field(default="", max_length=1000)


class WorkflowStep(StrictModel):
    name: str = Field(min_length=1, max_length=160)
    type: Literal["qualify", "create_task", "require_approval"] = "qualify"
    config: dict[str, str | int | bool] = Field(default_factory=dict, max_length=20)


class Workflow(Document):
    status: str = "Draft"
    trigger: str = Field(default="Manual", max_length=100)
    steps: list[WorkflowStep] = Field(default_factory=list, max_length=20)
    last_run: datetime | None = None


class Run(Document):
    status: str = "Completed"
    workflow_id: str | None = Field(default=None, max_length=36)
    agent_id: str | None = Field(default=None, max_length=36)
    processed: int = Field(default=0, ge=0)
    duration_ms: int = Field(default=0, ge=0)
    output: Text = ""
    error: str = Field(default="", max_length=2000)


class Inbox(Document):
    status: str = "Unread"
    company: str = Field(default="", max_length=250)
    email: EmailStr | None = None
    subject: str = Field(default="", max_length=500)
    content: Text = ""
    channel: Literal["Email", "Manual"] = "Manual"
    received_at: datetime | None = None
    intent: Literal["Interested", "Question", "Not interested", "Unclassified"] = "Unclassified"


class Notification(Document):
    status: str = "Unread"
    type: str = Field(default="Info", max_length=50)
    message: str = Field(default="", max_length=2000)
    href: str = Field(default="/app", max_length=500, pattern=r"^/app(?:/[^\\]*)?$")


class Review(StrictModel):
    decision: Literal["Approved", "Rejected", "Changes requested"]
    expected_version: int = Field(ge=1)
    note: Annotated[str, Field(max_length=2000)] = ""


class OnboardingValues(StrictModel):
    workspace_name: str = Field(default="", max_length=160)
    website: str = Field(default="", max_length=2048)
    vertical: str = Field(default="software", max_length=100)
    timezone: str = Field(default="Asia/Karachi", max_length=100)
    currency: str = Field(default="USD", max_length=3)
    target_regions: str = Field(default="", max_length=2000)
    target_industry: str = Field(default="", max_length=2000)
    company_size: str = Field(default="11-50", max_length=100)
    contact_roles: str = Field(default="", max_length=2000)
    exclusions: str = Field(default="", max_length=2000)
    offering: str = Field(default="", max_length=2000)
    differentiators: str = Field(default="", max_length=2000)
    tone: str = Field(default="Professional and approachable", max_length=1000)


class Onboarding(StrictModel):
    version: Literal[1] = 1
    step: int = Field(default=0, ge=0, le=4)
    completed: bool = False
    values: OnboardingValues = Field(default_factory=OnboardingValues)


class WorkspaceSettings(StrictModel):
    workspace_name: str = Field(default="My workspace", min_length=2, max_length=160)
    timezone: str = Field(default="Asia/Karachi", max_length=100)
    vertical: str = Field(default="software", max_length=100)
    currency: Literal["USD", "EUR", "GBP", "PKR", "AED"] = "USD"
    onboarding: Onboarding = Field(default_factory=Onboarding)
    sender_name: str = Field(default="", max_length=160)
    sender_email: EmailStr | None = None
    postal_address: str = Field(default="", max_length=1000)
    daily_send_limit: int = Field(default=50, ge=1, le=500)
    require_approval: bool = True
    outreach_paused: bool = True
    notifications: bool = True
    plan: Literal["Starter", "Growth", "Scale"] = "Growth"
    ai_provider: str = Field(default="Not configured", max_length=100)
    ai_model: str = Field(default="", max_length=100)
    fallback_provider: str = Field(default="None", max_length=100)
    monthly_ai_budget: float = Field(default=100, ge=0, le=100000)

    @field_validator("timezone")
    @classmethod
    def valid_timezone(cls, value):
        from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
        try:
            ZoneInfo(value)
        except ZoneInfoNotFoundError:
            raise ValueError("Use a valid IANA time zone")
        return value


SCHEMAS = {
    "leads": Lead, "campaigns": Campaign, "catalog": Catalog,
    "approvals": Approval, "proposals": Proposal, "opportunities": Opportunity,
    "tasks": Task, "knowledge": Knowledge, "integrations": Integration,
    "agents": Agent, "suppressions": Suppression,
    "deals": Deal, "workflows": Workflow, "runs": Run, "inbox": Inbox, "notifications": Notification,
}

STATUSES = {
    "leads": {"New", "Qualified", "Contacted", "Engaged", "Won", "Lost", "Suppressed"},
    "campaigns": {"Draft", "Active", "Paused", "Completed", "Archived"},
    "catalog": {"Draft", "Active", "Archived"},
    "approvals": {"Pending", "Approved", "Rejected", "Changes requested", "Blocked"},
    "proposals": {"Draft", "In review", "Approved", "Sent", "Viewed", "Accepted", "Declined", "Expired"},
    "opportunities": {"New", "Qualified", "Contacted", "Proposal", "Negotiation", "Won", "Lost"},
    "tasks": {"To do", "In progress", "Completed", "Cancelled"},
    "knowledge": {"Ready", "In review", "Archived", "Processing", "Failed"},
    "integrations": {"Not connected", "Connected", "Needs attention"},
    "agents": {"Paused", "Active", "Needs attention"},
    "suppressions": {"Suppressed"},
    "deals": {"New", "Qualified", "Contacted", "Proposal", "Negotiation", "Won", "Lost"},
    "workflows": {"Draft", "Active", "Paused", "Archived"},
    "runs": {"Completed", "Failed", "Running", "Pending", "Cancelled"},
    "inbox": {"Unread", "Read", "Archived", "Needs reply"},
    "notifications": {"Unread", "Read", "Archived"},
}
