# Implementation status

Source audit against the 68 canonical route templates in `data/ClientOS_Complete_Website_Design_Guide.pdf`, pages 19–21. Reviewed on 12 November 2026. The guide also specifies 285 action contracts; this implementation does **not** complete all of them. Rendering a route, displaying sample records, or saving a configuration preference does not demonstrate an operational integration.

## Reading the audit

- **Implemented, scoped:** the named core interactions have application/API support. The boundary column identifies omitted parts of the guide.
- **Partial:** working functionality exists, but the specialized page or important action contracts remain incomplete.
- **Local-only:** editorial content, browser interaction, or a preview; no corresponding external operation occurs.
- **Unavailable:** an explanatory state or fallback exists, but the specified capability is not implemented.

“Local” does not mean in-memory application storage: core workspace records persist in PostgreSQL in Docker. Demo records are fictional and isolated per demo workspace. This is a source coverage audit, not certification of every route, accessibility requirement, provider integration, security property, or visual match.

## Public and client-acquisition routes

| ID | Canonical route | Status | Implemented behavior and boundary |
| --- | --- | --- | --- |
| P01 | `/` | Local-only | Supplied artwork, product explanation, industry links, accessible sample preview. Interactive demo uses server-created demo sessions only when enabled. |
| P02 | `/product` | Local-only | Product chapters, anchors, workflow signup links, integration-readiness explanations. Chapter illustrations are explanatory UI, not live integrations. |
| P03 | `/solutions/:vertical` | Local-only | Software, trading, and product-sales variants with signup preferences and labeled samples. No verified customer case studies or automated industry discovery. |
| P04 | `/pricing` | Local-only | Illustrative monthly plans, annual-price unavailable state, volume estimate, FAQ, signup preference. No checkout, approved commercial pricing, entitlement purchase, or usage charge calculation. |
| P05 | `/contact` | Partial | Validated enquiry persists through `POST /public/contact` and returns a reference. No email delivery, support queue UI, booking, or follow-up automation. |
| P06 | `/resources` | Local-only | Six authored guides, client-side search/category filtering, shareable search query, no-result reset. No CMS or server-side content search. |
| P07 | `/resources/:slug` | Local-only | Published guide content, section anchors, copy link, browser-local helpfulness feedback. Feedback is not sent to a support system. |
| P08 | `/legal/:document` | Unavailable | Explains that approved policy text is missing and links to contact. No invented legal approval, policy PDF export, or optional-tracker consent system. |
| P09 | `/sign-in` | Implemented, scoped | Email/password authentication, generic credential failures, session cookies, sign-out API, optional demo entry. No MFA, SSO, or multi-workspace selector. |
| P10 | `/sign-up` | Partial | Creates an account and its workspace, respects registration capability, continues to onboarding. No invitation acceptance, approved-agreement version capture, verification email, or subscription purchase. |
| P11 | `/verify-email` | Unavailable | Status/help screen only. No verification challenge, resend, email correction, or delivery service. |
| P12 | `/reset-password` | Unavailable | Recovery-unavailable explanation and disabled submission. No reset token issuance, mail delivery, or password-reset completion. |
| P13 | `/onboarding` | Partial | Five-step persisted/resumable setup with business, client, offering, connection-readiness and review data. No website extraction, provider OAuth, or automatic discovery. |
| P14 | `/app` | Implemented, scoped | Authenticated overview with server-derived record counts, lead trend, pipeline totals, recent audit events, and agent links. No real provider telemetry. |
| P15 | `/app/discovery` | Partial | Saves ideal-client criteria and provides import/integration entry points. No search engine, approved enrichment source, crawler, live lead discovery, or source-permission validation service. |
| P16 | `/app/leads` | Implemented, scoped | Lead creation, search, status filter, paginated library and CSV export. No saved-list management, enrichment, bulk assignment, or external CRM synchronization. |
| P17 | `/app/leads/:leadId` | Partial | Tenant-scoped record details, editable fields, consent flag, notes and status; provider-backed outreach draft generation is exposed when the deployment has a configured model. No full evidence/contact timeline, enrichment history, linked CRM view, or complete lead-profile action set. |
| P18 | `/app/leads/import` | Implemented, scoped | CSV validation preview and explicit import, duplicate-email handling, suppression preservation; 2 MB/1,000-row bounds. No interactive column mapper or durable import-job queue. |
| P19 | `/app/opportunities` | Partial | Searchable/paginated manually maintained opportunity records. No tender/RFP ingestion, monitoring feeds, source refresh, or opportunity alerts. |
| P20 | `/app/opportunities/:opportunityId` | Partial | Generic editable opportunity record with value, description and source URL. No tender requirement extraction, attachment review, or submission workflow. |
| P21 | `/app/pipeline` | Implemented, scoped | Deal board, creation, stage changes and stored-value totals. No CRM sync, complete stage-rule engine, drag-and-drop contract coverage, or forecasting model. |
| P22 | `/app/deals/:dealId` | Partial | Generic deal details, next step, values and status editing. No full negotiation workspace, linked conversation timeline, contract or payment execution. |
| P23 | `/app/campaigns` | Partial | Draft campaign creation, list, status tabs and stored counters. No recipient-enrollment engine or live delivery statistics. |
| P24 | `/app/campaigns/:campaignId` | Partial | Shares the sequence editing implementation. A dedicated campaign-performance/activity workspace is not implemented. |
| P25 | `/app/campaigns/new` | Partial | Opens the campaign creation modal. No multi-stage audience, sender, channel, schedule and eligibility setup wizard. |
| P26 | `/app/campaigns/:campaignId/sequence` | Implemented, scoped | Persisted email/wait/task steps, editable content, insertion/removal and optimistic conflict checks. No scheduling engine, validated personalization expansion, or actual sends. |
| P27 | `/app/campaigns/:campaignId/review` | Partial | Readiness explanation and links to sender/outreach/review settings. Launch is refused without operational infrastructure; no delivery queue or executable campaign launch. |
| P28 | `/app/inbox` | Partial | Stored conversations, read state, filters and draft replies submitted to approval. No email-provider ingestion, threaded mailbox sync, attachments, or outbound replies. |
| P29 | `/app/proposals` | Implemented, scoped | Drafts, templates, filtering, export and version-bound review request. No public delivery, signing, acceptance or revenue recognition. |
| P30 | `/app/proposals/:proposalId/edit` | Partial | Reuses the proposal draft modal with content/value/currency editing and reviewed-state restrictions. No full rich editor, catalog line-item pricing, PDF generation, or version comparison. |
| P31 | `/p/:shareToken` | Unavailable | Unavailable-share explanation. No secure share-token service, client portal, viewed events, signatures, comments or acceptance. |
| P32 | `/app/meetings` | Partial | Workspace task/meeting records in a weekly calendar with create/edit controls. No provider calendar sync, invitations, conference links or conflict checking. |
| P33 | `/book/:bookingSlug` | Unavailable | Booking-unavailable explanation. No live availability, public slot reservation, rescheduling or cancellation. |
| P34 | `/app/tasks` | Implemented, scoped | Persistent task list, dates, types, priorities, company context, notes and completion. No background reminders or external task/calendar synchronization. |

