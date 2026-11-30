"use client";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Badge, Button, Icon, Modal } from "./ui";

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

type AgentState = "running" | "completed" | "waiting" | "approval" | "error";
type EdgeStatus = "done" | "active" | "waiting" | "stream" | "error";
type EventKind = "state" | "transfer" | "review" | "error";
type Tone = "green" | "amber" | "muted" | "red" | "blue";
type Pt = [number, number];

type AgentDef = {
  id: string;
  name: string;
  icon: string;
  col: number;
  row: number;
  runs: string[];
  version: number;
  inputFrom: string;
  inputSummary: string;
  fields: [string, string][];
  outputTitle: string;
  outputText: string;
  usage: [string, string][];
  action?: string;
};

type EdgeDef = {
  id: string;
  from: string;
  to: string;
  label: string;
  pts: Pt[];
  label_at: Pt;
  records: number;
  fields: string[];
  sample: [string, string][];
  runs: string[];
};

type AgentRT = {
  state: AgentState;
  note: string;
  sub?: string;
  progress?: number;
  updated: number;
};
type EdgeRT = { status: EdgeStatus; ts: number; detail: string };
type Ev = {
  id: number;
  ts: number;
  agent: string;
  text: string;
  label: string;
  tone: Tone;
  kind: EventKind;
  run: string;
};
type Sim = {
  n: number;
  seq: number;
  updated: number;
  agents: Record<string, AgentRT>;
  edges: Record<string, EdgeRT>;
  events: Ev[];
  crmDone: number;
  monitorTry: number;
  monitorExhausted: boolean;
  retryAt: number | null;
  draftsApproved: boolean;
};
type Selection = { type: "agent" | "edge"; id: string };

/* -------------------------------------------------------------------------- */
/* Static definition of the sample agent network                              */
/* -------------------------------------------------------------------------- */

const NODE_W = 200;
const NODE_H = 118;
const STAGE_W = 960;
const STAGE_H = 518;
const COLS = [40, 370, 700];
const ROWS = [20, 200, 380];
const CURRENT_RUN = "CL-1048";
const PREVIOUS_RUN = "CL-1047";
const TOTAL_RECORDS = 12;

const nx = (a: { col: number }) => COLS[a.col];
const ny = (a: { row: number }) => ROWS[a.row];

const AGENTS: AgentDef[] = [
  {
    id: "discover",
    name: "Discover",
    icon: "search-discover",
    col: 0,
    row: 0,
    runs: [CURRENT_RUN, PREVIOUS_RUN],
    version: 2,
    inputFrom: "Ideal-client criteria",
    inputSummary: "3 saved criteria sets",
    fields: [
      ["industry", "Software services"],
      ["company_size", "20–200 staff"],
      ["region", "UK, EU"],
      ["sources", "2 approved sources"],
    ],
    outputTitle: "46 company records",
    outputText: "Northstar Labs, Brightwell Systems, Kite & Co and 43 more.",
    usage: [
      ["Records found", "46"],
      ["Sources queried", "2"],
      ["Elapsed", "21.3s"],
      ["Tokens", "0.4k"],
    ],
  },
  {
    id: "enrich",
    name: "Enrich",
    icon: "layers",
    col: 1,
    row: 0,
    runs: [CURRENT_RUN, PREVIOUS_RUN],
    version: 4,
    inputFrom: "Discover",
    inputSummary: "46 company records",
    fields: [
      ["company", "Northstar Labs"],
      ["domain", "northstar.example"],
      ["headcount", "84"],
      ["confidence", "0.91"],
    ],
    outputTitle: "31 enriched records",
    outputText: "15 records dropped: missing public contact evidence.",
    usage: [
      ["Enriched", "31 / 46"],
      ["Dropped", "15"],
      ["Elapsed", "34.8s"],
      ["Tokens", "3.1k"],
    ],
  },
  {
    id: "qualify",
    name: "Qualify",
    icon: "target-qualification",
    col: 2,
    row: 0,
    runs: [CURRENT_RUN, PREVIOUS_RUN],
    version: 3,
    inputFrom: "Enrich",
    inputSummary: "31 enriched records",
    fields: [
      ["company", "Northstar Labs"],
      ["fit_score", "92 / 100"],
      ["threshold", "≥ 70"],
      ["evidence", "3 source links"],
    ],
    outputTitle: "12 qualified leads",
    outputText: "12 of 31 records met the fit threshold; 19 were held back.",
    usage: [
      ["Qualified", "12 / 31"],
      ["Held back", "19"],
      ["Elapsed", "12.6s"],
      ["Tokens", "5.2k"],
    ],
  },
  {
    id: "monitor",
    name: "Monitor opportunities",
    icon: "opportunities-binoculars",
    col: 0,
    row: 1,
    runs: [CURRENT_RUN],
    version: 1,
    inputFrom: "Source feed",
    inputSummary: "Tender and RFP feed",
    fields: [
      ["feed", "Public tenders (UK)"],
      ["poll_interval", "15 min"],
      ["last_success", "10 min ago"],
      ["timeout", "10 s"],
    ],
    outputTitle: "No new output",
    outputText: "Nothing is produced until the feed responds again.",
    usage: [
      ["Polls today", "38"],
      ["Failures", "1"],
      ["Elapsed", "10.0s"],
      ["Tokens", "0"],
    ],
    action: "Retry now",
  },
  {
    id: "crm",
    name: "CRM sync",
    icon: "database-crm",
    col: 1,
    row: 1,
    runs: [CURRENT_RUN],
    version: 2,
    inputFrom: "Qualify",
    inputSummary: "12 CRM records",
    fields: [
      ["company", "Northstar Labs"],
      ["owner", "Alex Rivera"],
      ["stage", "New lead"],
      ["dedupe_key", "domain"],
    ],
    outputTitle: "CRM contact updates",
    outputText: "Records are written one at a time and confirmed by the CRM.",
    usage: [
      ["Confirmed", "of 12"],
      ["Failed", "0"],
      ["Elapsed", "—"],
      ["Tokens", "0"],
    ],
  },
  {
    id: "draft",
    name: "Draft outreach",
    icon: "email-envelope",
    col: 2,
    row: 1,
    runs: [CURRENT_RUN],
    version: 3,
    inputFrom: "Qualify",
    inputSummary: "12 qualified leads",
    fields: [
      ["company", "Northstar Labs"],
      ["fit_score", "92 / 100"],
      ["intent", "Document automation"],
      ["evidence", "3 source links"],
      ["offer", "Extraction pilot"],
    ],
    outputTitle: "12 draft messages",
    outputText:
      "Hi Alex — noticed your team is scaling document operations. Could a small extraction pilot help?",
    usage: [
      ["Generated", "12 / 12"],
      ["Sent", "0"],
      ["Elapsed", "8.4s"],
      ["Tokens", "2.4k"],
    ],
    action: "Review 12 drafts",
  },
  {
    id: "analyze",
    name: "Analyze",
    icon: "analytics-bars",
    col: 0,
    row: 2,
    runs: [CURRENT_RUN],
    version: 1,
    inputFrom: "Run events",
    inputSummary: "Event stream from Discover",
    fields: [
      ["window", "Current run"],
      ["batch", "5 s"],
      ["metrics", "throughput, drop-off"],
    ],
    outputTitle: "Run summary",
    outputText: "Throughput and drop-off per stage, refreshed as events arrive.",
    usage: [
      ["Events read", "—"],
      ["Batches", "—"],
      ["Elapsed", "—"],
      ["Tokens", "0.2k"],
    ],
  },
  {
    id: "proposal",
    name: "Draft proposal",
    icon: "proposal-document",
    col: 1,
    row: 2,
    runs: [CURRENT_RUN],
    version: 1,
    inputFrom: "Draft outreach",
    inputSummary: "Positive reply (not yet received)",
    fields: [
      ["trigger", "Positive reply"],
      ["template", "Extraction pilot"],
      ["review", "Required"],
    ],
    outputTitle: "Not started",
    outputText: "A proposal draft is created only after a positive reply.",
    usage: [
      ["Generated", "0"],
      ["Sent", "0"],
      ["Elapsed", "—"],
      ["Tokens", "0"],
    ],
  },
  {
    id: "followup",
    name: "Follow up",
    icon: "send-outreach",
    col: 2,
    row: 2,
    runs: [CURRENT_RUN],
    version: 1,
    inputFrom: "Draft outreach",
    inputSummary: "Confirmed delivery (not yet sent)",
    fields: [
      ["trigger", "No reply after 3 days"],
      ["max_follow_ups", "2"],
      ["review", "Required"],
    ],
    outputTitle: "Not started",
    outputText: "Follow-ups are drafted only after a confirmed send.",
    usage: [
      ["Generated", "0"],
      ["Sent", "0"],
      ["Elapsed", "—"],
      ["Tokens", "0"],
    ],
  },
];
const AGENT_BY_ID = Object.fromEntries(AGENTS.map((a) => [a.id, a]));

