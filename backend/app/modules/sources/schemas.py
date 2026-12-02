"""Pydantic schemas for Module 1: Sources (信息源管理)."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.config import settings
from app.core.responses import SourceType


class SourceBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=200, description="订阅源名称")
    source_type: SourceType = Field(
        default=SourceType("rss"),
        description="来源类型：rss 或 manual",
    )
    url: str = Field(default="", max_length=1000, description="RSS/Atom 订阅地址")
    fetch_interval_minutes: int = Field(
        default=360,
        ge=5,
        le=10080,
        description="抓取频率（分钟）",
    )
    tags: list[str] = Field(default_factory=list, description="来源标签")
    ip_topic: str = Field(
        default_factory=lambda: settings.DEFAULT_IP_NAME,
        max_length=200,
        description="所属 IP / 主题",
    )
    weight: int = Field(default=5, ge=1, le=10, description="来源权重 1-10")
    is_active: bool = Field(default=True, description="是否启用")

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("订阅源名称不能为空")
        return cleaned

    @field_validator("url")
    @classmethod
    def clean_url(cls, v: str) -> str:
        return v.strip()

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, v: list[str]) -> list[str]:
        return [tag.strip() for tag in v if tag and tag.strip()]


class SourceCreate(SourceBase):
    """Create payload for a new subscription source."""


class SourceUpdate(BaseModel):
    """Update payload for an existing subscription source."""

    name: str | None = Field(default=None, min_length=1, max_length=200)
    source_type: SourceType | None = None
    url: str | None = Field(default=None, max_length=1000)
    fetch_interval_minutes: int | None = Field(default=None, ge=5, le=10080)
    tags: list[str] | None = None
    ip_topic: str | None = Field(default=None, max_length=200)
    weight: int | None = Field(default=None, ge=1, le=10)
    is_active: bool | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("订阅源名称不能为空")
        return cleaned

    @field_validator("url")
    @classmethod
    def clean_url(cls, v: str | None) -> str | None:
        return v.strip() if v is not None else None

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        return [tag.strip() for tag in v if tag and tag.strip()]


class SourceRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    source_type: str
    url: str
    fetch_interval_minutes: int
    tags: list[str]
    ip_topic: str
    weight: int
    is_active: bool
    last_fetched_at: datetime | None
    material_count: int = 0
    next_fetch_at: datetime | None = None
    is_due: bool = False
    created_at: datetime
    updated_at: datetime


class MaterialRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    source_id: int | None
    title: str
    url: str
    summary: str
    content: str
    source_name: str
    tags: list[str]
    published_at: datetime | None
    fetched_at: datetime
    is_manual: bool


class ManualMaterialCreate(BaseModel):
    """Manual fallback entry (网页/邮件兜底补料入口)."""

    title: str = Field(default="", max_length=300)
    url: str = Field(default="", max_length=1000)
    content: str = Field(default="")
    summary: str = Field(default="")
    tags: list[str] = Field(default_factory=list)
    source_name: str = Field(default="手动录入", max_length=200)
    create_topic_directly: bool = Field(default=False)

    @field_validator("title", "url", "content", "summary", "source_name")
    @classmethod
    def strip_text(cls, v: str) -> str:
        return v.strip()

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, v: list[str]) -> list[str]:
        return [tag.strip() for tag in v if tag and tag.strip()]

    @model_validator(mode="after")
    def validate_content_or_url(self) -> ManualMaterialCreate:
        if not self.content and not self.url:
            raise ValueError("正文内容与网页链接不能同时为空")
        if not self.title and not self.url:
            raise ValueError("未提供网页链接时，素材标题不能为空")
        return self


class TestFeedRequest(BaseModel):
    """Request body for live RSS/Atom connectivity and preview test."""

    url: str = Field(..., min_length=1, max_length=1000)

    @field_validator("url")
    @classmethod
    def validate_url(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("订阅源 URL 不能为空")
        return cleaned


class ParseUrlRequest(BaseModel):
    """Request body for SSRF-safe webpage auto-extraction."""

    url: str = Field(..., min_length=1, max_length=1000)

    @field_validator("url")
    @classmethod
    def validate_url(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("网页 URL 不能为空")
        return cleaned


class SchedulerToggleRequest(BaseModel):
    """Enable/disable the built-in periodic RSS fetch scheduler."""

    enabled: bool
    tick_seconds: int | None = Field(default=None, ge=60, le=3600)


class FetchSourceResult(BaseModel):
    source_id: int
    fetched_count: int
    inserted_count: int
    deduplicated_count: int
    url_dedup_count: int = 0
    title_dedup_count: int = 0
    fetch_mode: str = "live"
    error_message: str | None = None
    dedup_details: list[dict[str, Any]] = Field(default_factory=list)
    materials: list[dict[str, Any]]


class FetchAllResult(BaseModel):
    sources_processed: int
    fetched_count: int
    inserted_count: int
    deduplicated_count: int
    url_dedup_count: int = 0
    title_dedup_count: int = 0
    fetch_mode: str = "live"
    error_message: str | None = None
    dedup_details: list[dict[str, Any]] = Field(default_factory=list)
    materials: list[dict[str, Any]]
    results: list[dict[str, Any]]
