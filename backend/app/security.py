import hashlib
import secrets
import time
from datetime import timedelta
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool

from .config import get_settings
from .local_demo import LOCAL_DEMO_EMAIL, local_demo_allowed
from .db import get_db
from .models import AuditEvent, RateBucket, Session, User, Workspace, now, uid
from .schemas import Login, Registration, WorkspaceSettings

router = APIRouter(prefix="/auth", tags=["Authentication"])
settings = get_settings()
hasher = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=2)
DUMMY_HASH = hasher.hash(secrets.token_urlsafe(32))
DB = Annotated[AsyncSession, Depends(get_db)]


def digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def audit(db: AsyncSession, user: User, action: str, resource_id: str | None = None, **details):
    db.add(AuditEvent(workspace_id=user.workspace_id, actor_id=user.id, action=action,
                      resource_id=resource_id, details=details))


async def rate_limit(db: AsyncSession, request: Request, scope: str, limit=20, seconds=900, *, per_ip=True):
    # Atomic database-backed counters work across API processes. Never trust caller-supplied forwarding headers.
    host = request.client.host if request.client else "unknown"
    window = int(time.time()) // seconds
    key = digest(f"{scope}:{host}:{window}" if per_ip else f"{scope}:{window}")
    insert = pg_insert if db.bind.dialect.name == "postgresql" else sqlite_insert
    statement = insert(RateBucket).values(key=key, hits=1, expires_at=now() + timedelta(seconds=seconds))
    statement = statement.on_conflict_do_update(index_elements=[RateBucket.key],
                                                set_={"hits": RateBucket.hits + 1}).returning(RateBucket.hits)
    hits = (await db.execute(statement)).scalar_one()
    await db.execute(delete(RateBucket).where(RateBucket.expires_at < now() - timedelta(days=1)))
    await db.commit()
    if hits > limit:
        raise HTTPException(429, "Too many requests. Please try again later.", headers={"Retry-After": str(seconds)})


def verify_origin(request: Request):
    origin = request.headers.get("origin")
    if origin and origin not in settings.allowed_origins:
        raise HTTPException(403, "Origin is not allowed")


async def current_user(request: Request, db: DB) -> User:
    token = request.cookies.get("clientos_session")
    if not token:
        raise HTTPException(401, "Sign in to continue")
    session = await db.get(Session, digest(token))
    if session is None:
        raise HTTPException(401, "Your session has expired")
    expiry = session.expires_at
    if expiry.tzinfo is None:
        expiry = expiry.replace(tzinfo=now().tzinfo)
    if expiry < now():
        await db.delete(session)
        await db.commit()
        raise HTTPException(401, "Your session has expired")
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        verify_origin(request)
        csrf = request.headers.get("x-csrf-token", "")
        if not csrf or not secrets.compare_digest(session.csrf_hash, digest(csrf)):
            raise HTTPException(403, "Invalid CSRF token")
    user = await db.get(User, session.user_id)
    if user is None:
        raise HTTPException(401, "Sign in to continue")
    if user.email == LOCAL_DEMO_EMAIL and not local_demo_allowed(request, settings):
        raise HTTPException(401, "Sign in to continue")
    request.state.user_id = user.id
    return user


Actor = Annotated[User, Depends(current_user)]


def require_role(user: User, *roles: str):
    if user.role not in roles:
        raise HTTPException(403, "Your role does not allow this action")


async def user_payload(user: User, db: AsyncSession):
    workspace = await db.get(Workspace, user.workspace_id)
    return {"id": user.id, "name": user.name, "email": user.email, "role": user.role,
            "workspace": {"id": workspace.id, "name": workspace.name}, "demo": user.email.endswith("@demo.clientos.invalid") or user.email == LOCAL_DEMO_EMAIL}


async def create_session(user: User, db: AsyncSession, response: Response):
    token, csrf = secrets.token_urlsafe(48), secrets.token_urlsafe(32)
    db.add(Session(token_hash=digest(token), user_id=user.id, csrf_hash=digest(csrf),
                   expires_at=now() + timedelta(hours=settings.session_hours)))
    await db.execute(delete(Session).where(Session.expires_at < now()))
    await db.commit()
    cookie = dict(secure=settings.cookie_secure, samesite="lax", max_age=settings.session_hours * 3600, path="/")
    response.set_cookie("clientos_session", token, httponly=True, **cookie)
    response.set_cookie("clientos_csrf", csrf, httponly=False, **cookie)
    return {"user": await user_payload(user, db), "csrf_token": csrf}


