"""Pydantic schemas for Module 4: Studio (成稿工作台)."""

from __future__ import annotations

from pydantic import BaseModel, Field, field_validator

from app.core.responses import ArticleStatus


class StudioGenerateRequest(BaseModel):
    """Generate a traceable first draft from topic + materials + active template."""

    topic_id: int = Field(..., ge=1)
    material_ids: list[int] = Field(default_factory=list)
    template_id: int = Field(..., ge=1)
    personal_viewpoint: str = Field(default="", max_length=1000)

    @field_validator("personal_viewpoint")
    @classmethod
    def clean_viewpoint(cls, v: str) -> str:
        return v.strip()


class StudioRegenerateRequest(BaseModel):
    """Micro-loop regeneration (switch template / refine viewpoint or instruction)."""

    template_id: int | None = Field(default=None, ge=1)
    personal_viewpoint: str | None = Field(default=None, max_length=1000)
    instruction: str | None = Field(default=None, max_length=1000)
    material_ids: list[int] | None = Field(default=None)

    @field_validator("personal_viewpoint", "instruction")
    @classmethod
    def clean_optional_text(cls, v: str | None) -> str | None:
        return v.strip() if v is not None else None


class StudioArticleSaveRequest(BaseModel):
    """Save manual refinements and status transitions in the Studio editor."""

    title: str | None = Field(default=None, min_length=1, max_length=300)
    title_options: list[str] | None = None
    outline: list[str] | None = None
    content_markdown: str | None = None
    status: ArticleStatus | None = None
    personal_viewpoint: str | None = Field(default=None, max_length=1000)

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("稿件标题不能为空")
        return cleaned


class StudioImageGenerateRequest(BaseModel):
    """Generate a cover or inline illustration for an article."""

    article_id: int | None = Field(default=None, ge=1)
    prompt: str = Field(..., min_length=2, max_length=1200)
    style: str = Field(default="editorial_minimal", max_length=64)
    aspect_ratio: str = Field(default="16:9", max_length=32)
    usage: str = Field(default="inline", max_length=32)
    alt_text: str = Field(default="", max_length=120)

    @field_validator("prompt", "style", "aspect_ratio", "usage", "alt_text")
    @classmethod
    def strip_image_fields(cls, v: str) -> str:
        return v.strip()
