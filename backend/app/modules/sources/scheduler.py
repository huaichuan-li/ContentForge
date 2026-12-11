"""Lightweight persistent periodic RSS fetch scheduler for Module 1 (Sources)."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.models import Source
from app.modules.sources import state_store

logger = logging.getLogger(__name__)

DEFAULT_TICK_SECONDS = 300
MIN_TICK_SECONDS = 60
MAX_TICK_SECONDS = 3600


def _utcnow() -> datetime:
    return datetime.now(UTC)


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def compute_source_schedule(
    source: Source,
    now: datetime | None = None,
) -> tuple[str | None, bool]:
    """Return `(next_fetch_at_iso, is_due)` for a subscription source."""
    if source.source_type != "rss" or not source.is_active:
        return None, False

    current = now or _utcnow()
    last_dt = _as_utc(source.last_fetched_at)
    if last_dt is None:
        return None, True

    interval = max(5, int(source.fetch_interval_minutes or 360))
    next_dt = last_dt + timedelta(minutes=interval)
    return next_dt.isoformat(), next_dt <= current


def count_due_sources(db: Session, now: datetime | None = None) -> int:
    """Count active RSS sources currently due for scheduled fetching."""
    current = now or _utcnow()
    active_rss = db.scalars(
        select(Source).where(Source.is_active.is_(True), Source.source_type == "rss")
    ).all()
    return sum(1 for src in active_rss if compute_source_schedule(src, current)[1])


class SourcesScheduler:
    """Persistent in-process asyncio periodic scheduler executing due RSS source fetches."""

    def __init__(self, tick_seconds: int = DEFAULT_TICK_SECONDS) -> None:
        self._enabled: bool = False
        self._tick_seconds: int = max(MIN_TICK_SECONDS, min(MAX_TICK_SECONDS, tick_seconds))
        self._last_run_at: str | None = None
        self._last_run_summary: dict[str, Any] | None = None
        self._task: asyncio.Task[None] | None = None
        self._fetch_due_callback: Callable[[Session], Awaitable[dict[str, Any]]] | None = None
        self._hydrated: bool = False

    def _ensure_hydrated(self, db: Session | None = None) -> None:
        if not self._hydrated:
            self.reload_from_store(db=db)

    def reload_from_store(self, db: Session | None = None) -> None:
        """Hydrate persisted scheduler state from disk or DB."""
        saved = state_store.load_scheduler_state(db=db)
        self._enabled = bool(saved.get("enabled", False))
        try:
            tick = int(saved.get("tick_seconds", DEFAULT_TICK_SECONDS))
        except (TypeError, ValueError):
            tick = DEFAULT_TICK_SECONDS
        self._tick_seconds = max(MIN_TICK_SECONDS, min(MAX_TICK_SECONDS, tick))
        raw_last_run = saved.get("last_run_at")
        self._last_run_at = str(raw_last_run) if raw_last_run else None
        raw_summary = saved.get("last_run_summary")
        self._last_run_summary = dict(raw_summary) if isinstance(raw_summary, dict) else None
        self._hydrated = True

    def _persist(self, db: Session | None = None) -> None:
        state_store.save_scheduler_state(
            enabled=self._enabled,
            tick_seconds=self._tick_seconds,
            last_run_at=self._last_run_at,
            last_run_summary=self._last_run_summary,
            db=db,
        )

    @property
    def enabled(self) -> bool:
        self._ensure_hydrated()
        return self._enabled

    @property
    def tick_seconds(self) -> int:
        self._ensure_hydrated()
        return self._tick_seconds

    def register_runner(
        self,
        callback: Callable[[Session], Awaitable[dict[str, Any]]],
    ) -> None:
        """Register the async `fetch_due_sources(db)` runner to avoid circular imports."""
        self._fetch_due_callback = callback

    def record_run(self, result: dict[str, Any]) -> None:
        """Persist compact summary metadata from the latest scheduled/due fetch."""
        self._last_run_at = _utcnow().isoformat()
        self._last_run_summary = {
            "due_count": int(result.get("due_count", 0)),
            "sources_processed": int(result.get("sources_processed", 0)),
            "fetched_count": int(result.get("fetched_count", 0)),
            "inserted_count": int(result.get("inserted_count", 0)),
            "deduplicated_count": int(result.get("deduplicated_count", 0)),
            "failed_sources_count": int(result.get("failed_sources_count", 0)),
            "duration_ms": int(result.get("duration_ms", 0)),
            "fetch_mode": str(result.get("fetch_mode", "live")),
        }
        self._persist()

    def get_status(self, db: Session | None = None) -> dict[str, Any]:
        """Return current scheduler state and count of due active RSS sources."""
        self._ensure_hydrated(db=db)
        due_count = count_due_sources(db) if db is not None else 0
        return {
            "enabled": self._enabled,
            "tick_seconds": self._tick_seconds,
            "due_sources_count": due_count,
            "last_run_at": self._last_run_at,
            "last_run_summary": dict(self._last_run_summary) if self._last_run_summary else None,
        }

    async def run_tick_once(self, db: Session | None = None) -> dict[str, Any] | None:
        """Execute a single due-source check cycle."""
        if self._fetch_due_callback is None:
            return None

        owns_session = db is None
        session = db if db is not None else SessionLocal()
        try:
            due_count = count_due_sources(session)
            if due_count == 0:
                return None
            result = await self._fetch_due_callback(session)
            return result
        except Exception as exc:  # noqa: BLE001
            logger.warning("Scheduled RSS fetch tick failed: %s", exc)
            return None
        finally:
            if owns_session:
                session.close()

    async def _loop(self) -> None:
        try:
            while self._enabled:
                await self.run_tick_once()
                await asyncio.sleep(self._tick_seconds)
        except asyncio.CancelledError:
            return

    def _stop_task(self) -> None:
        if self._task is not None and not self._task.done():
            self._task.cancel()
        self._task = None

    def _start_task_if_loop_running(self) -> None:
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            # No running event loop (e.g., pure sync unit tests); state still toggles cleanly.
            return
        if self._task is None or self._task.done():
            self._task = loop.create_task(self._loop(), name="contentforge-sources-scheduler")

    def ensure_started_if_enabled(self, db: Session | None = None) -> None:
        """Resume the background loop after restart if enabled=True was persisted."""
        self._ensure_hydrated(db=db)
        if self._enabled:
            self._start_task_if_loop_running()

    def set_enabled(
        self,
        enabled: bool,
        tick_seconds: int | None = None,
        db: Session | None = None,
        *,
        persist: bool = True,
    ) -> dict[str, Any]:
        """Enable or disable periodic fetching and optionally update tick interval."""
        self._ensure_hydrated(db=db)
        if tick_seconds is not None:
            self._tick_seconds = max(MIN_TICK_SECONDS, min(MAX_TICK_SECONDS, int(tick_seconds)))

        self._enabled = bool(enabled)
        if persist:
            self._persist(db=db)

        if self._enabled:
            self._stop_task()
            self._start_task_if_loop_running()
        else:
            self._stop_task()

        return self.get_status(db)


sources_scheduler = SourcesScheduler()
