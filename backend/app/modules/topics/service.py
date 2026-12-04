"""Business logic for Module 2: Topics (今日可写清单 · AI 聚类与规则打分)."""

from __future__ import annotations

import hashlib
import re
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import urlparse

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.llm import get_llm_client
from app.core.models import (
    Article,
    Material,
    Source,
    Template,
    TopicBriefing,
    TopicMaterialLink,
    today_str,
    utcnow,
)
from app.core.responses import ArticleStatus, SelfRating, TemplateStatus, TopicStatus
from app.modules.topics.schemas import ManualTopicCreate, TopicMergeRequest, TopicUpdate

VALID_TOPIC_SORTS = {"heat", "balanced", "timeliness", "relevance", "depth", "diversity"}


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _compute_url_hash(url: str) -> str:
    cleaned = (url or "").strip()
    if not cleaned:
        return ""
    parsed = urlparse(cleaned)
    if parsed.scheme and parsed.netloc:
        path = parsed.path.rstrip("/")
        query = f"?{parsed.query}" if parsed.query else ""
        norm = f"{parsed.scheme.lower()}://{parsed.netloc.lower()}{path}{query}"
    else:
        norm = cleaned.rstrip("/")
    return hashlib.sha256(norm.encode()).hexdigest()


def _compute_title_fingerprint(title: str) -> str:
    norm = re.sub(r"[\W_]+", "", (title or "").strip().lower())
    return hashlib.sha256(norm.encode()).hexdigest()[:32]


def _serialize_material(material: Material) -> dict[str, Any]:
    return {
        "id": material.id,
        "source_id": material.source_id,
        "title": material.title,
        "url": material.url,
        "source_name": material.source_name,
        "summary": material.summary,
        "content": material.content,
        "tags": list(material.tags or []),
        "published_at": material.published_at.isoformat() if material.published_at else None,
        "fetched_at": material.fetched_at.isoformat() if material.fetched_at else None,
        "is_manual": material.is_manual,
    }


def _compute_depth_score(linked_mats: list[dict[str, Any]], source_count: int) -> int:
    """Compute material substantiveness & cross-verification depth score (0..100)."""
    effective_count = max(source_count, len(linked_mats), 1)
    distinct_sources = len(
        {
            str(m.get("source_name") or "").strip()
            for m in linked_mats
            if str(m.get("source_name") or "").strip()
        }
    )
    total_chars = sum(
        len(str(m.get("content") or m.get("summary") or "")) for m in linked_mats
    )

    count_score = min(35, effective_count * 12)
    diversity_score = min(25, max(1, distinct_sources) * 12)
    richness_score = min(40, round(min(1800, total_chars) / 45.0))
    return max(25, min(100, count_score + diversity_score + richness_score))


def _build_template_track_record_map(db: Session) -> dict[int, int]:
    """Derive 0..100 historical quality signal per template from published articles."""
    rows = db.execute(
        select(Article.template_id, Article.self_rating).where(
            Article.status == ArticleStatus.PUBLISHED.value,
            Article.template_id.is_not(None),
        )
    ).all()

    scores: dict[int, int] = {}
    for tpl_id, rating in rows:
        if tpl_id is None:
            continue
        current = scores.get(int(tpl_id), 65)
        if rating == SelfRating.GOOD.value:
            current += 10
        elif rating == SelfRating.POOR.value:
            current -= 8
        scores[int(tpl_id)] = max(35, min(98, current))
    return scores


