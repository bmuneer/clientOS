import pytest
from sqlalchemy import func, select

from app.config import get_settings
from app.db import SessionFactory
from app.local_demo import LOCAL_DEMO_EMAIL, ensure_local_demo
from app.models import Record, Workspace

PASSWORD = "ClientOS-Local-Test-123!"


def enable_local_demo(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "app_env", "development")
    monkeypatch.setattr(settings, "demo_mode", True)
    monkeypatch.setattr(settings, "local_demo_password", PASSWORD)
    return settings


async def test_local_autofill_credentials_log_in_and_provision_once(client, monkeypatch):
    enable_local_demo(monkeypatch)
    await ensure_local_demo()
    client.headers["Host"] = "localhost"
    config = (await client.get("/api/v1/public/config")).json()
    credentials = config["local_sign_in"]
    assert credentials == {"email": LOCAL_DEMO_EMAIL, "password": PASSWORD}
    response = await client.post("/api/v1/auth/login", json=credentials)
    assert response.status_code == 200
    assert response.json()["user"]["demo"] is True
    client.headers["X-CSRF-Token"] = response.json()["csrf_token"]
    created = await client.post("/api/v1/leads", json={"name": "Keep my local changes"})
    assert created.status_code == 201
    await ensure_local_demo()
    assert (await client.get(f"/api/v1/leads/{created.json()['id']}" )).status_code == 200
    async with SessionFactory() as db:
        assert await db.scalar(select(func.count()).select_from(Workspace)) == 1
        assert await db.scalar(select(func.count()).select_from(Record).where(Record.kind == "leads")) == 249


@pytest.mark.parametrize("disabled_setting,value", [("demo_mode", False), ("app_env", "production")])
async def test_existing_local_account_and_session_are_disabled(client, monkeypatch, disabled_setting, value):
    settings = enable_local_demo(monkeypatch)
    await ensure_local_demo()
    client.headers["Host"] = "localhost"
    credentials = {"email": LOCAL_DEMO_EMAIL, "password": PASSWORD}
    assert (await client.post("/api/v1/auth/login", json=credentials)).status_code == 200
    monkeypatch.setattr(settings, disabled_setting, value)
    assert "local_sign_in" not in (await client.get("/api/v1/public/config")).json()
    assert (await client.post("/api/v1/auth/login", json=credentials)).status_code == 401
    assert (await client.get("/api/v1/auth/me")).status_code == 401


async def test_non_local_host_never_exposes_or_accepts_local_credentials(client, monkeypatch):
    enable_local_demo(monkeypatch)
    await ensure_local_demo()
    assert "local_sign_in" not in (await client.get("/api/v1/public/config")).json()
    assert (await client.post("/api/v1/auth/login", json={"email": LOCAL_DEMO_EMAIL, "password": PASSWORD})).status_code == 401


async def test_reserved_local_identity_cannot_be_registered(client):
    response = await client.post("/api/v1/auth/register", json={"name": "Other user", "email": LOCAL_DEMO_EMAIL,
                                 "password": PASSWORD, "workspace_name": "Different workspace"})
    assert response.status_code == 422
