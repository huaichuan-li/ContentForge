"""Business logic for Module 1: Sources (信息源管理与素材采集去重)."""

from __future__ import annotations

import difflib
import hashlib
import logging
import re
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlparse

from fastapi import HTTPException
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.models import (
    Material,
    Source,
    Template,
    TopicBriefing,
    TopicMaterialLink,
    today_str,
)
from app.core.responses import SourceType
from app.modules.sources.scheduler import compute_source_schedule, sources_scheduler
from app.modules.sources.schemas import ManualMaterialCreate, SourceCreate, SourceUpdate
from app.modules.sources.web_extractor import (
    _safe_http_get,
    extract_webpage,
    parse_feed_document,
    test_rss_feed,
    validate_outbound_url,
)

logger = logging.getLogger(__name__)

TITLE_SIMILARITY_THRESHOLD = 0.85
RECENT_DEDUP_WINDOW = 250
DEDUP_DETAILS_LIMIT = 20

TRACKING_QUERY_KEYS = frozenset(
    {
        "spm",
        "from",
        "ref",
        "fbclid",
        "gclid",
        "igshid",
        "chksm",
        "scene",
        "mpshare",
        "srcid",
    }
)

ALLOWED_SORT_BY = frozenset({"id", "weight", "last_fetched_at"})


def _utcnow() -> datetime:
    return datetime.now(UTC)


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _normalize_url(url: str) -> str:
    """Canonicalize URL: strip tracking params & fragment, sort query, lowercase host."""
    cleaned = (url or "").strip()
    if not cleaned:
        return ""
    parsed = urlparse(cleaned)
    if parsed.scheme and parsed.netloc:
        scheme = parsed.scheme.lower()
        netloc = parsed.netloc.lower()
        path = parsed.path.rstrip("/")
        filtered_params = [
            (key, value)
            for key, value in parse_qsl(parsed.query, keep_blank_values=False)
            if not key.lower().startswith("utm_") and key.lower() not in TRACKING_QUERY_KEYS
        ]
        filtered_params.sort(key=lambda pair: (pair[0], pair[1]))
        query = urlencode(filtered_params, doseq=True)
        return f"{scheme}://{netloc}{path}" + (f"?{query}" if query else "")
    without_fragment = cleaned.split("#", 1)[0]
    return without_fragment.rstrip("/")


def compute_url_hash(url: str) -> str:
    normalized = _normalize_url(url)
    if not normalized:
        return ""
    return hashlib.sha256(normalized.encode()).hexdigest()


def normalize_title(title: str) -> str:
    return re.sub(r"[\W_]+", "", (title or "").strip().lower())


def compute_title_fingerprint(title: str) -> str:
    norm = normalize_title(title)
    return hashlib.sha256(norm.encode()).hexdigest()[:32]


def _parse_feed_xml(xml_text: str) -> list[dict[str, Any]]:
    """Parse RSS 2.0 or Atom XML using Python stdlib xml.etree.ElementTree."""
    return parse_feed_document(xml_text)["items"]