def _evaluate_topic_recommendation(
    topic: TopicBriefing,
    linked_mats: list[dict[str, Any]],
    template_category: str | None,
    track_record: int,
) -> dict[str, Any]:
    """Evaluate multi-dimensional recommendation scores, angle badge, and human rationale."""
    heat = max(0, min(100, int(topic.heat_score)))
    timeliness = max(0, min(100, int(topic.timeliness_score)))
    relevance = max(0, min(100, int(topic.relevance_score)))
    depth = _compute_depth_score(linked_mats, max(topic.source_count, len(linked_mats)))
    track = max(35, min(98, int(track_record)))

    priority_bonus = 4 if (topic.is_manual or topic.status == TopicStatus.STARRED.value) else 0
    composite_score = min(
        100,
        round(
            0.28 * heat
            + 0.24 * timeliness
            + 0.26 * relevance
            + 0.14 * depth
            + 0.08 * track
        )
        + priority_bonus,
    )

    mat_count = max(topic.source_count, len(linked_mats), 1)
    if template_category == "opinion_clash":
        dim = "debate"
        label = "高互动 · 争议观点"
        reason = f"存在正反立场张力 · 契合 {relevance} 分，适合引发评论讨论"
    elif template_category == "tool_review":
        dim = "practical"
        label = "可落地 · 工具实操"
        reason = f"关联 {mat_count} 份实测素材 · 扎实度 {depth} 分，适合高收藏教程"
    elif timeliness >= 84 and (
        template_category == "quick_comment" or timeliness >= max(relevance, depth)
    ):
        dim = "breaking"
        label = "抢时效 · 热点快评"
        reason = f"时效 {timeliness} 分 · 热度 {heat} 分，趁窗口期快速抢发"
    elif depth >= 76 and (template_category == "deep_dive" or depth >= relevance):
        dim = "deep_value"
        label = "高收藏 · 深度扎实"
        reason = f"{mat_count} 份来源交叉印证 · 扎实度 {depth} 分，适合深拆长文"
    else:
        dim = "ip_fit"
        label = "强契合 · IP 必写"
        reason = (
            f"IP 契合 {relevance} 分 · 模板历史表现 {track} 分，主线命中率高"
            if track >= 72
            else f"IP 契合 {relevance} 分 · 热度 {heat} 分，高度贴合定位"
        )

    return {
        "composite_score": composite_score,
        "recommendation_dimension": dim,
        "recommendation_label": label,
        "recommendation_reason": reason,
        "dimension_scores": {
            "heat": heat,
            "timeliness": timeliness,
            "relevance": relevance,
            "depth": depth,
            "track_record": track,
        },
    }


