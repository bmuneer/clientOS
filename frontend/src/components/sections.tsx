"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import Link from "next/link";
import { api, useRecords } from "@/lib/api";
import {
  Icon,
  Badge,
  PageHeader,
  Button,
  Modal,
  EmptyState,
  StatCard,
} from "@/components/ui";
import "./sections.css";

type Item = {
  id: string;
  name: string;
  status: string;
  [key: string]: unknown;
};
type Settings = {
  workspace_name: string;
  timezone: string;
  sender_name: string;
  sender_email: string | null;
  postal_address: string;
  daily_send_limit: number;
  require_approval: boolean;
  outreach_paused: boolean;
  notifications: boolean;
  plan: string;
  ai_provider: string;
  ai_model: string;
  fallback_provider: string;
  monthly_ai_budget: number;
};
const txt = (item: Item, key: string, fallback = "") =>
  item[key] == null ? fallback : String(item[key]);
const num = (item: Item, key: string) => Number(item[key] || 0);
const money = (value: number, currency = "USD") =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
const date = (value: unknown) =>
  value
    ? new Date(String(value)).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "Asia/Karachi",
      })
    : "Not scheduled";
const inputDate = (value: unknown) =>
  value
    ? new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Asia/Karachi",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
        .format(new Date(String(value)))
        .replace(" ", "T")
    : "";