def _build_fallback_mock_items(source: Source) -> list[dict[str, Any]]:
    """Deterministic fallback RSS items when offline or in mock mode."""
    today = today_str()
    slug = hashlib.sha256(f"{source.id}:{source.name}".encode()).hexdigest()[:8]
    tags = list(source.tags or []) or ["AI", "工作流"]
    primary_tag = tags[0]
    base_url = (source.url or f"https://feeds.contentforge.local/{slug}").rstrip("/")
    now = _utcnow()

    return [
        {
            "title": f"【{source.name}】{primary_tag} 实战提效观察：自动化工作流将日常交付耗时压缩 60%",
            "url": f"{base_url}/articles/{today}-{slug}-1",
            "summary": (
                f"来自 {source.name} 的最新深度跟进：多支内容与研发团队通过标准化"
                f"「模板骨架 + 事实溯源」流水线，将单篇长文与周报生产周期缩短至 30 分钟内。"
            ),
            "content": (
                f"据 {source.name} 今日发布的行业观察，越来越多聚焦「{source.ip_topic}」的创作者"
                "开始放弃完全自由发散的提示词写法，转而采用「结构模板与事实素材分离」的协作方式。"
                "实测数据显示，在固定 4 类骨架并绑定原文引用溯源后，初稿事实错误率下降超过 70%，"
                "人工精修时间稳定在 20 至 30 分钟之间，一周稳定产出 5 篇以上高质量图文成为常态。"
            ),
            "published_at": now,
            "tags": tags,
        },
        {
            "title": f"【{source.name}】新版本 Agent 工具链横向对比：本地部署成本与响应速度实测",
            "url": f"{base_url}/articles/{today}-{slug}-2",
            "summary": (
                f"{source.name} 汇总了近期 3 款主流开源与商用 Agent 工具在多源信息聚类、"
                "长文本拆解与结构化输出场景下的真实基准数据。"
            ),
            "content": (
                f"在 {source.name} 公布的评测记录中，测试团队围绕信息采集、去重聚类和结构化生成"
                "三项日常高频任务展开对比。结果显示，合理拆分规则打分与大模型归纳职责的混合方案，"
                "在稳定性与可解释性上明显优于纯黑盒端到端提示词方案，且单日 API 成本降低近一半。"
            ),
            "published_at": now,
            "tags": tags,
        },
    ]


def serialize_source(
    source: Source,
    *,
    material_count: int = 0,
    now: datetime | None = None,
) -> dict[str, Any]:
    next_fetch_at, is_due = compute_source_schedule(source, now=now)
    return {
        "id": source.id,
        "name": source.name,
        "source_type": source.source_type,
        "url": source.url,
        "fetch_interval_minutes": source.fetch_interval_minutes,
        "tags": list(source.tags or []),
        "ip_topic": source.ip_topic,
        "weight": source.weight,
        "is_active": source.is_active,
        "last_fetched_at": source.last_fetched_at.isoformat() if source.last_fetched_at else None,
        "material_count": int(material_count),
        "next_fetch_at": next_fetch_at,
        "is_due": is_due,
        "created_at": source.created_at.isoformat() if source.created_at else None,
        "updated_at": source.updated_at.isoformat() if source.updated_at else None,
    }


def serialize_material(material: Material) -> dict[str, Any]:
    return {
        "id": material.id,
        "source_id": material.source_id,
        "title": material.title,
        "url": material.url,
        "summary": material.summary,
        "content": material.content,
        "source_name": material.source_name,
        "tags": list(material.tags or []),
        "published_at": material.published_at.isoformat() if material.published_at else None,
        "fetched_at": material.fetched_at.isoformat() if material.fetched_at else None,
        "is_manual": material.is_manual,
    }


def _get_source_material_counts(db: Session) -> dict[int, int]:
    """Batch-aggregate material counts per source_id in a single SQL query (zero N+1)."""
    rows = db.execute(
        select(Material.source_id, func.count(Material.id))
        .where(Material.source_id.is_not(None))
        .group_by(Material.source_id)
    ).all()
    return {int(src_id): int(cnt) for src_id, cnt in rows if src_id is not None}


def _get_single_source_material_count(db: Session, source_id: int) -> int:
    count = db.scalar(select(func.count(Material.id)).where(Material.source_id == source_id))
    return int(count or 0)


