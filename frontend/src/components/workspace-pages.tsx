"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, useRecords, type RecordItem } from "@/lib/api";
import {
  Badge,
  Button,
  EmptyState,
  ErrorNotice,
  Icon,
  Modal,
  PageHeader,
  StatCard,
  StatusBadge,
} from "./ui";
const money = (v: unknown) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(Number(v) || 0);
const agentIcons: Record<string, string> = {
  Discovery: "search-discover",
  Research: "layers",
  Qualification: "target-qualification",
  Outreach: "send-outreach",
  "Follow-up": "calendar",
  "Opportunity monitor": "opportunities-binoculars",
  Proposals: "proposal-document",
  "CRM manager": "database-crm",
  Analytics: "analytics-bars",
};
const statusOptions: Record<string, string[]> = {
  leads: ["New", "Qualified", "Contacted", "Engaged", "Won", "Lost"],
  opportunities: [
    "New",
    "Qualified",
    "Contacted",
    "Proposal",
    "Negotiation",
    "Won",
    "Lost",
  ],
  deals: ["Qualified", "Contacted", "Proposal", "Negotiation", "Won", "Lost"],
  campaigns: ["Draft", "Paused", "Archived"],
  catalog: ["Draft", "Active", "Archived"],
  agents: ["Paused", "Active"],
  workflows: ["Draft", "Active", "Paused", "Archived"],
};
export default function WorkspacePages({
  section,
  segments,
  user,
}: {
  section: string;
  segments: string[];
  user: any;
}) {
  if (user.demo && user.email?.startsWith("ssi-") && ["discovery", "mission-control"].includes(section))
    return <Workflows />;
  if (user.demo && user.email?.startsWith("ssi-") && section === "catalog" && !segments[1])
    return <SsiServices />;
  if (!section) return <Overview user={user} />;
  if (section === "agents")
    return segments[1] ? (
      <RecordDetail resource="agents" id={segments[1]} />
    ) : (
      <Agents ssi={user.demo && user.email?.startsWith("ssi-")} />
    );
  if (section === "catalog" && segments[1] === "price-books")
    return (
      <>
        <PageHeader
          title="Price books"
          description="Your offering prices, ready for review."
        />
        <EmptyState
          title="Separate price books are not configured"
          description="Manage the current prices on each offering in your catalog."
        >
          <Link className="btn btn-primary" href="/app/catalog">
            Open catalog
          </Link>
        </EmptyState>
      </>
    );
  if (section === "catalog")
    return segments[1] ? (
      <RecordDetail resource="catalog" id={segments[1]} />
    ) : (
      <Catalog />
    );
  if (section === "pipeline") return <Pipeline />;
  if (section === "campaigns")
    return segments[1] && segments[1] !== "new" ? (
      <CampaignDetail id={segments[1]} mode={segments[2]} />
    ) : (
      <Campaigns createInitially={segments[1] === "new"} />
    );
  if (section === "leads" && segments[1] === "import") return <ImportLeads />;
  if (section === "leads" || section === "opportunities" || section === "deals")
    return segments[1] ? (
      <RecordDetail resource={section} id={segments[1]} />
    ) : (
      <RecordLibrary resource={section} />
    );
  if (section === "discovery") return <Discovery />;
  if (section === "workflows") return <Workflows id={segments[1]} />;
  if (section === "runs")
    return segments[1] ? (
      <RecordDetail resource="runs" id={segments[1]} />
    ) : (
      <RecordLibrary resource="runs" />
    );
  if (section === "inbox") return <Inbox />;
  if (section === "notifications") return <Notifications />;
  return <Help />;
}
function useDashboard() {
  const [data, setData] = useState<any>(null),
    [error, setError] = useState("");
  const reload = () =>
    api("/dashboard")
      .then(setData)
      .catch((e) => setError(e.message));
  useEffect(() => {
    void reload();
  }, []);
  return { data, error, reload };
}
function Overview({ user }: { user: any }) {
  const { data, error, reload } = useDashboard();
  const s = data?.stats || {};
  const { items: agents } = useRecords("agents");
  const trend = (data?.lead_trend || []) as { date: string; count: number }[];
  const max = Math.max(...trend.map((p) => p.count), 1);
  const points = trend
    .map(
      (p, i) =>
        `${(i / Math.max(trend.length - 1, 1)) * 600},${140 - (p.count / max) * 115}`,
    )
    .join(" ");
  return (
    <>
      <PageHeader
        title="Your pipeline, in motion"
        description={`Welcome back, ${user.name?.split(" ")[0] || "there"}. Let’s turn possibilities into relationships.`}
      >
        <Link className="btn btn-secondary" href="/app/analytics">
          <Icon name="calendar" />
          Last 30 days
        </Link>
        <Link className="btn btn-primary" href="/app/discovery">
          <Icon name="search-discover" />
          Find new leads
        </Link>
      </PageHeader>
      <ErrorNotice error={error} onRetry={reload} />
      {!data && !error ? (
        <div className="loading-grid">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton" />
          ))}
        </div>
      ) : (
        <>
          <div className="stat-grid">
            <StatCard
              label="Qualified leads"
              value={s.qualified_leads ?? 0}
              detail="Qualified records in your workspace"
            />
            <StatCard
              label="Replies"
              value={data?.counts?.inbox ?? 0}
              detail="Conversations in your shared inbox"
            />
            <StatCard
              label="Meetings"
              value={s.meetings ?? 0}
              detail="Scheduled in your workspace"
            />
            <StatCard
              label="Open pipeline"
              value={money(s.pipeline_value)}
              detail="Total value of open deals"
            />
          </div>
          <div className="dashboard-grid">
            <section className="panel">
              <div className="panel-heading">
                <h2>Your momentum</h2>
                <Badge>Lead activity</Badge>
              </div>
              <div className="line-chart">
                <div className="chart-y">
                  {[
                    max,
                    Math.round(max * 0.75),
                    Math.round(max * 0.5),
                    Math.round(max * 0.25),
                    0,
                  ].map((n, i) => (
                    <span key={i}>{n}</span>
                  ))}
                </div>
                <svg
                  viewBox="0 0 600 155"
                  preserveAspectRatio="none"
                  aria-label="Number of leads created each day"
                  role="img"
                >
                  <defs>
                    <linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#5be3a1" stopOpacity=".25" />
                      <stop offset="100%" stopColor="#5be3a1" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {[25, 55, 85, 115, 145].map((y) => (
                    <line
                      key={y}
                      x1="0"
                      x2="600"
                      y1={y}
                      y2={y}
                      stroke="#293c2f"
                      strokeDasharray="4 5"
                    />
                  ))}
                  {trend.length > 0 && (
                    <>
                      <polygon
                        points={`0,150 ${points} 600,150`}
                        fill="url(#chart-fill)"
                      />
                      <polyline
                        points={points}
                        fill="none"
                        stroke="#5be3a1"
                        strokeWidth="2.5"
                        vectorEffect="non-scaling-stroke"
                      />
                    </>
                  )}
                </svg>
                <div className="chart-x">
                  {trend
                    .filter((_, i) => i % 7 === 0)
                    .map((p) => (
                      <span key={p.date}>
                        {new Date(p.date).toLocaleDateString("en", {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                    ))}
                </div>
              </div>
              <div className="chart-legend">
                <span>
                  <i />
                  New leads · Daily total
                </span>
                <span>Last 30 days</span>
              </div>
            </section>
            <section className="panel attention-card">
              <h3>Needs your attention</h3>
              <Link href="/app/approvals" className="attention-item">
                <span>
                  <Icon name="proposal-document" />
                </span>
                <div>
                  <strong>
                    {s.pending_approvals || 0} drafts ready to review
                  </strong>
                  <p>Outreach, proposals and more</p>
                </div>
                <Icon name="chevron-right" size={16} />
              </Link>
              <Link href="/app/integrations" className="attention-item">
                <span>
                  <Icon name="integrations-plug" />
                </span>
                <div>
                  <strong>Check your connections</strong>
                  <p>Manage sender accounts and data sources</p>
                </div>
                <Icon name="chevron-right" size={16} />
              </Link>
              <Link href="/app/tasks" className="attention-item">
                <span>
                  <Icon name="clock" />
                </span>
                <div>
                  <strong>Keep the conversation moving</strong>
                  <p>Review your upcoming follow-ups</p>
                </div>
                <Icon name="chevron-right" size={16} />
              </Link>
            </section>
          </div>
          <div className="panel" style={{ marginTop: 22 }}>
            <div className="panel-heading">
              <h2>Your AI team</h2>
              <Link className="text-green text-small" href="/app/agents">
                View all agents <Icon name="arrow-right" size={14} />
              </Link>
            </div>
            <div className="panel-content" style={{ paddingTop: 0 }}>
              <div className="agent-strip">
                {agents.slice(0, 3).map((a) => (
                  <Link
                    href={`/app/agents/${a.id}/settings`}
                    className="mini-agent"
                    key={a.id}
                  >
                    <span className="agent-icon">
                      <Icon
                        name={agentIcons[a.name] || "ai-sparkles"}
                        size={25}
                      />
                    </span>
                    <div>
                      <strong>{a.name}</strong>
                      <small>{a.status}</small>
                    </div>
                    <Icon name="chevron-right" size={15} />
                  </Link>
                ))}
                {!agents.length && (
                  <p className="muted">
                    Add your first specialist in AI Agents.
                  </p>
                )}
              </div>
            </div>
          </div>
          <section className="panel" style={{ marginTop: 22 }}>
            <div className="panel-heading">
              <h2>Recent workspace activity</h2>
              <Link
                className="text-green text-small"
                href="/app/settings/audit"
              >
                View audit log <Icon name="arrow-right" size={14} />
              </Link>
            </div>
            {data?.activity?.length ? (
              data.activity.slice(0, 4).map((a: any, i: number) => (
                <div className="notification-row" key={a.id || i}>
                  <span className="agent-icon">
                    <Icon name="approval-check-circle" />
                  </span>
                  <div>
                    <h3>
                      {String(a.action)
                        .replaceAll(".", " · ")
                        .replaceAll("_", " ")}
                    </h3>
                    <p>
                      {a.created_at
                        ? new Date(a.created_at).toLocaleString()
                        : ""}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <EmptyState
                title="A fresh start"
                description="Your workspace activity will appear here as you add leads and work with your team."
              />
            )}
          </section>
        </>
      )}
    </>
  );
}
type Field = {
  key: string;
  label: string;
  type?: string;
  options?: string[];
  required?: boolean;
};
const fieldConfigs: Record<string, Field[]> = {
  leads: [
    { key: "name", label: "Full name", required: true },
    { key: "company", label: "Company" },
    { key: "email", label: "Email address", type: "email" },
    { key: "title", label: "Job title" },
    { key: "industry", label: "Industry" },
    { key: "country", label: "Country" },
    { key: "source", label: "Source" },
    { key: "notes", label: "Notes", type: "textarea" },
    {
      key: "consent",
      label: "Permission to contact is recorded",
      type: "checkbox",
    },
  ],
  opportunities: [
    { key: "name", label: "Opportunity name", required: true },
    { key: "company", label: "Company" },
    { key: "value", label: "Estimated value (USD)", type: "number" },
    { key: "description", label: "Description", type: "textarea" },
    { key: "source_url", label: "Source URL", type: "url" },
  ],
  deals: [
    { key: "name", label: "Deal name", required: true },
    { key: "company", label: "Company" },
    { key: "value", label: "Deal value (USD)", type: "number" },
    { key: "next_step", label: "Next step" },
    { key: "description", label: "Description", type: "textarea" },
  ],
  campaigns: [
    { key: "name", label: "Campaign name", required: true },
    { key: "description", label: "Description", type: "textarea" },
    { key: "audience", label: "Audience description" },
    { key: "channel", label: "Channel", options: ["Email", "Manual"] },
    { key: "daily_limit", label: "Daily send limit", type: "number" },
  ],
  catalog: [
    { key: "name", label: "Offering name", required: true },
    {
      key: "category",
      label: "Category",
      options: ["Software & Services", "Physical Products", "Trading"],
    },
    { key: "sku", label: "SKU / reference" },
    { key: "price", label: "Price (USD)", type: "number" },
    { key: "unit", label: "Pricing unit" },
    { key: "description", label: "Description", type: "textarea" },
  ],
  agents: [
    { key: "name", label: "Agent name", required: true },
    { key: "role", label: "Role" },
    { key: "description", label: "Description", type: "textarea" },
    { key: "instructions", label: "Instructions", type: "textarea" },
    { key: "provider", label: "Provider" },
    { key: "model", label: "Model" },
    {
      key: "requires_approval",
      label: "Require human approval",
      type: "checkbox",
    },
  ],
  workflows: [
    { key: "name", label: "Workflow name", required: true },
    { key: "description", label: "Description", type: "textarea" },
    { key: "trigger", label: "Trigger", options: ["Manual"] },
  ],
};
function RecordEditor({
  resource,
  item,
  onClose,
  onSaved,
}: {
  resource: string;
  item?: RecordItem;
  onClose: () => void;
  onSaved: () => void;
}) {
  const fields = fieldConfigs[resource] || [
    { key: "name", label: "Name", required: true },
    { key: "description", label: "Description", type: "textarea" },
  ];
  const [values, setValues] = useState<Record<string, any>>(() =>
      Object.fromEntries(
        fields.map((f) => [
          f.key,
          item?.[f.key] ??
            (f.type === "checkbox"
              ? f.key === "requires_approval"
              : f.type === "number"
                ? resource === "campaigns"
                  ? 50
                  : 0
                : f.options?.[0] || ""),
        ]),
      ),
    ),
    [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    const payload = { ...values };
    for (const key of ["email", "source_url"])
      if (payload[key] === "") payload[key] = null;
    try {
      await api(`/${resource}${item ? "/" + item.id : ""}`, {
        method: item ? "PATCH" : "POST",
        headers: item ? { "If-Match": String(item.version) } : undefined,
        body: JSON.stringify(payload),
      });
      onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      title={`${item ? "Edit" : "Add"} ${resource === "catalog" ? "offering" : resource === "opportunities" ? "opportunity" : resource.slice(0, -1)}`}
      onClose={onClose}
    >
      <form onSubmit={submit} className="form-stack">
        {fields.map((f) => (
          <label key={f.key}>
            {f.type === "checkbox" ? (
              <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <input
                  type="checkbox"
                  checked={Boolean(values[f.key])}
                  onChange={(e) =>
                    setValues({ ...values, [f.key]: e.target.checked })
                  }
                />
                {f.label}
              </span>
            ) : (
              <>
                {f.label}
                {f.type === "textarea" ? (
                  <textarea
                    value={values[f.key]}
                    onChange={(e) =>
                      setValues({ ...values, [f.key]: e.target.value })
                    }
                  />
                ) : f.options ? (
                  <select
                    value={values[f.key]}
                    onChange={(e) =>
                      setValues({ ...values, [f.key]: e.target.value })
                    }
                  >
                    {f.options.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={f.type || "text"}
                    required={f.required}
                    min={0}
                    maxLength={f.type === "number" ? undefined : 250}
                    value={values[f.key]}
                    onChange={(e) =>
                      setValues({
                        ...values,
                        [f.key]:
                          f.type === "number"
                            ? Number(e.target.value)
                            : e.target.value,
                      })
                    }
                  />
                )}
              </>
            )}
          </label>
        ))}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={saving}>
            {saving
              ? "Saving…"
              : item
                ? "Save changes"
                : "Create " +
                  (resource === "catalog"
                    ? "offering"
                    : resource === "opportunities"
                      ? "opportunity"
                      : resource.slice(0, -1))}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
function Agents({ ssi }: { ssi: boolean }) {
  const records = useRecords("agents");
  const { items, loading, error, reload } = records;
  const [edit, setEdit] = useState<RecordItem | true | null>(null),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const retry = useRef("");
  const discover = async () => {
    setBusy(true);
    setNotice("Checking U.S. employer postings…");
    try {
      const workflows = await api("/workflows");
      const workflow = workflows.items.find((w: RecordItem) => w.research_stages);
      if (!workflow) throw new Error("Reopen the SSI demo to load the prospecting workflow.");
      retry.current ||= crypto.randomUUID();
      const result = await api("/workflows/" + workflow.id + "/run", {
        method: "POST", headers: { "Idempotency-Key": retry.current }, body: JSON.stringify({}),
      });
      retry.current = "";
      setNotice(result.output);
      await reload();
    } catch (cause) {
      setNotice((cause as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const pause = async () => {
    setBusy(true);
    try {
      const res = await Promise.allSettled(
        items
          .filter((a) => a.status === "Active")
          .map((a) =>
            api("/agents/" + a.id, {
              method: "PATCH",
              body: JSON.stringify({ status: "Paused" }),
              headers: { "If-Match": String(a.version) },
            }),
          ),
      );
      setNotice(
        res.some((r) => r.status === "rejected")
          ? "Some agents could not be paused. Reload to review their status."
          : "All active agents on this page are paused.",
      );
      await reload();
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageHeader
        title={ssi ? "SSI lead generation team" : "Your AI team"}
        description={ssi ? "Find U.S. hiring signals, match them to SSI services, and prepare outreach for review." : "Specialists working together across the client journey."}
      >
        {ssi && <Button onClick={discover} disabled={busy || loading}>Find U.S. leads</Button>}
        <Link className="btn btn-secondary" href="/app/runs">
          <Icon name="clock" />
          View run history
        </Link>
        <Button onClick={() => setEdit(true)}>
          <Icon name="plus" />
          Add agent
        </Button>
      </PageHeader>
      <ErrorNotice error={error} onRetry={reload} />
      {notice && (
        <div className="notice" role="status">
          {notice} {ssi && <Link href="/app/leads">Review leads →</Link>}
        </div>
      )}
      <div className="orchestrator">
        <strong>
          <span className="brand-mark" />
          {ssi ? "SSI prospecting workflow" : "ClientOS Orchestrator"}
        </strong>
        <Badge
          tone={items.some((a) => a.status === "Active") ? "green" : "muted"}
        >
          {items.some((a) => a.status === "Active") ? "Active" : "Standby"}
        </Badge>
        <small>
          {items.filter((a) => a.status === "Active").length} active specialists
          · Human review enabled
        </small>
        <Button
          variant="secondary"
          onClick={pause}
          disabled={busy || !items.some((a) => a.status === "Active")}
        >
          <Icon name="pause" size={16} />
          {busy
            ? "Working…"
            : records.total > records.pageSize
              ? "Pause page"
              : "Pause all"}
        </Button>
      </div>
      {loading ? (
        <div className="loading-grid">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div className="skeleton" key={i} />
          ))}
        </div>
      ) : (
        <div className="agent-grid">
          {items.map((a) => (
            <article className="agent-card" key={a.id}>
              <button
                className="icon-button more"
                aria-label={`Edit ${a.name}`}
                onClick={() => setEdit(a)}
              >
                <Icon name="more-menu" size={18} />
              </button>
              <div className="agent-card-top">
                <span className="agent-icon">
                  <Icon name={agentIcons[a.name] || "ai-sparkles"} size={32} />
                </span>
                <div>
                  <h3>{a.name}</h3>
                  <p>{a.description}</p>
                </div>
              </div>
              <div className="agent-card-footer">
                <StatusBadge status={a.status} />
                <small>{a.runs || 0} recorded runs</small>
                <Link href={`/app/agents/${a.id}/settings`}>
                  Configure <Icon name="arrow-right" size={14} />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
      <RecordPagination records={records} />
      {!loading && !items.length && (
        <EmptyState
          title="Build your AI team"
          description="Add your first specialist, set its instructions, and connect a provider."
        />
      )}
      <div className="template-banner">
        <span className="agent-icon">
          <Icon name="layers" size={32} />
        </span>
        <div>
          <h3>New workflow? Start from a template</h3>
          <p>
            Bring your specialists together in a repeatable client-acquisition
            workflow.
          </p>
        </div>
        <Link className="btn btn-primary" href="/app/workflows">
          Browse templates <Icon name="arrow-right" />
        </Link>
      </div>
      {edit && (
        <RecordEditor
          resource="agents"
          item={edit === true ? undefined : edit}
          onClose={() => setEdit(null)}
          onSaved={reload}
        />
      )}
    </>
  );
}
function RecordLibrary({ resource }: { resource: string }) {
  const [q, setQ] = useState(() =>
    typeof window === "undefined"
      ? ""
      : new URLSearchParams(window.location.search).get("q") || "",
  );
  const [status, setStatus] = useState("All");
  const [edit, setEdit] = useState(false);
  const {
    items: rows,
    total,
    page,
    setPage,
    error,
    loading,
    reload: load,
  } = useRecords(resource, { search: q, status, pageSize: 15 });
  const isOpp = resource === "opportunities",
    isRuns = resource === "runs";
  return (
    <>
      <PageHeader
        title={
          isOpp
            ? "Opportunities worth pursuing"
            : isRuns
              ? "Run history"
              : "Your lead library"
        }
        description={
          isOpp
            ? "Projects, partnerships, and buying signals — all in one place."
            : isRuns
              ? "A clear record of what ran, what happened, and what comes next."
              : "Good relationships start with the right people."
        }
      >
        {!isRuns && (
          <>
            <Link className="btn btn-secondary" href="/app/leads/import">
              <Icon name="upload" />
              Import leads
            </Link>
            <Button onClick={() => setEdit(true)}>
              <Icon name="plus" />
              {isOpp ? "Add opportunity" : "Add lead"}
            </Button>
          </>
        )}
      </PageHeader>
      <div className="toolbar">
        <div className="toolbar-group">
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            {[
              "All",
              ...(statusOptions[resource] || [
                "Completed",
                "Failed",
                "Running",
              ]),
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <a
            className="btn btn-secondary"
            href={`/api/v1/${resource}/export`}
            download
          >
            <Icon name="download" size={16} />
            Export
          </a>
        </div>
        <div className="search-field">
          <Icon name="search-discover" size={18} />
          <input
            placeholder={`Search ${resource}…`}
            aria-label={`Search ${resource}`}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>
      <ErrorNotice error={error} onRetry={load} />
      <div className="data-table-wrap" aria-busy={loading}>
        <table className="data-table">
          <thead>
            <tr>
              <th>
                {isOpp ? "Opportunity" : isRuns ? "Run" : "Name / Company"}
              </th>
              <th>{isRuns ? "Processed" : isOpp ? "Value" : "Contact"}</th>
              <th>Status</th>
              <th>{isRuns ? "Duration" : isOpp ? "Owner" : "Service fit / score"}</th>
              <th>{isRuns ? "Created" : "Source"}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link
                    className="cell-primary"
                    href={`/app/${resource}/${r.id}`}
                  >
                    {r.name}
                  </Link>
                  <span className="cell-secondary">
                    {r.company || r.description?.slice(0, 55)}
                  </span>
                </td>
                <td>
                  {isRuns
                    ? r.processed
                    : isOpp
                      ? money(r.value)
                      : r.email || "Not provided"}
                </td>
                <td>
                  <StatusBadge status={r.status} />
                </td>
                <td>
                  {isRuns ? (
                    `${r.duration_ms || 0} ms`
                  ) : isOpp ? (
                    r.owner || "Unassigned"
                  ) : (
                    <Badge>{r.employer_evidence?.service || (r.score ? `${r.score} / 100` : "Unscored")}</Badge>
                  )}
                </td>
                <td>
                  {isRuns
                    ? new Date(r.created_at).toLocaleDateString()
                    : /^https:\/\//.test(r.source || "") ? <a href={r.source} target="_blank" rel="noreferrer">Source ↗</a> : r.source || "Manual"}
                </td>
                <td>
                  <Link
                    aria-label={`Open ${r.name}`}
                    href={`/app/${resource}/${r.id}`}
                  >
                    <Icon name="chevron-right" size={16} />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && !rows.length && (
          <EmptyState
            title={q ? "No matching records" : "Your next chapter starts here"}
            description={
              q
                ? "Try a different name or status filter."
                : "Add a record to get your workspace moving."
            }
          />
        )}
      </div>
      <div className="toolbar" style={{ marginTop: 16 }}>
        <small className="muted">
          {total
            ? `${(page - 1) * 15 + 1}–${Math.min(page * 15, total)} of ${total}`
            : "0 records"}
          {loading ? " · Loading…" : ""}
        </small>
        <div style={{ display: "flex", gap: 8 }}>
          <Button
            variant="secondary"
            disabled={page === 1 || loading}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <Button
            variant="secondary"
            disabled={page * 15 >= total || loading}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      </div>
      {edit && (
        <RecordEditor
          resource={resource}
          onClose={() => setEdit(false)}
          onSaved={load}
        />
      )}
    </>
  );
}
function RecordDetail({ resource, id }: { resource: string; id: string }) {
  const [item, setItem] = useState<RecordItem | null>(null),
    [error, setError] = useState(""),
    [edit, setEdit] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [drafting, setDrafting] = useState(false),
    [draftInstructions, setDraftInstructions] = useState(""),
    [generated, setGenerated] = useState<RecordItem | null>(null);
  const load = () =>
    api(`/${resource}/${id}`)
      .then(setItem)
      .catch((e) => setError(e.message));
  useEffect(() => {
    void load();
  }, [resource, id]);
  const change = async (status: string) => {
    setBusy(true);
    try {
      const r = await api(`/${resource}/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          ...(resource === "deals" ? { stage: status } : {}),
        }),
        headers: { "If-Match": String(item?.version) },
      });
      setItem(r);
      setNotice("Status saved.");
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Link
        href={`/app/${resource === "deals" ? "pipeline" : resource}`}
        className="text-green"
        style={{ display: "inline-flex", gap: 8, marginBottom: 22 }}
      >
        <Icon name="arrow-left" size={16} />
        Back to {resource}
      </Link>
      <ErrorNotice error={error} onRetry={load} />
      {drafting && (
        <Modal
          title="Prepare an outreach draft"
          onClose={() => setDrafting(false)}
        >
          <p>
            Use the lead’s context and your approved knowledge to prepare a
            message for human review.
          </p>
          <label>
            What should the draft focus on?
            <textarea
              value={draftInstructions}
              onChange={(e) => setDraftInstructions(e.target.value)}
              placeholder="Introduce our automation service and suggest a discovery call."
            />
          </label>
          {generated ? (
            <div className="notice">
              <Icon name="check" />
              <Link href={"/app/approvals/" + generated.id}>
                Draft saved. Open review →
              </Link>
            </div>
          ) : (
            <div className="form-actions">
              <Button variant="secondary" onClick={() => setDrafting(false)}>
                Cancel
              </Button>
              <Button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    const result = await api("/drafts/generate", {
                      method: "POST",
                      body: JSON.stringify({
                        lead_id: id,
                        kind: "Outreach",
                        instructions: draftInstructions,
                      }),
                    });
                    setGenerated(result);
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? "Preparing draft…" : "Generate draft"}
              </Button>
            </div>
          )}
          <ErrorNotice error={error} />
          <p className="text-small">
            A configured AI provider is required. Generated drafts are not sent
            automatically.
          </p>
        </Modal>
      )}
      {item ? (
        <>
          <PageHeader
            title={item.name}
            description={
              item.company || item.role || item.category || "Workspace record"
            }
          >
            {resource === "leads" && (
              <Button variant="secondary" onClick={() => setDrafting(true)}>
                <Icon name="ai-sparkles" />
                Draft outreach
              </Button>
            )}
            {fieldConfigs[resource] && (
              <Button onClick={() => setEdit(true)}>
                <Icon name="edit-pencil" size={17} />
                Edit details
              </Button>
            )}
          </PageHeader>
          {notice && (
            <div className="notice" role="status">
              {notice}
            </div>
          )}
          <div className="detail-grid">
            <section className="panel">
              <div className="panel-heading">
                <h2>
                  {resource === "agents" ? "Agent configuration" : "Overview"}
                </h2>
                <StatusBadge status={item.status} />
              </div>
              <div className="panel-content">
                <p>
                  {item.description ||
                    "Add a description to give your team useful context."}
                </p>
                {resource === "catalog" && item.image && (
                  <img
                    style={{
                      maxHeight: 240,
                      display: "block",
                      margin: "20px auto",
                    }}
                    src={item.image}
                    alt={item.name}
                  />
                )}
                <dl className="detail-fields">
                  {Object.entries(item)
                    .filter(
                      ([k, v]) =>
                        ![
                          "id",
                          "name",
                          "status",
                          "description",
                          "image",
                          "version",
                          "created_at",
                          "updated_at",
                          "sequence",
                          "instructions",
                          "notes",
                          "content",
                          "output",
                          "error",
                          "steps",
                        ].includes(k) &&
                        v !== "" &&
                        v !== null &&
                        typeof v !== "object",
                    )
                    .map(([k, v]) => (
                      <div key={k}>
                        <dt>{k.replaceAll("_", " ")}</dt>
                        <dd>
                          {typeof v === "boolean"
                            ? v
                              ? "Yes"
                              : "No"
                            : k === "value" || k === "price"
                              ? money(v)
                              : String(v)}
                        </dd>
                      </div>
                    ))}
                </dl>
                {item.employer_evidence && <section>
                  <h3>Last verified employer posting</h3>
                  <p>{item.employer_evidence.title} · {item.employer_evidence.location}</p>
                  <p>Checked {item.employer_evidence.checked}. Potential SSI fit: <a href={item.employer_evidence.service_url}
                    target="_blank" rel="noreferrer">{item.employer_evidence.service}</a>.</p>
                </section>}
                {resource === "leads" && /^https:\/\//.test(item.source || "") && (
                  <a className="btn btn-secondary" href={item.source} target="_blank" rel="noreferrer">Open employer source ↗</a>
                )}
                {item.notes && (
                  <>
                    <h3 style={{ marginTop: 28 }}>Notes</h3>
                    <p style={{ whiteSpace: "pre-wrap" }}>{item.notes}</p>
                  </>
                )}
                {item.instructions && (
                  <>
                    <h3 style={{ marginTop: 28 }}>Instructions</h3>
                    <p style={{ whiteSpace: "pre-wrap" }}>
                      {item.instructions}
                    </p>
                  </>
                )}
                {item.output && (
                  <pre style={{ whiteSpace: "pre-wrap", fontSize: 12 }}>
                    {item.output}
                  </pre>
                )}
              </div>
            </section>
            <div>
              <section className="panel">
                <div className="panel-heading">
                  <h3>Record controls</h3>
                </div>
                <div className="panel-content">
                  {statusOptions[resource] && (
                    <label>
                      Status
                      <select
                        value={item.status}
                        disabled={busy}
                        onChange={(e) => change(e.target.value)}
                      >
                        {Array.from(
                          new Set([item.status, ...statusOptions[resource]]),
                        ).map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <p className="text-small" style={{ margin: "20px 0 0" }}>
                    Last updated {new Date(item.updated_at).toLocaleString()}
                    <br />
                    Revision {item.version}
                  </p>
                </div>
              </section>
              {resource === "agents" && (
                <div className="notice" style={{ marginTop: 20 }}>
                  <Icon name="shield-security" />
                  <p>
                    Provider configuration and human approval are required for
                    external actions.
                  </p>
                </div>
              )}
            </div>
          </div>
          {edit && (
            <RecordEditor
              resource={resource}
              item={item}
              onSaved={load}
              onClose={() => setEdit(false)}
            />
          )}
        </>
      ) : (
        !error && <div className="skeleton" />
      )}
    </>
  );
}
function Pipeline() {
  const records = useRecords("deals", { pageSize: 40 });
  const { items, error, loading, reload } = records;
  const { data, reload: reloadMetrics } = useDashboard();
  const [edit, setEdit] = useState(false),
    [failure, setFailure] = useState("");
  const stages = [
    "New",
    "Qualified",
    "Contacted",
    "Proposal",
    "Negotiation",
    "Won",
    "Lost",
  ];
  const move = async (r: RecordItem, status: string) => {
    try {
      await api("/deals/" + r.id, {
        method: "PATCH",
        headers: { "If-Match": String(r.version) },
        body: JSON.stringify({ status, stage: status }),
      });
      setFailure("");
      await reload();
      await reloadMetrics();
    } catch (e) {
      setFailure((e as Error).message);
    }
  };
  return (
    <>
      <PageHeader
        title="Your pipeline, in motion"
        description="Move opportunities forward, one conversation at a time."
      >
        <Button onClick={() => setEdit(true)}>
          <Icon name="plus" />
          Add deal
        </Button>
      </PageHeader>
      <div className="stat-grid">
        <StatCard
          label="Open pipeline"
          value={money(data?.stats?.pipeline_deal_value || 0)}
        />
        <StatCard label="Open deals" value={data?.stats?.open_deals || 0} />
        <StatCard
          label="In negotiation"
          value={data?.statuses?.deals?.Negotiation || 0}
        />
        <StatCard
          label="Won revenue"
          value={money(data?.stats?.won_deal_value || 0)}
        />
      </div>
      <ErrorNotice error={error || failure} />
      <div className="pipeline-board" aria-busy={loading}>
        {stages.map((stage) => (
          <section className="pipeline-column" key={stage}>
            <header>
              {stage}
              <span>
                {data?.pipeline?.find((p: any) => p.stage === stage)?.count ||
                  0}
              </span>
            </header>
            <p>
              {money(
                data?.pipeline?.find((p: any) => p.stage === stage)?.value || 0,
              )}
            </p>
            {items
              .filter((d) => d.status === stage)
              .map((d) => (
                <article className="deal-card" key={d.id}>
                  <Link href={`/app/deals/${d.id}`}>
                    <h4>{d.name}</h4>
                  </Link>
                  <p>{d.company}</p>
                  <strong>{money(d.value)}</strong>
                  <p style={{ marginTop: 10 }}>{d.next_step}</p>
                  <div className="deal-card-footer">
                    <span className="avatar">BM</span>
                    <select
                      aria-label={`Move ${d.name} to stage`}
                      value={d.status}
                      onChange={(e) => move(d, e.target.value)}
                    >
                      {stages.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                </article>
              ))}
          </section>
        ))}
      </div>
      <RecordPagination records={records} />
      {edit && (
        <RecordEditor
          resource="deals"
          onClose={() => setEdit(false)}
          onSaved={() => {
            void reload();
            void reloadMetrics();
          }}
        />
      )}
    </>
  );
}
function Campaigns({ createInitially }: { createInitially: boolean }) {
  const [tab, setTab] = useState("All"),
    [q, setQ] = useState(""),
    [edit, setEdit] = useState(createInitially);
  const records = useRecords("campaigns", {
    search: q,
    status: tab === "All" ? "" : tab,
    pageSize: 20,
  });
  const { items, error, reload } = records;
  const { data } = useDashboard();
  const statuses = data?.statuses?.campaigns || {};
  const rows = items;
  return (
    <>
      <div className="two-columns">
        <div>
          <PageHeader
            title="Outreach campaigns"
            description="Turn a focused audience into relevant conversations."
          >
            <Button onClick={() => setEdit(true)}>
              <Icon name="plus" />
              Create campaign
            </Button>
          </PageHeader>
          <div className="stat-grid">
            <StatCard label="Active campaigns" value={statuses.Active || 0} />
            <StatCard label="Drafts" value={statuses.Draft || 0} />
            <StatCard label="Paused" value={statuses.Paused || 0} />
            <StatCard label="Campaigns" value={data?.counts?.campaigns || 0} />
          </div>
          <div className="tabs">
            {["All", "Active", "Draft", "Paused", "Completed"].map((t) => (
              <button
                key={t}
                className={"tab " + (tab === t ? "active" : "")}
                onClick={() => setTab(t)}
              >
                {t === "Draft" ? "Drafts" : t} (
                {t === "All" ? data?.counts?.campaigns || 0 : statuses[t] || 0})
              </button>
            ))}
          </div>
          <div className="toolbar">
            <span className="muted text-small">Your workspace campaigns</span>
            <div className="search-field">
              <Icon name="search-discover" size={18} />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search campaigns…"
                aria-label="Search campaigns"
              />
            </div>
          </div>
          <ErrorNotice error={error} />
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Campaign</th>
                  <th>Audience</th>
                  <th>Status</th>
                  <th>Replies</th>
                  <th>Meetings</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link
                        className="cell-primary"
                        href={`/app/campaigns/${c.id}`}
                      >
                        {c.name}
                      </Link>
                      <span className="cell-secondary">{c.audience}</span>
                    </td>
                    <td>{c.leads || 0} leads</td>
                    <td>
                      <StatusBadge status={c.status} />
                    </td>
                    <td>{c.replies || "—"}</td>
                    <td>{c.meetings || "—"}</td>
                    <td>
                      <Link
                        href={`/app/campaigns/${c.id}/sequence`}
                        aria-label={`Edit ${c.name}`}
                      >
                        <Icon name="edit-pencil" size={17} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && (
              <EmptyState
                title="Make your first connection"
                description="Create a campaign, define your audience, and draft your sequence."
              />
            )}
          </div>
          <RecordPagination records={records} />
        </div>
        <section className="panel attention-card">
          <h3>Needs your attention</h3>
          {[
            [
              "integrations",
              "integrations-plug",
              "Connect a sender account",
              "A connected account is needed for outreach.",
            ],
            [
              "approvals",
              "proposal-document",
              "Review new drafts",
              "Keep a human in the loop.",
            ],
            [
              "settings/outreach",
              "shield-security",
              "Check outreach controls",
              "Set limits and manage contact eligibility.",
            ],
          ].map(([path, icon, title, desc]) => (
            <Link key={path} href={"/app/" + path} className="attention-item">
              <span>
                <Icon name={icon} />
              </span>
              <div>
                <strong>{title}</strong>
                <p>{desc}</p>
              </div>
              <Icon name="chevron-right" size={16} />
            </Link>
          ))}
        </section>
      </div>
      {edit && (
        <RecordEditor
          resource="campaigns"
          onClose={() => setEdit(false)}
          onSaved={reload}
        />
      )}
    </>
  );
}
function CampaignDetail({ id, mode }: { id: string; mode?: string }) {
  const [item, setItem] = useState<RecordItem | null>(null),
    [steps, setSteps] = useState<any[]>([]),
    [selected, setSelected] = useState(0),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    api("/campaigns/" + id)
      .then((c) => {
        setItem(c);
        setSteps(c.sequence || []);
      })
      .catch((e) => setError(e.message));
  }, [id]);
  const save = async (status?: string) => {
    setBusy(true);
    try {
      const r = await api("/campaigns/" + id, {
        method: "PATCH",
        headers: { "If-Match": String(item?.version) },
        body: JSON.stringify(status ? { status } : { sequence: steps }),
      });
      setItem(r);
      setNotice(status ? "Campaign status updated." : "Sequence saved.");
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const step = steps[selected];
  const update = (key: string, value: any) =>
    setSteps(
      steps.map((s, i) => (i === selected ? { ...s, [key]: value } : s)),
    );
  return (
    <>
      <Link className="text-green" href="/app/campaigns">
        ← Back to campaigns
      </Link>
      <div style={{ height: 20 }} />
      <PageHeader
        title={item?.name || "Campaign"}
        description="A thoughtful sequence. A stronger first impression."
      >
        <Button
          variant="secondary"
          disabled={busy || !item}
          onClick={() => save(item?.status === "Active" ? "Paused" : "Active")}
        >
          <Icon name={item?.status === "Active" ? "pause" : "play"} />
          {item?.status === "Active"
            ? "Pause campaign"
            : "Review launch readiness"}
        </Button>
        <Button onClick={() => save()} disabled={busy || !item}>
          {busy ? "Saving…" : "Save sequence"}
        </Button>
      </PageHeader>
      <div className="tabs">
        {[
          ["Overview", ""],
          ["Sequence", "/sequence"],
          ["Review & launch", "/review"],
        ].map(([title, suffix]) => (
          <Link
            key={title}
            className={
              "tab " + ((mode || "") === suffix.slice(1) ? "active" : "")
            }
            href={"/app/campaigns/" + id + suffix}
          >
            {title}
          </Link>
        ))}
      </div>
      <ErrorNotice error={error} />
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      {mode === "review" ? (
        <section className="panel">
          <div className="panel-heading">
            <h2>Before you launch</h2>
            <Badge tone="amber">Review required</Badge>
          </div>
          <div className="panel-content">
            <p>
              Launching requires a verified sender, eligible recipients, and
              approved message versions.
            </p>
            {[
              ["Sender account", "/app/integrations"],
              ["Outreach controls & postal address", "/app/settings/outreach"],
              ["Review message drafts", "/app/approvals"],
            ].map(([t, h]) => (
              <Link key={h} className="attention-item" href={h}>
                <Icon name="shield-security" />
                <strong>{t}</strong>
                <Icon name="chevron-right" />
              </Link>
            ))}
          </div>
        </section>
      ) : (
        <div className="sequence-layout">
          <aside>
            {steps.map((s, i) => (
              <button
                key={i}
                className={
                  "sequence-step " + (i === selected ? "selected" : "")
                }
                onClick={() => setSelected(i)}
              >
                <Icon name={s.type === "Wait" ? "clock" : "email-envelope"} />
                <span>
                  Step {i + 1} · {s.type}
                  <small>
                    {s.type === "Wait"
                      ? `Wait ${s.delay_days} days`
                      : s.subject || "Untitled email"}
                  </small>
                </span>
              </button>
            ))}
            <Button
              variant="secondary"
              onClick={() => {
                setSteps([
                  ...steps,
                  { type: "Email", subject: "", body: "", delay_days: 0 },
                ]);
                setSelected(steps.length);
              }}
            >
              <Icon name="plus" />
              Add step
            </Button>
          </aside>
          <section className="panel">
            <div className="panel-heading">
              <h2>
                {step
                  ? `Step ${selected + 1} · ${step.type}`
                  : "Build your sequence"}
              </h2>
              {step && (
                <button
                  className="icon-button"
                  aria-label="Remove selected step"
                  onClick={() => {
                    setSteps(steps.filter((_, i) => i !== selected));
                    setSelected(Math.max(0, selected - 1));
                  }}
                >
                  <Icon name="trash" />
                </button>
              )}
            </div>
            <div className="panel-content">
              {step ? (
                <div className="form-stack">
                  <label>
                    Step type
                    <select
                      value={step.type}
                      onChange={(e) => update("type", e.target.value)}
                    >
                      <option>Email</option>
                      <option>Wait</option>
                      <option>Task</option>
                    </select>
                  </label>
                  {step.type === "Wait" ? (
                    <label>
                      Delay in days
                      <input
                        type="number"
                        min={0}
                        max={365}
                        value={step.delay_days}
                        onChange={(e) =>
                          update("delay_days", Number(e.target.value))
                        }
                      />
                    </label>
                  ) : (
                    <>
                      <label>
                        Subject
                        <input
                          value={step.subject}
                          onChange={(e) => update("subject", e.target.value)}
                          placeholder="A quick idea for {{company}}"
                        />
                      </label>
                      <label>
                        Message
                        <textarea
                          style={{ minHeight: 230 }}
                          value={step.body}
                          onChange={(e) => update("body", e.target.value)}
                        />
                      </label>
                      <div className="notice">
                        <Icon name="info-circle" />
                        Personalization fields: {"{{first_name}}"},{" "}
                        {"{{company}}"}. Drafts require review before sending.
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <EmptyState
                  title="Every conversation starts somewhere"
                  description="Add an email, wait, or manual task to your sequence."
                />
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
function SsiServices() {
  const records = useRecords("workflows");
  const workflow = records.items.find((w) => w.research_stages);
  return <>
    <PageHeader title="SSI services" description="Published capabilities used to match U.S. hiring signals." />
    <ErrorNotice error={records.error} onRetry={records.reload} />
    {workflow && <section className="panel panel-content">
      <ServiceSources sources={workflow.service_sources} />
      <Link className="btn btn-primary" href={"/app/workflows/" + workflow.id}>Find U.S. prospects</Link>
    </section>}
  </>;
}

function ServiceSources({ sources }: { sources: { name: string; url: string }[] }) {
  return <ul>{sources.map(source =>
    <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.name} ↗</a></li>)}</ul>;
}

function Catalog() {
  const [tab, setTab] = useState("All offerings"),
    [q, setQ] = useState(""),
    [edit, setEdit] = useState(false);
  const records = useRecords("catalog", {
    search: q,
    category: tab === "All offerings" ? "" : tab,
    pageSize: 12,
  });
  const { items, error, loading, reload } = records;
  const rows = items;
  return (
    <>
      <PageHeader
        title="Your products & services"
        description="A single source of truth for everything you offer."
      >
        <Button onClick={() => setEdit(true)}>
          <Icon name="plus" />
          Add offering
        </Button>
      </PageHeader>
      <div className="tabs">
        {[
          "All offerings",
          "Software & Services",
          "Physical Products",
          "Trading",
        ].map((t) => (
          <button
            className={"tab " + (tab === t ? "active" : "")}
            key={t}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="toolbar">
        <div>
          <strong>{records.total} offerings</strong>
          <span className="muted text-small">
            {" "}
            · Ready for your next proposal
          </span>
        </div>
        <div className="search-field">
          <Icon name="search-discover" size={18} />
          <input
            placeholder="Search your catalog…"
            aria-label="Search catalog"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>
      <ErrorNotice error={error} />
      <div className="catalog-grid">
        {rows.map((c) => (
          <article className="catalog-card" key={c.id}>
            <Link href={"/app/catalog/" + c.id} className="catalog-art">
              <img
                src={c.image || "/assets/catalog/catalog-document-stack.png"}
                alt={c.name}
              />
            </Link>
            <div className="catalog-card-content">
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  justifyContent: "space-between",
                }}
              >
                <Badge>{c.category}</Badge>
                <Badge tone="muted">{c.sync_status || "Not synced"}</Badge>
              </div>
              <Link href={"/app/catalog/" + c.id}>
                <h3>{c.name}</h3>
              </Link>
              <p>{c.description}</p>
              <div className="catalog-card-footer">
                <strong>
                  {money(c.price)}{" "}
                  <small
                    className="muted"
                    style={{ fontSize: 10, fontWeight: 400 }}
                  >
                    / {c.unit}
                  </small>
                </strong>
                <Link
                  className="text-green text-small"
                  href={"/app/catalog/" + c.id}
                >
                  View <Icon name="arrow-right" size={14} />
                </Link>
              </div>
            </div>
          </article>
        ))}
      </div>
      <RecordPagination records={records} />
      {!loading && !rows.length && (
        <EmptyState
          title="Your offering, clearly defined"
          description="Add a product or service to build your catalog."
        />
      )}
      {edit && (
        <RecordEditor
          resource="catalog"
          onClose={() => setEdit(false)}
          onSaved={reload}
        />
      )}
    </>
  );
}
function ImportLeads() {
  const [file, setFile] = useState<File | null>(null),
    [preview, setPreview] = useState<any>(null),
    [result, setResult] = useState<any>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const upload = async (dry: boolean) => {
    if (!file) return;
    setBusy(true);
    setError("");
    const form = new FormData();
    form.append("file", file);
    try {
      const data = await api(`/leads/import?dry_run=${dry}`, {
        method: "POST",
        body: form,
      });
      if (dry) setPreview(data);
      else {
        setResult(data);
        setPreview(null);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageHeader
        title="Bring your leads together"
        description="Import a CSV, review the results, and build on the relationships you already have."
      />
      <div className="detail-grid">
        <section className="panel">
          <div className="panel-heading">
            <h2>Import leads</h2>
            <Badge>CSV</Badge>
          </div>
          <div className="panel-content">
            <div className="dropzone">
              <Icon name="upload" size={35} />
              <strong>Choose a CSV to get started</strong>
              <span className="muted text-small">
                Up to 2 MB · Maximum 1,000 rows
              </span>
              <input
                aria-label="Lead CSV file"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  setFile(e.target.files?.[0] || null);
                  setPreview(null);
                  setResult(null);
                }}
              />
            </div>
            <ErrorNotice error={error} />
            {file && (
              <p style={{ marginTop: 15 }}>
                {file.name} · {(file.size / 1024).toFixed(1)} KB
              </p>
            )}
            {preview && (
              <div style={{ marginTop: 24 }}>
                <h3>Review your import</h3>
                <pre className="import-summary">
                  {JSON.stringify(preview, null, 2)}
                </pre>
                <p className="text-small">
                  Only valid, unique records will be imported. Suppressed
                  contacts remain suppressed.
                </p>
              </div>
            )}
            {result && (
              <div className="notice" role="status">
                <Icon name="check" />
                <div>
                  <strong>Import completed</strong>
                  <p>
                    {result.created ?? result.imported ?? 0} leads imported.
                  </p>
                  <Link className="text-green" href="/app/leads">
                    Open lead library →
                  </Link>
                </div>
              </div>
            )}
            <div className="form-actions">
              <Link className="btn btn-secondary" href="/app/leads">
                Back to leads
              </Link>
              <Button
                disabled={!file || busy || Boolean(result)}
                onClick={() => upload(!preview)}
              >
                {busy
                  ? "Processing…"
                  : preview
                    ? "Confirm import"
                    : "Preview import"}
              </Button>
            </div>
          </div>
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h3>A clean start</h3>
          </div>
          <div className="panel-content">
            <p>Use a header row with these fields:</p>
            <code>
              name, email, company, title,
              <br />
              industry, country, source, consent
            </code>
            <hr style={{ margin: "22px 0" }} />
            <p className="text-small">
              Name is required. Use <code>true</code> in the consent column only
              where contact permission is recorded. Duplicate emails are
              skipped.
            </p>
            <p className="text-small">
              Importing leads does not start outreach or enroll anyone in a
              campaign.
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
function Discovery() {
  const [criteria, setCriteria] = useState(""),
    [industry, setIndustry] = useState("Software & Technology"),
    [region, setRegion] = useState("United States"),
    [saved, setSaved] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const save = async () => {
    setBusy(true);
    try {
      const previous = await api("/settings");
      await api("/settings", {
        method: "PATCH",
        body: JSON.stringify({
          onboarding: {
            ...previous.onboarding,
            values: {
              ...previous.onboarding?.values,
              target_industry: industry,
              target_regions: region,
              differentiators: criteria,
            },
          },
        }),
      });
      setSaved("Your discovery criteria are saved.");
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageHeader
        title="Find your next great client"
        description="Start with who you can help. Build relationships from there."
      />
      <div className="detail-grid">
        <div>
          <section className="panel">
            <div className="panel-heading">
              <h2>Who are you looking for?</h2>
              <Icon name="ai-sparkles" />
            </div>
            <div className="panel-content form-stack">
              <label>
                Your ideal client
                <textarea
                  placeholder="B2B software companies in the US with 20–100 employees that need help automating their operations…"
                  value={criteria}
                  onChange={(e) => setCriteria(e.target.value)}
                />
              </label>
              <div className="form-grid">
                <label>
                  Industry
                  <select
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                  >
                    {[
                      "Software & Technology",
                      "E-commerce",
                      "Professional Services",
                      "Trading",
                      "Manufacturing",
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Region
                  <select
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                  >
                    {[
                      "United States",
                      "United Kingdom",
                      "United Arab Emirates",
                      "Pakistan",
                      "Global",
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
              </div>
              <ErrorNotice error={error} />
              {saved && <div className="notice">{saved}</div>}
              <div className="form-actions">
                <Button onClick={save} disabled={busy || !criteria.trim()}>
                  {busy ? "Saving…" : "Save criteria"}
                </Button>
              </div>
            </div>
          </section>
          <section className="panel" style={{ marginTop: 22 }}>
            <EmptyState
              title="A connected source opens new possibilities"
              description="Connect a permitted data source to run discovery, or import your own leads to get started today."
            >
              <Link className="btn btn-primary" href="/app/leads/import">
                <Icon name="upload" />
                Import leads
              </Link>
            </EmptyState>
          </section>
        </div>
        <section className="panel attention-card">
          <h3>Your sources</h3>
          <div className="attention-item">
            <span>
              <Icon name="database-crm" />
            </span>
            <div>
              <strong>Connected data providers</strong>
              <p>No discovery source configured.</p>
            </div>
          </div>
          <Link
            className="btn btn-secondary"
            style={{ width: "100%", marginTop: 20 }}
            href="/app/integrations"
          >
            Manage connections <Icon name="arrow-right" />
          </Link>
          <p className="text-small" style={{ marginTop: 18 }}>
            Source availability, permissions, and usage limits are checked
            before every search.
          </p>
        </section>
      </div>
    </>
  );
}
function Workflows({ id }: { id?: string }) {
  const records = useRecords("workflows");
  const { items, error, reload } = records;
  const retryKey = useRef("");
  const [edit, setEdit] = useState(false),
    [item, setItem] = useState<RecordItem | null>(null),
    [steps, setSteps] = useState<any[]>([]),
    [notice, setNotice] = useState(""),
    [failure, setFailure] = useState(""),
    [busy, setBusy] = useState(false),
    [runModal, setRunModal] = useState(false),
    [leadIds, setLeadIds] = useState<string[]>([]),
    [leadSearch, setLeadSearch] = useState("");
  const candidates = useRecords("leads", { search: leadSearch, pageSize: 10 });
  useEffect(() => {
    if (id)
      api("/workflows/" + id)
        .then((w) => {
          setItem(w);
          setSteps(w.steps || []);
        })
        .catch((e) => setFailure(e.message));
  }, [id]);
  const save = async (status?: string) => {
    setBusy(true);
    try {
      const w = await api("/workflows/" + id, {
        method: "PATCH",
        headers: { "If-Match": String(item?.version) },
        body: JSON.stringify({ steps, ...(status ? { status } : {}) }),
      });
      setItem(w);
      setNotice(
        status ? `Workflow ${status.toLowerCase()}.` : "Workflow draft saved.",
      );
      setFailure("");
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const run = async () => {
    setBusy(true);
    try {
      const ids = leadIds;
      retryKey.current ||= crypto.randomUUID();
      const r = await api("/workflows/" + id + "/run", {
        method: "POST",
        headers: { "Idempotency-Key": retryKey.current },
        body: JSON.stringify({ lead_ids: ids }),
      });
      setNotice(
        r.output || `Run ${r.status || "completed"}. Open run history for the recorded results.`,
      );
      retryKey.current = "";
      setItem(await api("/workflows/" + id));
      setRunModal(false);
      setFailure("");
    } catch (e) {
      setFailure((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (item?.research_stages)
    return <>
      <PageHeader title={item.name} description={item.description}>
        <Button onClick={run} disabled={busy || item.status !== "Active"}>
          {busy ? "Checking employer boards…" : "Find U.S. leads"}
        </Button>
      </PageHeader>
      <ErrorNotice error={failure} />
      {notice && <p role="status" className="notice">{notice}</p>}
      <section className="panel panel-content">
        <h2>SSI services</h2>
        <ServiceSources sources={item.service_sources} />
        <h2>Research workflow</h2>
        <ol>{item.research_stages.map((stage: string) => <li key={stage}>{stage}</li>)}</ol>
        <p>Each run checks public employer listings and saves one matching opening per service per employer.
          A title match is a reason to investigate. Confirm vendor interest directly before treating it as a sales opportunity.</p>
        <div className="form-actions">
          <Link className="btn btn-secondary" href="/app/leads">Review leads</Link>
          <Link className="btn btn-secondary" href="/app/tasks">Research tasks</Link>
          <Link className="btn btn-secondary" href="/app/knowledge">SSI service sources</Link>
          <Link className="btn btn-secondary" href="/app/runs">Run history</Link>
        </div>
      </section>
    </>;
  if (id)
    return (
      <>
        <PageHeader
          title={item?.name || "Workflow builder"}
          description="A clear, repeatable process — with you in control."
        >
          <Link className="btn btn-secondary" href="/app/runs">
            Run history
          </Link>
          <Button
            variant="secondary"
            onClick={() => setRunModal(true)}
            disabled={!item || item.status !== "Active" || busy}
          >
            Run workflow
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              save(item?.status === "Active" ? "Paused" : "Active")
            }
            disabled={busy || !steps.length}
          >
            {item?.status === "Active"
              ? "Pause workflow"
              : "Activate manual workflow"}
          </Button>
          <Button onClick={() => save()} disabled={busy}>
            {busy ? "Saving…" : "Save draft"}
          </Button>
        </PageHeader>
        <ErrorNotice error={failure} />
        {notice && <div className="notice">{notice}</div>}
        <div className="notice">
          <Icon name="shield-security" />
          Local rules can qualify leads, create tasks, and request review.
          External outreach remains separate.
        </div>
        <div className="panel panel-content">
          <div className="workflow-steps">
            <div className="workflow-step">
              <Icon name="play" />
              <div>
                <strong>Manual trigger</strong>
                <small>Selected leads in this workspace</small>
              </div>
            </div>
            {steps.map((s, i) => (
              <div className="workflow-step" key={i}>
                <Icon
                  name={
                    s.type === "require_approval"
                      ? "approval-check-circle"
                      : s.type === "create_task"
                        ? "calendar"
                        : "target-qualification"
                  }
                />
                <div style={{ flex: 1 }}>
                  <input
                    aria-label={`Step ${i + 1} name`}
                    value={s.name}
                    onChange={(e) =>
                      setSteps(
                        steps.map((x, j) =>
                          j === i ? { ...x, name: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <select
                    style={{ marginTop: 8 }}
                    aria-label={`Step ${i + 1} type`}
                    value={s.type}
                    onChange={(e) =>
                      setSteps(
                        steps.map((x, j) =>
                          j === i ? { ...x, type: e.target.value } : x,
                        ),
                      )
                    }
                  >
                    <option value="qualify">Qualify lead</option>
                    <option value="create_task">Create follow-up task</option>
                    <option value="require_approval">
                      Require human review
                    </option>
                  </select>
                </div>
                <button
                  className="icon-button"
                  aria-label={`Remove step ${i + 1}`}
                  onClick={() => setSteps(steps.filter((_, j) => j !== i))}
                >
                  <Icon name="trash" />
                </button>
              </div>
            ))}
            <Button
              variant="secondary"
              onClick={() =>
                setSteps([
                  ...steps,
                  {
                    name: "Qualification",
                    type: "qualify",
                    config: { minimum_score: 70 },
                  },
                ])
              }
            >
              <Icon name="plus" />
              Add step
            </Button>
          </div>
        </div>
        {runModal && (
          <Modal title="Run this workflow" onClose={() => setRunModal(false)}>
            <p>
              This creates one recorded run for the selected leads. Review steps
              create pending approval items; no messages are sent.
            </p>
            <label>
              Find leads
              <input
                placeholder="Search by name or company"
                value={leadSearch}
                onChange={(e) => setLeadSearch(e.target.value)}
              />
            </label>
            <div className="workflow-candidates">
              {candidates.items.map((lead) => (
                <label key={lead.id}>
                  <input
                    type="checkbox"
                    checked={leadIds.includes(lead.id)}
                    onChange={(e) => {
                      retryKey.current = "";
                      setLeadIds((ids) =>
                        e.target.checked
                          ? [...ids, lead.id]
                          : ids.filter((i) => i !== lead.id),
                      );
                    }}
                  />
                  <span>
                    <strong>{lead.name}</strong>
                    <small>
                      {lead.company} · {lead.status}
                    </small>
                  </span>
                </label>
              ))}
            </div>
            <RecordPagination records={candidates} />
            <p className="text-small">
              {leadIds.length} leads selected. The server rechecks eligibility
              when the run starts.
            </p>
            <ErrorNotice error={failure} />
            <div className="form-actions">
              <Button variant="secondary" onClick={() => setRunModal(false)}>
                Cancel
              </Button>
              <Button disabled={busy || !leadIds.length} onClick={run}>
                {busy ? "Running…" : "Confirm run"}
              </Button>
            </div>
          </Modal>
        )}
      </>
    );
  return (
    <>
      <PageHeader
        title="Put your workflow to work"
        description="Connect your specialists. Keep every step intentional."
      >
        <Button onClick={() => setEdit(true)}>
          <Icon name="plus" />
          Create workflow
        </Button>
      </PageHeader>
      <ErrorNotice error={error} />
      <div className="workflow-grid">
        {items.map((w) => (
          <article className="panel workflow-card" key={w.id}>
            <Icon name="workflow-nodes" size={32} />
            <h3>{w.name}</h3>
            <p>{w.description}</p>
            <StatusBadge status={w.status} />
            <Link className="btn btn-secondary" href={"/app/workflows/" + w.id}>
              Open workflow <Icon name="arrow-right" />
            </Link>
          </article>
        ))}
      </div>
      <RecordPagination records={records} />
      {!items.length && (
        <section className="panel">
          <EmptyState
            title="A better process starts with one step"
            description="Create a workflow to qualify leads, assign follow-ups, and keep human review in the loop."
          >
            <Button onClick={() => setEdit(true)}>
              Create your first workflow
            </Button>
          </EmptyState>
        </section>
      )}
      {edit && (
        <RecordEditor
          resource="workflows"
          onClose={() => setEdit(false)}
          onSaved={reload}
        />
      )}
    </>
  );
}
function Inbox() {
  const [selected, setSelected] = useState<string | null>(null),
    [filter, setFilter] = useState("All"),
    [drafts, setDrafts] = useState<Record<string, string>>({}),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const records = useRecords("inbox", {
    status: filter === "All" ? "" : filter,
    pageSize: 20,
  });
  const { items, error, reload } = records;
  const rows = items;
  const current = items.find((i) => i.id === selected) || rows[0];
  const reply = current ? drafts[current.id] || "" : "";
  const setReply = (text: string) => {
    if (current) setDrafts((previous) => ({ ...previous, [current.id]: text }));
  };
  const choose = async (r: RecordItem) => {
    setSelected(r.id);
    if (r.status === "Unread") {
      try {
        await api("/inbox/" + r.id, {
          method: "PATCH",
          body: JSON.stringify({ status: "Read" }),
        });
        await reload();
      } catch (e) {
        setNotice((e as Error).message);
      }
    }
  };
  const draft = async () => {
    if (!current) return;
    setBusy(true);
    try {
      await api("/approvals", {
        method: "POST",
        body: JSON.stringify({
          name: `Reply to ${current.name}`,
          type: "Outreach",
          status: "Pending",
          company: current.company,
          recipient: current.email,
          subject: "Re: " + current.subject,
          content: reply,
        }),
      });
      setReply("");
      setNotice(
        "Reply draft saved to the approval queue. Nothing has been sent.",
      );
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageHeader
        title="Conversations that move you forward"
        description="One shared inbox. Every relationship in context."
      />
      <div className="tabs">
        {["All", "Unread", "Needs reply", "Archived"].map((t) => (
          <button
            key={t}
            className={"tab " + (filter === t ? "active" : "")}
            onClick={() => setFilter(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <ErrorNotice error={error} />
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      <section className="panel inbox-layout">
        <aside className="inbox-list">
          {rows.map((r) => (
            <button
              key={r.id}
              onClick={() => choose(r)}
              className={
                "inbox-thread " + (current?.id === r.id ? "active" : "")
              }
            >
              <strong>{r.name}</strong>
              <span
                style={{ float: "right", fontSize: 10, color: "var(--green)" }}
              >
                {r.status === "Unread" ? "●" : ""}
              </span>
              <p>{r.subject}</p>
              <p>{r.company}</p>
            </button>
          ))}
          <RecordPagination records={records} />
        </aside>
        <div className="inbox-conversation">
          {current ? (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span className="avatar big">
                  {current.name
                    .split(" ")
                    .map((n: string) => n[0])
                    .slice(0, 2)
                    .join("")}
                </span>
                <div>
                  <h3 style={{ margin: 0 }}>{current.name}</h3>
                  <span className="muted text-small">{current.email}</span>
                </div>
                <span style={{ marginLeft: "auto" }}>
                  <Badge>{current.intent}</Badge>
                </span>
              </div>
              <h2 style={{ marginTop: 30, fontSize: 20 }}>{current.subject}</h2>
              <div className="inbox-message">{current.content}</div>
              <label>
                Draft a reply
                <textarea
                  placeholder="Keep the conversation going…"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                />
              </label>
              <div className="form-actions">
                <Button disabled={!reply.trim() || busy} onClick={draft}>
                  <Icon name="approval-check-circle" />
                  {busy ? "Saving…" : "Save for review"}
                </Button>
              </div>
            </>
          ) : (
            <EmptyState
              title="Room for a new conversation"
              description="Connect an email account to bring replies into your workspace."
            />
          )}
        </div>
      </section>
    </>
  );
}
function Notifications() {
  const records = useRecords("notifications");
  const { items, error, reload } = records;
  const [busy, setBusy] = useState(false);
  const mark = async () => {
    setBusy(true);
    await Promise.allSettled(
      items
        .filter((i) => i.status === "Unread")
        .map((i) =>
          api("/notifications/" + i.id, {
            method: "PATCH",
            body: JSON.stringify({ status: "Read" }),
          }),
        ),
    );
    await reload();
    setBusy(false);
  };
  return (
    <>
      <PageHeader
        title="Your workspace, at a glance"
        description="Stay close to the things that need your attention."
      >
        <Button
          variant="secondary"
          onClick={mark}
          disabled={busy || !items.some((i) => i.status === "Unread")}
        >
          {busy
            ? "Updating…"
            : records.total > records.pageSize
              ? "Mark page as read"
              : "Mark all as read"}
        </Button>
      </PageHeader>
      <ErrorNotice error={error} />
      <section className="panel">
        {items.map((i) => (
          <div className="notification-row" key={i.id}>
            <span className="agent-icon">
              <Icon name="notification-bell" />
            </span>
            <div>
              <h3>
                {i.name}{" "}
                {i.status === "Unread" && <span className="text-green">●</span>}
              </h3>
              <p>{i.message}</p>
            </div>
            <Link href={i.href || "/app"} className="btn btn-secondary">
              View <Icon name="arrow-right" size={15} />
            </Link>
          </div>
        ))}
        {!items.length && (
          <EmptyState
            title="You’re all caught up"
            description="New workspace notifications will appear here."
          />
        )}
      </section>
      <RecordPagination records={records} />
    </>
  );
}
function Help() {
  return (
    <>
      <PageHeader
        title="A little guidance goes a long way"
        description="Find answers, learn the workflow, and get more from ClientOS."
      />
      <div className="help-grid">
        {[
          [
            "Your first workspace",
            "Set up your profile, add leads, and bring your team together.",
            "overview-home",
            "/resources/your-first-workspace",
          ],
          [
            "A thoughtful outreach process",
            "Prepare relevant drafts and keep human review in every sequence.",
            "send-outreach",
            "/resources/review-before-outreach",
          ],
          [
            "Connect your tools",
            "Understand which services are configured and what they can do.",
            "integrations-plug",
            "/app/integrations",
          ],
          [
            "Keep your data in your control",
            "Manage workspace access, suppression, and activity history.",
            "shield-security",
            "/app/settings/security",
          ],
          [
            "Build a useful catalog",
            "Create a reliable foundation for your proposals and quotations.",
            "catalog-box",
            "/app/catalog",
          ],
          [
            "Talk to the team",
            "Share your question or tell us what you’re trying to accomplish.",
            "email-envelope",
            "/contact",
          ],
        ].map(([title, desc, icon, href]) => (
          <article className="panel help-card" key={title}>
            <Icon name={icon} size={30} />
            <h3>{title}</h3>
            <p>{desc}</p>
            <Link href={href}>
              Explore <Icon name="arrow-right" size={15} />
            </Link>
          </article>
        ))}
      </div>
    </>
  );
}

function RecordPagination({
  records,
}: {
  records: ReturnType<typeof useRecords>;
}) {
  if (records.total <= records.pageSize) return null;
  return (
    <nav className="record-pagination" aria-label="Record pages">
      <small>
        {(records.page - 1) * records.pageSize + 1}–
        {Math.min(records.page * records.pageSize, records.total)} of{" "}
        {records.total}
      </small>
      <div>
        <Button
          variant="secondary"
          disabled={!records.hasPrevious || records.loading}
          onClick={() => records.setPage((p) => p - 1)}
        >
          Previous
        </Button>
        <Button
          variant="secondary"
          disabled={!records.hasNext || records.loading}
          onClick={() => records.setPage((p) => p + 1)}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
