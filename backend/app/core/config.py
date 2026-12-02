"""Application configuration powered by Pydantic Settings."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Annotated, Any

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

_BACKEND_DIR = Path(__file__).resolve().parents[2]
_ROOT_DIR = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    """Runtime settings loaded from root ../.env, backend/.env, and environment variables."""

    model_config = SettingsConfigDict(
        env_file=(str(_ROOT_DIR / ".env"), str(_BACKEND_DIR / ".env"), ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    APP_NAME: str = "ContentForge API"
    DATABASE_URL: str = "sqlite:///./data/contentforge.db"
    LLM_MODE: str = "mock"  # "mock" | "openai"
    LLM_API_KEY: str = ""
    LLM_BASE_URL: str = "https://api.openai.com/v1"
    LLM_MODEL: str = "gpt-4o-mini"
    AUTO_SEED: bool = True
    CORS_ORIGINS: Annotated[list[str], NoDecode] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]
    DEFAULT_IP_NAME: str = "AI 提效实战派"
    DEFAULT_IP_KEYWORDS: Annotated[list[str], NoDecode] = [
        "AI",
        "Agent",
        "大模型",
        "效率工具",
        "工作流",
        "开源",
    ]

    @field_validator("CORS_ORIGINS", "DEFAULT_IP_KEYWORDS", mode="before")
    @classmethod
    def _parse_str_list(cls, value: Any) -> list[str]:
        if isinstance(value, list):
            return [str(item).strip() for item in value if str(item).strip()]
        if isinstance(value, str):
            raw = value.strip()
            if not raw:
                return []
            if raw.startswith("["):
                parsed = json.loads(raw)
                if isinstance(parsed, list):
                    return [str(item).strip() for item in parsed if str(item).strip()]
            return [part.strip() for part in raw.split(",") if part.strip()]
        return value


settings = Settings()