def _find_duplicate_match(
    db: Session,
    title: str,
    url: str,
    recent_materials: list[Material],
    seen_url_map: dict[str, tuple[Material | None, str]],
    seen_batch_titles: list[tuple[str, Material | None, str]],
) -> tuple[Material | None, str | None, float | None, str | None]:
    """Check URL SHA-256 dedup and title similarity (>= 0.85) dedup with transparent reason."""
    url_hash = compute_url_hash(url)
    norm_title = normalize_title(title)
    title_fp = compute_title_fingerprint(title)

    if url_hash:
        if url_hash in seen_url_map:
            matched_mat, matched_title = seen_url_map[url_hash]
            return matched_mat, "url", None, matched_title

        for existing in recent_materials:
            if existing.url_hash == url_hash or (
                existing.url and compute_url_hash(existing.url) == url_hash
            ):
                return existing, "url", None, existing.title

        clean_url = (url or "").strip()
        existing_by_url = db.scalar(
            select(Material).where(or_(Material.url_hash == url_hash, Material.url == clean_url))
        )
        if existing_by_url is not None:
            return existing_by_url, "url", None, existing_by_url.title

    if norm_title:
        for existing in recent_materials:
            if existing.title_fingerprint and existing.title_fingerprint == title_fp:
                return existing, "title_similarity", 1.0, existing.title
            existing_norm = normalize_title(existing.title)
            if not existing_norm:
                continue
            ratio = difflib.SequenceMatcher(None, norm_title, existing_norm).ratio()
            if ratio >= TITLE_SIMILARITY_THRESHOLD:
                return existing, "title_similarity", round(ratio, 3), existing.title

        for batch_norm, batch_mat, batch_title in seen_batch_titles:
            ratio = difflib.SequenceMatcher(None, norm_title, batch_norm).ratio()
            if ratio >= TITLE_SIMILARITY_THRESHOLD:
                return batch_mat, "title_similarity", round(ratio, 3), batch_title

    return None, None, None, None


def list_sources(
    db: Session,
    *,
    source_type: str | None = None,
    is_active: bool | None = None,
    q: str | None = None,
    sort_by: str | None = None,
) -> list[dict[str, Any]]:
    stmt = select(Source)

    if source_type and source_type.strip() and source_type.strip().lower() != "all":
        st_val = source_type.strip().lower()
        if st_val not in {item.value for item in SourceType}:
            raise HTTPException(status_code=400, detail=f"无效的订阅源类型: {st_val}")
        stmt = stmt.where(Source.source_type == st_val)

    if is_active is not None:
        stmt = stmt.where(Source.is_active.is_(is_active))

    sort_key = (sort_by or "id").strip().lower()
    if sort_key not in ALLOWED_SORT_BY:
        raise HTTPException(status_code=400, detail=f"无效的排序字段: {sort_key}")

    rows = list(db.scalars(stmt.order_by(Source.id.desc())).all())

    if q and q.strip():
        needle = q.strip().lower()
        rows = [
            row
            for row in rows
            if needle in (row.name or "").lower()
            or needle in (row.ip_topic or "").lower()
            or needle in (row.url or "").lower()
            or any(needle in str(tag).lower() for tag in (row.tags or []))
        ]

    if sort_key == "weight":
        rows.sort(key=lambda r: (r.weight, r.id), reverse=True)
    elif sort_key == "last_fetched_at":
        min_dt = datetime.min.replace(tzinfo=UTC)
        rows.sort(
            key=lambda r: (
                r.last_fetched_at is not None,
                _as_utc(r.last_fetched_at) or min_dt,
                r.id,
            ),
            reverse=True,
        )

    counts_map = _get_source_material_counts(db)
    now = _utcnow()
    return [
        serialize_source(row, material_count=counts_map.get(row.id, 0), now=now)
        for row in rows
    ]


def create_source(db: Session, payload: SourceCreate) -> dict[str, Any]:
    now = _utcnow()
    source = Source(
        name=payload.name,
        source_type=payload.source_type.value,
        url=payload.url,
        fetch_interval_minutes=payload.fetch_interval_minutes,
        tags=payload.tags,
        ip_topic=payload.ip_topic,
        weight=payload.weight,
        is_active=payload.is_active,
        last_fetched_at=None,
        created_at=now,
        updated_at=now,
    )
    db.add(source)
    db.commit()
    db.refresh(source)
    return serialize_source(source, material_count=0, now=now)


def update_source(db: Session, source_id: int, payload: SourceUpdate) -> dict[str, Any]:
    source = db.get(Source, source_id)
    if source is None:
        raise HTTPException(status_code=404, detail=f"订阅源 #{source_id} 不存在")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "source_type" and value is not None:
            setattr(source, field, value.value if hasattr(value, "value") else str(value))
        else:
            setattr(source, field, value)

    source.updated_at = _utcnow()
    db.commit()
    db.refresh(source)
    mat_count = _get_single_source_material_count(db, source.id)
    return serialize_source(source, material_count=mat_count)


