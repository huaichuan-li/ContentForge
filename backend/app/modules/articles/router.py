"""FastAPI router for Module 5: Articles (稿件与复盘列表)."""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.responses import ok
from app.modules.articles import service
from app.modules.articles.schemas import ArticlePublishRequest

router = APIRouter()
DbSession = Annotated[Session, Depends(get_db)]


@router.get("")
def list_articles(
    db: DbSession,
    status: Annotated[str | None, Query()] = None,
    template_id: Annotated[int | None, Query()] = None,
) -> dict[str, Any]:
    """List articles with status/template filters and lightweight W8 progress metadata."""
    return ok(service.list_articles(db, status=status, template_id=template_id))


@router.get("/weekly-review")
def get_weekly_review(db: DbSession) -> dict[str, Any]:
    """Lightweight weekly review grouped by template (must precede /{article_id})."""
    return ok(service.get_weekly_review(db))


@router.get("/{article_id}")
def get_article(
    article_id: int,
    db: DbSession,
) -> dict[str, Any]:
    """Retrieve a single enriched article by ID."""
    return ok(service.get_article(db, article_id))


@router.patch("/{article_id}/publish")
def publish_article(
    article_id: int,
    payload: ArticlePublishRequest,
    db: DbSession,
) -> dict[str, Any]:
    """Backfill official WeChat publish link and lightweight self-review rating/note."""
    return ok(service.publish_and_review_article(db, article_id, payload))
