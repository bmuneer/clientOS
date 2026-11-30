import json
import logging
import time
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .config import get_settings
from .db import engine
from .models import Base
from . import ai, operations, records, security, uploads, workspace

settings = get_settings()
logger = logging.getLogger("clientos")
logging.basicConfig(level=logging.INFO, format="%(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.auto_create_schema:
        async with engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)
    yield
    await engine.dispose()


app = FastAPI(title="ClientOS API", version="1.0.0", lifespan=lifespan,
              docs_url="/api/docs" if settings.app_env != "production" else None,
              openapi_url="/api/openapi.json" if settings.app_env != "production" else None,
              redoc_url=None)
app.add_middleware(CORSMiddleware, allow_origins=settings.allowed_origins, allow_credentials=True,
                   allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
                   allow_headers=["Content-Type", "X-CSRF-Token", "If-Match", "X-Request-ID", "Idempotency-Key"])
app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.allowed_hosts)


@app.middleware("http")
async def request_context(request: Request, call_next):
    request_id = str(uuid4())
    started = time.monotonic()
    request.state.request_id = request_id
    length = request.headers.get("content-length", "0")
    if not length.isdigit() or int(length) > settings.max_upload_bytes + 65536:
        return JSONResponse({"detail": "Request body is too large"}, status_code=413)
    # Bound chunked requests too. JSON payloads have a lower bound than uploaded files.
    body_limit = settings.max_upload_bytes + 65536 if "multipart/form-data" in request.headers.get("content-type", "") else 1024 * 1024
    if request.method in {"POST", "PATCH", "PUT"}:
        chunks, size = [], 0
        async for chunk in request.stream():
            size += len(chunk)
            if size > body_limit:
                return JSONResponse({"detail": "Request body is too large"}, status_code=413)
            chunks.append(chunk)
        request._body = b"".join(chunks)
    response = await call_next(request)
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "same-origin"
    response.headers["Cache-Control"] = "no-store"
    if settings.app_env == "production":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    logger.info(json.dumps({"request_id": request_id, "method": request.method, "path": request.url.path,
                            "status": response.status_code, "duration_ms": round((time.monotonic()-started)*1000, 2)}))
    return response


@app.exception_handler(Exception)
async def unhandled_error(request: Request, exc: Exception):
    logger.error(json.dumps({"request_id": getattr(request.state, "request_id", None),
                             "error_type": type(exc).__name__, "message": "Unhandled request error"}))
    return JSONResponse(status_code=500, content={"detail": "An unexpected error occurred",
                        "request_id": getattr(request.state, "request_id", None)})


@app.exception_handler(IntegrityError)
async def conflicting_record(request: Request, exc: IntegrityError):
    return JSONResponse(status_code=409, content={"detail": "This record already exists or conflicts with another record"})


@app.get("/health/live", include_in_schema=False)
async def liveness():
    return {"status": "ok"}


@app.get("/health/ready", include_in_schema=False)
async def readiness():
    try:
        async with engine.connect() as connection:
            await connection.execute(text("SELECT 1 FROM workspaces LIMIT 1"))
        return {"status": "ready"}
    except Exception:
        return JSONResponse({"status": "not_ready"}, status_code=503)


app.include_router(security.router, prefix="/api/v1")
app.include_router(workspace.router, prefix="/api/v1")
app.include_router(uploads.router, prefix="/api/v1")
app.include_router(ai.router, prefix="/api/v1")
app.include_router(operations.router, prefix="/api/v1")
app.include_router(records.router, prefix="/api/v1")
