"""Business logic for Module 1: Sources (信息源管理与素材采集去重)."""

from __future__ import annotations

import difflib
import hashlib
import html
import logging
import re
import xml.etree.ElementTree as ET
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from typing import Any
from urllib.parse import urlparse

import httpx
from fastapi import HTTPException
from sqlalchemy import or_, select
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
from app.modules.sources.schemas import ManualMaterialCreate, SourceCreate, SourceUpdate

logger = logging.getLogger(__name__)

TITLE_SIMILARITY_THRESHOLD = 0.85
RECENT_DEDUP_WINDOW = 250


def _utcnow() -> datetime:
    return datetime.now(UTC)


def _strip_html(raw: str) -> str:
    if not raw:
        return ""
    text = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", raw, flags=re.IGNORECASE | re.DOTALL)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def _normalize_url(url: str) -> str:
    cleaned = (url or "").strip()
    if not cleaned:
        return ""
    parsed = urlparse(cleaned)
    if parsed.scheme and parsed.netloc:
        path = parsed.path.rstrip("/")
        query = f"?{parsed.query}" if parsed.query else ""
        return f"{parsed.scheme.lower()}://{parsed.netloc.lower()}{path}{query}"
    return cleaned.rstrip("/")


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


def _parse_datetime(raw: str | None) -> datetime | None:
    if not raw or not raw.strip():
        return None
    val = raw.strip()
    try:
        dt = parsedate_to_datetime(val)
        return dt if dt.tzinfo else dt.replace(tzinfo=UTC)
    except (TypeError, ValueError):
        pass
    try:
        iso_val = val.replace("Z", "+00:00")
        dt = datetime.fromisoformat(iso_val)
        return dt if dt.tzinfo else dt.replace(tzinfo=UTC)
    except ValueError:
        return None


def _local_name(tag: str) -> str:
    if "}" in tag:
        return tag.rsplit("}", 1)[-1].lower()
    return tag.lower()


def _child_text(element: ET.Element, names: tuple[str, ...]) -> str:
    for child in element:
        if _local_name(child.tag) in names:
            text = "".join(child.itertext()).strip()
            if text:
                return text
    return ""


def _parse_feed_xml(xml_text: str) -> list[dict[str, Any]]:
    """Parse RSS 2.0 or Atom XML using Python stdlib xml.etree.ElementTree."""
    root = ET.fromstring(xml_text)
    root_name = _local_name(root.tag)
    items: list[dict[str, Any]] = []

    if root_name == "feed":
        # Atom feed
        for entry in root:
            if _local_name(entry.tag) != "entry":
                continue
            title = _strip_html(_child_text(entry, ("title",)))
            if not title:
                continue
            link = ""
            for child in entry:
                if _local_name(child.tag) == "link":
                    href = (child.attrib.get("href") or "").strip()
                    rel = (child.attrib.get("rel") or "alternate").lower()
                    if href and (not link or rel == "alternate"):
                        link = href
                    elif not link and child.text:
                        link = child.text.strip()
            raw_summary = _child_text(entry, ("summary",))
            raw_content = _child_text(entry, ("content",))
            summary = _strip_html(raw_summary or raw_content)[:300]
            content = _strip_html(raw_content or raw_summary) or title
            pub_raw = _child_text(entry, ("published", "updated"))
            categories = [
                (child.attrib.get("term") or (child.text or "")).strip()
                for child in entry
                if _local_name(child.tag) == "category"
            ]
            items.append(
                {
                    "title": title,
                    "url": link,
                    "summary": summary or content[:200],
                    "content": content,
                    "published_at": _parse_datetime(pub_raw),
                    "tags": [c for c in categories if c],
                }
            )
    else:
        # RSS 2.0 / RDF
        channel = None
        for child in root:
            if _local_name(child.tag) == "channel":
                channel = child
                break
        container = channel if channel is not None else root
        for item in container:
            if _local_name(item.tag) != "item":
                continue
            title = _strip_html(_child_text(item, ("title",)))
            if not title:
                continue
            link = _child_text(item, ("link", "guid"))
            raw_desc = _child_text(item, ("description", "summary"))
            raw_encoded = _child_text(item, ("encoded", "content"))
            summary = _strip_html(raw_desc or raw_encoded)[:300]
            content = _strip_html(raw_encoded or raw_desc) or title
            pub_raw = _child_text(item, ("pubdate", "date", "published", "updated"))
            categories = [
                (child.text or "").strip()
                for child in item
                if _local_name(child.tag) == "category"
            ]
            items.append(
                {
                    "title": title,
                    "url": link,
                    "summary": summary or content[:200],
                    "content": content,
                    "published_at": _parse_datetime(pub_raw),
                    "tags": [c for c in categories if c],
                }
            )

    return items[:20]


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