const edge = (e: Omit<EdgeDef, "pts" | "label_at"> & { pts: Pt[]; at?: Pt }) => ({
  ...e,
  label_at: e.at ?? midpoint(e.pts),
});
function midpoint(pts: Pt[]): Pt {
  // midpoint of the longest segment
  let best = 0,
    at: Pt = pts[0];
  for (let i = 1; i < pts.length; i++) {
    const len = Math.abs(pts[i][0] - pts[i - 1][0]) + Math.abs(pts[i][1] - pts[i - 1][1]);
    if (len > best) {
      best = len;
      at = [(pts[i][0] + pts[i - 1][0]) / 2, (pts[i][1] + pts[i - 1][1]) / 2];
    }
  }
  return at;
}
const right = (id: string, dy = NODE_H / 2): Pt => [nx(AGENT_BY_ID[id]) + NODE_W, ny(AGENT_BY_ID[id]) + dy];
const left = (id: string, dy = NODE_H / 2): Pt => [nx(AGENT_BY_ID[id]), ny(AGENT_BY_ID[id]) + dy];
const bottom = (id: string, dx: number): Pt => [nx(AGENT_BY_ID[id]) + dx, ny(AGENT_BY_ID[id]) + NODE_H];
const top = (id: string, dx: number): Pt => [nx(AGENT_BY_ID[id]) + dx, ny(AGENT_BY_ID[id])];

const elbow = (a: Pt, b: Pt, y: number): Pt[] => [a, [a[0], y], [b[0], y], b];
const GAP0 = (ROWS[0] + NODE_H + ROWS[1]) / 2;
const GAP1 = (ROWS[1] + NODE_H + ROWS[2]) / 2;
const RUN_EVENTS_X = 24;
const EDGES: EdgeDef[] = [
  edge({
    id: "discover-enrich",
    from: "discover",
    to: "enrich",
    label: "46 company records",
    pts: [right("discover"), left("enrich")],
    records: 46,
    fields: ["company", "domain", "source_url", "region"],
    sample: [
      ["company", "Northstar Labs"],
      ["domain", "northstar.example"],
      ["region", "UK"],
    ],
    runs: [CURRENT_RUN, PREVIOUS_RUN],
  }),
  edge({
    id: "enrich-qualify",
    from: "enrich",
    to: "qualify",
    label: "31 enriched records",
    pts: [right("enrich"), left("qualify")],
    records: 31,
    fields: ["company", "domain", "headcount", "contact_role", "confidence"],
    sample: [
      ["company", "Northstar Labs"],
      ["headcount", "84"],
      ["contact_role", "Head of Operations"],
      ["confidence", "0.91"],
    ],
    runs: [CURRENT_RUN, PREVIOUS_RUN],
  }),
  edge({
    id: "qualify-crm",
    from: "qualify",
    to: "crm",
    label: "12 CRM records",
    pts: elbow(bottom("qualify", 40), top("crm", 100), GAP0),
    records: 12,
    fields: ["company", "owner", "stage", "fit_score", "dedupe_key"],
    sample: [
      ["company", "Northstar Labs"],
      ["stage", "New lead"],
      ["fit_score", "92"],
    ],
    runs: [CURRENT_RUN],
  }),
  edge({
    id: "qualify-draft",
    from: "qualify",
    to: "draft",
    label: "12 qualified leads",
    pts: [bottom("qualify", 150), top("draft", 150)],
    records: 12,
    fields: ["company", "fit_score", "intent", "evidence", "offer"],
    sample: [
      ["company", "Northstar Labs"],
      ["fit_score", "92 / 100"],
      ["intent", "Document automation"],
      ["evidence", "3 source links"],
    ],
    runs: [CURRENT_RUN],
  }),
  edge({
    id: "draft-proposal",
    from: "draft",
    to: "proposal",
    label: "On positive reply",
    pts: elbow(bottom("draft", 40), top("proposal", 100), GAP1),
    records: 0,
    fields: ["reply_id", "lead_id", "sentiment"],
    sample: [["trigger", "Positive reply"]],
    runs: [CURRENT_RUN],
  }),
  edge({
    id: "draft-followup",
    from: "draft",
    to: "followup",
    label: "After confirmed send",
    pts: [bottom("draft", 150), top("followup", 150)],
    records: 0,
    fields: ["message_id", "lead_id", "sent_at"],
    sample: [["trigger", "Confirmed delivery"]],
    runs: [CURRENT_RUN],
  }),
  edge({
    id: "discover-analyze",
    from: "discover",
    to: "analyze",
    label: "Run events",
    pts: [left("discover"), [RUN_EVENTS_X, left("discover")[1]], [RUN_EVENTS_X, left("analyze")[1]], left("analyze")],
    at: [66, GAP1],
    records: 0,
    fields: ["event_id", "agent", "type", "timestamp"],
    sample: [
      ["agent", "discover"],
      ["type", "step_completed"],
    ],
    runs: [CURRENT_RUN],
  }),
  edge({
    id: "monitor-discover",
    from: "monitor",
    to: "discover",
    label: "Feed unavailable",
    pts: [top("monitor", 100), bottom("discover", 100)],
    records: 0,
    fields: ["feed_id", "status", "retry_count"],
    sample: [["status", "timeout"]],
    runs: [CURRENT_RUN],
  }),
];
const EDGE_BY_ID = Object.fromEntries(EDGES.map((e) => [e.id, e]));

const STATE_META: Record<
  AgentState,
  { label: string; tone: Tone; icon: string }
> = {
  running: { label: "Running", tone: "green", icon: "play" },
  completed: { label: "Completed", tone: "green", icon: "check" },
  waiting: { label: "Waiting", tone: "muted", icon: "clock" },
  approval: { label: "Awaiting approval", tone: "amber", icon: "warning-triangle" },
  error: { label: "Error", tone: "red", icon: "info-circle" },
};
const STATE_ORDER: AgentState[] = ["running", "completed", "waiting", "approval", "error"];
const STATE_SUMMARY_LABEL: Record<AgentState, string> = {
  running: "Running",
  completed: "Completed",
  waiting: "Waiting",
  approval: "Awaiting approval",
  error: "Error",
};

const DRAFTS = [
  ["Northstar Labs", "Alex Rivera", "Hi Alex — noticed your team is scaling document operations. Could a small extraction pilot help?"],
  ["Brightwell Systems", "Priya Shah", "Hi Priya — your recent hiring in operations suggests invoice volume is growing. Would a two-week extraction pilot be useful?"],
  ["Kite & Co", "Marcus Lee", "Hi Marcus — saw Kite & Co is expanding to new regions. Would automating document intake be worth a short conversation?"],
  ["Lumen Works", "Dana Okafor", "Hi Dana — teams like Lumen Works often lose hours to manual document checks. Can I share how a pilot would work?"],
  ["Parallel Forge", "Tom Becker", "Hi Tom — your careers page mentions a document-heavy onboarding flow. Would a pilot on one document type help?"],
  ["Orchid Digital", "Sara Kim", "Hi Sara — I noticed Orchid Digital's new compliance offering. Could extraction pilots reduce review time?"],
  ["Tallow & Reed", "Jon Ivers", "Hi Jon — are contract reviews a bottleneck at Tallow & Reed? A small pilot might show quickly if we can help."],
  ["Meridian Data", "Ines Duarte", "Hi Ines — your recent post on data intake caught my eye. Would a pilot on one source be useful?"],
  ["Foxglove IO", "Ravi Nair", "Hi Ravi — scaling support often means more documents to process. Could a short extraction pilot help Foxglove IO?"],
  ["Quarry Labs", "Mei Tanaka", "Hi Mei — Quarry Labs' growth suggests growing paperwork. Would a pilot on one workflow be worth exploring?"],
  ["Helix Partners", "Olu Adeyemi", "Hi Olu — I saw Helix Partners opened a second office. Could a document extraction pilot support the expansion?"],
  ["Basil Analytics", "Chloe Park", "Hi Chloe — teams like Basil Analytics often hand-key data from PDFs. Interested in a small pilot?"],
];

