import os
os.environ["DATABASE_URL"] = "sqlite+aiosqlite://"
os.environ["APP_ENV"] = "test"
os.environ["DEMO_MODE"] = "true"
os.environ["COOKIE_SECURE"] = "false"
os.environ["AUTO_CREATE_SCHEMA"] = "false"
os.environ["UPLOAD_DIRECTORY"] = "/tmp/clientos-test-uploads"
os.environ["ALLOWED_HOSTS"] = '["localhost", "127.0.0.1", "api", "testserver"]'
os.environ["LITELLM_API_KEY"] = ""
os.environ["LLM_BASE_URL"] = ""
os.environ["LLM_MODEL"] = ""

import pytest
from httpx import ASGITransport, AsyncClient

from app.db import engine
from app.main import app
from app.models import Base


@pytest.fixture(autouse=True)
async def database():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield
    await engine.dispose()


@pytest.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://testserver") as client:
        yield client


async def register(client, email="owner@example.com"):
    response = await client.post("/api/v1/auth/register", json={"name":"Test Owner", "email":email,
                                "password":"A-test-password-123!", "workspace_name":"Test workspace"})
    assert response.status_code == 201, response.text
    client.headers["X-CSRF-Token"] = response.json()["csrf_token"]
    return response.json()


@pytest.fixture
async def owner(client):
    await register(client)
    return client
