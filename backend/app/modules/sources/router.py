"""FastAPI router for Module 1: Sources (信息源管理)."""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.responses import ok
from app.modules.sources import service
from app.modules.sources.schemas import ManualMaterialCreate, SourceCreate, SourceUpdate

router = APIRouter()
DbSession = Annotated[Session, Depends(get_db)]


@router.get("")
def list_sources(db: DbSession) -> dict[str, Any]:
    """List all configured sources ordered by id desc."""
    return ok(service.list_sources(db))


@router.post("")
def create_source(
    payload: SourceCreate,
    db: DbSession,
) -> dict[str, Any]:
    """Create a new RSS or manual source."""
    return ok(service.create_source(db, payload))


@router.post("/fetch-all")
async def fetch_all_sources(db: DbSession) -> dict[str, Any]:
    """Fetch materials from all active RSS sources."""
    return ok(await service.fetch_all_active_sources(db))


@router.get("/materials")
def list_materials(
    db: DbSession,
    source_id: Annotated[int | None, Query()] = None,
    q: Annotated[str | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 100,
) -> dict[str, Any]:
    """List raw materials from the deduplicated pool."""
    return ok(service.list_materials(db, source_id=source_id, q=q, limit=limit))


@router.post("/materials/manual")
def create_manual_material(
    payload: ManualMaterialCreate,
    db: DbSession,
) -> dict[str, Any]:
    """Manually ingest a material and optionally jump straight into a topic."""
    return ok(service.create_manual_material(db, payload))


@router.put("/{source_id}")
def update_source(
    source_id: int,
    payload: SourceUpdate,
    db: DbSession,
) -> dict[str, Any]:
    """Update an existing source."""
    return ok(service.update_source(db, source_id, payload))


@router.delete("/{source_id}")
def delete_source(
    source_id: int,
    db: DbSession,
) -> dict[str, Any]:
    """Delete a source by ID."""
    return ok(service.delete_source(db, source_id))


@router.patch("/{source_id}/toggle")
def toggle_source(
    source_id: int,
    db: DbSession,
) -> dict[str, Any]:
    """Toggle active status of a source."""
    return ok(service.toggle_source(db, source_id))


@router.post("/{source_id}/fetch")
async def fetch_source(
    source_id: int,
    db: DbSession,
) -> dict[str, Any]:
    """Fetch & deduplicate RSS/Atom items for a single source."""
    return ok(await service.fetch_source(db, source_id))