/* -------------------------------------------------------------------------- */
/* Simulation (sample data only)                                              */
/* -------------------------------------------------------------------------- */

function pushEvent(
  s: Sim,
  ev: Omit<Ev, "id" | "ts">,
  ts: number,
): void {
  s.events.push({ ...ev, id: ++s.seq, ts });
}

function makeSim(now: number): Sim {
  const t = (secondsAgo: number) => now - secondsAgo * 1000;
  const s: Sim = {
    n: 0,
    seq: 0,
    updated: now,
    crmDone: 9,
    monitorTry: 1,
    monitorExhausted: false,
    retryAt: null,
    draftsApproved: false,
    agents: {
      discover: { state: "completed", note: "46 companies found", sub: `Run ${CURRENT_RUN}`, updated: t(92) },
      enrich: { state: "completed", note: "31 records enriched", sub: `Run ${CURRENT_RUN}`, updated: t(61) },
      qualify: { state: "completed", note: "12 leads qualified", sub: `Run ${CURRENT_RUN}`, updated: t(15) },
      monitor: { state: "error", note: "Source timeout", sub: "Reconnecting · attempt 1/3", updated: now },
      crm: { state: "running", note: "Syncing record 9 of 12", sub: "Queue 3 · 1.2s", progress: 75, updated: t(3) },
      draft: { state: "approval", note: "12 drafts ready · 0 sent", updated: t(7) },
      analyze: { state: "running", note: "Aggregating run events", updated: t(1) },
      proposal: { state: "waiting", note: "Needs a positive reply", updated: t(7) },
      followup: { state: "waiting", note: "Needs delivery + no reply", updated: t(7) },
    },
    edges: {
      "discover-enrich": { status: "done", ts: t(75), detail: "Delivered" },
      "enrich-qualify": { status: "done", ts: t(30), detail: "Delivered" },
      "qualify-crm": { status: "active", ts: t(14), detail: "In transfer · 9 of 12 confirmed" },
      "qualify-draft": { status: "done", ts: t(14), detail: "Delivered" },
      "draft-proposal": { status: "waiting", ts: t(7), detail: "Waiting for a positive reply" },
      "draft-followup": { status: "waiting", ts: t(7), detail: "Waiting for a confirmed send" },
      "discover-analyze": { status: "stream", ts: t(1), detail: "Streaming · batched every 5 s" },
      "monitor-discover": { status: "error", ts: t(0), detail: "Failed · source feed unavailable" },
    },
    events: [],
  };
  const E = (
    secondsAgo: number,
    agent: string,
    text: string,
    label: string,
    tone: Tone,
    kind: EventKind,
    run = CURRENT_RUN,
  ) => pushEvent(s, { agent, text, label, tone, kind, run }, t(secondsAgo));
  E(900, "discover", "38 companies found", "Completed", "green", "state", PREVIOUS_RUN);
  E(880, "enrich", "26 records enriched", "Completed", "green", "state", PREVIOUS_RUN);
  E(860, "qualify", "9 of 26 leads matched", "Completed", "green", "state", PREVIOUS_RUN);
  E(95, "discover", "46 companies found", "Completed", "green", "state");
  E(92, "discover", "46 company records delivered to Enrich", "Delivered", "green", "transfer");
  E(61, "enrich", "31 of 46 records enriched", "Completed", "green", "state");
  E(58, "enrich", "31 enriched records delivered to Qualify", "Delivered", "green", "transfer");
  E(15, "qualify", "12 of 31 leads matched", "Completed", "green", "state");
  E(14, "qualify", "12 qualified leads delivered to Draft outreach", "Delivered", "green", "transfer");
  E(9, "draft", "12 drafts generated", "Completed step", "green", "state");
  E(7, "draft", "Review requested · version 3", "Awaiting approval", "amber", "review");
  E(3, "crm", "9 of 12 CRM records confirmed", "Running", "green", "state");
  E(0, "monitor", "Source timeout · reconnecting", "Error", "red", "error");
  return s;
}

function tick(prev: Sim, now: number): Sim {
  const s: Sim = structuredClone(prev);
  s.n += 1;
  s.updated = now;

  // CRM sync advances one record at a time.
  if (s.agents.crm.state === "running" && s.n % 3 === 0) {
    s.crmDone = Math.min(TOTAL_RECORDS, s.crmDone + 1);
    const rt = s.agents.crm;
    rt.progress = Math.round((s.crmDone / TOTAL_RECORDS) * 100);
    rt.updated = now;
    if (s.crmDone >= TOTAL_RECORDS) {
      rt.state = "completed";
      rt.note = "12 of 12 records synced";
      rt.sub = `Run ${CURRENT_RUN}`;
      s.edges["qualify-crm"] = { status: "done", ts: now, detail: "Delivered · 12 of 12 confirmed" };
      pushEvent(s, { agent: "crm", text: "12 of 12 CRM records confirmed", label: "Completed", tone: "green", kind: "state", run: CURRENT_RUN }, now);
    } else {
      rt.note = `Syncing record ${s.crmDone} of ${TOTAL_RECORDS}`;
      rt.sub = `Queue ${TOTAL_RECORDS - s.crmDone} · 1.2s`;
      s.edges["qualify-crm"].detail = `In transfer · ${s.crmDone} of 12 confirmed`;
      pushEvent(s, { agent: "crm", text: `${s.crmDone} of ${TOTAL_RECORDS} CRM records confirmed`, label: "Running", tone: "green", kind: "state", run: CURRENT_RUN }, now);
    }
  }

  // Monitor retries a limited number of times, then stops and waits for a person.
  if (s.agents.monitor.state === "error" && !s.monitorExhausted && s.n % 5 === 0) {
    s.monitorTry += 1;
    const rt = s.agents.monitor;
    rt.updated = now;
    if (s.monitorTry > 3) {
      s.monitorExhausted = true;
      rt.sub = "Retries exhausted · action needed";
      pushEvent(s, { agent: "monitor", text: "Reconnect attempt 3/3 failed · retries exhausted", label: "Error", tone: "red", kind: "error", run: CURRENT_RUN }, now);
    } else {
      rt.sub = `Reconnecting · attempt ${s.monitorTry}/3`;
      pushEvent(s, { agent: "monitor", text: `Reconnect attempt ${s.monitorTry - 1}/3 failed`, label: "Error", tone: "red", kind: "error", run: CURRENT_RUN }, now);
    }
  }

  // Manual retry resolves a few seconds later in this sample.
  if (s.retryAt !== null && s.n >= s.retryAt) {
    s.retryAt = null;
    s.agents.monitor = { state: "completed", note: "Feed restored", sub: `Run ${CURRENT_RUN}`, updated: now };
    s.edges["monitor-discover"] = { status: "done", ts: now, detail: "Delivered · feed restored" };
    pushEvent(s, { agent: "monitor", text: "Source feed restored · polling resumed", label: "Completed", tone: "green", kind: "state", run: CURRENT_RUN }, now);
  }

  // Analyze keeps touching its timestamp while it aggregates events.
  if (s.agents.analyze.state === "running" && s.n % 4 === 0) {
    s.agents.analyze.updated = now;
  }
  return s;
}

