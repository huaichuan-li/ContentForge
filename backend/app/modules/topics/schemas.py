"""Pydantic schemas for Module 2: Topics (今日可写清单)."""

from __future__ import annotations

from pydantic import BaseModel, Field, field_validator

from app.core.responses import TopicStatus


class ManualTopicCreate(BaseModel):
    """Jump-queue manual topic creation (插队旁路)."""

    title: str = Field(..., min_length=1, max_length=300)
    url: str = Field(default="", max_length=1000)
    content: str = Field(..., min_length=1)
    one_line_summary: str = Field(default="")
    why_worth_writing: str = Field(default="")
    recommended_template_id: int | None = Field(default=None)

    @field_validator("title", "content")
    @classmethod
    def require_non_blank(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("标题与素材内容不能为空")
        return cleaned

    @field_validator("url", "one_line_summary", "why_worth_writing")
    @classmethod
    def strip_optional_text(cls, v: str) -> str:
        return v.strip()


class TopicUpdate(BaseModel):
    """Light editing & status actions on a topic briefing."""

    status: TopicStatus | None = None
    title: str | None = Field(default=None, min_length=1, max_length=300)
    one_line_summary: str | None = None
    why_worth_writing: str | None = None
    recommended_template_id: int | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("话题标题不能为空")
        return cleaned


class TopicMergeRequest(BaseModel):
    """Merge a source topic briefing into a target topic briefing."""

    source_topic_id: int = Field(..., ge=1)
    target_topic_id: int = Field(..., ge=1)
    merged_title: str | None = Field(default=None, max_length=300)
    merged_summary: str | None = Field(default=None)