def _apply_diversity_sort(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Round-robin pick strongest candidates across complementary angles first."""
    ordered = sorted(
        items,
        key=lambda x: (-int(x.get("composite_score", 0)), -int(x.get("heat_score", 0)), -int(x.get("id", 0))),
    )
    buckets: dict[str, list[dict[str, Any]]] = {}
    dim_order: list[str] = []
    for item in ordered:
        dim = str(item.get("recommendation_dimension") or "ip_fit")
        if dim not in buckets:
            buckets[dim] = []
            dim_order.append(dim)
        buckets[dim].append(item)

    result: list[dict[str, Any]] = []
    while len(result) < len(ordered):
        progressed = False
        for dim in dim_order:
            bucket = buckets[dim]
            if bucket:
                result.append(bucket.pop(0))
                progressed = True
        if not progressed:
            break
    return result


def _enrich_topics(db: Session, topics: list[TopicBriefing]) -> list[dict[str, Any]]:
    if not topics:
        return []

    topic_ids = [t.id for t in topics]
    template_ids = {t.recommended_template_id for t in topics if t.recommended_template_id}

    template_map: dict[int, Template] = {}
    if template_ids:
        templates = db.scalars(select(Template).where(Template.id.in_(template_ids))).all()
        template_map = {tpl.id: tpl for tpl in templates}

    track_record_map = _build_template_track_record_map(db)

    links = db.scalars(
        select(TopicMaterialLink)
        .where(TopicMaterialLink.topic_id.in_(topic_ids))
        .order_by(TopicMaterialLink.id.asc())
    ).all()

    material_ids = list({link.material_id for link in links})
    materials_by_id: dict[int, Material] = {}
    if material_ids:
        materials = db.scalars(select(Material).where(Material.id.in_(material_ids))).all()
        materials_by_id = {m.id: m for m in materials}

    materials_by_topic: dict[int, list[dict[str, Any]]] = {tid: [] for tid in topic_ids}
    seen_per_topic: dict[int, set[int]] = {tid: set() for tid in topic_ids}
    for link in links:
        if link.material_id in seen_per_topic[link.topic_id]:
            continue
        mat = materials_by_id.get(link.material_id)
        if mat is not None:
            seen_per_topic[link.topic_id].add(link.material_id)
            materials_by_topic[link.topic_id].append(_serialize_material(mat))

    enriched: list[dict[str, Any]] = []
    for topic in topics:
        linked_mats = materials_by_topic.get(topic.id, [])
        tpl = template_map.get(topic.recommended_template_id) if topic.recommended_template_id else None
        track_record = (
            track_record_map.get(topic.recommended_template_id, 65)
            if topic.recommended_template_id
            else 65
        )
        rec = _evaluate_topic_recommendation(
            topic,
            linked_mats,
            tpl.category if tpl else None,
            track_record,
        )
        enriched.append(
            {
                "id": topic.id,
                "title": topic.title,
                "one_line_summary": topic.one_line_summary,
                "why_worth_writing": topic.why_worth_writing,
                "source_count": max(topic.source_count, len(linked_mats)),
                "heat_score": topic.heat_score,
                "timeliness_score": topic.timeliness_score,
                "relevance_score": topic.relevance_score,
                "recommended_template_id": topic.recommended_template_id,
                "recommended_template_name": tpl.name if tpl else None,
                "recommended_template_category": tpl.category if tpl else None,
                "composite_score": rec["composite_score"],
                "recommendation_dimension": rec["recommendation_dimension"],
                "recommendation_label": rec["recommendation_label"],
                "recommendation_reason": rec["recommendation_reason"],
                "dimension_scores": rec["dimension_scores"],
                "status": topic.status,
                "is_manual": topic.is_manual,
                "merged_from_ids": list(topic.merged_from_ids or []),
                "briefing_date": topic.briefing_date,
                "materials": linked_mats,
                "created_at": topic.created_at.isoformat() if topic.created_at else None,
                "updated_at": topic.updated_at.isoformat() if topic.updated_at else None,
            }
        )
    return enriched


def list_topics(
    db: Session,
    status: str | None = None,
    briefing_date: str | None = None,
    sort_by: str | None = None,
) -> list[dict[str, Any]]:
    normalized_sort = (sort_by or "heat").strip().lower()
    if normalized_sort not in VALID_TOPIC_SORTS:
        raise HTTPException(status_code=400, detail=f"无效的选题排序维度: {sort_by}")

    stmt = select(TopicBriefing)
    if status and status.strip() and status.strip().lower() != "all":
        normalized_status = status.strip()
        valid_statuses = {item.value for item in TopicStatus}
        if normalized_status not in valid_statuses:
            raise HTTPException(status_code=400, detail=f"无效的话题状态: {normalized_status}")
        stmt = stmt.where(TopicBriefing.status == normalized_status)
    if briefing_date and briefing_date.strip():
        stmt = stmt.where(TopicBriefing.briefing_date == briefing_date.strip())

    stmt = stmt.order_by(TopicBriefing.heat_score.desc(), TopicBriefing.id.desc())
    topics = list(db.scalars(stmt).all())
    enriched = _enrich_topics(db, topics)

    if normalized_sort == "heat":
        return enriched
    if normalized_sort == "balanced":
        return sorted(
            enriched,
            key=lambda x: (-int(x["composite_score"]), -int(x["heat_score"]), -int(x["id"])),
        )
    if normalized_sort == "timeliness":
        return sorted(
            enriched,
            key=lambda x: (
                -int(x["timeliness_score"]),
                -int(x["composite_score"]),
                -int(x["id"]),
            ),
        )
    if normalized_sort == "relevance":
        return sorted(
            enriched,
            key=lambda x: (
                -int(x["relevance_score"]),
                -int(x["composite_score"]),
                -int(x["id"]),
            ),
        )
    if normalized_sort == "depth":
        return sorted(
            enriched,
            key=lambda x: (
                -int(x["dimension_scores"]["depth"]),
                -int(x["composite_score"]),
                -int(x["id"]),
            ),
        )
    return _apply_diversity_sort(enriched)


def get_topic(db: Session, topic_id: int) -> dict[str, Any]:
    topic = db.get(TopicBriefing, topic_id)
    if topic is None:
        raise HTTPException(status_code=404, detail=f"话题简报 #{topic_id} 不存在")
    return _enrich_topics(db, [topic])[0]


def _compute_rule_scores(
    title: str,
    summary: str,
    materials: list[Material],
    source_weights: dict[int, int],
    ip_keywords: list[str],
    now: datetime,
) -> tuple[int, int, int]:
    """Transparent rule scoring: heat_score, timeliness_score, relevance_score."""
    source_count = max(1, len(materials))
    weights = [
        source_weights.get(m.source_id, 6) if m.source_id is not None else 6
        for m in materials
    ]
    avg_weight = sum(weights) / len(weights) if weights else 5.0

    # Time decay based on newest material timestamp
    ages_hours: list[float] = []
    for mat in materials:
        ts = _as_utc(mat.published_at) or _as_utc(mat.fetched_at)
        if ts is not None:
            delta_hours = max(0.0, (now - ts).total_seconds() / 3600.0)
            ages_hours.append(delta_hours)
    newest_age_hours = min(ages_hours) if ages_hours else 12.0

    # Heat = source count (max 45) + source weight (max 30) + time decay (max 25)
    source_component = min(45, source_count * 15)
    weight_component = min(30, round(avg_weight * 3.0))
    time_decay_component = max(5, round(25.0 * max(0.0, 1.0 - newest_age_hours / 72.0)))
    heat_score = max(10, min(100, source_component + weight_component + time_decay_component))

    # Timeliness = freshness decay over 72h
    timeliness_score = max(20, min(100, round(100.0 - newest_age_hours * 1.25)))

    # Relevance = IP keyword hit count + source weight bonus
    corpus_parts = [title, summary]
    for mat in materials:
        corpus_parts.append(mat.title)
        corpus_parts.append(mat.summary)
        corpus_parts.extend(list(mat.tags or []))
    corpus = " ".join(corpus_parts).lower()
    matched_keywords = sum(1 for kw in ip_keywords if kw.strip() and kw.lower() in corpus)
    keyword_score = min(65, 25 + matched_keywords * 12) if matched_keywords > 0 else 18
    weight_bonus = min(35, round(avg_weight * 3.5))
    relevance_score = max(15, min(100, keyword_score + weight_bonus))

    return heat_score, timeliness_score, relevance_score


def _resolve_recommended_template_id(
    cluster_item: dict[str, Any],
    active_templates: list[Template],
) -> int | None:
    if not active_templates:
        return None
    active_by_id = {tpl.id: tpl for tpl in active_templates}
    explicit_id = cluster_item.get("recommended_template_id")
    if isinstance(explicit_id, int) and explicit_id in active_by_id:
        return explicit_id

    category = (
        cluster_item.get("recommended_template_category")
        or cluster_item.get("recommended_category")
        or cluster_item.get("template_category")
        or cluster_item.get("category")
        or ""
    )
    if isinstance(category, str) and category:
        for tpl in active_templates:
            if tpl.category == category:
                return tpl.id

    return active_templates[0].id


async def cluster_recent_materials(db: Session) -> list[dict[str, Any]]:
    now = utcnow()
    cutoff = now - timedelta(hours=48)

    recent_pool = list(
        db.scalars(
            select(Material)
            .order_by(Material.fetched_at.desc(), Material.id.desc())
            .limit(60)
        ).all()
    )
    if not recent_pool:
        raise HTTPException(
            status_code=400,
            detail="原始素材池为空，请先在「信息源管理」抓取订阅源或手动录入素材",
        )

    materials_48h = [
        m for m in recent_pool if (_as_utc(m.fetched_at) or now) >= cutoff
    ]
    candidate_materials = materials_48h if materials_48h else recent_pool[:15]

    source_ids = {m.source_id for m in candidate_materials if m.source_id is not None}
    source_weights: dict[int, int] = {}
    if source_ids:
        sources = db.scalars(select(Source).where(Source.id.in_(source_ids))).all()
        source_weights = {s.id: s.weight for s in sources}

    active_templates = list(
        db.scalars(
            select(Template)
            .where(Template.status == TemplateStatus.ACTIVE.value)
            .order_by(Template.id.asc())
        ).all()
    )

    material_dicts = [
        {
            "id": m.id,
            "title": m.title,
            "url": m.url,
            "summary": m.summary,
            "content": m.content[:600],
            "source_name": m.source_name,
            "tags": list(m.tags or []),
            "published_at": m.published_at.isoformat() if m.published_at else None,
            "fetched_at": m.fetched_at.isoformat() if m.fetched_at else None,
            "weight": source_weights.get(m.source_id, 5) if m.source_id else 5,
        }
        for m in candidate_materials
    ]

    llm_client = get_llm_client()
    raw_clusters = await llm_client.cluster_materials(
        material_dicts,
        settings.DEFAULT_IP_KEYWORDS,
    )

    materials_by_id = {m.id: m for m in candidate_materials}
    created_topics: list[TopicBriefing] = []
    today = today_str()

    # Persist 3-5 topic briefings (capped at 5)
    for idx, cluster in enumerate(raw_clusters[:5]):
        title = str(cluster.get("title") or "").strip()
        if not title:
            continue
        one_line_summary = str(cluster.get("one_line_summary") or "").strip()
        why_worth_writing = str(cluster.get("why_worth_writing") or "").strip()

        raw_mat_ids = cluster.get("material_ids") or []
        linked_materials: list[Material] = []
        seen_ids: set[int] = set()
        for mid in raw_mat_ids:
            try:
                mid_int = int(mid)
            except (TypeError, ValueError):
                continue
            if mid_int in materials_by_id and mid_int not in seen_ids:
                seen_ids.add(mid_int)
                linked_materials.append(materials_by_id[mid_int])

        if not linked_materials:
            fallback_mat = candidate_materials[idx % len(candidate_materials)]
            linked_materials = [fallback_mat]

        heat_score, timeliness_score, relevance_score = _compute_rule_scores(
            title=title,
            summary=one_line_summary,
            materials=linked_materials,
            source_weights=source_weights,
            ip_keywords=settings.DEFAULT_IP_KEYWORDS,
            now=now,
        )
        recommended_template_id = _resolve_recommended_template_id(cluster, active_templates)

        topic = TopicBriefing(
            title=title,
            one_line_summary=one_line_summary or linked_materials[0].summary[:160],
            why_worth_writing=(
                why_worth_writing
                or "多源共振话题，契合本 IP 核心关注方向，具备较高可读性与时效价值。"
            ),
            source_count=len(linked_materials),
            heat_score=heat_score,
            timeliness_score=timeliness_score,
            relevance_score=relevance_score,
            recommended_template_id=recommended_template_id,
            status=TopicStatus.PENDING.value,
            is_manual=False,
            merged_from_ids=[],
            briefing_date=today,
            created_at=now,
            updated_at=now,
        )
        db.add(topic)
        db.flush()

        for mat in linked_materials:
            db.add(
                TopicMaterialLink(
                    topic_id=topic.id,
                    material_id=mat.id,
                    created_at=now,
                )
            )
        created_topics.append(topic)

    db.commit()
    for t in created_topics:
        db.refresh(t)

    created_topics.sort(key=lambda item: (item.heat_score, item.id), reverse=True)
    return _enrich_topics(db, created_topics)


def create_manual_topic(db: Session, payload: ManualTopicCreate) -> dict[str, Any]:
    now = utcnow()
    summary = payload.one_line_summary or payload.content[:180]

    recommended_template_id = payload.recommended_template_id
    if recommended_template_id is not None:
        tpl = db.get(Template, recommended_template_id)
        if tpl is None:
            raise HTTPException(
                status_code=404,
                detail=f"推荐模板 #{recommended_template_id} 不存在",
            )
    else:
        default_tpl = db.scalar(
            select(Template)
            .where(Template.status == TemplateStatus.ACTIVE.value)
            .order_by(Template.id.asc())
            .limit(1)
        )
        recommended_template_id = default_tpl.id if default_tpl else None

    material = Material(
        source_id=None,
        title=payload.title,
        url=payload.url,
        summary=summary,
        content=payload.content,
        source_name="手动选题插队",
        tags=["人工插队"],
        published_at=now,
        fetched_at=now,
        url_hash=_compute_url_hash(payload.url),
        title_fingerprint=_compute_title_fingerprint(payload.title),
        is_manual=True,
        created_at=now,
    )
    db.add(material)
    db.flush()

    heat_score, timeliness_score, relevance_score = _compute_rule_scores(
        title=payload.title,
        summary=summary,
        materials=[material],
        source_weights={},
        ip_keywords=settings.DEFAULT_IP_KEYWORDS,
        now=now,
    )
    # Manual jump-queue topics are prioritized by the editor
    heat_score = max(heat_score, 80)

    topic = TopicBriefing(
        title=payload.title,
        one_line_summary=summary,
        why_worth_writing=(
            payload.why_worth_writing
            or "人工插队新建的突发重点选题，跳过采集聚类直通成稿工作台。"
        ),
        source_count=1,
        heat_score=heat_score,
        timeliness_score=max(timeliness_score, 92),
        relevance_score=relevance_score,
        recommended_template_id=recommended_template_id,
        status=TopicStatus.SELECTED.value,
        is_manual=True,
        merged_from_ids=[],
        briefing_date=today_str(),
        created_at=now,
        updated_at=now,
    )
    db.add(topic)
    db.flush()

    db.add(
        TopicMaterialLink(
            topic_id=topic.id,
            material_id=material.id,
            created_at=now,
        )
    )
    db.commit()
    db.refresh(topic)
    return _enrich_topics(db, [topic])[0]


def update_topic(db: Session, topic_id: int, payload: TopicUpdate) -> dict[str, Any]:
    topic = db.get(TopicBriefing, topic_id)
    if topic is None:
        raise HTTPException(status_code=404, detail=f"话题简报 #{topic_id} 不存在")

    updates = payload.model_dump(exclude_unset=True)
    if "recommended_template_id" in updates and updates["recommended_template_id"] is not None:
        tpl = db.get(Template, updates["recommended_template_id"])
        if tpl is None:
            raise HTTPException(
                status_code=404,
                detail=f"模板 #{updates['recommended_template_id']} 不存在",
            )

    for field, value in updates.items():
        if field == "status" and value is not None:
            setattr(topic, field, value.value if hasattr(value, "value") else str(value))
        else:
            setattr(topic, field, value)

    topic.updated_at = utcnow()
    db.commit()
    db.refresh(topic)
    return _enrich_topics(db, [topic])[0]


def merge_topics(db: Session, payload: TopicMergeRequest) -> dict[str, Any]:
    if payload.source_topic_id == payload.target_topic_id:
        raise HTTPException(status_code=400, detail="不能将同一条话题简报合并到自身")

    source_topic = db.get(TopicBriefing, payload.source_topic_id)
    if source_topic is None:
        raise HTTPException(
            status_code=404,
            detail=f"被合并源话题 #{payload.source_topic_id} 不存在",
        )

    target_topic = db.get(TopicBriefing, payload.target_topic_id)
    if target_topic is None:
        raise HTTPException(
            status_code=404,
            detail=f"目标话题 #{payload.target_topic_id} 不存在",
        )

    source_links = list(
        db.scalars(
            select(TopicMaterialLink).where(TopicMaterialLink.topic_id == source_topic.id)
        ).all()
    )
    target_links = list(
        db.scalars(
            select(TopicMaterialLink).where(TopicMaterialLink.topic_id == target_topic.id)
        ).all()
    )

    existing_target_material_ids = {link.material_id for link in target_links}
    now = utcnow()
    for link in source_links:
        if link.material_id in existing_target_material_ids:
            db.delete(link)
        else:
            link.topic_id = target_topic.id
            existing_target_material_ids.add(link.material_id)

    merged_ids: list[int] = list(target_topic.merged_from_ids or [])
    for mid in [source_topic.id, *(source_topic.merged_from_ids or [])]:
        if mid not in merged_ids and mid != target_topic.id:
            merged_ids.append(mid)

    target_topic.merged_from_ids = merged_ids
    target_topic.source_count = max(1, len(existing_target_material_ids))
    target_topic.heat_score = min(100, max(target_topic.heat_score, source_topic.heat_score) + 5)

    if payload.merged_title and payload.merged_title.strip():
        target_topic.title = payload.merged_title.strip()
    if payload.merged_summary and payload.merged_summary.strip():
        target_topic.one_line_summary = payload.merged_summary.strip()

    target_topic.updated_at = now
    source_topic.status = TopicStatus.IGNORED.value
    source_topic.updated_at = now

    db.commit()
    db.refresh(target_topic)
    return _enrich_topics(db, [target_topic])[0]
