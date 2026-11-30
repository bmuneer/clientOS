# ClientOS API

FastAPI 0.162.5, Python 3.13, async SQLAlchemy 2.1, PostgreSQL in Docker and SQLite for local development/tests. Runtime dependencies are pinned in `requirements.lock`.

## Local development

Run these commands from `backend/`:

```sh
python3.13 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
.venv/bin/python -m pip install -e '.[test]'
.venv/bin/alembic upgrade head
DEMO_MODE=true .venv/bin/uvicorn app.main:app --reload --port 8000
```

The API is at `/api/v1`, development OpenAPI is at `/api/docs`, and health endpoints are `/health/live` and `/health/ready`. The root Compose stack runs migrations as a separate service before the API starts. Production does not automatically create tables.

```sh
.venv/bin/pytest -q
.venv/bin/alembic check
```

## API contract

- `POST /auth/register`: `{name,email,password,workspace_name}`. Passwords must contain at least 12 characters. Creates a new isolated workspace and owner.
- `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`: opaque revocable sessions. Auth responses include `{user,csrf_token}`. Session tokens are stored as SHA-256 digests; passwords use Argon2id. The session cookie is HttpOnly. Send `X-CSRF-Token` from the readable `clientos_csrf` cookie on authenticated mutations.
- `POST /auth/demo`: creates a separate workspace with fictional sample data only when `DEMO_MODE=true`. It never logs into another demo visitor's workspace. Disabled in production.
- `GET /{collection}`: `{items,total,page,page_size}` with `search`, `status`, `category`, `page`, and bounded `page_size` query parameters.
- `GET /{collection}/{id}`, `POST /{collection}`, `PATCH /{collection}/{id}`, `DELETE /{collection}/{id}`: tenant-scoped validated records. JSON fields are documented in `app/schemas.py`. Use `If-Match: <version>` when saving an existing record to reject stale edits. Audit metadata records mutations without copying sensitive message bodies.
- Collections: `leads`, `campaigns`, `catalog`, `approvals`, `proposals`, `opportunities`, `deals`, `tasks`, `knowledge`, `integrations`, `agents`, `suppressions`, `workflows`, `runs`, `inbox`, `notifications`. Run history is read-only through generic CRUD.
- `POST /approvals/{id}/review`: `{decision,expected_version,note}`. Decisions are `Approved`, `Rejected`, or `Changes requested`. Review requires owner/admin/manager access, rejects changed drafts, checks sender configuration, consent and suppressions for outreach, and verifies an attached proposal's exact version. Approving does not send anything.
- `POST /proposals/{id}/request-review`: atomically creates an exact-version approval and changes the proposal to `In review`.
- `POST /leads/import?dry_run=true`: multipart CSV preview; `dry_run=false` commits valid rows. Maximum 1,000 rows/2 MB, deduplicated by email, suppression-aware. Import never creates consent implicitly. The response reports invalid and duplicate rows.
- `GET /{collection}/export`: authenticated CSV export, capped at 10,000 rows, with formula-injection protection.
- `POST /knowledge/upload`, `GET /knowledge/{id}/download`: authorized file storage with a 10 MB limit, generated storage filenames and type checks. Text/Markdown/CSV content is indexed as bounded text. PDF/DOCX files remain `In review`; document parsing, OCR and vector indexing are not implemented.
- `POST /workflows/{id}/run`: `{lead_ids:[]}` runs up to 100 leads through configured rule-based qualification, task creation and review steps. Optional `Idempotency-Key` makes retries return the existing result. These are deterministic business rules, not autonomous provider execution. Every run is recorded and never sends messages.
- `POST /drafts/generate`: `{lead_id,kind,instructions}` calls a configured OpenAI-compatible model and stores a draft for human review. `kind` is `Outreach` or `Proposal`. Requests have timeouts, bounded input/output, restricted retries and a database-backed request limit. No API credentials are returned to browsers or stored in workspace JSON.
- `GET /dashboard`, `GET /analytics?days=30`: database aggregates, pipeline, source statistics, lead trends, pending reviews, tasks and audit activity. `days` filters the **record creation cohort**, not inferred marketing attribution. Dashboard totals have no time filter by default.
- `GET/PATCH /settings`: validated workspace preferences and resumable onboarding. `GET /members`, `PATCH /members/{id}` for owner-managed roles; `GET /audit` for authorized audit access.
- `POST /public/contact`: persists a request and returns its receipt ID. It does not claim to send an email. `GET /public/config` reports the capabilities currently enabled.

## Configuration and deployment

Read configuration from environment variables; arrays use JSON syntax. Production requires `APP_ENV=production`, a `postgresql+asyncpg://` database URL, `COOKIE_SECURE=true`, `DEMO_MODE=false`, `AUTO_CREATE_SCHEMA=false`, and HTTPS `ALLOWED_ORIGINS`. Set a specific `ALLOWED_HOSTS` allowlist. Use the root production Compose override behind a properly configured HTTPS endpoint.

The SSI draft provider uses `LITELLM_API_KEY` from the ignored root `.env` or the server-side deployment environment. Installations without that key can use `LLM_BASE_URL` (including `/v1`), `LLM_MODEL`, and `LLM_API_KEY` for another OpenAI-compatible provider. Keep credentials in the deployment secret store. Set Uvicorn's trusted proxy configuration to the actual gateway addresses so authenticated rate limits identify clients correctly; do not trust arbitrary forwarded headers on an exposed API.

The relational design indexes workspace, record type, status, timestamps, session expiry and unique email keys. Queries paginate rather than returning an entire workspace. Each API worker uses a pool of 10 connections with 20 overflow connections; size this against PostgreSQL's available connections when changing the worker count. Structured request logs include request IDs, paths, status and duration, without request bodies or secrets.

Back up PostgreSQL and the upload volume together, encrypt storage at the infrastructure layer, verify restore procedures, and apply migrations before rollout. The app supplies readiness and liveness checks; infrastructure monitoring and alert routing remain deployment responsibilities.

## Explicit implementation boundaries

The supplied guide is a concept handoff with 68 routes and 285 action contracts. Core data, editing, review, upload, import, reporting and local workflow paths are implemented here. Email/calendar/CRM/commerce OAuth adapters and delivery workers, external discovery/scraping, payment processing, real-time mailbox sync, public proposal signing and booking, email verification/password recovery delivery, MFA/SSO, custom permission creation, invitation delivery, document OCR/vector retrieval, and automated data-request fulfillment are not implemented. Their UI must show configuration/unavailable states rather than claim success. Integration status cannot be changed to connected through generic CRUD, campaign launch and proposal sending fail closed, and billing changes do not fabricate a charge.

The workspace's AI budget preference is stored for planning; provider cost metering and monetary budget enforcement require a production accounting integration. The model adapter is request-limited but does not imply an enforced currency spending cap. Run load tests and a deployment security review for the actual provider adapters and infrastructure before customer launch; the repository alone cannot establish production certification.