def delete_source(db: Session, source_id: int) -> dict[str, Any]:
    source = db.get(Source, source_id)
    if source is None:
        raise HTTPException(status_code=404, detail=f"订阅源 #{source_id} 不存在")
    db.delete(source)
    db.commit()
    return {"deleted": True, "id": source_id}


def toggle_source(db: Session, source_id: int) -> dict[str, Any]:
    source = db.get(Source, source_id)
    if source is None:
        raise HTTPException(status_code=404, detail=f"订阅源 #{source_id} 不存在")
    source.is_active = not source.is_active
    source.updated_at = _utcnow()
    db.commit()
    db.refresh(source)
    mat_count = _get_single_source_material_count(db, source.id)
    return serialize_source(source, material_count=mat_count)


async def _fetch_feed_items(source: Source) -> tuple[list[dict[str, Any]], str, str | None]:
    """Fetch RSS/Atom items over SSRF-checked HTTP with graceful offline/mock fallback."""
    url = (source.url or "").strip()
    if not url or url.startswith("mock://"):
        return _build_fallback_mock_items(source), "fallback", None

    ok_url, reason = validate_outbound_url(url, resolve_dns=False)
    if not ok_url:
        logger.warning("Blocked outbound RSS fetch for source #%s (%s): %s", source.id, url, reason)
        return _build_fallback_mock_items(source), "fallback", reason

    try:
        _, _, xml_text = await _safe_http_get(
            url,
            accept="application/rss+xml,application/atom+xml,application/xml,text/xml;q=0.9,*/*;q=0.5",
        )
        parsed = parse_feed_document(xml_text)
        if parsed["items"]:
            return parsed["items"], "live", None
        error_msg = "订阅源返回了空的 RSS/Atom 条目列表，已切换为兜底示例数据。"
    except Exception as exc:  # noqa: BLE001
        logger.warning(
            "RSS fetch failed for source #%s (%s): %s; falling back to mock items",
            source.id,
            url,
            exc,
        )
        error_msg = f"实时抓取失败（{exc}），已自动回退到离线兜底示例素材。"

    return _build_fallback_mock_items(source), "fallback", error_msg


async def fetch_source(db: Session, source_id: int) -> dict[str, Any]:
    source = db.get(Source, source_id)
    if source is None:
        raise HTTPException(status_code=404, detail=f"订阅源 #{source_id} 不存在")

    raw_items, fetch_mode, error_message = await _fetch_feed_items(source)
    recent_materials = list(
        db.scalars(
            select(Material)
            .order_by(Material.fetched_at.desc(), Material.id.desc())
            .limit(RECENT_DEDUP_WINDOW)
        ).all()
    )

    seen_url_map: dict[str, tuple[Material | None, str]] = {}
    for mat in recent_materials:
        if mat.url_hash:
            seen_url_map.setdefault(mat.url_hash, (mat, mat.title))
        if mat.url:
            canonical_hash = compute_url_hash(mat.url)
            if canonical_hash:
                seen_url_map.setdefault(canonical_hash, (mat, mat.title))

    seen_batch_titles: list[tuple[str, Material | None, str]] = []
    inserted_materials: list[Material] = []
    url_dedup_count = 0
    title_dedup_count = 0
    dedup_details: list[dict[str, Any]] = []
    now = _utcnow()

    for item in raw_items:
        title = (item.get("title") or "").strip()
        if not title:
            continue
        url = (item.get("url") or "").strip()
        matched_mat, reason, similarity, matched_title = _find_duplicate_match(
            db=db,
            title=title,
            url=url,
            recent_materials=recent_materials,
            seen_url_map=seen_url_map,
            seen_batch_titles=seen_batch_titles,
        )
        if reason is not None:
            if reason == "url":
                url_dedup_count += 1
            else:
                title_dedup_count += 1
            if len(dedup_details) < DEDUP_DETAILS_LIMIT:
                dedup_details.append(
                    {
                        "title": title,
                        "url": url,
                        "reason": reason,
                        "similarity": similarity,
                        "matched_title": matched_title or (matched_mat.title if matched_mat else ""),
                    }
                )
            continue

        url_hash = compute_url_hash(url)
        title_fp = compute_title_fingerprint(title)
        merged_tags = list(dict.fromkeys([*(source.tags or []), *(item.get("tags") or [])]))
        content = (item.get("content") or item.get("summary") or title).strip()
        summary = (item.get("summary") or content[:220]).strip()

        material = Material(
            source_id=source.id,
            title=title,
            url=url,
            summary=summary,
            content=content,
            source_name=source.name,
            tags=merged_tags,
            published_at=item.get("published_at") or now,
            fetched_at=now,
            url_hash=url_hash,
            title_fingerprint=title_fp,
            is_manual=False,
            created_at=now,
        )
        db.add(material)
        inserted_materials.append(material)
        recent_materials.insert(0, material)
        if url_hash:
            seen_url_map[url_hash] = (material, title)
        seen_batch_titles.append((normalize_title(title), material, title))

    source.last_fetched_at = now
    source.updated_at = now
    db.commit()
    for mat in inserted_materials:
        db.refresh(mat)

    deduplicated_count = url_dedup_count + title_dedup_count
    return {
        "source_id": source.id,
        "fetched_count": len(raw_items),
        "inserted_count": len(inserted_materials),
        "deduplicated_count": deduplicated_count,
        "url_dedup_count": url_dedup_count,
        "title_dedup_count": title_dedup_count,
        "fetch_mode": fetch_mode,
        "error_message": error_message,
        "dedup_details": dedup_details,
        "materials": [serialize_material(m) for m in inserted_materials],
    }


