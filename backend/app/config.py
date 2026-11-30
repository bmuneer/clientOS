from functools import lru_cache
from pathlib import Path

from pydantic import SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(Path(__file__).resolve().parents[2] / ".env", ".env"), extra="ignore"
    )
    app_env: str = "development"
    database_url: str = "sqlite+aiosqlite:///./clientos.db"
    public_ssi_demo: bool = False
    demo_mode: bool = False
    local_demo_password: str = ""
    cookie_secure: bool = False
    allowed_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]
    allowed_hosts: list[str] = ["localhost", "127.0.0.1", "api", "testserver"]
    session_hours: int = 24
    auto_create_schema: bool = False
    allow_registration: bool = True
    max_upload_bytes: int = 10 * 1024 * 1024
    upload_directory: str = "./uploads"
    litellm_api_key: SecretStr = SecretStr("")
    llm_base_url: str = ""
    llm_api_key: str = ""
    llm_model: str = ""

    @model_validator(mode="after")
    def production_guards(self):
        if self.local_demo_password and not 12 <= len(self.local_demo_password) <= 128:
            raise ValueError("LOCAL_DEMO_PASSWORD must contain 12 to 128 characters")
        if self.app_env == "production":
            if self.local_demo_password:
                raise ValueError("Production must not configure LOCAL_DEMO_PASSWORD")
            if not self.database_url.startswith("postgresql+asyncpg://"):
                raise ValueError("Production requires PostgreSQL with asyncpg")
            if self.demo_mode or self.auto_create_schema or not self.cookie_secure:
                raise ValueError("Production requires secure cookies, DEMO_MODE=false, AUTO_CREATE_SCHEMA=false")
            if any(not origin.startswith("https://") for origin in self.allowed_origins):
                raise ValueError("Production allowed origins must use HTTPS")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
