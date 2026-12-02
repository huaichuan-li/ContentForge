"""Pydantic schemas for Module 5: Articles (稿件与复盘列表)."""

from __future__ import annotations

from pydantic import BaseModel, Field, field_validator

from app.core.responses import ArticleStatus, SelfRating


class ArticlePublishRequest(BaseModel):
    """Publish proof backfill & lightweight self-review payload."""

    status: ArticleStatus | None = None
    publish_url: str | None = Field(default=None, max_length=1000)
    self_rating: SelfRating | None = None
    review_note: str | None = Field(default=None, max_length=1000)

    @field_validator("publish_url", "review_note")
    @classmethod
    def strip_optional_text(cls, v: str | None) -> str | None:
        return v.strip() if v is not None else None