async def _fetch_source_batch(
    db: Session,
    sources: list[Source],
) -> dict[str, Any]:
    total_fetched = 0
    total_inserted = 0
    total_dedup = 0
    total_url_dedup = 0
    total_title_dedup = 0
    all_materials: list[dict[str, Any]] = []
    dedup_details: list[dict[str, Any]] = []
    per_source_results: list[dict[str, Any]] = []
    modes: set[str] = set()
    errors: list[str] = []

    for src in sources:
        res = await fetch_source(db, src.id)
        total_fetched += res["fetched_count"]
        total_inserted += res["inserted_count"]
        total_dedup += res["deduplicated_count"]
        total_url_dedup += res["url_dedup_count"]
        total_title_dedup += res["title_dedup_count"]
        modes.add(res["fetch_mode"])
        if res.get("error_message"):
            errors.append(f"{src.name}: {res['error_message']}")
        all_materials.extend(res["materials"])
        remaining_slots = DEDUP_DETAILS_LIMIT - len(dedup_details)
        if remaining_slots > 0 and res["dedup_details"]:
            dedup_details.extend(res["dedup_details"][:remaining_slots])
        per_source_results.append(
            {
                "source_id": src.id,
                "source_name": src.name,
                "fetched_count": res["fetched_count"],
                "inserted_count": res["inserted_count"],
                "deduplicated_count": res["deduplicated_count"],
                "url_dedup_count": res["url_dedup_count"],
                "title_dedup_count": res["title_dedup_count"],
                "fetch_mode": res["fetch_mode"],
            }
        )

    if not modes:
        agg_mode = "live"
    elif len(modes) == 1:
        agg_mode = next(iter(modes))
    else:
        agg_mode = "mixed"

    return {
        "sources_processed": len(sources),
        "fetched_count": total_fetched,
        "inserted_count": total_inserted,
        "deduplicated_count": total_dedup,
        "url_dedup_count": total_url_dedup,
        "title_dedup_count": total_title_dedup,
        "fetch_mode": agg_mode,
        "error_message": "；".join(errors[:3]) if errors else None,
        "dedup_details": dedup_details,
        "materials": all_materials,
        "results": per_source_results,
    }


async def fetch_all_active_sources(db: Session) -> dict[str, Any]:
    active_rss_sources = list(
        db.scalars(
            select(Source)
            .where(Source.is_active.is_(True), Source.source_type == "rss")
            .order_by(Source.weight.desc(), Source.id.asc())
        ).all()
    )
    return await _fetch_source_batch(db, active_rss_sources)