function retryMonitor(prev: Sim, now: number): Sim {
  const s: Sim = structuredClone(prev);
  s.monitorExhausted = false;
  s.monitorTry = 1;
  s.retryAt = s.n + 4;
  s.updated = now;
  s.agents.monitor = { state: "error", note: "Retrying source feed", sub: "Reconnecting · manual retry", updated: now };
  pushEvent(s, { agent: "monitor", text: "Manual retry started", label: "Running", tone: "green", kind: "state", run: CURRENT_RUN }, now);
  return s;
}

function approveDrafts(prev: Sim, now: number): Sim {
  const s: Sim = structuredClone(prev);
  s.draftsApproved = true;
  s.updated = now;
  s.agents.draft = { state: "completed", note: "12 drafts approved · 0 sent", updated: now };
  pushEvent(s, { agent: "draft", text: "12 drafts approved · version 3 · nothing sent", label: "Completed", tone: "green", kind: "review", run: CURRENT_RUN }, now);
  return s;
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
const TZ =
  typeof Intl !== "undefined"
    ? (new Intl.DateTimeFormat([], { timeZoneName: "short" })
        .formatToParts(new Date())
        .find((p) => p.type === "timeZoneName")?.value ?? "")
    : "";
const clock = (ts: number) =>
  new Date(ts).toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
const ago = (ts: number, now: number) => {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  return s < 60 ? `${s}s ago` : `${Math.round(s / 60)}m ago`;
};

function roundedPath(pts: Pt[], r = 12): string {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i - 1],
      [x1, y1] = pts[i],
      [x2, y2] = pts[i + 1];
    const l1 = Math.hypot(x1 - x0, y1 - y0),
      l2 = Math.hypot(x2 - x1, y2 - y1);
    const a = Math.min(r, l1 / 2),
      b = Math.min(r, l2 / 2);
    const ax = x1 - ((x1 - x0) / l1) * a,
      ay = y1 - ((y1 - y0) / l1) * a;
    const bx = x1 + ((x2 - x1) / l2) * b,
      by = y1 + ((y2 - y1) / l2) * b;
    d += ` L${ax} ${ay} Q${x1} ${y1} ${bx} ${by}`;
  }
  const last = pts[pts.length - 1];
  return d + ` L${last[0]} ${last[1]}`;
}
const PATHS = Object.fromEntries(EDGES.map((e) => [e.id, roundedPath(e.pts)]));

function runAgents(run: string) {
  return new Set(AGENTS.filter((a) => a.runs.includes(run)).map((a) => a.id));
}

/* -------------------------------------------------------------------------- */
/* Component                                                                  */
/* -------------------------------------------------------------------------- */