## Agents, administration and operations

| ID | Canonical route | Status | Implemented behavior and boundary |
| --- | --- | --- | --- |
| A01 | `/app/agents` | Partial | Specialist configuration inventory, creation, status display and pause controls. Agent records are not autonomous running services. |
| A02 | `/app/agents/:agentId/settings` | Partial | Generic record editor for role, instructions, provider/model labels and review preference. No per-agent credential validation, execution sandbox, tool permissions or agent evaluation suite. |
| A03 | `/app/workflows` | Implemented, scoped | Persisted workflow definitions and navigation to their builder. No complete reusable template marketplace or scheduled triggers. |
| A04 | `/app/workflows/:workflowId` | Implemented, scoped | Manual workflow editing/activation and bounded deterministic runs for qualification, follow-up tasks and review requests. No general DAG/branch engine, external actions, queue worker or long-running orchestration. |
| A05 | `/app/runs` | Implemented, scoped | Paginated, server-written run history with stored status and results. No distributed job supervision, streaming logs or per-step cost monitoring. |
| A06 | `/app/runs/:runId` | Partial | Generic run record/output view. No detailed step trace, checkpoint restart, partial-failure retry or cancellation engine. |
| A07 | `/app/knowledge` | Partial | Notes, bounded file upload/storage/download, search/filter and archival. TXT/Markdown/CSV text is stored in bounded form; PDF/DOCX extraction and indexing are not implemented. |
| A08 | `/app/knowledge/:sourceId` | Partial | Shares source inspector and stored content/download controls. No chunk-level citations, extraction approval workflow, embeddings or re-index jobs. |
| A09 | `/app/catalog` | Implemented, scoped | Supplied item artwork, category tabs, offering create/edit records, pricing and sync-readiness labels. No commerce/ERP synchronization. |
| A10 | `/app/catalog/:itemId` | Partial | Generic offering record/editor. No complete variant, inventory, tax, tiered-price, or product-image management workflow. |
| A11 | `/app/catalog/price-books/:priceBookId` | Unavailable | Explicit unavailable state with a catalog link. Individual catalog prices can be edited; separate price books are not modeled. |
| A12 | `/app/integrations` | Partial | Connector catalog, filters and setup explanations; CSV import is available. External providers have no live OAuth or sync adapters. |
| A13 | `/app/integrations/:connectionId` | Partial | Shared connector detail/readiness panel. No authorization callback, reconnect, secret rotation, capability test or real sync history. |
| A14 | `/app/settings/ai` | Partial | Persists provider/model/fallback/budget preferences. Deployment-wide OpenAI-compatible draft API exists separately; these UI preferences do not configure or activate it. |
| A15 | `/app/settings/ai/routing` | Partial | Shares the AI preference form. No live model capability probing, per-task routing, automatic fallback execution, cost metering or monetary-budget enforcement. |
| A16 | `/app/analytics` | Implemented, scoped | Server-derived counts, selected-period lead data, source summaries, stage chart and export. No complete attribution model, predictive forecasts, live provider telemetry or saved-report engine. |
| A17 | `/app/analytics/reports/:reportId` | Unavailable | No saved-report resource, persistence, sharing or scheduling. The route shows an explicit unavailable state instead of substituting a different report. |
| A18 | `/app/approvals` | Implemented, scoped | Queue, content/checklist view, blockers, review notes, exact-version decisions and separate approval-versus-execution semantics. No external sending occurs. |
| A19 | `/app/approvals/:approvalId` | Implemented, scoped | Loads the exact approval independently of the paginated queue and uses the shared review surface. An invalid or inaccessible ID produces an error rather than an unrelated approval. No external dispatch. |
| A20 | `/app/notifications` | Partial | Reads stored notifications and persists read state. No complete event-driven notification producer, email/push delivery or notification scheduling. |
| A21 | `/app/help` | Local-only | Help cards link to public guides and implemented workspace sections. No live support ticket system. |
| A22 | `/app/settings/workspace` | Implemented, scoped | Persists workspace name, timezone and sender defaults with administrative access checks. No multi-workspace switching, ownership transfer, billing identity verification or complete workspace lifecycle. |
| A23 | `/app/settings/profile` | Partial | Currently renders workspace identity settings. Editing the signed-in user's name/email/avatar, personal preferences and password is not implemented. |
| A24 | `/app/settings/brand` | Partial | Sender/business identity fields are available. No dedicated brand assets, style examples, terminology library or brand-preview editor; onboarding stores a simple tone preference separately. |
| A25 | `/app/settings/team` | Partial | Lists existing workspace members and supports owner-authorized role updates. No invitations, invite acceptance, membership removal or joining an existing workspace. |
| A26 | `/app/settings/roles` | Partial | Displays built-in roles and member counts. No custom roles, granular permission policy editor or ownership-transfer workflow. |
| A27 | `/app/settings/security` | Partial | Authentication state and server-revoking current-session sign-out. No MFA, SSO, password change, session inventory, IP policy or all-session revocation UI. |
| A28 | `/app/settings/billing` | Local-only / partial | Displays inactive billing and local plan-change preview; spending/review preferences can be saved. No purchase, subscription, proration, payment method or billing provider. |
| A29 | `/app/settings/usage` | Partial | Saved budget preferences and explicit unmetered state. No provider token/currency ledger, usage billing or enforced monetary cap. |
| A30 | `/app/settings/billing/invoices` | Unavailable | Shares billing's empty invoice area. No invoice records, paid/unpaid reconciliation or downloadable invoices. |
| A31 | `/app/settings/outreach` | Implemented, scoped | Saves sender identity, pause flag, review preference and daily-limit setting. No dispatch worker, deliverability checks or channel-specific sending implementation. |
| A32 | `/app/settings/suppression` | Implemented, scoped | Adds/searches/filters suppressed addresses, enforces restrictions on local lead/review paths and exports displayed rows. No public unsubscribe link endpoint, bounce webhook or consent restoration workflow. |
| A33 | `/app/settings/audit` | Implemented, scoped | Paginated server-recorded workspace changes with actor/resource/time. No full search, export or retention administration. |
| A34 | `/app/settings/data-requests` | Unavailable | Administrative guidance only. No request intake/state machine, subject verification, cross-system export/erasure or retention enforcement. |