async def fetch_due_sources(db: Session) -> dict[str, Any]:
    now = _utcnow()
    active_rss_sources = list(
        db.scalars(
            select(Source)
            .where(Source.is_active.is_(True), Source.source_type == "rss")
            .order_by(Source.weight.desc(), Source.id.asc())
        ).all()
    )
    due_sources = [src for src in active_rss_sources if compute_source_schedule(src, now)[1]]
    batch = await _fetch_source_batch(db, due_sources)
    result = {
        "due_count": len(due_sources),
        **batch,
    }
    if due_sources:
        sources_scheduler.record_run(result)
    return result


# Register due-source runner on the lightweight periodic scheduler
sources_scheduler.register_runner(fetch_due_sources)


def list_materials(
    db: Session,
    source_id: int | None = None,
    q: str | None = None,
    tag: str | None = None,
    hours: int | None = None,
    only_manual: bool = False,
    limit: int = 100,
) -> list[dict[str, Any]]:
    stmt = select(Material)
    if source_id is not None:
        stmt = stmt.where(Material.source_id == source_id)
    if only_manual:
        stmt = stmt.where(Material.is_manual.is_(True))

    stmt = stmt.order_by(Material.fetched_at.desc(), Material.id.desc())
    rows = list(db.scalars(stmt).all())

    if hours is not None:
        cutoff = _utcnow() - timedelta(hours=hours)
        rows = [
            row for row in rows if (_as_utc(row.fetched_at) or _utcnow()) >= cutoff
        ]

    if tag and tag.strip():
        target_tag = tag.strip().lower()
        rows = [
            row
            for row in rows
            if any(str(t).strip().lower() == target_tag for t in (row.tags or []))
        ]

    if q and q.strip():
        needle = q.strip().lower()
        rows = [
            row
            for row in rows
            if needle in (row.title or "").lower()
            or needle in (row.summary or "").lower()
            or needle in (row.content or "").lower()
            or needle in (row.source_name or "").lower()
            or any(needle in str(t).lower() for t in (row.tags or []))
        ]

    return [serialize_material(row) for row in rows[:limit]]


def _score_manual_relevance(title: str, content: str, tags: list[str]) -> int:
    haystack = f"{title} {content} {' '.join(tags)}".lower()
    matched = sum(1 for kw in settings.DEFAULT_IP_KEYWORDS if kw.lower() in haystack)
    return max(60, min(98, 65 + matched * 8))


def _create_manual_topic_for_material(
    db: Session,
    material: Material,
    *,
    why_text: str,
    now: datetime,
) -> TopicBriefing:
    default_template = db.scalar(
        select(Template)
        .where(Template.status == "active")
        .order_by(Template.id.asc())
        .limit(1)
    )
    topic = TopicBriefing(
        title=material.title,
        one_line_summary=material.summary or material.content[:160],
        why_worth_writing=why_text,
        source_count=1,
        heat_score=82,
        timeliness_score=95,
        relevance_score=_score_manual_relevance(
            material.title,
            material.content,
            list(material.tags or []),
        ),
        recommended_template_id=default_template.id if default_template else None,
        status="selected",
        is_manual=True,
        merged_from_ids=[],
        briefing_date=today_str(),
        created_at=now,
        updated_at=now,
    )
    db.add(topic)
    db.flush()

    link = TopicMaterialLink(
        topic_id=topic.id,
        material_id=material.id,
        created_at=now,
    )
    db.add(link)
    return topic