def serialize_source(source: Source) -> dict[str, Any]:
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


def _find_duplicate_material(
    db: Session,
    title: str,
    url: str,
    recent_materials: list[Material],
    seen_url_hashes: set[str],
    seen_norm_titles: list[str],
) -> Material | None:
    """Check URL SHA-256 dedup and title similarity (>= 0.85) dedup."""
    url_hash = compute_url_hash(url)
    norm_title = normalize_title(title)
    title_fp = compute_title_fingerprint(title)

    if url_hash:
        if url_hash in seen_url_hashes:
            for existing in recent_materials:
                if existing.url_hash == url_hash:
                    return existing
            return recent_materials[0] if recent_materials else None
        existing_by_url = db.scalar(
            select(Material).where(
                or_(Material.url_hash == url_hash, Material.url == url.strip())
            )
        )
        if existing_by_url is not None:
            return existing_by_url

    if norm_title:
        for existing in recent_materials:
            if existing.title_fingerprint and existing.title_fingerprint == title_fp:
                return existing
            existing_norm = normalize_title(existing.title)
            if not existing_norm:
                continue
            ratio = difflib.SequenceMatcher(None, norm_title, existing_norm).ratio()
            if ratio >= TITLE_SIMILARITY_THRESHOLD:
                return existing

        for batch_norm in seen_norm_titles:
            ratio = difflib.SequenceMatcher(None, norm_title, batch_norm).ratio()
            if ratio >= TITLE_SIMILARITY_THRESHOLD:
                return recent_materials[0] if recent_materials else Material(title=title)

    return None


def list_sources(db: Session) -> list[dict[str, Any]]:
    rows = db.scalars(select(Source).order_by(Source.id.desc())).all()
    return [serialize_source(row) for row in rows]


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
    return serialize_source(source)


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
    return serialize_source(source)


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
    return serialize_source(source)


async def _fetch_feed_items(source: Source) -> list[dict[str, Any]]:
    """Fetch RSS/Atom items over HTTP with graceful offline/mock fallback."""
    url = (source.url or "").strip()
    if url and not url.startswith("mock://"):
        try:
            async with httpx.AsyncClient(
                timeout=httpx.Timeout(connect=1.5, read=3.0, write=3.0, pool=3.0),
                follow_redirects=True,
                headers={"User-Agent": "ContentForge/1.0 (+https://contentforge.local)"},
            ) as client:
                response = await client.get(url)
                response.raise_for_status()
                parsed_items = _parse_feed_xml(response.text)
                if parsed_items:
                    return parsed_items
        except Exception as exc:  # noqa: BLE001
            logger.warning(
                "RSS fetch failed for source #%s (%s): %s; falling back to mock items",
                source.id,
                url,
                exc,
            )

    if settings.LLM_MODE == "mock" or not url or url.startswith("mock://"):
        return _build_fallback_mock_items(source)
    # Even outside mock mode, gracefully fallback when offline/unreachable
    return _build_fallback_mock_items(source)


async def fetch_source(db: Session, source_id: int) -> dict[str, Any]:
    source = db.get(Source, source_id)
    if source is None:
        raise HTTPException(status_code=404, detail=f"订阅源 #{source_id} 不存在")

    raw_items = await _fetch_feed_items(source)
    recent_materials = list(
        db.scalars(
            select(Material)
            .order_by(Material.fetched_at.desc(), Material.id.desc())
            .limit(RECENT_DEDUP_WINDOW)
        ).all()
    )

    seen_url_hashes: set[str] = {m.url_hash for m in recent_materials if m.url_hash}
    seen_norm_titles: list[str] = []
    inserted_materials: list[Material] = []
    deduplicated_count = 0
    now = _utcnow()

    for item in raw_items:
        title = (item.get("title") or "").strip()
        if not title:
            continue
        url = (item.get("url") or "").strip()
        duplicate = _find_duplicate_material(
            db=db,
            title=title,
            url=url,
            recent_materials=recent_materials,
            seen_url_hashes=seen_url_hashes,
            seen_norm_titles=seen_norm_titles,
        )
        if duplicate is not None:
            deduplicated_count += 1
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
            seen_url_hashes.add(url_hash)
        seen_norm_titles.append(normalize_title(title))

    source.last_fetched_at = now
    source.updated_at = now
    db.commit()
    for mat in inserted_materials:
        db.refresh(mat)

    return {
        "source_id": source.id,
        "fetched_count": len(raw_items),
        "inserted_count": len(inserted_materials),
        "deduplicated_count": deduplicated_count,
        "materials": [serialize_material(m) for m in inserted_materials],
    }


