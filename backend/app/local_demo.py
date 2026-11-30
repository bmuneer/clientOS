"""Explicitly enabled localhost sign-in convenience; never a production account."""
import asyncio

from argon2.exceptions import VerificationError
from sqlalchemy import select, text
from starlette.concurrency import run_in_threadpool

from .config import get_settings

LOCAL_DEMO_EMAIL = "demo@clientos.example.com"
LOOPBACK_HOSTS = {"localhost", "127.0.0.1", "::1"}


def local_demo_enabled(settings=None):
    settings = settings or get_settings()
    return settings.app_env == "development" and settings.demo_mode and bool(settings.local_demo_password)


def local_demo_allowed(request, settings=None):
    return local_demo_enabled(settings) and request.url.hostname in LOOPBACK_HOSTS


async def ensure_local_demo():
    settings = get_settings()
    if not local_demo_enabled(settings):
        return
    from .db import SessionFactory
    from .models import User, Workspace
    from .schemas import WorkspaceSettings
    from .security import hasher
    from .seed import seed_workspace

    async with SessionFactory() as db:
        if db.bind.dialect.name == "postgresql":
            # The migration job normally runs once; serialize manual/repeated invocations too.
            await db.execute(text("SELECT pg_advisory_xact_lock(871042116)"))
        existing = (await db.execute(select(User).where(User.email == LOCAL_DEMO_EMAIL))).scalar_one_or_none()
        if existing:
            try:
                await run_in_threadpool(hasher.verify, existing.password_hash, settings.local_demo_password)
            except VerificationError:
                raise RuntimeError("Local demo credentials differ from the existing account; existing data was left unchanged") from None
            return
        workspace = Workspace(name="AcmeStudio", settings=WorkspaceSettings(workspace_name="AcmeStudio").model_dump(mode="json"))
        db.add(workspace)
        await db.flush()
        user = User(workspace_id=workspace.id, name="Bilawal Muneer", email=LOCAL_DEMO_EMAIL, role="owner",
                    password_hash=await run_in_threadpool(hasher.hash, settings.local_demo_password))
        db.add(user)
        await db.flush()
        await seed_workspace(db, workspace, user)
        await db.commit()


if __name__ == "__main__":
    asyncio.run(ensure_local_demo())