async def create_manual_material(db: Session, payload: ManualMaterialCreate) -> dict[str, Any]:
    title = payload.title
    url = payload.url
    content = payload.content
    summary = payload.summary
    source_name = payload.source_name or "手动录入"
    tags = list(payload.tags or [])

    if url and (not content or not title):
        extracted = await extract_webpage(url)
        if extracted["success"]:
            title = title or extracted["title"]
            content = content or extracted["content"]
            summary = summary or extracted["summary"]
            if source_name == "手动录入" and extracted["source_name"]:
                source_name = extracted["source_name"]
            if not tags and extracted["suggested_tags"]:
                tags = list(extracted["suggested_tags"])
        else:
            parsed = urlparse(url)
            domain = (parsed.netloc or "").removeprefix("www.") or "网页链接"
            title = title or f"来自 {domain} 的网页素材"
            err_hint = extracted.get("error") or "目标站点暂不支持直接抓取"
            content = content or (
                f"原网页链接：{url}\n"
                f"（自动正文提取未成功：{err_hint}。已保留原文链接入库，可点击链接核验或补充正文。）"
            )

    recent_materials = list(
        db.scalars(
            select(Material)
            .order_by(Material.fetched_at.desc(), Material.id.desc())
            .limit(RECENT_DEDUP_WINDOW)
        ).all()
    )
    matched_mat, dedup_reason, dedup_similarity, matched_title = _find_duplicate_match(
        db=db,
        title=title,
        url=url,
        recent_materials=recent_materials,
        seen_url_map={},
        seen_batch_titles=[],
    )

    now = _utcnow()
    deduplicated = False
    if matched_mat is not None and matched_mat.id is not None:
        material = matched_mat
        deduplicated = True
    else:
        final_summary = summary or content[:180]
        material = Material(
            source_id=None,
            title=title,
            url=url,
            summary=final_summary,
            content=content,
            source_name=source_name,
            tags=tags or ["手动补料"],
            published_at=now,
            fetched_at=now,
            url_hash=compute_url_hash(url),
            title_fingerprint=compute_title_fingerprint(title),
            is_manual=True,
            created_at=now,
        )
        db.add(material)
        db.flush()

    created_topic_id: int | None = None
    if payload.create_topic_directly:
        topic = _create_manual_topic_for_material(
            db,
            material,
            why_text="手动补料并指定直通写稿的高优先素材，可立即进入成稿工作台核验并生成初稿。",
            now=now,
        )
        created_topic_id = topic.id

    db.commit()
    db.refresh(material)

    return {
        "material": serialize_material(material),
        "created_topic_id": created_topic_id,
        "deduplicated": deduplicated,
        "dedup_reason": dedup_reason if deduplicated else None,
        "dedup_similarity": dedup_similarity if deduplicated else None,
        "matched_title": matched_title if deduplicated else None,
    }


def delete_material(db: Session, material_id: int) -> dict[str, Any]:
    material = db.get(Material, material_id)
    if material is None:
        raise HTTPException(status_code=404, detail=f"原始素材 #{material_id} 不存在")

    affected_topic_ids = set(
        db.scalars(
            select(TopicMaterialLink.topic_id).where(TopicMaterialLink.material_id == material_id)
        ).all()
    )
    db.execute(delete(TopicMaterialLink).where(TopicMaterialLink.material_id == material_id))
    db.delete(material)
    db.flush()

    for topic_id in affected_topic_ids:
        topic = db.get(TopicBriefing, topic_id)
        if topic is not None:
            remaining = db.scalar(
                select(func.count(TopicMaterialLink.id)).where(
                    TopicMaterialLink.topic_id == topic_id
                )
            )
            topic.source_count = int(remaining or 0)

    db.commit()
    return {"deleted": True, "id": material_id}


def material_to_topic(db: Session, material_id: int) -> dict[str, Any]:
    material = db.get(Material, material_id)
    if material is None:
        raise HTTPException(status_code=404, detail=f"原始素材 #{material_id} 不存在")

    now = _utcnow()
    topic = _create_manual_topic_for_material(
        db,
        material,
        why_text="从原始素材池直接发起写稿的高价值素材，已关联原文溯源进入成稿工作台。",
        now=now,
    )
    db.commit()
    db.refresh(topic)
    return {
        "topic_id": topic.id,
        "material_id": material.id,
        "title": topic.title,
    }


async def test_feed_endpoint(url: str) -> dict[str, Any]:
    return await test_rss_feed(url)


async def parse_url_endpoint(url: str) -> dict[str, Any]:
    return await extract_webpage(url)


def get_scheduler_status(db: Session) -> dict[str, Any]:
    return sources_scheduler.get_status(db)


def toggle_scheduler(
    db: Session,
    *,
    enabled: bool,
    tick_seconds: int | None = None,
) -> dict[str, Any]:
    return sources_scheduler.set_enabled(enabled=enabled, tick_seconds=tick_seconds, db=db)