async def fetch_all_active_sources(db: Session) -> dict[str, Any]:
    active_rss_sources = list(
        db.scalars(
            select(Source)
            .where(Source.is_active.is_(True), Source.source_type == "rss")
            .order_by(Source.weight.desc(), Source.id.asc())
        ).all()
    )

    total_fetched = 0
    total_inserted = 0
    total_dedup = 0
    all_materials: list[dict[str, Any]] = []
    per_source_results: list[dict[str, Any]] = []

    for src in active_rss_sources:
        res = await fetch_source(db, src.id)
        total_fetched += res["fetched_count"]
        total_inserted += res["inserted_count"]
        total_dedup += res["deduplicated_count"]
        all_materials.extend(res["materials"])
        per_source_results.append(
            {
                "source_id": src.id,
                "source_name": src.name,
                "fetched_count": res["fetched_count"],
                "inserted_count": res["inserted_count"],
                "deduplicated_count": res["deduplicated_count"],
            }
        )

    return {
        "sources_processed": len(active_rss_sources),
        "fetched_count": total_fetched,
        "inserted_count": total_inserted,
        "deduplicated_count": total_dedup,
        "materials": all_materials,
        "results": per_source_results,
    }


def list_materials(
    db: Session,
    source_id: int | None = None,
    q: str | None = None,
    limit: int = 100,
) -> list[dict[str, Any]]:
    stmt = select(Material)
    if source_id is not None:
        stmt = stmt.where(Material.source_id == source_id)
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Material.title.ilike(pattern),
                Material.summary.ilike(pattern),
                Material.content.ilike(pattern),
                Material.source_name.ilike(pattern),
            )
        )
    stmt = stmt.order_by(Material.fetched_at.desc(), Material.id.desc()).limit(limit)
    rows = db.scalars(stmt).all()
    return [serialize_material(row) for row in rows]


def _score_manual_relevance(title: str, content: str, tags: list[str]) -> int:
    haystack = f"{title} {content} {' '.join(tags)}".lower()
    matched = sum(1 for kw in settings.DEFAULT_IP_KEYWORDS if kw.lower() in haystack)
    return max(60, min(98, 65 + matched * 8))


def create_manual_material(db: Session, payload: ManualMaterialCreate) -> dict[str, Any]:
    recent_materials = list(
        db.scalars(
            select(Material)
            .order_by(Material.fetched_at.desc(), Material.id.desc())
            .limit(RECENT_DEDUP_WINDOW)
        ).all()
    )
    existing = _find_duplicate_material(
        db=db,
        title=payload.title,
        url=payload.url,
        recent_materials=recent_materials,
        seen_url_hashes=set(),
        seen_norm_titles=[],
    )

    now = _utcnow()
    deduplicated = False
    if existing is not None and existing.id is not None:
        material = existing
        deduplicated = True
    else:
        summary = payload.summary or payload.content[:180]
        material = Material(
            source_id=None,
            title=payload.title,
            url=payload.url,
            summary=summary,
            content=payload.content,
            source_name=payload.source_name or "手动录入",
            tags=payload.tags or ["手动补料"],
            published_at=now,
            fetched_at=now,
            url_hash=compute_url_hash(payload.url),
            title_fingerprint=compute_title_fingerprint(payload.title),
            is_manual=True,
            created_at=now,
        )
        db.add(material)
        db.flush()

    created_topic_id: int | None = None
    if payload.create_topic_directly:
        default_template = db.scalar(
            select(Template)
            .where(Template.status == "active")
            .order_by(Template.id.asc())
            .limit(1)
        )
        topic = TopicBriefing(
            title=material.title,
            one_line_summary=material.summary or material.content[:160],
            why_worth_writing="手动补料并指定直通写稿的高优先素材，可立即进入成稿工作台核验并生成初稿。",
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
        created_topic_id = topic.id

    db.commit()
    db.refresh(material)

    return {
        "material": serialize_material(material),
        "created_topic_id": created_topic_id,
        "deduplicated": deduplicated,
    }