const initial = (name: string) =>
  name
    .split(" ")
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
function Status({ value }: { value: string }) {
  return (
    <Badge
      tone={
        /reject|fail|declin|block/i.test(value)
          ? "red"
          : /pending|review|attention|progress/i.test(value)
            ? "amber"
            : /draft|pause|not |cancel|expir|archiv/i.test(value)
              ? "muted"
              : "green"
      }
    >
      {value}
    </Badge>
  );
}
function Panel({
  title,
  description,
  children,
  className = "",
  action,
}: {
  title?: string;
  description?: string;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  return (
    <section className={`s-panel ${className}`}>
      {title && (
        <div className="s-panel-head">
          <div>
            <h2>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
function Notice({
  children,
  tone = "green",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return (
    <div
      className={`s-notice s-notice-${tone}`}
      role={tone === "red" ? "alert" : "status"}
    >
      <Icon
        name={
          tone === "red" || tone === "amber"
            ? "warning-triangle"
            : "info-circle"
        }
        size={20}
      />
      <span>{children}</span>
    </div>
  );
}
function Tabs({
  values,
  value,
  onChange,
}: {
  values: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="s-tabs" role="tablist">
      {values.map((tab) => (
        <button
          key={tab}
          role="tab"
          aria-selected={value === tab}
          className={value === tab ? "s-active" : ""}
          onClick={() => onChange(tab)}
        >
          {tab}
        </button>
      ))}
    </div>
  );
}
function Search({
  value,
  setValue,
  placeholder,
}: {
  value: string;
  setValue: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="s-search">
      <Icon name="search-discover" />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
    </div>
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="s-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function useAction() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState(false);
  async function run(
    action: () => Promise<unknown>,
    success = "Changes saved.",
  ) {
    setBusy(true);
    setMessage("");
    try {
      await action();
      setFailure(false);
      setMessage(success);
      return true;
    } catch (error) {
      setFailure(true);
      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, run, message, failure, setMessage };
}
function Feedback({ state }: { state: ReturnType<typeof useAction> }) {
  return state.message ? (
    <Notice tone={state.failure ? "red" : "green"}>{state.message}</Notice>
  ) : null;
}
function Loading({
  loading,
  error,
  retry,
}: {
  loading: boolean;
  error: unknown;
  retry: () => void;
}) {
  return error ? (
    <Notice tone="red">
      {String(error)}{" "}
      <button className="s-text-button" onClick={retry}>
        Try again
      </button>
    </Notice>
  ) : loading ? (
    <div className="s-loading" role="status">
      <span />
      Loading workspace data…
    </div>
  ) : null;
}
function Pagination({ records }: { records: ReturnType<typeof useRecords> }) {
  return records.total > 0 ? (
    <nav className="s-pagination" aria-label="Record pages">
      <span>
        {(records.page - 1) * records.pageSize + 1}–
        {Math.min(records.page * records.pageSize, records.total)} of{" "}
        {records.total}
      </span>
      <Button
        variant="secondary"
        disabled={records.loading || !records.hasPrevious}
        onClick={() => records.setPage(records.page - 1)}
      >
        <Icon name="arrow-left" size={16} />
        Previous
      </Button>
      <span>Page {records.page}</span>
      <Button
        variant="secondary"
        disabled={records.loading || !records.hasNext}
        onClick={() => records.setPage(records.page + 1)}
      >
        Next
        <Icon name="arrow-right" size={16} />
      </Button>
    </nav>
  ) : null;
}
function useStatusCounts(kind: string, items: Item[]) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    let active = true;
    api<{ statuses: Record<string, Record<string, number>> }>("/dashboard")
      .then((data) => {
        if (active) setCounts(data.statuses[kind] || {});
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [kind, items]);
  return counts;
}
function useRecordDetail(resource: string, id?: string) {
  const [state, setState] = useState<{
    id: string;
    record: Item | null;
    loading: boolean;
    error: string;
  }>({ id: "", record: null, loading: false, error: "" });
  const controller = useRef<AbortController | null>(null);
  const reload = useCallback(async () => {
    controller.current?.abort();
    if (!id) {
      setState({ id: "", record: null, loading: false, error: "" });
      return;
    }
    const request = new AbortController();
    controller.current = request;
    setState({ id, record: null, loading: true, error: "" });
    try {
      const record = await api<Item>(`/${resource}/${encodeURIComponent(id)}`, {
        signal: request.signal,
      });
      if (!request.signal.aborted)
        setState({ id, record, loading: false, error: "" });
    } catch (error) {
      if (!request.signal.aborted)
        setState({
          id,
          record: null,
          loading: false,
          error:
            error instanceof Error
              ? error.message
              : "This record could not be loaded.",
        });
    }
  }, [resource, id]);
  useEffect(() => {
    void reload();
    return () => controller.current?.abort();
  }, [reload]);
  return {
    record: state.id === id ? state.record : null,
    loading: !!id && (state.id !== id || state.loading),
    error: state.id === id ? state.error : "",
    reload,
  };
}
function exportRows(filename: string, rows: Item[], keys: string[]) {
  const safe = (value: unknown) => {
    let text = String(value ?? "");
    if (/^[=+@\-\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const content = [
    keys.join(","),
    ...rows.map((row) => keys.map((key) => safe(row[key])).join(",")),
  ].join("\n");
  const url = URL.createObjectURL(
    new Blob([content], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function Approvals({ segments }: { segments: string[] }) {
  const records = useRecords("approvals");
  const items = records.items as Item[];
  const counts = useStatusCounts("approvals", records.items);
  const [selected, setSelected] = useState(segments[1] || "");
  const [decision, setDecision] = useState("");
  const [note, setNote] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const state = useAction();
  const activeId = segments[1] || selected;
  const detail = useRecordDetail("approvals", activeId);
  const active = activeId ? detail.record : items[0];
  const blockers =
    active && Array.isArray(active.blockers)
      ? (active.blockers as string[])
      : [];
  const checks =
    active && Array.isArray(active.checks) ? (active.checks as string[]) : [];
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!active) return;
    const ok = await state.run(
      async () => {
        await api(`/approvals/${active.id}/review`, {
          method: "POST",
          body: JSON.stringify({
            decision,
            note,
            expected_version: Number(active.version || 1),
          }),
        });
        await records.reload();
        await detail.reload();
      },
      decision === "Approved"
        ? "Approval recorded. No message has been sent."
        : "Review decision saved.",
    );
    if (ok) {
      setDecision("");
      setNote("");
    }
  }
  return (
    <div className="s-section">
      <PageHeader
        title="Review before it goes out"
        description="Approve the exact content, audience and sender."
      />
      <div className="s-stats s-stats-three">
        {[
          ["Pending", "clock"],
          ["Approved", "approval-check-circle"],
          ["Changes requested", "warning-triangle"],
        ].map(([label, icon]) => (
          <div className="s-compact-stat" key={label}>
            <Icon name={icon} size={24} />
            <span>{label}</span>
            <strong>
              {(counts[label] || 0) +
                (label === "Pending" ? counts.Blocked || 0 : 0)}
            </strong>
          </div>
        ))}
      </div>
      <Feedback state={state} />
      <Loading
        loading={records.loading || detail.loading}
        error={records.error || detail.error}
        retry={() => {
          records.reload();
          detail.reload();
        }}
      />
      {!activeId && !records.loading && !items.length ? (
        <EmptyState
          title="All caught up"
          description="Approval requests will appear here when a draft is ready for review."
        />
      ) : (
        active && (
          <>
            <div className="s-review-layout">
              <Panel
                title="Approval queue"
                className="s-queue"
                action={<Badge tone="muted">{items.length} items</Badge>}
              >
                {items.map((item) => (
                  <Link
                    href={`/app/approvals/${item.id}`}
                    key={item.id}
                    onClick={() => {
                      setSelected(item.id);
                      setReviewed(false);
                    }}
                    className={`s-queue-item ${active.id === item.id ? "s-selected" : ""}`}
                  >
                    <Icon
                      name={
                        txt(item, "type") === "Proposal"
                          ? "proposal-document"
                          : "email-envelope"
                      }
                      size={25}
                    />
                    <span>
                      <strong>{item.name}</strong>
                      <span>{txt(item, "company")}</span>
                      <small>
                        {txt(item, "recipient") || txt(item, "type")}
                      </small>
                    </span>
                    <Status value={item.status} />
                  </Link>
                ))}
              </Panel>
              <Panel className="s-review-main">
                <div className="s-review-heading">
                  <Icon name="email-envelope" size={26} />
                  <h2>{active.name}</h2>
                  <Status value={active.status} />
                  <Badge tone="muted">v{txt(active, "version", "1")}</Badge>
                </div>
                <div className="s-meta-strip">
                  <div>
                    <Icon name="users-leads" />
                    <span>
                      <small>Recipient</small>
                      {txt(active, "recipient", "Internal review")}
                    </span>
                  </div>
                  <div>
                    <Icon name="send-outreach" />
                    <span>
                      <small>Company</small>
                      {txt(active, "company", "Workspace")}
                    </span>
                  </div>
                  <div>
                    <Icon name="campaigns-megaphone" />
                    <span>
                      <small>Type</small>
                      {txt(active, "type")}
                    </span>
                  </div>
                </div>
                <div className="s-message-preview">
                  <div className="s-subject">
                    Subject:{" "}
                    <strong>{txt(active, "subject", active.name)}</strong>
                  </div>
                  <div className="s-email-body">
                    {txt(
                      active,
                      "content",
                      txt(active, "description", "No draft content provided."),
                    )}
                  </div>
                  <div className="s-message-footer">
                    <Icon name="shield-security" size={18} /> Exact draft
                    version under review <span>Approval does not send</span>
                  </div>
                </div>
                <Panel title="Reviewer checklist" className="s-checklist">
                  <label className="s-check-row">
                    <input
                      type="checkbox"
                      checked={reviewed}
                      onChange={(event) => setReviewed(event.target.checked)}
                    />
                    <span>
                      <strong>Content reviewed</strong>
                      <small>
                        I have reviewed the exact content and intended
                        recipient.
                      </small>
                    </span>
                  </label>
                  {checks.map((check) => (
                    <div className="s-check-row" key={check}>
                      <Icon name="check" />
                      <span>{check}</span>
                    </div>
                  ))}
                  {blockers.map((blocker) => (
                    <div className="s-check-row s-warning" key={blocker}>
                      <Icon name="warning-triangle" />
                      <span>
                        <strong>{blocker}</strong>
                        <small>Resolve this issue before approval.</small>
                      </span>
                      <Link href="/app/settings/outreach">
                        Fix sender details →
                      </Link>
                    </div>
                  ))}
                </Panel>
              </Panel>
            </div>
            <div className="s-review-footer">
              <Notice>
                Approving this draft does not send it. Launch is reviewed
                separately.
              </Notice>
              <Button
                variant="secondary"
                disabled={
                  state.busy || !["Pending", "Blocked"].includes(active.status)
                }
                onClick={() => setDecision("Changes requested")}
              >
                Request changes
              </Button>
              <Button
                variant="ghost"
                disabled={
                  state.busy || !["Pending", "Blocked"].includes(active.status)
                }
                onClick={() => setDecision("Rejected")}
              >
                Reject
              </Button>
              <Button
                disabled={
                  state.busy ||
                  !reviewed ||
                  blockers.length > 0 ||
                  !["Pending", "Blocked"].includes(active.status)
                }
                onClick={() => setDecision("Approved")}
              >
                Approve draft
              </Button>
            </div>
            <Pagination records={records} />
          </>
        )
      )}
      {decision && (
        <Modal
          title={
            decision === "Approved"
              ? "Approve this exact draft?"
              : decision === "Rejected"
                ? "Reject this draft"
                : "Request changes"
          }
          onClose={() => setDecision("")}
        >
          <form className="s-form" onSubmit={submit}>
            <p>
              {decision === "Approved"
                ? "This records your decision for the current version. It will not send a message or execute an action."
                : "Describe the changes the author should make before submitting a new version."}
            </p>
            <Field
              label={
                decision === "Approved"
                  ? "Review note (optional)"
                  : decision === "Rejected"
                    ? "Reason for rejection"
                    : "What needs to change?"
              }
            >
              <textarea
                required={decision !== "Approved"}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={2000}
                rows={4}
              />
            </Field>
            <Feedback state={state} />
            <Button disabled={state.busy}>
              {state.busy
                ? "Saving…"
                : decision === "Approved"
                  ? "Confirm approval"
                  : decision === "Rejected"
                    ? "Reject draft"
                    : "Request changes"}
            </Button>
          </form>
        </Modal>
      )}
    </div>
  );
}

function Proposals({ segments }: { segments: string[] }) {
  const [tab, setTab] = useState("All");
  const [search, setSearch] = useState("");
  const records = useRecords("proposals", {
    search,
    status: tab === "All" ? "" : tab,
  });
  const items = records.items as Item[];
  const counts = useStatusCounts("proposals", records.items);
  const [modal, setModal] = useState(false);
  const [edit, setEdit] = useState<Item | null>(null);
  const [form, setForm] = useState({
    name: "",
    company: "",
    contact: "",
    value: "",
    currency: "USD",
    content: "",
  });
  const state = useAction();
  const detail = useRecordDetail("proposals", segments[1]);
  useEffect(() => {
    if (detail.record && detail.record.id === segments[1]) open(detail.record);
  }, [detail.record, segments[1]]);
  function open(item?: Item) {
    setEdit(item || null);
    setForm({
      name: item?.name || "",
      company: item ? txt(item, "company") : "",
      contact: item ? txt(item, "contact") : "",
      value: item ? txt(item, "value") : "",
      currency: item ? txt(item, "currency", "USD") : "USD",
      content: item
        ? txt(item, "content")
        : "Executive summary\n\nScope of work\n\nDeliverables\n\nTimeline\n\nTerms and assumptions\n",
    });
    setModal(true);
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    const ok = await state.run(async () => {
      await api(`/proposals${edit ? "/" + edit.id : ""}`, {
        method: edit ? "PATCH" : "POST",
        headers: edit ? { "If-Match": String(edit.version) } : undefined,
        body: JSON.stringify({
          ...form,
          value: Number(form.value),
          ...(!edit || edit.status === "In review" ? { status: "Draft" } : {}),
        }),
      });
      await records.reload();
    }, "Proposal draft saved.");
    if (ok) {
      setModal(false);
      if (segments[1]) window.location.href = "/app/proposals";
    }
  }
  async function requestReview(item: Item) {
    await state.run(async () => {
      await api(`/proposals/${item.id}/request-review`, { method: "POST" });
      await records.reload();
    }, "Proposal submitted to the approval queue.");
  }
  const shown = items.filter(
    (item) =>
      (tab === "All" || item.status === tab) &&
      `${item.name} ${txt(item, "company")}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <div className="s-section">
      <PageHeader
        title="Proposals that move work forward"
        description="Create, review and iterate on client proposals with your team."
      >
        <Button onClick={() => open()}>
          <Icon name="plus" />
          Create proposal
        </Button>
      </PageHeader>
      <div className="s-stats">
        {["Draft", "In review", "Sent", "Accepted"].map((status) => (
          <StatCard
            key={status}
            label={status === "Sent" ? "Shared" : status}
            value={String(counts[status] || 0)}
            detail="Proposals"
          />
        ))}
      </div>
      <Feedback state={state} />
      {segments[1] && (
        <Loading
          loading={detail.loading}
          error={detail.error}
          retry={detail.reload}
        />
      )}
      <div className="s-content-aside">
        <div>
          <Tabs
            values={[
              "All",
              "Draft",
              "In review",
              "Approved",
              "Sent",
              "Accepted",
            ]}
            value={tab}
            onChange={setTab}
          />
          <div className="s-toolbar">
            <Search
              value={search}
              setValue={setSearch}
              placeholder="Search proposals…"
            />
            <Button
              variant="secondary"
              onClick={() =>
                exportRows("clientos-proposals.csv", shown, [
                  "name",
                  "company",
                  "value",
                  "currency",
                  "status",
                  "version_label",
                ])
              }
            >
              <Icon name="download" />
              Export page
            </Button>
          </div>
          <Loading {...records} retry={records.reload} />
          <div className="s-table-wrap">
            <table className="s-table">
              <thead>
                <tr>
                  <th>Proposal</th>
                  <th>Client</th>
                  <th>Value</th>
                  <th>Version</th>
                  <th>Status</th>
                  <th>Updated</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <button
                        className="s-cell-title"
                        onClick={() => open(item)}
                      >
                        <Icon name="proposal-document" size={25} />
                        <span>
                          <strong>{item.name}</strong>
                          <small>{txt(item, "description")}</small>
                        </span>
                      </button>
                    </td>
                    <td>
                      {txt(item, "company")}
                      <small>{txt(item, "contact")}</small>
                    </td>
                    <td>
                      {money(num(item, "value"), txt(item, "currency", "USD"))}
                    </td>
                    <td>{txt(item, "version_label", "v1")}</td>
                    <td>
                      <Status value={item.status} />
                    </td>
                    <td>{date(item.updated_at)}</td>
                    <td>
                      <div className="s-row-actions">
                        <button
                          aria-label={`Edit ${item.name}`}
                          title="Edit draft"
                          onClick={() => open(item)}
                        >
                          <Icon name="edit-pencil" size={18} />
                        </button>
                        {item.status === "Draft" && (
                          <button
                            aria-label={`Request review for ${item.name}`}
                            title="Request review"
                            onClick={() => requestReview(item)}
                          >
                            <Icon name="approval-check-circle" size={18} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!records.loading && !shown.length && (
              <EmptyState
                title={
                  search || tab !== "All"
                    ? "No matching proposals"
                    : "Start your next proposal"
                }
                description="Create a proposal from an offering and send the draft through review."
              />
            )}
          </div>
          <Pagination records={records} />
        </div>
        <Panel
          title="Proposal templates"
          description="Start with an outline and customize it for your client."
          className="s-template-aside"
        >
          {[
            [
              "Software project",
              "Scope, deliverables, timeline",
              "proposal-document",
            ],
            ["Trading quotation", "Pricing, terms and validity", "trade-boxes"],
            [
              "Product wholesale",
              "Catalog, pricing and volumes",
              "shopping-cart",
            ],
          ].map(([name, description, icon]) => (
            <button
              className="s-template"
              key={name}
              onClick={() => {
                open();
                setForm((previous) => ({
                  ...previous,
                  name: name + " proposal",
                  content:
                    name +
                    "\n\nClient requirements\n\n" +
                    description +
                    "\n\nAssumptions\n\nNext steps",
                }));
              }}
            >
              <Icon name={icon} size={26} />
              <span>
                <strong>{name}</strong>
                <small>{description}</small>
              </span>
              <Icon name="chevron-right" size={16} />
            </button>
          ))}
        </Panel>
      </div>
      <p className="s-footnote">
        <Icon name="info-circle" size={16} /> Shared proposals retain their
        reviewed version. Sending and client acceptance require a configured
        delivery service.
      </p>
      {modal && (!segments[1] || edit?.id === segments[1]) && (
        <Modal
          title={edit ? "Edit proposal draft" : "Create proposal"}
          onClose={() => {
            setModal(false);
            if (segments[1]) window.location.href = "/app/proposals";
          }}
        >
          <form className="s-form" onSubmit={save}>
            <Field label="Proposal title">
              <input
                required
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
              />
            </Field>
            <div className="s-grid-two">
              <Field label="Client / company">
                <input
                  required
                  value={form.company}
                  onChange={(event) =>
                    setForm({ ...form, company: event.target.value })
                  }
                />
              </Field>
              <Field label="Contact">
                <input
                  value={form.contact}
                  onChange={(event) =>
                    setForm({ ...form, contact: event.target.value })
                  }
                />
              </Field>
              <Field label="Value">
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.value}
                  onChange={(event) =>
                    setForm({ ...form, value: event.target.value })
                  }
                />
              </Field>
              <Field label="Currency">
                <select
                  value={form.currency}
                  onChange={(event) =>
                    setForm({ ...form, currency: event.target.value })
                  }
                >
                  {["USD", "EUR", "GBP", "PKR", "AED"].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Proposal content">
              <textarea
                rows={12}
                value={form.content}
                onChange={(event) =>
                  setForm({ ...form, content: event.target.value })
                }
              />
            </Field>
            <Feedback state={state} />
            <Button
              disabled={
                state.busy ||
                !!(
                  edit && ["Accepted", "Sent", "Approved"].includes(edit.status)
                )
              }
            >
              {state.busy ? "Saving…" : "Save draft"}
            </Button>
            {edit && ["Accepted", "Sent", "Approved"].includes(edit.status) && (
              <Notice>Reviewed and shared versions are read only.</Notice>
            )}
          </form>
        </Modal>
      )}
    </div>
  );
}

const providerCatalog = [
  {
    name: "HubSpot",
    category: "CRM",
    description: "Sync contacts, companies and deal activity with your agents.",
    letter: "H",
    color: "#ff7a59",
  },
  {
    name: "Gmail",
    category: "Email",
    description: "Review email conversations and manage approved outreach.",
    letter: "M",
    color: "#ea7168",
  },
  {
    name: "Google Calendar",
    category: "Calendar",
    description: "Access calendars and coordinate your client meetings.",
    letter: "31",
    color: "#62a4ff",
  },
  {
    name: "Microsoft 365",
    category: "Email",
    description: "Connect Outlook mail, calendar and Microsoft 365 data.",
    letter: "▦",
    color: "#55b9e5",
  },
  {
    name: "CSV import",
    category: "Data",
    description: "Import leads, accounts or contact lists from a CSV file.",
    letter: "CSV",
    color: "#a8c3b5",
  },
  {
    name: "Custom webhook",
    category: "Data",
    description: "Coordinate data exchange with your own tools.",
    letter: "⌘",
    color: "#b7cebf",
  },
];
function Integrations({ segments }: { segments: string[] }) {
  const records = useRecords("integrations");
  const items = records.items as Item[];
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState("Gmail");
  const state = useAction();
  const detail = useRecordDetail("integrations", segments[1]);
  const direct = detail.record;
  const active =
    segments[1] && direct
      ? providerCatalog.find(
          (provider) =>
            provider.name === direct.name ||
            provider.name.toLowerCase() ===
              txt(direct, "provider").toLowerCase(),
        ) || {
          name: direct.name,
          category: txt(direct, "category", "Custom"),
          description: txt(
            direct,
            "description",
            "Review this workspace connection and its configured permissions.",
          ),
          letter: initial(direct.name),
          color: "#adbc9f",
        }
      : providerCatalog.find((item) => item.name === selected) ||
        providerCatalog[0];
  const connection = segments[1]
    ? direct
    : items.find(
        (item) =>
          item.name === active.name ||
          txt(item, "provider").toLowerCase() === active.name.toLowerCase(),
      );
  if (segments[1] && !direct)
    return (
      <div className="s-section">
        <PageHeader
          title="Connection details"
          description="Loading the requested workspace connection."
        />
        <Loading
          loading={detail.loading}
          error={detail.error}
          retry={detail.reload}
        />
        <Link className="s-outline-link" href="/app/integrations">
          Back to integrations
        </Link>
      </div>
    );
  return (
    <div className="s-section">
      <div className="s-content-aside s-integration-layout">
        <div>
          <Notice>
            Connector catalog · External services require deployment
            configuration.
          </Notice>
          <PageHeader
            title="Connect your sales workspace"
            description="Control which apps your team and agents can access."
          />
          <Search
            value={search}
            setValue={setSearch}
            placeholder="Search integrations (e.g., HubSpot, Gmail, Calendar)"
          />
          <div className="s-pills">
            {["All", "CRM", "Email", "Calendar", "Data"].map((value) => (
              <button
                className={category === value ? "s-active" : ""}
                key={value}
                onClick={() => setCategory(value)}
              >
                {value}
              </button>
            ))}
          </div>
          <Loading {...records} retry={records.reload} />
          <div className="s-integration-grid">
            {providerCatalog
              .filter(
                (item) =>
                  (category === "All" || item.category === category) &&
                  item.name.toLowerCase().includes(search.toLowerCase()),
              )
              .map((provider) => (
                <article
                  className={`s-provider-card ${active.name === provider.name ? "s-selected" : ""}`}
                  key={provider.name}
                >
                  <div className="s-provider-name">
                    <span
                      className="s-provider-logo"
                      style={{ color: provider.color }}
                    >
                      {provider.letter}
                    </span>
                    <h3>{provider.name}</h3>
                  </div>
                  <Badge
                    tone={provider.name === "CSV import" ? "green" : "muted"}
                  >
                    {provider.name === "CSV import"
                      ? "Available"
                      : "Not connected"}
                  </Badge>
                  <p>{provider.description}</p>
                  {provider.name === "CSV import" ? (
                    <Link className="s-outline-link" href="/app/leads/import">
                      Import <Icon name="arrow-right" size={17} />
                    </Link>
                  ) : (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        const target = items.find(
                          (item) =>
                            item.name === provider.name ||
                            txt(item, "provider").toLowerCase() ===
                              provider.name.toLowerCase(),
                        );
                        if (target)
                          window.location.href = `/app/integrations/${target.id}`;
                        else if (segments[1])
                          window.location.href = "/app/integrations";
                        else setSelected(provider.name);
                      }}
                    >
                      View setup <Icon name="arrow-right" size={17} />
                    </Button>
                  )}
                </article>
              ))}
          </div>
          <h2 className="s-section-title">Manual workflows</h2>
          <div className="s-grid-two">
            {[
              [
                "LinkedIn",
                "Research and coordinate outreach through an approved manual workflow.",
              ],
              [
                "Upwork",
                "Track opportunities and prepare proposals for manual submission.",
              ],
            ].map(([name, description]) => (
              <Panel key={name} title={name}>
                <Badge tone="muted">Manual workflow</Badge>
                <p>{description}</p>
              </Panel>
            ))}
          </div>
        </div>
        <Panel className="s-integration-detail">
          <div className="s-provider-name">
            <span
              className="s-provider-logo s-provider-logo-large"
              style={{ color: active.color }}
            >
              {active.letter}
            </span>
            <div>
              <h2>{active.name}</h2>
              <p>{active.category} integration</p>
            </div>
          </div>
          <Notice tone="amber">
            Connection not configured. A provider-authorized connection is
            required before any data is accessed.
          </Notice>
          <div className="s-detail-row">
            <Icon name="users-leads" />
            <span>Connected account</span>
            <strong>
              {connection ? txt(connection, "account", "None") : "None"}
            </strong>
          </div>
          <div className="s-detail-row">
            <Icon name="clock" />
            <span>Last successful sync</span>
            <strong>Not synced</strong>
          </div>
          <div className="s-detail-row">
            <Icon name="shield-security" />
            <span>Permissions</span>
            <strong>Not granted</strong>
          </div>
          <h3>About this connection</h3>
          <p>{active.description}</p>
          <p>
            Provider authentication, authorized scopes and a verified account
            must be configured by your deployment administrator.
          </p>
          <Feedback state={state} />
          <Button
            variant="secondary"
            onClick={() =>
              state.setMessage(
                "This connector has no configured OAuth application. No authorization or data sync has occurred.",
              )
            }
          >
            <Icon name="integrations-plug" />
            Check connection availability
          </Button>
          <Link className="s-outline-link" href="/app/workflows">
            <Icon name="workflow-nodes" />
            View workflows
          </Link>
          <Notice>
            Reconnecting a provider never automatically resumes a paused
            campaign.
          </Notice>
        </Panel>
      </div>
    </div>
  );
}

function Knowledge({ segments }: { segments: string[] }) {
  const [tab, setTab] = useState("All sources");
  const [search, setSearch] = useState("");
  const records = useRecords("knowledge", {
    search,
    status: tab === "Archived" ? "Archived" : "",
    type:
      (
        {
          Documents: "Document",
          "Web sources": "Website",
          Notes: "Note",
        } as Record<string, string>
      )[tab] || "",
  });
  const items = records.items as Item[];
  const [drawer, setDrawer] = useState(false);
  const [mode, setMode] = useState("Upload");
  const [name, setName] = useState("");
  const [content, setContent] = useState("");
  const [selected, setSelected] = useState<Item | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const state = useAction();
  const input = useRef<HTMLInputElement>(null);
  const detail = useRecordDetail("knowledge", segments[1]);
  const source = segments[1] ? detail.record : selected;
  const shown = items.filter(
    (item) =>
      (tab === "All sources" ||
        (tab === "Archived"
          ? item.status === "Archived"
          : txt(item, "type") ===
            (
              {
                Documents: "Document",
                "Web sources": "Website",
                Notes: "Note",
              } as Record<string, string>
            )[tab])) &&
      item.name.toLowerCase().includes(search.toLowerCase()),
  );
  async function save(event: FormEvent) {
    event.preventDefault();
    const ok = await state.run(
      async () => {
        if (mode === "Upload") {
          if (!files.length) throw new Error("Choose at least one file.");
          for (const file of files) {
            if (file.size > 10 * 1024 * 1024)
              throw new Error(`${file.name} exceeds the 10 MB limit.`);
            const form = new FormData();
            form.set("file", file);
            await api("/knowledge/upload", { method: "POST", body: form });
          }
        } else
          await api("/knowledge", {
            method: "POST",
            body: JSON.stringify({
              name,
              content,
              type: "Note",
              status: "Ready",
            }),
          });
        await records.reload();
      },
      mode === "Upload"
        ? "Files uploaded. Check each source's processing status."
        : "Knowledge note saved.",
    );
    if (ok) {
      setFiles([]);
      setName("");
      setContent("");
      setDrawer(false);
    }
  }
  return (
    <div className="s-section">
      <PageHeader
        title="Give your agents the right context"
        description="Approved documents, case studies and answers in one searchable place."
      >
        <Button
          variant="secondary"
          onClick={() => {
            setMode("Note");
            setDrawer(true);
          }}
        >
          <Icon name="plus" />
          New note
        </Button>
        <Button
          onClick={() => {
            setMode("Upload");
            setDrawer(true);
          }}
        >
          <Icon name="upload" />
          Upload files
        </Button>
      </PageHeader>
      <Feedback state={state} />
      <Tabs
        values={[
          "All sources",
          "Documents",
          "Web sources",
          "Notes",
          "Archived",
        ]}
        value={tab}
        onChange={setTab}
      />
      <div className="s-toolbar">
        <Search
          value={search}
          setValue={setSearch}
          placeholder="Search knowledge sources…"
        />
        <Badge tone="muted">{records.total} sources</Badge>
      </div>
      <Loading
        loading={records.loading || detail.loading}
        error={records.error || detail.error}
        retry={() => {
          records.reload();
          detail.reload();
        }}
      />
      <div className="s-table-wrap">
        <table className="s-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Type</th>
              <th>Used by</th>
              <th>Version</th>
              <th>Status</th>
              <th>Updated</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((item) => (
              <tr key={item.id}>
                <td>
                  <button
                    className="s-cell-title"
                    onClick={() => setSelected(item)}
                  >
                    <span
                      className={`s-file-icon ${txt(item, "filename").endsWith(".pdf") ? "s-file-red" : ""}`}
                    >
                      <Icon name="proposal-document" size={25} />
                    </span>
                    <strong>{item.name}</strong>
                  </button>
                </td>
                <td>{txt(item, "type")}</td>
                <td>
                  <Badge tone="muted">Workspace</Badge>
                </td>
                <td>v{txt(item, "version", "1")}</td>
                <td>
                  <Status value={item.status} />
                </td>
                <td>{date(item.updated_at)}</td>
                <td>
                  <button
                    className="s-icon-button"
                    aria-label={`Review ${item.name}`}
                    onClick={() => setSelected(item)}
                  >
                    <Icon name="chevron-right" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!records.loading && !shown.length && (
          <EmptyState
            title="Add your company knowledge"
            description="Upload your company profile, service catalog or approved case studies so your team can reference them."
          />
        )}
      </div>
      <Pagination records={records} />
      <Notice>
        Sources become ready only when usable content is available. Agents can
        access only permitted workspace sources.
      </Notice>
      {drawer && (
        <Modal
          title={
            mode === "Upload" ? "Upload knowledge" : "Create knowledge note"
          }
          onClose={() => setDrawer(false)}
        >
          <form className="s-form" onSubmit={save}>
            {mode === "Upload" ? (
              <>
                <div
                  className="s-dropzone"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    setFiles(Array.from(event.dataTransfer.files));
                  }}
                >
                  <Icon name="upload" size={38} />
                  <h3>Drop documents or text files</h3>
                  <p>Up to 10 MB per file · PDF, DOCX, TXT, MD, CSV</p>
                  <input
                    ref={input}
                    type="file"
                    accept=".pdf,.docx,.txt,.md,.csv"
                    multiple
                    hidden
                    onChange={(event) =>
                      setFiles(Array.from(event.target.files || []))
                    }
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => input.current?.click()}
                  >
                    Choose files
                  </Button>
                </div>
                {files.map((file) => (
                  <div className="s-upload-file" key={file.name}>
                    <Icon name="proposal-document" />
                    <span>
                      {file.name}
                      <small>
                        {(file.size / 1024).toFixed(0)} KB · Ready to upload
                      </small>
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${file.name}`}
                      className="s-icon-button"
                      onClick={() =>
                        setFiles(files.filter((value) => value !== file))
                      }
                    >
                      <Icon name="close" />
                    </button>
                  </div>
                ))}
              </>
            ) : (
              <>
                <Field label="Note title">
                  <input
                    required
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={250}
                  />
                </Field>
                <Field label="Approved knowledge">
                  <textarea
                    required
                    rows={10}
                    value={content}
                    onChange={(event) => setContent(event.target.value)}
                    maxLength={20000}
                    placeholder="Add verified company information, FAQs or writing guidelines…"
                  />
                </Field>
              </>
            )}
            <Notice>
              All uploads remain in this workspace. Review extracted content
              before relying on it.
            </Notice>
            <Feedback state={state} />
            <Button
              disabled={state.busy || (mode === "Upload" && !files.length)}
            >
              {state.busy ? "Saving source…" : "Save source"}
            </Button>
          </form>
        </Modal>
      )}
      {source && (
        <Modal
          title={source.name}
          onClose={() => {
            setSelected(null);
            if (segments[1]) window.location.href = "/app/knowledge";
          }}
        >
          <div className="s-form">
            <div className="s-inline">
              <Status value={source.status} />
              <Badge tone="muted">{txt(source, "type")}</Badge>
              <span>v{txt(source, "version", "1")}</span>
            </div>
            <div className="s-source-content">
              {txt(
                source,
                "content",
                "No extracted text is available for this source. Review the original document before using it.",
              )}
            </div>
            <div className="s-detail-row">
              <span>Last updated</span>
              <strong>{date(source.updated_at)}</strong>
            </div>
            {txt(source, "filename") && (
              <a
                className="s-outline-link"
                href={`/api/v1/knowledge/${source.id}/download`}
              >
                <Icon name="download" />
                Download original
              </a>
            )}
            <Button
              variant="secondary"
              disabled={state.busy}
              onClick={() =>
                state.run(async () => {
                  await api(`/knowledge/${source.id}`, {
                    method: "PATCH",
                    headers: { "If-Match": String(source.version) },
                    body: JSON.stringify({
                      status:
                        source.status === "Archived"
                          ? txt(source, "content").trim()
                            ? "Ready"
                            : "In review"
                          : "Archived",
                    }),
                  });
                  setSelected(null);
                  await records.reload();
                  if (segments[1]) window.location.href = "/app/knowledge";
                }, "Source status updated.")
              }
            >
              {source.status === "Archived"
                ? "Restore source"
                : "Archive source"}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Calendar({ tasksOnly = false }: { tasksOnly?: boolean }) {
  const records = useRecords("tasks");
  const items = records.items as Item[];
  const [tab, setTab] = useState(tasksOnly ? "Tasks" : "Calendar");
  const [offset, setOffset] = useState(0);
  const [modal, setModal] = useState(false);
  const [edit, setEdit] = useState<Item | null>(null);
  const [form, setForm] = useState({
    name: "",
    due_date: "",
    company: "",
    type: "Task",
    priority: "Medium",
    description: "",
  });
  const state = useAction();
  const monday = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7) + offset * 7);
    return start;
  }, [offset]);
  const days = Array.from({ length: 5 }, (_, index) => {
    const value = new Date(monday);
    value.setDate(value.getDate() + index);
    return value;
  });
  const pending = items.filter(
    (item) => !["Completed", "Cancelled"].includes(item.status),
  );
  function open(item?: Item) {
    setEdit(item || null);
    setForm({
      name: item?.name || "",
      due_date: item?.due_date ? inputDate(item.due_date) : "",
      company: item ? txt(item, "company") : "",
      type: item ? txt(item, "type", "Task") : "Task",
      priority: item ? txt(item, "priority", "Medium") : "Medium",
      description: item ? txt(item, "description") : "",
    });
    setModal(true);
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    const ok = await state.run(async () => {
      await api(`/tasks${edit ? "/" + edit.id : ""}`, {
        method: edit ? "PATCH" : "POST",
        headers: edit ? { "If-Match": String(edit.version) } : undefined,
        body: JSON.stringify({
          ...form,
          due_date: form.due_date
            ? new Date(form.due_date + "+05:00").toISOString()
            : null,
        }),
      });
      await records.reload();
    }, "Task saved. No external invitation was sent.");
    if (ok) setModal(false);
  }
  async function toggle(item: Item) {
    await state.run(async () => {
      await api(`/tasks/${item.id}`, {
        method: "PATCH",
        headers: { "If-Match": String(item.version) },
        body: JSON.stringify({
          status: item.status === "Completed" ? "To do" : "Completed",
        }),
      });
      await records.reload();
    }, "Task updated.");
  }
  return (
    <div className="s-section">
      <PageHeader
        title="Make the next step happen"
        description="Keep meetings, tasks and follow-ups in sync so deals keep moving."
      />
      <Tabs
        values={["Calendar", "Tasks", "Booking links"]}
        value={tab}
        onChange={setTab}
      />
      <Feedback state={state} />
      <div className="s-toolbar">
        <div className="s-inline">
          <Button
            variant="secondary"
            aria-label="Previous week"
            onClick={() => setOffset(offset - 1)}
          >
            <Icon name="arrow-left" />
          </Button>
          <h2>
            {monday.toLocaleDateString("en-US", {
              month: "long",
              year: "numeric",
            })}
          </h2>
          <Button
            variant="secondary"
            aria-label="Next week"
            onClick={() => setOffset(offset + 1)}
          >
            <Icon name="chevron-right" />
          </Button>
          <Button variant="secondary" onClick={() => setOffset(0)}>
            Today
          </Button>
          <span className="s-muted">Asia/Karachi · UTC+5</span>
        </div>
        <Button onClick={() => open()}>
          <Icon name="plus" />
          New task
        </Button>
      </div>
      <Loading {...records} retry={records.reload} />
      {tab === "Calendar" ? (
        <div className="s-calendar-layout">
          <div className="s-calendar-wrap">
            <div className="s-calendar-head">
              <span />
              {days.map((day) => (
                <strong key={day.toISOString()}>
                  {day.toLocaleDateString("en-US", {
                    weekday: "short",
                    day: "numeric",
                  })}
                </strong>
              ))}
            </div>
            <div className="s-calendar-grid">
              {Array.from({ length: 9 }, (_, index) => (
                <div className="s-calendar-hour" key={index}>
                  <span>{String(index + 9).padStart(2, "0")}:00</span>
                  {days.map((day) => (
                    <div key={day.toISOString()} />
                  ))}
                </div>
              ))}
              {pending
                .filter(
                  (item) =>
                    item.due_date &&
                    new Date(String(item.due_date)) >= days[0] &&
                    new Date(String(item.due_date)) <
                      new Date(days[4].getTime() + 86400000),
                )
                .map((item) => {
                  const value = new Date(String(item.due_date));
                  const pkt = new Date(
                    value.toLocaleString("en-US", { timeZone: "Asia/Karachi" }),
                  );
                  const day = (pkt.getDay() + 6) % 7;
                  const hour = pkt.getHours();
                  return day < 5 && hour >= 9 && hour < 18 ? (
                    <button
                      key={item.id}
                      className={`s-calendar-event ${txt(item, "priority") === "High" ? "s-event-amber" : ""}`}
                      style={{
                        left: `calc(54px + (100% - 54px) * ${day} / 5 + 5px)`,
                        top: `${(hour - 9 + pkt.getMinutes() / 60) * 64 + 3}px`,
                        width: "calc((100% - 54px) / 5 - 10px)",
                      }}
                      onClick={() => open(item)}
                    >
                      <strong>{item.name}</strong>
                      <span>
                        {pkt.toLocaleTimeString("en-US", {
                          hour: "2-digit",
                          minute: "2-digit",
                          hour12: false,
                        })}{" "}
                        · {txt(item, "type")}
                      </span>
                      <small>{txt(item, "company")}</small>
                    </button>
                  ) : null;
                })}
            </div>
          </div>
          <div className="s-side-stack">
            <Panel
              title="Tasks due"
              action={<Badge tone="amber">{pending.length} open</Badge>}
            >
              {pending.slice(0, 6).map((item) => (
                <div className="s-task-row" key={item.id}>
                  <input
                    aria-label={`Complete ${item.name}`}
                    type="checkbox"
                    checked={false}
                    onChange={() => toggle(item)}
                  />
                  <button onClick={() => open(item)}>
                    <strong>{item.name}</strong>
                    <small>
                      {txt(item, "company")} · {txt(item, "type")}
                    </small>
                  </button>
                  <span>{date(item.due_date)}</span>
                </div>
              ))}
              {!pending.length && (
                <p>No outstanding tasks. You’re all caught up.</p>
              )}
            </Panel>
            <Panel title="Booking link">
              <div className="s-booking-icon">
                <Icon name="calendar" size={28} />
              </div>
              <h3>Discovery call · 30 min</h3>
              <p>
                A focused call to understand goals, requirements and next steps.
              </p>
              <Notice tone="amber">
                Connect a calendar provider to publish availability and accept
                bookings.
              </Notice>
              <Link className="s-outline-link" href="/app/integrations">
                Set up calendar <Icon name="arrow-right" size={18} />
              </Link>
            </Panel>
          </div>
        </div>
      ) : tab === "Tasks" ? (
        <div className="s-table-wrap">
          <table className="s-table">
            <thead>
              <tr>
                <th>Task</th>
                <th>Client</th>
                <th>Type</th>
                <th>Due date</th>
                <th>Priority</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div className="s-inline">
                      <input
                        aria-label={`Complete ${item.name}`}
                        type="checkbox"
                        checked={item.status === "Completed"}
                        onChange={() => toggle(item)}
                      />
                      <button
                        className="s-text-button"
                        onClick={() => open(item)}
                      >
                        {item.name}
                      </button>
                    </div>
                  </td>
                  <td>{txt(item, "company")}</td>
                  <td>{txt(item, "type")}</td>
                  <td>{date(item.due_date)}</td>
                  <td>
                    <Badge
                      tone={
                        /High|Urgent/.test(txt(item, "priority"))
                          ? "amber"
                          : "muted"
                      }
                    >
                      {txt(item, "priority")}
                    </Badge>
                  </td>
                  <td>
                    <Status value={item.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!items.length && (
            <EmptyState
              title="No tasks yet"
              description="Create a task to keep your next client step on track."
            />
          )}
        </div>
      ) : (
        <Panel
          title="Your booking availability"
          description="Publish real availability after connecting a calendar."
        >
          <Notice>
            Booking links are not active until a calendar connection and
            availability policy have been configured.
          </Notice>
          <Link className="s-outline-link" href="/app/integrations">
            Connect a calendar <Icon name="arrow-right" />
          </Link>
        </Panel>
      )}
      {tab !== "Booking links" && <Pagination records={records} />}
      {modal && (
        <Modal
          title={edit ? "Edit task" : "Create a task"}
          onClose={() => setModal(false)}
        >
          <form className="s-form" onSubmit={save}>
            <Field label="Task title">
              <input
                required
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
              />
            </Field>
            <div className="s-grid-two">
              <Field label="Type">
                <select
                  value={form.type}
                  onChange={(event) =>
                    setForm({ ...form, type: event.target.value })
                  }
                >
                  {["Task", "Meeting", "Follow-up", "Review"].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </Field>
              <Field label="Priority">
                <select
                  value={form.priority}
                  onChange={(event) =>
                    setForm({ ...form, priority: event.target.value })
                  }
                >
                  {["Low", "Medium", "High", "Urgent"].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Date and time (Asia/Karachi)">
              <input
                type="datetime-local"
                value={form.due_date}
                onChange={(event) =>
                  setForm({ ...form, due_date: event.target.value })
                }
              />
            </Field>
            <Field label="Client / company">
              <input
                value={form.company}
                onChange={(event) =>
                  setForm({ ...form, company: event.target.value })
                }
              />
            </Field>
            <Field label="Notes">
              <textarea
                rows={3}
                value={form.description}
                onChange={(event) =>
                  setForm({ ...form, description: event.target.value })
                }
              />
            </Field>
            <Feedback state={state} />
            <Button disabled={state.busy}>
              {state.busy ? "Saving…" : "Save task"}
            </Button>
          </form>
        </Modal>
      )}
    </div>
  );
}

type AnalyticsData = {
  period_days?: number;
  counts: Record<string, number>;
  statuses: Record<string, Record<string, number>>;
  stats: Record<string, number>;
  pipeline: { stage: string; count: number }[];
  lead_trend: { date: string; count: number }[];
  source_stats?: {
    source: string;
    leads: number;
    qualified: number;
    pipeline_value?: number;
  }[];
};
function Analytics() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("Overview");
  const [period, setPeriod] = useState("30");
  const campaigns = useRecords("campaigns");
  const campaignItems = campaigns.items as Item[];
  function load() {
    setLoading(true);
    setError("");
    api<AnalyticsData>(`/analytics?days=${period}`)
      .then(setData)
      .catch((error) => setError(error.message))
      .finally(() => setLoading(false));
  }
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    api<AnalyticsData>(`/analytics?days=${period}`)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((error) => {
        if (!cancelled) setError(error.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [period]);
  const stats = data?.stats || {};
  const qualified = stats.qualified_leads || 0;
  const meetings = stats.meetings || 0;
  const replies = stats.replies || 0;
  const value = stats.pipeline_value || 0;
  const cutoff = Date.now() - Number(period) * 86400000;
  const trend = data?.lead_trend || [];
  const buckets = Array.from({ length: 7 }, (_, index) => {
    const end = cutoff + ((Number(period) * 86400000) / 7) * (index + 1);
    return trend
      .filter((point) => new Date(point.date).getTime() <= end)
      .reduce((total, point) => total + point.count, 0);
  });
  const max = Math.max(...buckets, 1);
  const points = buckets
    .map((count, index) => `${44 + index * 90},${218 - (count / max) * 170}`)
    .join(" ");
  const metrics = [
    {
      label: "Qualified leads",
      value: String(qualified),
      detail: "Current qualified stage",
    },
    {
      label: "Replies",
      value: String(replies),
      detail: "Recorded inbox threads",
    },
    {
      label: "Meetings",
      value: String(meetings),
      detail: "Workspace meeting records",
    },
    { label: "Open pipeline", value: money(value), detail: "Open deal value" },
  ];
  return (
    <div className="s-section">
      <PageHeader
        title="See what’s moving your pipeline"
        description="Track acquisition, outreach and revenue across your workspace."
      >
        <select
          aria-label="Reporting period"
          value={period}
          onChange={(event) => setPeriod(event.target.value)}
          className="s-select"
        >
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
        </select>
        <Button
          disabled={!data}
          onClick={() =>
            exportRows(
              "clientos-analytics.csv",
              metrics.map((metric) => ({
                id: metric.label,
                name: metric.label,
                status: "",
                metric: metric.label,
                value: metric.value,
                scope: `Records created in last ${period} days`,
              })),
              ["metric", "value", "scope"],
            )
          }
        >
          <Icon name="download" />
          Export report
        </Button>
      </PageHeader>
      <Tabs
        values={[
          "Overview",
          "Acquisition",
          "Outreach",
          "Revenue",
          "Agent usage",
        ]}
        value={tab}
        onChange={setTab}
      />
      <div className="s-stats">
        {metrics.map((metric) => (
          <StatCard key={metric.label} {...metric} />
        ))}
      </div>
      <Loading loading={loading} error={error} retry={load} />
      <p className="s-report-scope">
        Report scope: records created in the last {data?.period_days || period}{" "}
        days. Current statuses and values are shown for that cohort.
      </p>
      {tab === "Agent usage" ? (
        <AgentUsage />
      ) : (
        <>
          <div className="s-analytics-grid">
            <Panel
              title={
                tab === "Revenue" ? "Pipeline by stage" : "New leads over time"
              }
              description={
                tab === "Revenue"
                  ? "Deal counts by current stage"
                  : `Cumulative lead creation · Last ${period} days`
              }
            >
              {tab === "Revenue" ? (
                <div className="s-stage-bars">
                  {(data?.pipeline || []).map((stage) => (
                    <div className="s-stage-bar" key={stage.stage}>
                      <span>{stage.stage}</span>
                      <div>
                        <i
                          style={{
                            width: `${(stage.count / Math.max(...(data?.pipeline || []).map((item) => item.count), 1)) * 100}%`,
                          }}
                        />
                      </div>
                      <strong>{stage.count}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <svg
                  className="s-line-chart"
                  viewBox="0 0 640 260"
                  role="img"
                  aria-label={`${stats.total_leads || 0} leads created in the selected period`}
                >
                  <defs>
                    <linearGradient
                      id="s-chart-fill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#5be3a1" stopOpacity=".24" />
                      <stop offset="100%" stopColor="#5be3a1" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {[0, 1, 2, 3, 4].map((index) => (
                    <g key={index}>
                      <line
                        x1="44"
                        y1={48 + index * 42.5}
                        x2="600"
                        y2={48 + index * 42.5}
                        stroke="#2b3d33"
                      />
                      <text
                        x="8"
                        y={53 + index * 42.5}
                        fill="#ADBC9F"
                        fontSize="11"
                      >
                        {Math.round(max * (1 - index / 4))}
                      </text>
                    </g>
                  ))}
                  <polygon
                    points={`44,218 ${points} 584,218`}
                    fill="url(#s-chart-fill)"
                  />
                  <polyline
                    points={points}
                    fill="none"
                    stroke="#5be3a1"
                    strokeWidth="3"
                    strokeLinejoin="round"
                  />
                  {buckets.map((count, index) => (
                    <g key={index}>
                      <circle
                        cx={44 + index * 90}
                        cy={218 - (count / max) * 170}
                        r="4"
                        fill="#5be3a1"
                      />
                      <text
                        x={30 + index * 90}
                        y="245"
                        fill="#ADBC9F"
                        fontSize="10"
                      >
                        {new Date(
                          cutoff +
                            ((Number(period) * 86400000) / 7) * (index + 1),
                        ).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </text>
                    </g>
                  ))}
                </svg>
              )}
              <div className="s-chart-legend">
                <i />
                {tab === "Revenue" ? "Deals" : "New leads"}
                <span>Server-aggregated workspace records</span>
              </div>
            </Panel>
            <Panel title="Leads → Replies → Meetings → Deals">
              <div className="s-funnel">
                {[
                  ["Leads", qualified],
                  ["Replies", replies],
                  ["Meetings", meetings],
                  ["Deals", data?.statuses?.deals?.Won || 0],
                ].map(([label, count], index) => (
                  <div key={label} className="s-funnel-row">
                    <div
                      style={{
                        width: `${100 - index * 17}%`,
                        opacity: 0.7 + index * 0.1,
                      }}
                    >
                      {label}
                    </div>
                    <strong>{count}</strong>
                  </div>
                ))}
              </div>
              <p className="s-funnel-note">
                Stage totals are independent record counts, not a tracked
                conversion rate.
              </p>
            </Panel>
          </div>
          <div className="s-analytics-grid">
            <Panel
              title={
                tab === "Outreach"
                  ? "Campaign activity"
                  : "Pipeline attribution"
              }
              description={
                tab === "Outreach"
                  ? "Up to 100 most recent campaigns · All time"
                  : "First recorded source · A reporting rule, not proof of causation."
              }
            >
              <div className="s-table-wrap">
                <table className="s-table">
                  <thead>
                    <tr>
                      <th>{tab === "Outreach" ? "Campaign" : "Source"}</th>
                      <th>{tab === "Outreach" ? "Sent" : "Leads"}</th>
                      <th>{tab === "Outreach" ? "Replies" : "Qualified"}</th>
                      <th>{tab === "Outreach" ? "Meetings" : "Pipeline"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tab === "Outreach"
                      ? campaignItems.map((item) => (
                          <tr key={item.id}>
                            <td>{item.name}</td>
                            <td>{num(item, "sent")}</td>
                            <td>{num(item, "replies")}</td>
                            <td>{num(item, "meetings")}</td>
                          </tr>
                        ))
                      : (data?.source_stats || []).map((source) => (
                          <tr key={source.source}>
                            <td>{source.source}</td>
                            <td>{source.leads}</td>
                            <td>{source.qualified}</td>
                            <td>{money(source.pipeline_value || 0)}</td>
                          </tr>
                        ))}
                  </tbody>
                </table>
                {tab !== "Outreach" &&
                  !data?.source_stats?.length &&
                  !loading && (
                    <div className="s-empty-small">
                      No source records in this period.
                    </div>
                  )}
              </div>
            </Panel>
            <Panel title="Your pipeline at a glance">
              <ul className="s-insights">
                <li>{qualified} leads are currently qualified.</li>
                <li>{replies} reply threads are recorded in the workspace.</li>
                <li>{meetings} meetings were created in this period.</li>
                <li>
                  {money(value)} is currently in open deals in this cohort.
                </li>
              </ul>
              <Link className="s-outline-link" href="/app/leads">
                <Icon name="external-link" size={18} />
                View underlying records
              </Link>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
function AgentUsage() {
  const records = useRecords("agents");
  return (
    <Panel
      title="Agent run inventory"
      description="Run counts from saved agent records. Provider billing is not connected."
    >
      <div className="s-table-wrap">
        <table className="s-table">
          <thead>
            <tr>
              <th>Agent</th>
              <th>Provider</th>
              <th>Runs</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {(records.items as Item[]).map((item) => (
              <tr key={item.id}>
                <td>{item.name}</td>
                <td>
                  {txt(item, "provider", "Not configured") || "Not configured"}
                </td>
                <td>{num(item, "runs")}</td>
                <td>
                  <Status value={item.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination records={records} />
    </Panel>
  );
}

const settingsNav = [
  ["workspace", "General", "settings-gear"],
  ["brand", "Brand", "layers"],
  ["team", "Members", "users-leads"],
  ["roles", "Roles", "shield-security"],
  ["security", "Security", "lock"],
  ["notifications", "Notifications", "notification-bell"],
  ["ai", "AI providers", "ai-sparkles"],
  ["outreach", "Outreach controls", "send-outreach"],
  ["billing", "Billing", "billing-wallet"],
  ["usage", "Usage", "analytics-bars"],
  ["audit", "Audit log", "clock"],
];
function WorkspaceSettings({ segments }: { segments: string[] }) {
  const selected = segments[1] || "workspace";
  const [settings, setSettings] = useState<Settings | null>(null);
  const state = useAction();
  const [error, setError] = useState("");
  const load = () =>
    api<Settings>("/settings")
      .then(setSettings)
      .catch((error) => setError(error.message));
  useEffect(() => {
    load();
  }, []);
  const update = (key: keyof Settings, value: unknown) =>
    setSettings((previous) =>
      previous ? { ...previous, [key]: value } : previous,
    );
  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (!settings) return;
    await state.run(async () => {
      const result = await api<Settings>("/settings", {
        method: "PATCH",
        body: JSON.stringify(settings),
      });
      setSettings(result);
      window.dispatchEvent(new Event("clientos:settings-updated"));
    });
  }
  return (
    <div className="s-section">
      <PageHeader
        title={
          /outreach|suppression|audit|data-requests/.test(selected)
            ? "Outreach controls and activity"
            : "Workspace settings"
        }
        description={
          /outreach|suppression|audit|data-requests/.test(selected)
            ? "Manage contact suppressions, sender details and a complete audit of changes."
            : "Manage your workspace, team, permissions and billing."
        }
      >
        <div className="s-workspace-label">
          <Icon name="catalog-box" />
          {settings?.workspace_name || "Workspace"}
          <span />
          {settings?.timezone || "Asia/Karachi"}
        </div>
      </PageHeader>
      <div className="s-settings-layout">
        <nav className="s-settings-nav" aria-label="Settings navigation">
          {settingsNav.map(([path, label, icon]) => (
            <Link
              key={path}
              href={`/app/settings/${path}`}
              className={
                selected === path ||
                (path === "outreach" &&
                  /suppression|data-requests/.test(selected))
                  ? "s-active"
                  : ""
              }
            >
              <Icon name={icon} size={19} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="s-settings-body">
          <Feedback state={state} />
          {error && (
            <Notice tone="red">
              {error}
              <button onClick={load} className="s-text-button">
                Retry
              </button>
            </Notice>
          )}
          {selected === "team" ||
          selected === "members" ||
          selected === "roles" ? (
            <Members roles={selected === "roles"} />
          ) : selected === "billing" ||
            selected === "usage" ||
            selected === "invoices" ? (
            <Billing
              settings={settings}
              update={update}
              save={save}
              state={state}
              usageOnly={selected === "usage"}
            />
          ) : selected === "ai" ||
            selected === "routing" ||
            selected === "ai-routing" ? (
            <AISettings
              settings={settings}
              update={update}
              save={save}
              state={state}
            />
          ) : /outreach|suppression|audit|data-requests/.test(selected) ? (
            <Outreach
              selected={selected}
              settings={settings}
              update={update}
              save={save}
              state={state}
            />
          ) : selected === "security" ? (
            <Security />
          ) : selected === "notifications" ? (
            <Panel
              title="Notification preferences"
              description="Choose which workspace updates are enabled."
            >
              <Toggle
                label="Workspace notifications"
                description="Receive activity notifications inside your workspace."
                checked={settings?.notifications || false}
                onChange={(value) => update("notifications", value)}
              />
              <Button disabled={state.busy || !settings} onClick={() => save()}>
                Save preferences
              </Button>
            </Panel>
          ) : (
            <form className="s-form" onSubmit={save}>
              <Panel
                title={
                  selected === "brand"
                    ? "Brand and sender identity"
                    : selected === "profile"
                      ? "Your workspace profile"
                      : "Workspace details"
                }
                description="These defaults apply to new workspace activity."
              >
                <div className="s-workspace-avatar">
                  <span>
                    {initial(settings?.workspace_name || "Workspace")}
                  </span>
                  <div>
                    <strong>{settings?.workspace_name}</strong>
                    <small>Workspace identity</small>
                  </div>
                </div>
                <div className="s-grid-two">
                  <Field label="Workspace name">
                    <input
                      required
                      minLength={2}
                      maxLength={160}
                      value={settings?.workspace_name || ""}
                      onChange={(event) =>
                        update("workspace_name", event.target.value)
                      }
                    />
                  </Field>
                  <Field label="Timezone">
                    <select
                      value={settings?.timezone || "Asia/Karachi"}
                      onChange={(event) =>
                        update("timezone", event.target.value)
                      }
                    >
                      {[
                        "Asia/Karachi",
                        "UTC",
                        "America/New_York",
                        "America/Los_Angeles",
                        "Europe/London",
                        "Asia/Dubai",
                        "Asia/Singapore",
                      ].map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Sender name">
                    <input
                      value={settings?.sender_name || ""}
                      onChange={(event) =>
                        update("sender_name", event.target.value)
                      }
                    />
                  </Field>
                  <Field label="Sender email">
                    <input
                      type="email"
                      value={settings?.sender_email || ""}
                      onChange={(event) =>
                        update("sender_email", event.target.value || null)
                      }
                    />
                  </Field>
                </div>
                <Field label="Business postal address">
                  <textarea
                    rows={3}
                    value={settings?.postal_address || ""}
                    onChange={(event) =>
                      update("postal_address", event.target.value)
                    }
                  />
                </Field>
              </Panel>
              <Notice>
                Changing the timezone changes display and future scheduling
                defaults. Historical timestamps retain their original instant.
              </Notice>
              <div className="s-form-footer">
                <Button disabled={state.busy || !settings}>
                  {state.busy ? "Saving…" : "Save changes"}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
function Toggle({
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className="s-toggle-row">
      <span>
        <strong>{label}</strong>
        <small>{description}</small>
      </span>
      <input
        type="checkbox"
        role="switch"
        disabled={disabled}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="s-toggle-track" />
    </label>
  );
}

function Members({ roles }: { roles: boolean }) {
  const [members, setMembers] = useState<Item[]>([]);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Item | null>(null);
  const [role, setRole] = useState("member");
  const state = useAction();
  const load = () =>
    api<{ items: Item[] }>("/members")
      .then((data) => setMembers(data.items))
      .catch((error) => setError(error.message));
  useEffect(() => {
    load();
  }, []);
  const rolesList = ["owner", "admin", "manager", "member", "viewer"];
  return (
    <>
      <div className="s-subhead">
        <div>
          <h2>{roles ? "Roles and permissions" : "People and permissions"}</h2>
          <p>Manage workspace members and their access.</p>
        </div>
        <Link className="s-outline-link" href="/app/settings/security">
          <Icon name="shield-security" />
          Security settings
        </Link>
      </div>
      <Tabs
        values={["Members", "Roles"]}
        value={roles ? "Roles" : "Members"}
        onChange={(value) => {
          window.location.href = `/app/settings/${value === "Roles" ? "roles" : "team"}`;
        }}
      />
      <Feedback state={state} />
      {error && (
        <Notice tone="red">
          {error}
          <button className="s-text-button" onClick={load}>
            Retry
          </button>
        </Notice>
      )}
      {roles ? (
        <div className="s-role-grid">
          {rolesList.map((value, index) => (
            <Panel title={value[0].toUpperCase() + value.slice(1)} key={value}>
              <Badge tone="muted">Built-in role</Badge>
              <p>
                {
                  [
                    "Full workspace administration, ownership and access control.",
                    "Manage workspace data and settings; owner approval is required for role changes.",
                    "Manage records, approve requests and review audit history.",
                    "Manage assigned records, draft campaigns and request review.",
                    "Read workspace records without changing or launching actions.",
                  ][index]
                }
              </p>
              <div className="s-role-count">
                {
                  members.filter(
                    (member) => txt(member, "role").toLowerCase() === value,
                  ).length
                }{" "}
                members
              </div>
            </Panel>
          ))}
        </div>
      ) : (
        <>
          <div className="s-table-wrap">
            <table className="s-table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {members.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <div className="s-member">
                        <span className="s-avatar">{initial(member.name)}</span>
                        <span>
                          <strong>{member.name}</strong>
                          <small>{txt(member, "email")}</small>
                        </span>
                      </div>
                    </td>
                    <td>
                      <Badge tone="muted">{txt(member, "role")}</Badge>
                    </td>
                    <td>
                      <Badge tone="green">Active</Badge>
                    </td>
                    <td>
                      <button
                        className="s-icon-button"
                        aria-label={`Edit role for ${member.name}`}
                        disabled={txt(member, "role") === "owner"}
                        onClick={() => {
                          setSelected(member);
                          setRole(txt(member, "role", "member"));
                        }}
                      >
                        <Icon name="edit-pencil" size={18} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!members.length && !error && (
              <div className="s-loading">Loading members…</div>
            )}
          </div>
          <Notice>
            Workspace invitations require an email delivery service. Existing
            member roles can be managed here.
          </Notice>
        </>
      )}
      {selected && (
        <Modal title="Edit role" onClose={() => setSelected(null)}>
          <div className="s-form">
            <div className="s-member">
              <span className="s-avatar">{initial(selected.name)}</span>
              <span>
                <strong>{selected.name}</strong>
                <small>{txt(selected, "email")}</small>
              </span>
            </div>
            <Field label="Role">
              <select
                value={role}
                onChange={(event) => setRole(event.target.value)}
              >
                {["admin", "manager", "member", "viewer"].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </Field>
            <h3>Capabilities</h3>
            {[
              ["Leads", "Access workspace contacts"],
              ["Campaigns", "Create and manage draft campaigns"],
              ["Approvals", "Review versioned requests"],
              ["Settings", "Manage workspace configuration"],
            ].map(([title, description], index) => (
              <div className="s-capability" key={title}>
                <Icon
                  name={
                    [
                      "users-leads",
                      "send-outreach",
                      "approval-check-circle",
                      "settings-gear",
                    ][index]
                  }
                />
                <span>
                  <strong>{title}</strong>
                  <small>{description}</small>
                </span>
                <Badge
                  tone={
                    role === "viewer" ||
                    (index === 3
                      ? role !== "admin"
                      : index === 2
                        ? !["admin", "manager"].includes(role)
                        : false)
                      ? "muted"
                      : "green"
                  }
                >
                  {role === "viewer"
                    ? "View"
                    : (
                          index === 3
                            ? role !== "admin"
                            : index === 2
                              ? !["admin", "manager"].includes(role)
                              : false
                        )
                      ? "Restricted"
                      : "Manage"}
                </Badge>
              </div>
            ))}
            <Notice>
              Permissions apply only after the server confirms the role change.
            </Notice>
            <Feedback state={state} />
            <Button
              disabled={state.busy}
              onClick={async () => {
                const ok = await state.run(async () => {
                  await api(`/members/${selected.id}`, {
                    method: "PATCH",
                    body: JSON.stringify({ role }),
                  });
                  await load();
                });
                if (ok) setSelected(null);
              }}
            >
              Save changes
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}

type SettingsSectionProps = {
  settings: Settings | null;
  update: (key: keyof Settings, value: unknown) => void;
  save: (event?: FormEvent) => Promise<void>;
  state: ReturnType<typeof useAction>;
};
function Billing({
  settings,
  update,
  save,
  state,
  usageOnly,
}: SettingsSectionProps & { usageOnly: boolean }) {
  const [preview, setPreview] = useState(false);
  const [plan, setPlan] = useState("Scale");
  const [action, setAction] = useState("");
  return (
    <>
      <div className="s-subhead">
        <div>
          <h2>{usageOnly ? "Usage and limits" : "Billing and usage"}</h2>
          <p>Plan configuration and budget planning.</p>
        </div>
        <Badge tone="muted">No billing provider connected</Badge>
      </div>
      <div className="s-plan-card">
        <div className="s-plan-icon">
          <Icon name="layers" size={36} />
        </div>
        <div>
          <h2>{settings?.plan || "Growth"}</h2>
          <p>Scale client acquisition with a coordinated workspace.</p>
          <div className="s-inline">
            <Badge tone="muted">Workspace plan</Badge>
            <Badge tone="muted">Billing not active</Badge>
          </div>
        </div>
        <div className="s-plan-actions">
          <strong>Not subscribed</strong>
          <Link href="/pricing" className="s-outline-link">
            Compare plans <Icon name="arrow-right" />
          </Link>
        </div>
      </div>
      <div className="s-grid-two">
        <Panel
          title="Workspace usage"
          description="Provider usage is available after a service is connected."
        >
          {[
            ["AI credits", "No metered usage", "layers"],
            ["Team seats", "Manage members", "users-leads"],
            ["Knowledge sources", "View source library", "database-crm"],
          ].map(([title, description, icon]) => (
            <div className="s-usage-row" key={title}>
              <Icon name={icon} size={27} />
              <div>
                <strong>{title}</strong>
                <div className="s-progress">
                  <span style={{ width: "0%" }} />
                </div>
                <small>{description}</small>
              </div>
              <span>—</span>
            </div>
          ))}
        </Panel>
        <Panel
          title="Budget planning"
          description="Save a planning target. Provider usage metering and budget enforcement are not configured."
        >
          <Field label="Monthly AI budget target (USD)">
            <input
              type="number"
              min={0}
              max={100000}
              value={settings?.monthly_ai_budget || 0}
              onChange={(event) =>
                update("monthly_ai_budget", Number(event.target.value))
              }
            />
          </Field>
          <Toggle
            label="Human approval required"
            description="Require review before outbound actions."
            checked={settings?.require_approval ?? true}
            onChange={(value) => update("require_approval", value)}
          />
          <Button disabled={state.busy || !settings} onClick={() => save()}>
            Save preferences
          </Button>
        </Panel>
        <Panel title="Billing details">
          <div className="s-detail-row">
            <Icon name="catalog-box" />
            <span>{settings?.workspace_name}</span>
            <Badge tone="muted">Workspace</Badge>
          </div>
          <div className="s-detail-row">
            <Icon name="billing-wallet" />
            <span>Payment method</span>
            <strong>Not configured</strong>
          </div>
          <h3>Invoices</h3>
          <div className="s-empty-small">
            <Icon name="proposal-document" size={32} />
            <p>No invoices have been issued.</p>
            <small>Invoices will appear after billing is configured.</small>
          </div>
        </Panel>
        <Panel
          title="Review plan changes before confirming"
          description="Preview workspace plan options. No charge or subscription change occurs."
        >
          <Field label="Preview plan">
            <select
              value={plan}
              onChange={(event) => setPlan(event.target.value)}
            >
              {["Starter", "Growth", "Scale"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </Field>
          <div className="s-detail-row">
            <span>Current configuration</span>
            <strong>{settings?.plan}</strong>
          </div>
          <div className="s-detail-row">
            <span>Selected plan</span>
            <strong>{plan}</strong>
          </div>
          <Notice>
            Prices, entitlements and payment terms require a configured billing
            provider.
          </Notice>
          <Button onClick={() => setPreview(true)}>Preview changes</Button>
        </Panel>
      </div>
      {action && <Notice>{action}</Notice>}
      {preview && (
        <Modal title={`Preview ${plan} plan`} onClose={() => setPreview(false)}>
          <div className="s-form">
            <Badge tone="amber">Preview only</Badge>
            <h3>
              {settings?.plan} → {plan}
            </h3>
            <p>
              This deployment has no billing connection. No payment method will
              be charged and no subscription will be created.
            </p>
            <Notice>
              Changing this workspace label does not purchase plan entitlements.
            </Notice>
            <Button
              variant="secondary"
              onClick={() => {
                setPreview(false);
                setAction(
                  "Plan preview closed. Your workspace plan is unchanged.",
                );
              }}
            >
              Keep current plan
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}

function AISettings({ settings, update, save, state }: SettingsSectionProps) {
  const [selected, setSelected] = useState(settings?.ai_provider || "OpenAI");
  const [message, setMessage] = useState("");
  const providers = ["OpenAI", "Anthropic", "Google", "Qwen", "DeepSeek"];
  return (
    <>
      <div className="s-subhead">
        <div>
          <h2>Choose how your AI runs</h2>
          <p>Configure provider preferences, model routes and usage limits.</p>
        </div>
      </div>
      <div className="s-ai-providers">
        {providers.map((provider, index) => (
          <button
            key={provider}
            className={`s-ai-provider ${selected === provider ? "s-selected" : ""}`}
            onClick={() => {
              setSelected(provider);
              update("ai_provider", provider);
            }}
          >
            <span className={`s-ai-symbol s-ai-symbol-${index}`}>
              {["◉", "AⅠ", "G", "✦", "≋"][index]}
            </span>
            <strong>{provider}</strong>
            <Badge tone="amber">Not configured</Badge>
            <span className="s-ai-configure">Configure</span>
          </button>
        ))}
      </div>
      <div className="s-grid-two">
        <Panel
          title="Default model route"
          description="Save routing preferences for a provider configured by your administrator."
        >
          <form className="s-form" onSubmit={save}>
            <Field label="Provider">
              <select
                value={settings?.ai_provider || "Not configured"}
                onChange={(event) => update("ai_provider", event.target.value)}
              >
                <option>Not configured</option>
                {providers.map((provider) => (
                  <option key={provider}>{provider}</option>
                ))}
                <option>Custom endpoint</option>
              </select>
            </Field>
            <Field label="Model ID">
              <input
                placeholder="Enter an available model ID"
                value={settings?.ai_model || ""}
                onChange={(event) => update("ai_model", event.target.value)}
              />
            </Field>
            <Field label="Fallback provider">
              <select
                value={settings?.fallback_provider || "None"}
                onChange={(event) =>
                  update("fallback_provider", event.target.value)
                }
              >
                <option>None</option>
                {providers.map((provider) => (
                  <option key={provider}>{provider}</option>
                ))}
              </select>
            </Field>
            <Field label="Monthly budget target (USD)">
              <input
                type="number"
                min={0}
                max={100000}
                value={settings?.monthly_ai_budget || 0}
                onChange={(event) =>
                  update("monthly_ai_budget", Number(event.target.value))
                }
              />
            </Field>
            <Notice>
              Model capabilities are unverified. Saving a preference does not
              enable external model execution. The budget is a planning value,
              not an enforced spending cap.
            </Notice>
            <Button disabled={state.busy || !settings}>
              {state.busy ? "Saving…" : "Save routing preferences"}
            </Button>
          </form>
        </Panel>
        <Panel
          title={`${selected === "Not configured" ? "Provider" : selected} connection`}
          description="Keep provider secrets in the deployment secret store."
        >
          <div className="s-empty-small">
            <Icon name="lock" size={38} />
            <h3>No verified credential</h3>
            <p>
              No provider API key is stored in this browser or workspace
              settings.
            </p>
          </div>
          <div className="s-capability">
            <Icon name="shield-security" />
            <span>
              <strong>Data handling</strong>
              <small>
                Review provider policies and workspace permission scopes before
                enabling.
              </small>
            </span>
          </div>
          <div className="s-detail-row">
            <span>Structured output</span>
            <Badge tone="muted">Unverified</Badge>
          </div>
          <div className="s-detail-row">
            <span>Tool use</span>
            <Badge tone="muted">Unverified</Badge>
          </div>
          <div className="s-detail-row">
            <span>Embeddings</span>
            <Badge tone="muted">Unverified</Badge>
          </div>
          <Button
            variant="secondary"
            onClick={() =>
              setMessage(
                "No provider adapter and secret are configured for this deployment. A live connection test cannot run yet.",
              )
            }
          >
            Check connection
          </Button>
          {message && <Notice tone="amber">{message}</Notice>}
        </Panel>
      </div>
    </>
  );
}

function Outreach({
  selected,
  settings,
  update,
  save,
  state,
}: SettingsSectionProps & { selected: string }) {
  const initialTab =
    selected === "audit"
      ? "Audit history"
      : selected === "suppression" || selected === "suppressions"
        ? "Suppression list"
        : selected === "data-requests"
          ? "Data requests"
          : "Rules";
  const [tab, setTab] = useState(initialTab);
  useEffect(() => setTab(initialTab), [initialTab]);
  const [search, setSearch] = useState("");
  const [reason, setReason] = useState("All reasons");
  const records = useRecords("suppressions", {
    search,
    reason: reason === "All reasons" ? "" : reason,
  });
  const items = records.items as Item[];
  const [modal, setModal] = useState(false);
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [form, setForm] = useState({ name: "", email: "", reason: "Manual" });
  const action = useAction();
  const shown = items.filter(
    (item) =>
      `${item.name} ${txt(item, "email")}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (reason === "All reasons" || txt(item, "reason") === reason),
  );
  async function add(event: FormEvent) {
    event.preventDefault();
    const ok = await action.run(async () => {
      await api("/suppressions", {
        method: "POST",
        body: JSON.stringify({ ...form, name: form.name || form.email }),
      });
      await records.reload();
    }, "Suppression added. Future outreach to this address is blocked.");
    if (ok) {
      setModal(false);
      setForm({ name: "", email: "", reason: "Manual" });
    }
  }
  return (
    <>
      <Tabs
        values={["Rules", "Suppression list", "Audit history", "Data requests"]}
        value={tab}
        onChange={setTab}
      />
      <Feedback state={action} />
      {tab === "Rules" ? (
        <form className="s-form" onSubmit={save}>
          <Panel
            title="Sender identity"
            description="A complete, truthful sender identity is required for outreach."
          >
            <div className="s-grid-two">
              <Field label="Sender name">
                <input
                  value={settings?.sender_name || ""}
                  onChange={(event) =>
                    update("sender_name", event.target.value)
                  }
                />
              </Field>
              <Field label="Sender email">
                <input
                  type="email"
                  value={settings?.sender_email || ""}
                  onChange={(event) =>
                    update("sender_email", event.target.value || null)
                  }
                />
              </Field>
            </div>
            <Field label="Business postal address">
              <textarea
                rows={3}
                value={settings?.postal_address || ""}
                onChange={(event) =>
                  update("postal_address", event.target.value)
                }
              />
            </Field>
          </Panel>
          <Panel title="Outreach controls">
            <Toggle
              label="Pause all outreach"
              description="Block external dispatch while you review your configuration."
              checked={settings?.outreach_paused ?? true}
              onChange={(value) => update("outreach_paused", value)}
            />
            <Toggle
              label="Require human approval"
              description="Every outbound action must be reviewed before launch."
              checked={settings?.require_approval ?? true}
              onChange={(value) => update("require_approval", value)}
            />
            <Field label="Daily send limit">
              <input
                type="number"
                min={1}
                max={500}
                value={settings?.daily_send_limit || 50}
                onChange={(event) =>
                  update("daily_send_limit", Number(event.target.value))
                }
              />
            </Field>
            <Notice>
              Suppression and sender checks run again before execution. Saving
              settings never sends an email.
            </Notice>
          </Panel>
          <Button disabled={state.busy || !settings}>
            {state.busy ? "Saving…" : "Save outreach controls"}
          </Button>
        </form>
      ) : tab === "Suppression list" ? (
        <>
          <div className="s-stats s-stats-three">
            <StatCard
              label="Suppressed contacts"
              value={String(records.total)}
              detail="All campaigns"
            />
            <StatCard
              label="Protection"
              value="Enabled"
              detail="Checked before outreach"
            />
            <StatCard
              label="Scope"
              value="Workspace"
              detail="Applies to all members"
            />
          </div>
          <div className="s-toolbar">
            <Search
              value={search}
              setValue={setSearch}
              placeholder="Search contact name or email…"
            />
            <select
              aria-label="Filter by suppression reason"
              className="s-select"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            >
              {[
                "All reasons",
                "Unsubscribed",
                "Bounced",
                "Complaint",
                "Manual",
                "No consent",
              ].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
            <Button onClick={() => setModal(true)}>
              <Icon name="plus" />
              Add suppression
            </Button>
          </div>
          <Loading {...records} retry={records.reload} />
          <div className="s-table-wrap">
            <table className="s-table">
              <thead>
                <tr>
                  <th>Contact</th>
                  <th>Reason</th>
                  <th>Added</th>
                  <th>Scope</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <button
                        className="s-text-button"
                        onClick={() => setSelectedItem(item)}
                      >
                        {txt(item, "email")}
                      </button>
                    </td>
                    <td>
                      <Badge tone="amber">{txt(item, "reason")}</Badge>
                    </td>
                    <td>{date(item.created_at)}</td>
                    <td>All campaigns</td>
                    <td>
                      <button
                        className="s-icon-button"
                        aria-label={`View suppression for ${txt(item, "email")}`}
                        onClick={() => setSelectedItem(item)}
                      >
                        <Icon name="chevron-right" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!shown.length && !records.loading && (
              <EmptyState
                title="No suppressed contacts"
                description="Add a suppression when a contact opts out or should not receive outreach."
              />
            )}
          </div>
          <Pagination records={records} />
          <Button
            variant="secondary"
            onClick={() =>
              exportRows("clientos-suppressions.csv", shown, [
                "name",
                "email",
                "reason",
                "created_at",
              ])
            }
          >
            <Icon name="download" />
            Export page
          </Button>
        </>
      ) : tab === "Audit history" ? (
        <Audit />
      ) : (
        <Panel
          title="Data requests"
          description="Handle privacy and access requests through your workspace administrator."
        >
          <Notice>
            Automated export and erasure workflows are not configured. Record
            requests with your administrator and track fulfillment against the
            applicable retention policy.
          </Notice>
          <Link className="s-outline-link" href="/app/settings/team">
            View workspace members <Icon name="arrow-right" />
          </Link>
        </Panel>
      )}
      {modal && (
        <Modal title="Add suppression" onClose={() => setModal(false)}>
          <form className="s-form" onSubmit={add}>
            <Notice>
              All future outreach to this email will be blocked in this
              workspace.
            </Notice>
            <Field label="Contact name (optional)">
              <input
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
              />
            </Field>
            <Field label="Email address">
              <input
                type="email"
                required
                value={form.email}
                onChange={(event) =>
                  setForm({ ...form, email: event.target.value })
                }
              />
            </Field>
            <Field label="Reason">
              <select
                value={form.reason}
                onChange={(event) =>
                  setForm({ ...form, reason: event.target.value })
                }
              >
                {[
                  "Manual",
                  "Unsubscribed",
                  "Bounced",
                  "Complaint",
                  "No consent",
                ].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </Field>
            <Feedback state={action} />
            <Button disabled={action.busy}>
              {action.busy ? "Saving…" : "Suppress contact"}
            </Button>
          </form>
        </Modal>
      )}
      {selectedItem && (
        <Modal title="Suppression detail" onClose={() => setSelectedItem(null)}>
          <div className="s-form">
            <Field label="Contact">
              <input readOnly value={txt(selectedItem, "email")} />
            </Field>
            <div className="s-detail-row">
              <span>Status</span>
              <Badge tone="amber">Do not contact</Badge>
            </div>
            <div className="s-detail-row">
              <span>Reason</span>
              <strong>{txt(selectedItem, "reason")}</strong>
            </div>
            <div className="s-detail-row">
              <span>Added</span>
              <strong>{date(selectedItem.created_at)}</strong>
            </div>
            <div className="s-detail-row">
              <span>Scope</span>
              <strong>All campaigns</strong>
            </div>
            <Notice>
              Future outreach is blocked for this address. Removing a
              restriction requires a recorded review of consent.
            </Notice>
          </div>
        </Modal>
      )}
    </>
  );
}

function Audit() {
  const records = useRecords("audit");
  const items = records.items as Item[];
  return (
    <Panel
      title="Recent activity"
      description="Workspace changes are recorded with actor, resource and time."
      action={
        <Button variant="secondary" onClick={records.reload}>
          <Icon name="refresh-retry" />
          Refresh
        </Button>
      }
    >
      <Loading {...records} retry={records.reload} />
      <div className="s-table-wrap">
        <table className="s-table">
          <thead>
            <tr>
              <th>Activity</th>
              <th>Resource</th>
              <th>Actor</th>
              <th>Time</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>
                  <div className="s-inline">
                    <Icon name="approval-check-circle" />
                    <strong>{txt(item, "action", item.name)}</strong>
                  </div>
                </td>
                <td>{txt(item, "resource_id", "Workspace") || "Workspace"}</td>
                <td>
                  {txt(
                    item,
                    "actor_name",
                    txt(item, "actor_id", "Workspace member"),
                  )}
                </td>
                <td>{date(item.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!items.length && !records.loading && !records.error && (
          <EmptyState
            title="No activity yet"
            description="Changes you make in your workspace will appear in this audit trail."
          />
        )}
      </div>
      <Pagination records={records} />
    </Panel>
  );
}

function Security() {
  const state = useAction();
  return (
    <>
      <div className="s-subhead">
        <div>
          <h2>Security and access</h2>
          <p>Review authentication and workspace protections.</p>
        </div>
      </div>
      <Panel title="Authentication">
        <div className="s-detail-row">
          <Icon name="lock" />
          <span>Password authentication</span>
          <Badge tone="green">Enabled</Badge>
        </div>
        <div className="s-detail-row">
          <Icon name="shield-security" />
          <span>Multi-factor authentication</span>
          <Badge tone="muted">Not available</Badge>
        </div>
        <div className="s-detail-row">
          <Icon name="users-leads" />
          <span>Enterprise single sign-on</span>
          <Badge tone="muted">Not configured</Badge>
        </div>
      </Panel>
      <Panel
        title="Current session"
        description="Signing out revokes your session on the server."
      >
        <div className="s-session-card">
          <Icon name="shield-security" size={32} />
          <div>
            <strong>This browser</strong>
            <small>Authenticated workspace session</small>
          </div>
          <Badge tone="green">Current session</Badge>
        </div>
        <Feedback state={state} />
        <Button
          variant="secondary"
          disabled={state.busy}
          onClick={() =>
            state.run(async () => {
              await api("/auth/logout", { method: "POST" });
              window.location.href = "/sign-in";
            })
          }
        >
          <Icon name="logout" />
          Sign out of this browser
        </Button>
      </Panel>
      <Notice>
        Role permissions and workspace data access are enforced by the server.
        Review changes in the audit log.
      </Notice>
      <Link className="s-outline-link" href="/app/settings/audit">
        View audit log <Icon name="arrow-right" />
      </Link>
    </>
  );
}

const supported = new Set([
  "settings",
  "integrations",
  "approvals",
  "knowledge",
  "analytics",
  "meetings",
  "calendar",
  "tasks",
  "proposals",
]);
export function canRenderSection(section: string) {
  return supported.has(section);
}
export default function Sections({
  section,
  segments,
}: {
  section: string;
  segments: string[];
}) {
  if (section === "settings") return <WorkspaceSettings segments={segments} />;
  if (section === "integrations") return <Integrations segments={segments} />;
  if (section === "approvals") return <Approvals segments={segments} />;
  if (section === "knowledge") return <Knowledge segments={segments} />;
  if (section === "analytics" && segments[1] === "reports")
    return (
      <div className="s-section">
        <PageHeader
          title="Saved report unavailable"
          description="Saved report definitions are not configured in this deployment."
        />
        <EmptyState
          title="This report cannot be opened"
          description="No saved-report service is available. Open live analytics to review current workspace data."
        >
          <Link className="s-outline-link" href="/app/analytics">
            Open live analytics <Icon name="arrow-right" />
          </Link>
        </EmptyState>
      </div>
    );
  if (section === "analytics") return <Analytics />;
  if (section === "proposals") return <Proposals segments={segments} />;
  if (["meetings", "calendar", "tasks"].includes(section))
    return <Calendar tasksOnly={section === "tasks"} />;
  return null;
}