@router.post("/register", status_code=201)
async def register(payload: Registration, request: Request, response: Response, db: DB):
    verify_origin(request)
    if str(payload.email).lower() == LOCAL_DEMO_EMAIL:
        raise HTTPException(422, "This email is reserved for the local demo workspace")
    if not settings.allow_registration:
        raise HTTPException(403, "Registration is currently disabled")
    await rate_limit(db, request, "register", limit=10)
    workspace = Workspace(name=payload.workspace_name,
                          settings=WorkspaceSettings(workspace_name=payload.workspace_name).model_dump(mode="json"))
    db.add(workspace)
    await db.flush()
    user = User(workspace_id=workspace.id, name=payload.name, email=str(payload.email).lower(), role="owner",
                password_hash=await run_in_threadpool(hasher.hash, payload.password))
    db.add(user)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, "An account with this email already exists")
    audit(db, user, "account.registered")
    return await create_session(user, db, response)


@router.post("/login")
async def login(payload: Login, request: Request, response: Response, db: DB):
    verify_origin(request)
    await rate_limit(db, request, "login", limit=20)
    user = (await db.execute(select(User).where(User.email == str(payload.email).lower()))).scalar_one_or_none()
    if user and user.email == LOCAL_DEMO_EMAIL and not local_demo_allowed(request, settings):
        raise HTTPException(401, "Incorrect email or password")
    try:
        await run_in_threadpool(hasher.verify, user.password_hash if user else DUMMY_HASH, payload.password)
    except VerificationError:
        raise HTTPException(401, "Incorrect email or password")
    if user is None:
        raise HTTPException(401, "Incorrect email or password")
    if hasher.check_needs_rehash(user.password_hash):
        user.password_hash = await run_in_threadpool(hasher.hash, payload.password)
    audit(db, user, "account.signed_in")
    return await create_session(user, db, response)


@router.get("/me")
async def me(user: Actor, request: Request, db: DB):
    return {"user": await user_payload(user, db), "csrf_token": request.cookies.get("clientos_csrf", "")}


@router.post("/logout", status_code=204)
async def logout(user: Actor, request: Request, response: Response, db: DB):
    await db.execute(delete(Session).where(Session.token_hash == digest(request.cookies.get("clientos_session", ""))))
    audit(db, user, "account.signed_out")
    await db.commit()
    response.delete_cookie("clientos_session", path="/", secure=settings.cookie_secure, samesite="lax")
    response.delete_cookie("clientos_csrf", path="/", secure=settings.cookie_secure, samesite="lax")


@router.post("/demo", status_code=201)
async def demo(request: Request, response: Response, db: DB):
    if not settings.demo_mode:
        raise HTTPException(404, "Not found")
    verify_origin(request)
    await rate_limit(db, request, "demo", limit=30)
    from .seed import seed_workspace
    workspace = Workspace(name="AcmeStudio", settings=WorkspaceSettings(workspace_name="AcmeStudio").model_dump(mode="json"))
    db.add(workspace)
    await db.flush()
    user = User(workspace_id=workspace.id, name="Bilawal Muneer", email=f"{uid()}@demo.clientos.invalid",
                role="owner", password_hash=await run_in_threadpool(hasher.hash, secrets.token_urlsafe(48)))
    db.add(user)
    await db.flush()
    await seed_workspace(db, workspace, user)
    return await create_session(user, db, response)


@router.post("/ssi-demo", status_code=201)
async def ssi_demo(request: Request, response: Response, db: DB):
    if not (settings.public_ssi_demo or settings.demo_mode):
        raise HTTPException(404, "SSI demo is unavailable")
    verify_origin(request)
    if request.cookies.get("clientos_session"):
        try:
            visitor = await current_user(request, db)
        except HTTPException as exc:
            if exc.status_code != 401:
                raise
        else:
            if visitor.email.startswith("ssi-") and visitor.email.endswith("@demo.clientos.invalid"):
                from .ssi_prospecting import install_ssi_workflow
                await install_ssi_workflow(db, visitor.workspace_id)
                await db.commit()
                return {"user": await user_payload(visitor, db)}
    await rate_limit(db, request, "ssi-demo", limit=60)
    from .ssi_demo import create_ssi_workspace
    visitor = await create_ssi_workspace(db, DUMMY_HASH)
    return await create_session(visitor, db, response)