**Not in the canonical route list — `/app/mission-control` (Agent Mission Control): Local-only.** A single-screen view of the agent network, per-agent inspector, payload inspector, run focus and a live activity log. All agent states, payloads, progress and events come from a sample simulation that runs in the browser (`frontend/src/components/mission-control.tsx`); nothing is read from real runs, and there is no streaming endpoint. Pause stream, Follow live, run focus, search and status filters are real browser interactions. "Pause new runs" only changes this screen; it does not stop any backend work. "Retry now" and draft approval act on the simulation, and sending is shown as unavailable. The "Reconnecting" state is triggered by the browser's `offline` event. Wiring it to real data requires a run/agent event API (see A05/A06).

## Backend and external-service boundaries

The API supports tenant-scoped records, authentication, role checks, validated mutations, CSV import/export, private uploads, audit events, deterministic manual workflows and review decisions. Docker uses PostgreSQL; SQLite remains a development/test option. These are application foundations, not proof that the whole concept is production-complete.

| Area | Available now | Still required |
| --- | --- | --- |
| AI generation | `POST /api/v1/drafts/generate`, when `LLM_BASE_URL`, `LLM_MODEL` and any required key are configured; bounded OpenAI-compatible request, retry, saved run and pending approval. | Lead-detail generation is available in the frontend. Live-provider verification, multi-provider routing, monetary metering/caps, vector retrieval, autonomous agent runtime and tool execution remain absent. |
| Workflow execution | Synchronous, bounded local rules against workspace leads; idempotency support and recorded results. | Durable background workers, queue retries, scheduling, branching orchestration, recovery checkpoints and external side effects. |
| Email/SMS/voice | Drafts, sender settings, review and suppression records. | OAuth/provider adapters, outbound delivery, inbound replies, unsubscribe handling, bounce/complaint webhooks and delivery idempotency. |
| Discovery and enrichment | Manual records, CSV import, saved criteria and source fields. | Permitted data-provider integrations, evidence collection, source contracts, enrichment and RFP monitoring. |
| CRM/calendar/commerce | Manual records and explicit readiness information. | OAuth callbacks, encrypted token lifecycle, scoped capability tests, webhooks, synchronization and reconciliation. |
| Knowledge | Private files, downloads, notes and limited plain-text context. | PDF/DOCX text extraction, OCR, malware scanning, source review/indexing jobs, embeddings and citation-aware retrieval. |
| Proposals and billing | Draft editing, version-bound internal review and illustrative plan previews. | Public share tokens, signing/acceptance, document rendering, payment provider, subscriptions, entitlements and invoices. |
| Identity and administration | Password sessions, CSRF/origin checks, tenant boundaries and built-in roles. | Recovery/verification mail, MFA/SSO, invitations, personal-profile management, workspace joining/transfers and account lifecycle operations. |
| Operations | Container health checks, migrations, bounded requests, structured application logs and test/build tooling. | Deployment-specific TLS/certificates, backup/restore exercise, alerting, capacity/load tests, disaster recovery, security review and an approved retention policy. |

