# ClientOS

Client acquisition workspace built from the design guide, screen references, icons, and artwork in `data/`. The implementation uses **Next.js 16.4.6**, **React 19.3.1**, **FastAPI 0.162.5**, Python 3.13, and PostgreSQL 17. Framework versions were verified on 12 November 2026 and dependencies are locked.

This repository provides a working Docker application with persisted core workflows. It is **not a completed implementation of all 285 action contracts** in the concept guide. Provider adapters and several advanced workflows remain unavailable; see [implementation status](docs/implementation-status.md) and [backend boundaries](backend/README.md#explicit-implementation-boundaries). The application does not fabricate successful sends, connections, payments, or approvals.

## Run with Docker

Requirements: Docker Engine/Desktop with Compose.

```sh
python3 scripts/setup_env.py
docker compose up --build -d --wait
```

Open **http://localhost:8080**. Select **Open SSI demo workspace** on the sign-in page to explore U.S. target companies in an isolated SSI workspace, or register a new empty workspace. The SSI demo reopens the same workspace during an active demo session. On localhost, the sign-in form also prefills an optional persistent sample account (`demo@clientos.example.com`) using `LOCAL_DEMO_PASSWORD`. This local sample workspace retains your edits across sign-ins. Autofill does not submit the form. The account and existing sessions are rejected outside local development/demo mode; production overrides clear the password setting. Local demo mode is explicitly enabled in `.env.example` and rejected by production mode.

`setup_env.py` generates a random PostgreSQL password, writes `.env` with mode 0600, and does not overwrite an existing file. Never commit `.env`.

```sh
docker compose ps
docker compose logs -f --tail=100
docker compose down
```

`down` preserves database and uploaded-file volumes. Do not add `--volumes` unless you intend to delete the local application's data.

## Architecture

```text
Browser → nginx :8080 → Next.js standalone :3000
                     → /api/* → FastAPI :8000 → PostgreSQL
                                            → private upload volume
```

Only nginx is published to the host, bound to localhost by default. API, database, and web communicate over the Compose network. A separate migration job completes before the API starts. API and frontend run as non-root users with read-only filesystems, dropped capabilities, health checks, and persistent data volumes. nginx compresses text responses, caches versioned frontend assets, enforces request/upload limits, and throttles authentication attempts.

The API uses asynchronous database access, tenant-scoped indexed queries, bounded pagination, optimistic concurrency, Argon2 password hashing, revocable HttpOnly session cookies, CSRF validation, and role checks. Human review records decisions against exact versions; approval is separate from execution. The frontend uses a nonce-based script CSP, semantic controls, keyboard focus management, responsive navigation, loading/error states, and server-confirmed saves.

## Implemented workflows

- Public home, product and industry pages, illustrative pricing, resources, contact intake, authentication and resumable onboarding.
- Workspace dashboard, search and pagination, lead CRUD and CSV preview/import/export, opportunity records, deal stages, catalog editing.
- Campaign drafts and sequence editing; shared inbox drafts submitted for review.
- AI specialist configuration, deterministic manual workflows, idempotent runs and run history. SSI LiteLLM can generate outreach and proposal drafts for review.
- Approval review with blockers, proposal drafting and exact-version review, knowledge notes and file storage, calendar/task records, analytics and audit history.
- Workspace settings, member role management, suppression lists, outreach controls, and explicit connection/billing readiness states.

Some guide routes intentionally show unavailable states, and some share a more limited implementation. The route audit documents the difference instead of treating a rendered page as proof of completed functionality.

## Local development

See [backend setup](backend/README.md#local-development). For a development API on port 8001 and frontend on port 3001:

```sh
cd backend
.venv/bin/alembic upgrade head
DEMO_MODE=true ALLOWED_ORIGINS='["http://localhost:3001","http://127.0.0.1:3001"]' \
  .venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8001
```

In another terminal:

```sh
cd frontend
npm ci
API_INTERNAL_URL=http://127.0.0.1:8001 npm run dev -- --port 3001
```

The frontend proxies `/api/v1` to the API. Browser credentials stay on the same origin. Production Docker routes API traffic directly through nginx.

## SSI LiteLLM drafts

Set `LITELLM_API_KEY` in the ignored root `.env` and restart the API. Compose passes the key to the API service at runtime. For a Vercel deployment, set the same variable on the server-side project that runs the FastAPI code. Never use a `NEXT_PUBLIC_` variable for the key.

Open a lead and select **Draft outreach**. For example, import a U.S. prospect with an AI or IT hiring signal in the lead notes, add your software house's actual services under **Knowledge**, and ask for an introduction focused on the relevant service. Drafts appear under **Approvals** for review. Finding new prospects requires a separate source, such as your own lead CSV.

The API uses `claude-haiku` for outreach (up to 500 output tokens) and `claude-sonnet-5-5` for proposals (up to 1,100). Each action makes one provider request. LiteLLM generation is limited to 30 requests per workspace per clock hour and 30 across the deployment per clock minute. SSI enforces the shared $25 budget.

## Agent-A-Thon judging demo

Open [the local judging demo](http://localhost:8080/agent-a-thon) after starting Compose. It runs without an account and checks the public Figma, Affirm and Samsara hiring boards for U.S. AI, machine learning and data engineering openings. Select an employer to inspect the posting and qualify the opportunity for SSI.

1. Sonnet plans a lookup and requests the `read_prospect_evidence` tool for the selected prospect.
2. The app executes the tool against the selected employer posting and hands the result to Haiku to qualify.
3. The qualification determines whether Haiku prepares an outreach draft for human review. A nonmatch ends the run before drafting.

The app displays the planning request, tool result, qualification, and resulting action. Runs make at most three token-capped model calls without automatic retries. The public demo uses an instance-level request limit and checks the shared LiteLLM budget before generation, reserving the last $5. The demo accepts only posting IDs found by the server.

For a standalone judging deployment on Vercel, use Next.js with **frontend** as the root directory. Set `CLIENTOS_JUDGING_ONLY=true` and add `LITELLM_API_KEY` as a sensitive server-side production variable before deploying. The production root redirects to the judging demo. This demo runs on the Next.js server and needs no PostgreSQL or FastAPI deployment.

**Submission summary.** ClientOS helps a software house evaluate U.S. IT and AI sales prospects. A Sonnet research planner requests the prospect evidence tool, a Haiku qualifier checks the signal against the target market and services, and a Haiku outreach agent drafts a message for human review when there is a fit. The public demo links to employer evidence and treats hiring activity as exploratory until vendor interest is confirmed.

## Split production deployment

The [public application](https://clientos-agent-a-thon.vercel.app/) serves the full frontend from Vercel. Set `CLIENTOS_JUDGING_ONLY=false` and `API_INTERNAL_URL=https://tradelynks.com/clientos` in production before building. Browser requests to `/api` go through the same-origin rewrite. The live prospect workflow remains at `/agent-a-thon`.

The logistics host runs a separate ClientOS API, PostgreSQL database and uploads volume under the `clientos` Compose project. Apply `compose.yaml`, `compose.production.yaml` and `compose.split.yaml` together and start the `api` service. The TLS proxy forwards `/clientos/` to `clientos-backend:8000` on the `clientos-ingress` Docker network. Reattach the proxy to this network if it is recreated. Check `/clientos/health/ready` after changes.

For workspace AI drafts, store the SSI key in Vercel. Configure a separate random shared credential in the backend's `LLM_API_KEY` and Vercel's sensitive `CLIENTOS_RELAY_SECRET`. Set the backend's `LLM_MODEL=ssi-relay` and `LLM_BASE_URL=https://clientos-agent-a-thon.vercel.app/internal/drafts`. The relay applies the same budget reserve as the judging workflow.

## Validation

```sh
(cd backend && .venv/bin/pytest -q)
(cd frontend && npm run typecheck && npm run build)
```

From the repository root, test the running Docker deployment:

```sh
backend/.venv/bin/python scripts/smoke_test.py --base-url http://127.0.0.1:8080
```

The LiteLLM validation passed **41 backend tests** and **11 running Docker-stack checks**. A separate live check imported a fictional U.S. software prospect with an AI engineering job posting. Both Claude models produced drafts that persisted in the approval queue, and the API rejected generation once the lead was suppressed.

The smoke test uses a new disposable demo workspace to check PostgreSQL aggregation, gateway routing, sessions, CSRF, pagination, persistence, stale-write conflicts, knowledge uploads/downloads, workflow retries, suppression propagation and logout. It never sends external messages. GitHub Actions validates the API tests and frontend build.

Browser checks covered the public desktop/mobile homepage, sign-in layout, invalid-login feedback, and the seeded dashboard. Saved browser permissions blocked further visual testing. Full pixel-by-pixel matching, all interactive routes, load capacity, and real provider behavior have not been certified.

## Production deployment

Use the provided override behind an HTTPS reverse proxy or load balancer:

```sh
docker compose -f compose.yaml -f compose.production.yaml up --build -d --wait
```

Before that command, set HTTPS `ALLOWED_ORIGINS` and the real domain in `ALLOWED_HOSTS`. The override enforces production configuration, disables demo mode, and enables secure cookies. An HTTP-only deployment cannot authenticate using secure cookies. Database credentials and provider secrets should come from the deployment secret store. Keep the API private; forwarded-client headers are trusted only because nginx overwrites them on the isolated container network.

Set `HTTP_BIND` only to the private interface reached by the TLS terminator. Configure certificate renewal, HSTS, backups, restore testing, alerting, uptime checks, and retention for your environment. Back up PostgreSQL and uploaded files together. Production guards do not replace load tests, a security review, or business-specific acceptance testing.

Installations without `LITELLM_API_KEY` can configure another OpenAI-compatible provider using `LLM_BASE_URL` (including `/v1`), `LLM_MODEL`, and, if required by that provider, `LLM_API_KEY`. Monetary AI budgets in workspace settings are planning preferences.

Email/calendar/CRM/commerce OAuth, delivery workers, billing, invitations, password-recovery email, MFA/SSO, public proposal signing, public booking, full document indexing, and automated data-request fulfillment require further implementation and service configuration before customer launch.