export default function MissionControl() {
  const [live, setLive] = useState<Sim | null>(null);
  const [frozen, setFrozen] = useState<Sim | null>(null);
  const [now, setNow] = useState(0);
  const [online, setOnline] = useState(true);
  const [paused, setPaused] = useState(false);
  const [follow, setFollow] = useState(true);
  const [runsPaused, setRunsPaused] = useState(false);
  const [confirmPause, setConfirmPause] = useState(false);
  const [scope, setScope] = useState<"active" | "completed" | "all">("active");
  const [focusRun, setFocusRun] = useState<string>(CURRENT_RUN);
  const [segment, setSegment] = useState<string>("software");
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState<AgentState | null>(null);
  const [eventFilter, setEventFilter] = useState<EventKind | "all">("all");
  const [eventScope, setEventScope] = useState<"selected" | "all">("selected");
  const [sel, setSel] = useState<Selection>({ type: "agent", id: "draft" });
  const [tab, setTab] = useState<"inputs" | "outputs" | "events" | "usage">("inputs");
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState(1);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [approved, setApproved] = useState<Set<number>>(new Set());
  const [chosen, setChosen] = useState<Set<number>>(new Set());
  const [announce, setAnnounce] = useState("");

  const stageWrap = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const onlineRef = useRef(true);
  onlineRef.current = online;

  // Start the sample stream on the client only.
  useEffect(() => {
    const t = Date.now();
    setLive(makeSim(t));
    setNow(t);
  }, []);

  // Connection state comes from the browser; updates stop while it is offline.
  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true),
      off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  // One-second heartbeat. Agents keep working while the display is paused.
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (!onlineRef.current) return;
      setLive((s) => (s ? tick(s, t) : s));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const view = paused && frozen ? frozen : live;
  // The run that drives highlighting and filtering: the focused run, else the scope.
  const run =
    focusRun !== "all" ? focusRun : scope === "completed" ? PREVIOUS_RUN : "all";
  const focusOptions =
    scope === "active" ? [CURRENT_RUN] : scope === "completed" ? [PREVIOUS_RUN] : [CURRENT_RUN, PREVIOUS_RUN];
  const emptySegment = segment !== "software";

  // Fit the fixed-size stage to its container.
  useLayoutEffect(() => {
    const el = stageWrap.current;
    if (!el) return;
    const measure = () => setFit(Math.min(1.15, Math.max(0.3, el.clientWidth / STAGE_W)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [live === null]);

  // Pause SMIL packet animation when the display is frozen or motion is reduced.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (paused || reduce || !online) svg.pauseAnimations();
    else svg.unpauseAnimations();
  }, [paused, online, live === null]);

  const runSet = useMemo(() => (run === "all" ? null : runAgents(run)), [run]);

  // Agent states shown on screen: older runs are shown as finished.
  const agentState = useCallback(
    (id: string): AgentRT | null => {
      if (!view) return null;
      if (run === PREVIOUS_RUN && AGENT_BY_ID[id].runs.includes(PREVIOUS_RUN)) {
        const base = view.agents[id];
        return { ...base, state: "completed", sub: `Run ${PREVIOUS_RUN}`, progress: undefined };
      }
      return view.agents[id];
    },
    [view, run],
  );

  const counts = useMemo(() => {
    const c: Record<AgentState, number> = { running: 0, completed: 0, waiting: 0, approval: 0, error: 0 };
    if (!view || emptySegment) return c;
    AGENTS.forEach((a) => {
      if (runSet && !runSet.has(a.id)) return;
      const st = agentState(a.id);
      if (st) c[st.state] += 1;
    });
    return c;
  }, [view, runSet, agentState, emptySegment]);
  const visibleAgents = emptySegment ? 0 : runSet ? runSet.size : AGENTS.length;

  const q = query.trim().toLowerCase();
  const matches = (a: AgentDef) =>
    !q || a.name.toLowerCase().includes(q) || a.id.includes(q);
  const anyMatch = AGENTS.some(matches);

  // Events shown in the timeline.
  const visibleEvents = useMemo(() => {
    if (!view || emptySegment) return [];
    return view.events.filter((e) => {
      if (eventScope === "selected" && run !== "all" && e.run !== run) return false;
      if (eventFilter !== "all" && e.kind !== eventFilter) return false;
      if (stateFilter) {
        const st = view.agents[e.agent]?.state;
        if (st !== stateFilter) return false;
      }
      if (q) {
        const hay = `${AGENT_BY_ID[e.agent].name} ${e.text} ${e.run}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [view, run, eventScope, eventFilter, stateFilter, q, emptySegment]);

  const lastEventId = view?.events[view.events.length - 1]?.id ?? 0;

  // Keep the newest event in view while following.
  useEffect(() => {
    if (follow && !paused && logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [follow, paused, visibleEvents.length, lastEventId]);

  // Announce the newest event to assistive technology (not while paused).
  useEffect(() => {
    if (paused || !live) return;
    const e = live.events[live.events.length - 1];
    if (e) setAnnounce(`${AGENT_BY_ID[e.agent].name}: ${e.text}`);
  }, [live?.seq, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  const togglePause = () => {
    if (!paused) setFrozen(live);
    setPaused(!paused);
    if (paused) setFollow(true);
  };

  const missed = paused && frozen && live ? live.events.length - frozen.events.length : 0;

  const selectAgent = (id: string) => {
    setSel({ type: "agent", id });
    setTab("inputs");
  };
  const selectEdge = (id: string) => setSel({ type: "edge", id });

  const connected = useMemo(() => {
    const ids = new Set<string>();
    if (sel.type === "agent")
      EDGES.forEach((e) => {
        if (e.from === sel.id || e.to === sel.id) ids.add(e.id);
      });
    else ids.add(sel.id);
    return ids;
  }, [sel]);
  const connectedAgents = useMemo(() => {
    const ids = new Set<string>();
    if (sel.type === "agent") ids.add(sel.id);
    connected.forEach((id) => {
      ids.add(EDGE_BY_ID[id].from);
      ids.add(EDGE_BY_ID[id].to);
    });
    return ids;
  }, [sel, connected]);

  const latestTransfer = useMemo(() => {
    if (!view || emptySegment) return null;
    return EDGES.filter((e) => view.edges[e.id].status === "done" || view.edges[e.id].status === "active")
      .filter((e) => e.records > 0 && (!runSet || e.runs.includes(run)))
      .sort((a, b) => view.edges[b.id].ts - view.edges[a.id].ts)[0] ?? null;
  }, [view, runSet, run, emptySegment]);

  if (!view) {
    return (
      <div className="skeleton" role="status" aria-label="Loading mission control" />
    );
  }

  const stale = !online;
  const [connLead, connRest] = stale
    ? ["Reconnecting", `Last update ${clock(view.updated)}`]
    : paused
      ? ["Paused", `As of ${clock(frozen?.updated ?? view.updated)}`]
      : ["Live", `Updated ${ago(view.updated, now)}`];
  const connTone = stale ? "amber" : paused ? "muted" : "green";

  const selAgent = sel.type === "agent" ? AGENT_BY_ID[sel.id] : null;
  const selEdge = sel.type === "edge" ? EDGE_BY_ID[sel.id] : null;

  const openReview = () => {
    setChosen(new Set(DRAFTS.map((_, i) => i)));
    setReviewOpen(true);
  };
  const approveChosen = () => {
    const next = new Set(approved);
    chosen.forEach((i) => next.add(i));
    setApproved(next);
    if (next.size === DRAFTS.length) setLive((s) => (s ? approveDrafts(s, Date.now()) : s));
    else setLive((s) => {
      if (!s) return s;
      const c: Sim = structuredClone(s);
      pushEvent(c, { agent: "draft", text: `${chosen.size} drafts approved · ${DRAFTS.length - next.size} still waiting`, label: "Awaiting approval", tone: "amber", kind: "review", run: CURRENT_RUN }, Date.now());
      return c;
    });
  };

  return (
    <div className="mc">
      <div className="sr-only" role="status" aria-live="polite">
        {announce}
      </div>

      {/* ------------------------------------------------------------ header */}
      <header className="mc-header">
        <div>
          <h1>Agent Mission Control</h1>
          <p>Every agent. Every handoff. One live view.</p>
        </div>
        <div className="mc-controls">
          <label className="mc-field">
            <Icon name="calendar" size={16} />
            <select
              aria-label="Run scope"
              value={scope}
              onChange={(e) => {
                const next = e.target.value as "active" | "completed" | "all";
                setScope(next);
                const opts =
                  next === "active" ? [CURRENT_RUN] : next === "completed" ? [PREVIOUS_RUN] : [CURRENT_RUN, PREVIOUS_RUN];
                if (focusRun !== "all" && !opts.includes(focusRun)) setFocusRun(opts[0]);
                setEventScope("selected");
              }}
            >
              <option value="active">All active runs</option>
              <option value="completed">Completed runs</option>
              <option value="all">All runs</option>
            </select>
          </label>
          <label className="mc-field">
            <Icon name="code-services" size={16} />
            <select
              aria-label="Segment"
              value={segment}
              onChange={(e) => setSegment(e.target.value)}
            >
              <option value="software">Software services</option>
              <option value="trading">Trading</option>
              <option value="products">Product sales</option>
            </select>
          </label>
          <label className="mc-field mc-search">
            <Icon name="search-discover" size={16} />
            <input
              aria-label="Find agent or run"
              placeholder="Find agent or run"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <span className={`mc-chip ${focusRun === "all" ? "none" : ""}`}>
            <label>
              Focus:
              <select
                aria-label="Focus run"
                value={focusRun}
                onChange={(e) => setFocusRun(e.target.value)}
              >
                <option value="all">None</option>
                {focusOptions.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
            {focusRun !== "all" && (
              <button aria-label="Clear run focus" onClick={() => setFocusRun("all")}>
                <Icon name="close" size={13} />
              </button>
            )}
          </span>
          <span className={`mc-conn mc-conn-${connTone}`} role="status">
            <span className="status-dot" />
            {connLead}
            {connRest && <span className="mc-conn-rest">{connRest}</span>}
          </span>
          <Button
            variant="secondary"
            onClick={() => (runsPaused ? setRunsPaused(false) : setConfirmPause(true))}
          >
            <Icon name={runsPaused ? "play" : "pause"} size={16} />
            {runsPaused ? "Resume new runs" : "Pause new runs"}
          </Button>
        </div>
      </header>

      {runsPaused && (
        <div className="mc-banner mc-banner-amber" role="status">
          <Icon name="pause" size={18} />
          <div>
            <strong>New runs are paused for this workspace.</strong>
            <span>
              Existing work continues separately:{" "}
              {plural(live ? Object.values(live.agents).filter((a) => a.state === "running").length : 0, "agent")}{" "}
              running, {live ? Object.values(live.agents).filter((a) => a.state === "approval").length : 0}{" "}
              awaiting approval. No new run will start until you resume.
            </span>
          </div>
          <Button variant="ghost" onClick={() => setRunsPaused(false)}>
            Resume new runs
          </Button>
        </div>
      )}
      {stale && (
        <div className="mc-banner mc-banner-amber" role="alert">
          <Icon name="refresh-retry" size={18} />
          <div>
            <strong>Reconnecting to the monitoring stream…</strong>
            <span>
              Showing the last known state from {clock(view.updated)}. Agents may have changed since
              then; the view updates when the connection returns.
            </span>
          </div>
        </div>
      )}
      {paused && (
        <div className="mc-banner" role="status">
          <Icon name="pause" size={18} />
          <div>
            <strong>Monitoring display paused.</strong>
            <span>
              Agents keep working.{" "}
              {missed > 0
                ? `${missed} new event${missed === 1 ? "" : "s"} since ${clock(frozen?.updated ?? view.updated)}.`
                : "No new events since pausing."}
            </span>
          </div>
          <Button variant="ghost" onClick={togglePause}>
            Resume stream
          </Button>
        </div>
      )}

      {/* ------------------------------------------------------ status strip */}
      <div className="mc-strip" role="group" aria-label="Agent status summary">
        <span className="mc-strip-total">
          <Icon name="users-leads" size={18} />
          <strong>{visibleAgents} agents</strong>
        </span>
        {STATE_ORDER.map((s) => (
          <button
            key={s}
            className={`mc-count mc-${s} ${stateFilter === s ? "on" : ""}`}
            aria-pressed={stateFilter === s}
            onClick={() => setStateFilter(stateFilter === s ? null : s)}
          >
            <Icon name={STATE_META[s].icon} size={16} />
            <strong>{counts[s]}</strong> {STATE_SUMMARY_LABEL[s]}
          </button>
        ))}
        {stateFilter && (
          <button className="mc-clear" onClick={() => setStateFilter(null)}>
            Clear filter
          </button>
        )}
      </div>

      {/* ------------------------------------------------------------- main */}
      <div className="mc-main">
        <section className="mc-network panel" aria-label="Live agent network">
          <div className="mc-panel-bar">
            <h2>
              <Icon name="workflow-nodes" size={18} /> Live agent network
            </h2>
            <div className="mc-legend" aria-label="Legend">
              <span className="l-running">Running</span>
              <span className="l-completed">Completed</span>
              <span className="l-waiting">Waiting</span>
              <span className="l-approval">Review</span>
              <span className="l-error">Error</span>
            </div>
            <div className="mc-zoom">
              <button className="mc-mini" onClick={() => setZoom(1)}>
                <Icon name="layers" size={13} /> Fit to view
              </button>
              <span className="mc-seg">
              <button
                className="mc-mini"
                aria-label="Zoom out"
                disabled={zoom <= 0.7}
                onClick={() => setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))}
              >
                −
              </button>
              <button
                className="mc-mini"
                aria-label="Zoom in"
                disabled={zoom >= 1.45}
                onClick={() => setZoom((z) => Math.min(1.45, +(z + 0.15).toFixed(2)))}
              >
                +
              </button>
              </span>
            </div>
          </div>

          <div className="mc-stage-wrap" ref={stageWrap}>
            <div
              className="mc-stage-size"
              style={{ width: STAGE_W * fit * zoom, height: STAGE_H * fit * zoom }}
            >
              <div
                className="mc-stage"
                style={{ width: STAGE_W, height: STAGE_H, transform: `scale(${fit * zoom})` }}
              >
                <svg
                  ref={svgRef}
                  className="mc-edges"
                  width={STAGE_W}
                  height={STAGE_H}
                  viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
                  role="group"
                  aria-label="Connections between agents"
                >
                  <defs>
                    {(["done", "active", "waiting", "stream", "error"] as EdgeStatus[]).map((s) => (
                      <marker
                        key={s}
                        id={`mc-arrow-${s}`}
                        viewBox="0 0 10 10"
                        refX="8"
                        refY="5"
                        markerWidth="7"
                        markerHeight="7"
                        orient="auto-start-reverse"
                      >
                        <path d="M0 0 L10 5 L0 10 z" className={`mc-arrow mc-arrow-${s}`} />
                      </marker>
                    ))}
                  </defs>
                  {EDGES.map((e) => {
                    const rt = view.edges[e.id];
                    const status: EdgeStatus =
                      run === PREVIOUS_RUN && e.runs.includes(PREVIOUS_RUN) ? "done" : rt.status;
                    const inRun =
                      !emptySegment && (!runSet || (e.runs.includes(run) && runSet.has(e.from) && runSet.has(e.to)));
                    const isSel = connected.has(e.id);
                    const text =
                      status === "active" && e.id === "qualify-crm"
                        ? `${e.label} · ${view.crmDone}/${TOTAL_RECORDS}`
                        : e.label;
                    const w = text.length * 6.3 + 18;
                    const [lx, ly] = e.label_at;
                    return (
                      <g
                        key={e.id}
                        className={`mc-edge mc-edge-${status} ${isSel ? "sel" : ""} ${inRun ? "" : "dim"}`}
                      >
                        <path
                          d={PATHS[e.id]}
                          className="mc-edge-line"
                          markerEnd={`url(#mc-arrow-${status})`}
                        />
                        {status === "active" && !stale &&
                          [0, 0.8, 1.6].map((delay) => (
                            <circle key={delay} r="4.5" className="mc-packet">
                              <animateMotion
                                dur="2.4s"
                                begin={`${delay}s`}
                                repeatCount="indefinite"
                                path={PATHS[e.id]}
                              />
                            </circle>
                          ))}
                        <g
                          className="mc-edge-hit"
                          role="button"
                          tabIndex={0}
                          aria-label={`${AGENT_BY_ID[e.from].name} to ${AGENT_BY_ID[e.to].name}: ${e.label}. ${rt.detail}. Inspect payload.`}
                          aria-pressed={sel.type === "edge" && sel.id === e.id}
                          onClick={() => selectEdge(e.id)}
                          onKeyDown={(ev) => {
                            if (ev.key === "Enter" || ev.key === " ") {
                              ev.preventDefault();
                              selectEdge(e.id);
                            }
                          }}
                        >
                          <path d={PATHS[e.id]} className="mc-edge-wide" />
                          <rect
                            x={lx - w / 2}
                            y={ly - 11}
                            width={w}
                            height={22}
                            rx={6}
                            className="mc-label-box"
                          />
                          <text x={lx} y={ly + 4} textAnchor="middle" className="mc-label-text">
                            {text}
                          </text>
                        </g>
                      </g>
                    );
                  })}
                </svg>

                {AGENTS.map((a) => {
                  const rt = agentState(a.id)!;
                  const meta = STATE_META[rt.state];
                  const inRun = !runSet || runSet.has(a.id);
                  const dim =
                    emptySegment ||
                    !inRun ||
                    !matches(a) ||
                    (stateFilter !== null && rt.state !== stateFilter) ||
                    (!connectedAgents.has(a.id) && sel.type === "edge");
                  const isSel = sel.type === "agent" && sel.id === a.id;
                  const neighbor = connectedAgents.has(a.id);
                  return (
                    <button
                      key={a.id}
                      className={`mc-node mc-${rt.state} ${isSel ? "sel" : ""} ${dim ? "dim" : ""} ${neighbor && !isSel ? "neighbor" : ""} ${q && matches(a) ? "match" : ""}`}
                      style={{ left: nx(a), top: ny(a), width: NODE_W, height: NODE_H }}
                      aria-pressed={isSel}
                      aria-label={`${a.name}. ${meta.label}. ${rt.note}.${rt.sub ? " " + rt.sub + "." : ""}`}
                      onClick={() => selectAgent(a.id)}
                    >
                      <span className="mc-node-top">
                        <span className="mc-node-state" aria-hidden="true">
                          <Icon name={meta.icon} size={13} />
                        </span>
                        <strong>{a.name}</strong>
                      </span>
                      <span className={`mc-pill mc-pill-${meta.tone} mc-node-pill`}>{meta.label}</span>
                      <span className="mc-node-note">
                        <Icon name={a.icon} size={14} />
                        {rt.note}
                      </span>
                      {rt.progress !== undefined && rt.state === "running" && (
                        <span className="mc-progress" aria-hidden="true">
                          <span style={{ width: `${rt.progress}%` }} />
                        </span>
                      )}
                      {a.id === "draft" && rt.state === "approval" && (
                        <span className="mc-gate">
                          <Icon name="lock" size={13} /> Approval gate
                        </span>
                      )}
                      <span className={`mc-node-sub ${rt.state === "error" ? "err" : ""}`}>
                        {a.id === "analyze" && rt.state === "running"
                          ? `Updated ${ago(rt.updated, now)}`
                          : rt.progress !== undefined && rt.state === "running"
                            ? `${rt.progress}% · ${rt.sub}`
                            : (rt.sub ?? `Run ${CURRENT_RUN}`)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          {emptySegment && (
            <p className="mc-empty" role="status">
              No agent runs for {segment === "trading" ? "Trading" : "Product sales"} in the sample data.{" "}
              <button onClick={() => setSegment("software")}>Show Software services</button>
            </p>
          )}
          {!anyMatch && (
            <p className="mc-empty" role="status">
              No agent matches “{query}”. <button onClick={() => setQuery("")}>Clear search</button>
            </p>
          )}

          <div className="mc-transfer">
            <Icon name="arrow-right" size={16} />
            {latestTransfer ? (
              <span>
                {AGENT_BY_ID[latestTransfer.from].name} → {AGENT_BY_ID[latestTransfer.to].name} ·{" "}
                {latestTransfer.records} records ·{" "}
                {view.edges[latestTransfer.id].status === "active"
                  ? `In transfer ${clock(view.edges[latestTransfer.id].ts)} ${TZ}`
                  : `Delivered ${clock(view.edges[latestTransfer.id].ts)} ${TZ}`}
              </span>
            ) : (
              <span>No transfers in this selection.</span>
            )}
            <button
              className="mc-mini"
              disabled={!latestTransfer}
              onClick={() => latestTransfer && selectEdge(latestTransfer.id)}
            >
              Inspect payload <Icon name="external-link" size={13} />
            </button>
          </div>
        </section>

        {/* -------------------------------------------------------- inspector */}
        <aside className="mc-inspector panel" aria-label="Selected agent inspector">
          {selAgent && (
            <AgentInspector
              agent={selAgent}
              rt={agentState(selAgent.id)!}
              sim={view}
              now={now}
              tab={tab}
              setTab={setTab}
              onSelectEdge={selectEdge}
              onRetry={() => setLive((s) => (s ? retryMonitor(s, Date.now()) : s))}
              onReview={openReview}
              approvedAll={view.draftsApproved}
              run={run === "all" ? CURRENT_RUN : run}
              stale={stale}
            />
          )}
          {selEdge && (
            <EdgeInspector
              edge={selEdge}
              rt={view.edges[selEdge.id]}
              sim={view}
              onBack={() => selectAgent(selEdge.to)}
              onSelectAgent={selectAgent}
            />
          )}
        </aside>
      </div>

      {/* --------------------------------------------------------- activity */}
      <section className="mc-activity panel" aria-label="Live activity">
        <div className="mc-panel-bar">
          <h2>Live activity</h2>
          <div className="mc-activity-controls">
            <select
              aria-label="Event type"
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value as EventKind | "all")}
            >
              <option value="all">All events</option>
              <option value="state">Step results</option>
              <option value="transfer">Transfers</option>
              <option value="review">Review requests</option>
              <option value="error">Errors</option>
            </select>
            <select
              aria-label="Run scope"
              value={eventScope}
              onChange={(e) => setEventScope(e.target.value as "selected" | "all")}
            >
              <option value="selected">Selected run</option>
              <option value="all">All runs</option>
            </select>
            <label className="mc-toggle">
              <input
                type="checkbox"
                role="switch"
                checked={follow && !paused}
                disabled={paused}
                onChange={(e) => setFollow(e.target.checked)}
              />
              <span className="mc-switch" aria-hidden="true" />
              Follow live
            </label>
            <button className="mc-mini mc-mini-lg" onClick={togglePause} aria-pressed={paused}>
              <Icon name={paused ? "play" : "pause"} size={14} />
              {paused ? "Resume stream" : "Pause stream"}
            </button>
          </div>
        </div>
        <div
          className="mc-log"
          ref={logRef}
          tabIndex={0}
          role="log"
          aria-label="Agent activity, oldest first"
          onScroll={(e) => {
            const el = e.currentTarget;
            const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
            if (!atEnd && follow && !paused) setFollow(false);
          }}
        >
          <table>
            <thead>
              <tr>
                <th scope="col">Time{TZ ? ` (${TZ})` : ""}</th>
                <th scope="col">Agent</th>
                <th scope="col">Activity</th>
                <th scope="col">State</th>
              </tr>
            </thead>
            <tbody>
              {visibleEvents.map((e, i) => (
                <tr
                  key={e.id}
                  className={i === visibleEvents.length - 1 ? "latest" : ""}
                  onClick={() => selectAgent(e.agent)}
                >
                  <td>{clock(e.ts)}</td>
                  <td>
                    <span className={`mc-ev-agent mc-ev-${e.tone}`}>
                      <Icon name={STATE_META[view.agents[e.agent].state].icon} size={14} />
                      {AGENT_BY_ID[e.agent].name}
                    </span>
                  </td>
                  <td>
                    {e.text}
                    {run === "all" && <span className="mc-ev-run">{e.run}</span>}
                  </td>
                  <td>
                    <span className={`mc-pill mc-pill-${e.tone}`}>{e.label}</span>
                  </td>
                </tr>
              ))}
              {visibleEvents.length === 0 && (
                <tr>
                  <td colSpan={4} className="mc-none">
                    No events match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {!follow && !paused && (
          <button
            className="mc-jump"
            onClick={() => {
              setFollow(true);
            }}
          >
            Jump to newest
          </button>
        )}
      </section>

      <p className="mc-note">
        <Icon name="info-circle" size={14} /> Design concept · Sample data. Agent states and events on this
        screen are simulated in your browser; they are not read from real agent runs.
      </p>

      {/* ------------------------------------------------------------ modals */}
      {confirmPause && (
        <Modal title="Pause new runs?" onClose={() => setConfirmPause(false)}>
          <div className="form-stack">
            <p>
              This pauses <strong>every agent in this workspace</strong> from starting new runs.
            </p>
            <ul className="mc-scope">
              <li>
                <strong>Keeps going:</strong> work that has already started —{" "}
                {Object.values(view.agents).filter((a) => a.state === "running").length} running,{" "}
                {Object.values(view.agents).filter((a) => a.state === "approval").length} awaiting your
                approval.
              </li>
              <li>
                <strong>Stops:</strong> scheduled and manual triggers will not create new runs.
              </li>
              <li>
                <strong>Reversible:</strong> resume at any time from this screen.
              </li>
            </ul>
          </div>
          <div className="form-actions">
            <Button variant="secondary" onClick={() => setConfirmPause(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                setRunsPaused(true);
                setConfirmPause(false);
              }}
            >
              Pause new runs
            </Button>
          </div>
        </Modal>
      )}

      {reviewOpen && (
        <Modal title="Review 12 drafts" onClose={() => setReviewOpen(false)}>
          <p className="muted mc-review-intro">
            Run {CURRENT_RUN} · Draft outreach · version 3. Approving a draft does not send it —
            sending is a separate step.
          </p>
          <div className="mc-review-bar">
            <label>
              <input
                type="checkbox"
                checked={chosen.size === DRAFTS.length - approved.size && chosen.size > 0}
                onChange={(e) =>
                  setChosen(
                    e.target.checked
                      ? new Set(DRAFTS.map((_, i) => i).filter((i) => !approved.has(i)))
                      : new Set(),
                  )
                }
              />{" "}
              Select all pending
            </label>
            <span>
              {approved.size} approved · {DRAFTS.length - approved.size} pending
            </span>
          </div>
          <ul className="mc-drafts">
            {DRAFTS.map(([company, contact, body], i) => (
              <li key={company} className={approved.has(i) ? "ok" : ""}>
                <label>
                  <input
                    type="checkbox"
                    disabled={approved.has(i)}
                    checked={chosen.has(i) || approved.has(i)}
                    onChange={(e) => {
                      const n = new Set(chosen);
                      e.target.checked ? n.add(i) : n.delete(i);
                      setChosen(n);
                    }}
                  />
                  <span>
                    <strong>{company}</strong> <small>to {contact}</small>
                    {approved.has(i) && <Badge>Approved</Badge>}
                    <em>{body}</em>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="mc-review-actions">
            <div>
              <h3>1 · Approval</h3>
              <Button onClick={approveChosen} disabled={[...chosen].filter((i) => !approved.has(i)).length === 0}>
                <Icon name="approval-check-circle" size={16} />
                Approve {[...chosen].filter((i) => !approved.has(i)).length || ""} selected
              </Button>
            </div>
            <div>
              <h3>2 · Sending</h3>
              <Button variant="secondary" disabled>
                <Icon name="send-outreach" size={16} />
                Send approved ({approved.size})
              </Button>
              <small className="muted">
                Sending is not available: no email provider is connected, so nothing is sent from this
                workspace.
              </small>
            </div>
          </div>
          <div className="form-actions">
            <Link className="btn btn-ghost" href="/app/approvals">
              Open Approvals
            </Link>
            <Button variant="secondary" onClick={() => setReviewOpen(false)}>
              Close
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Inspector panels                                                           */
/* -------------------------------------------------------------------------- */

function AgentInspector({
  agent,
  rt,
  sim,
  now,
  tab,
  setTab,
  onSelectEdge,
  onRetry,
  onReview,
  approvedAll,
  run,
  stale,
}: {
  agent: AgentDef;
  rt: AgentRT;
  sim: Sim;
  now: number;
  tab: "inputs" | "outputs" | "events" | "usage";
  setTab: (t: "inputs" | "outputs" | "events" | "usage") => void;
  onSelectEdge: (id: string) => void;
  onRetry: () => void;
  onReview: () => void;
  approvedAll: boolean;
  run: string;
  stale: boolean;
}) {
  const meta = STATE_META[rt.state];
  const inEdges = EDGES.filter((e) => e.to === agent.id);
  const outEdges = EDGES.filter((e) => e.from === agent.id);
  const events = sim.events.filter((e) => e.agent === agent.id);
  const retrying = agent.id === "monitor" && sim.retryAt !== null;
  const usage: [string, string][] =
    agent.id === "crm"
      ? [
          ["Confirmed", `${sim.crmDone} of ${TOTAL_RECORDS}`],
          ["Failed", "0"],
          ["Elapsed", "—"],
          ["Tokens", "0"],
        ]
      : agent.id === "draft" && approvedAll
        ? agent.usage.map(([k, v]) => [k, v] as [string, string])
        : agent.usage;
  const metrics = usage.slice(0, 4);
  const tabs = ["inputs", "outputs", "events", "usage"] as const;

  return (
    <>
      <header className="mc-ins-head">
        <span className="mc-ins-icon">
          <Icon name={agent.icon} size={20} />
        </span>
        <div>
          <h2>{agent.name}</h2>
          <span className={`mc-pill mc-pill-${meta.tone}`}>{meta.label}</span>
          <small>
            Run {run} · Version {agent.version}
          </small>
        </div>
      </header>

      {rt.state === "error" && (
        <div className="mc-fail" role="alert">
          <h3>
            <Icon name="warning-triangle" size={16} /> Failed step: Fetch source feed
          </h3>
          <dl>
            <dt>Error</dt>
            <dd>{rt.note}. The feed did not respond within 10 s.</dd>
            <dt>Status</dt>
            <dd>{rt.sub}</dd>
            <dt>Last attempt</dt>
            <dd>{clock(rt.updated)}</dd>
            <dt>Affected</dt>
            <dd>
              {outEdges.map((e) => (
                <button key={e.id} className="mc-link" onClick={() => onSelectEdge(e.id)}>
                  {AGENT_BY_ID[e.from].name} → {AGENT_BY_ID[e.to].name}
                </button>
              ))}
              <span className="muted"> · No new opportunities until the feed responds.</span>
            </dd>
          </dl>
          <div className="mc-fail-actions">
            <Button onClick={onRetry} disabled={retrying || stale}>
              <Icon name="refresh-retry" size={16} />
              {retrying ? "Retrying…" : "Retry now"}
            </Button>
            <Link className="btn btn-secondary" href="/app/integrations">
              Check integration
            </Link>
          </div>
        </div>
      )}

      <div className="mc-tabs" role="tablist" aria-label="Agent details">
        {tabs.map((t) => (
          <button
            key={t}
            role="tab"
            id={`mc-tab-${t}`}
            aria-selected={tab === t}
            aria-controls="mc-tabpanel"
            className={tab === t ? "on" : ""}
            onClick={() => setTab(t)}
          >
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      <div className="mc-tabpanel" id="mc-tabpanel" role="tabpanel" aria-labelledby={`mc-tab-${tab}`}>
        {tab === "inputs" && (
          <>
            <div className="mc-card">
              <div className="mc-card-head">
                <span>
                  <span className="mc-from">FROM</span> {agent.inputFrom}
                </span>
                <time>{clock(rt.updated)} {TZ}</time>
              </div>
              <div className="mc-card-sub">
                {agent.inputSummary}
                <span className="mc-valid">
                  <Icon name="check" size={13} /> Schema validated
                </span>
              </div>
              <dl className="mc-kv">
                {agent.fields.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>
                      {v}
                      {/source links?/.test(v) && (
                        <span className="mc-ext" aria-hidden="true">
                          <Icon name="external-link" size={12} />
                        </span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
            <h3 className="mc-sec">
              <Icon name="eye" size={15} /> Output preview <small>{agent.outputTitle}</small>
            </h3>
            <blockquote className="mc-preview">{agent.outputText}</blockquote>
            <div className="mc-metrics">
              {metrics.map(([k, v]) => (
                <div key={k}>
                  <span>{k}</span>
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
          </>
        )}
        {tab === "outputs" && (
          <>
            <h3 className="mc-sec">
              <Icon name="eye" size={15} /> {agent.outputTitle}
            </h3>
            <blockquote className="mc-preview">{agent.outputText}</blockquote>
            <h3 className="mc-sec">Connections</h3>
            <ul className="mc-conns">
              {[...inEdges.map((e) => ({ e, dir: "in" as const })), ...outEdges.map((e) => ({ e, dir: "out" as const }))].map(
                ({ e, dir }) => (
                  <li key={e.id}>
                    <button onClick={() => onSelectEdge(e.id)}>
                      <span className="muted">{dir === "in" ? "Receives from" : "Sends to"}</span>{" "}
                      <strong>{AGENT_BY_ID[dir === "in" ? e.from : e.to].name}</strong>
                      <small>
                        {e.label} · {sim.edges[e.id].detail}
                      </small>
                    </button>
                  </li>
                ),
              )}
            </ul>
          </>
        )}
        {tab === "events" && (
          <ul className="mc-ev-list">
            {events.length === 0 && <li className="muted">No events for this agent yet.</li>}
            {[...events].reverse().map((e) => (
              <li key={e.id}>
                <time>{clock(e.ts)}</time>
                <span>{e.text}</span>
                <span className={`mc-pill mc-pill-${e.tone}`}>{e.label}</span>
              </li>
            ))}
          </ul>
        )}
        {tab === "usage" && (
          <>
            <div className="mc-metrics mc-metrics-2">
              {usage.map(([k, v]) => (
                <div key={k}>
                  <span>{k}</span>
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
            <p className="muted text-small">
              Last updated {ago(rt.updated, now)}. Usage values are sample data.
            </p>
          </>
        )}
      </div>

      {agent.id === "draft" && (
        <div className="mc-action">
          {rt.state === "approval" ? (
            <Button onClick={onReview}>
              <Icon name="approval-check-circle" size={16} /> Review 12 drafts
            </Button>
          ) : (
            <Button variant="secondary" onClick={onReview}>
              View 12 drafts
            </Button>
          )}
          <small>Approval and sending are separate actions.</small>
        </div>
      )}
    </>
  );
}

function EdgeInspector({
  edge,
  rt,
  sim,
  onBack,
  onSelectAgent,
}: {
  edge: EdgeDef;
  rt: EdgeRT;
  sim: Sim;
  onBack: () => void;
  onSelectAgent: (id: string) => void;
}) {
  const from = AGENT_BY_ID[edge.from],
    to = AGENT_BY_ID[edge.to];
  const records = edge.id === "qualify-crm" ? `${sim.crmDone} of ${edge.records} confirmed` : edge.records ? `${edge.records}` : "Trigger only";
  const tone: Tone =
    rt.status === "done" ? "green" : rt.status === "active" ? "green" : rt.status === "error" ? "red" : "muted";
  return (
    <>
      <header className="mc-ins-head">
        <span className="mc-ins-icon">
          <Icon name="arrow-right" size={20} />
        </span>
        <div>
          <h2>Payload</h2>
          <span className={`mc-pill mc-pill-${tone}`}>{rt.detail.split(" · ")[0]}</span>
          <small>{edge.label}</small>
        </div>
      </header>
      <div className="mc-tabpanel">
        <div className="mc-route">
          <button onClick={() => onSelectAgent(from.id)}>{from.name}</button>
          <Icon name="arrow-right" size={16} />
          <button onClick={() => onSelectAgent(to.id)}>{to.name}</button>
        </div>
        <dl className="mc-kv mc-kv-stack">
          <div>
            <dt>Records</dt>
            <dd>{records}</dd>
          </div>
          <div>
            <dt>Transfer status</dt>
            <dd>{rt.detail}</dd>
          </div>
          <div>
            <dt>{rt.status === "waiting" ? "Prepared" : "Timestamp"}</dt>
            <dd>{clock(rt.ts)}</dd>
          </div>
          <div>
            <dt>Fields</dt>
            <dd className="mc-fields">
              {edge.fields.map((f) => (
                <code key={f}>{f}</code>
              ))}
            </dd>
          </div>
        </dl>
        <h3 className="mc-sec">Sample record</h3>
        <dl className="mc-kv">
          {edge.sample.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="mc-action">
        <Button variant="secondary" onClick={onBack}>
          Back to {to.name}
        </Button>
      </div>
    </>
  );
}