## Routing and UI limitations

- The Next.js catch-all chooses shared components; route availability alone must not be counted as 68 completed screens. Campaign overview, profile, brand, AI routing and invoices reuse reduced implementations.
- The audit identified paginated-list-dependent detail selection. Approval, proposal, knowledge and integration detail routes now fetch explicit IDs independently; maintain this behavior when changing list filters or pagination. An approval link must never fall back to an unrelated queue entry.
- Saved-report persistence is absent; `/app/analytics/reports/:reportId` must remain an explicit unavailable state until implemented.
- Unknown application paths currently fall through to Help; a complete route-level 404 policy and per-page metadata remain unfinished.
- Several library views paginate, while some dashboard/card views are bounded snapshots. Some frontend CSV exports include displayed rows only. Do not treat a visible count or export as an unbounded account-wide report without checking its implementation.
- Several currency labels remain USD and calendar UI uses `Asia/Karachi`; full workspace-currency/timezone propagation is incomplete.

## Verification boundary

See the repository README for commands and the recorded verification scope. Source review covers the dispatch and API boundaries above. Limited browser checks verified the public homepage and sign-in layouts at desktop and phone widths, demo-dialog behavior and invalid-login feedback; broader browser verification was interrupted by saved browser permissions. No full image-diff review, 285-contract acceptance suite, real provider transaction, production load test or independent security assessment was completed. Consequently, neither a 100% visual match nor unrestricted production readiness is claimed.
