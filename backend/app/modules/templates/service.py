"""Business logic for Module 3: Templates (模板库与爆款图文提炼流)."""

from __future__ import annotations

from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.llm import get_llm_client
from app.core.models import Material, Template, TopicBriefing, TopicMaterialLink, utcnow
from app.core.responses import TemplateCategory, TemplateStatus
from app.modules.templates.schemas import (
    TemplateCreate,
    TemplateExtractRequest,
    TemplateStatusUpdate,
    TemplateUpdate,
)

CATEGORY_DEFAULT_NAMES: dict[str, str] = {
    TemplateCategory.QUICK_COMMENT.value: "快讯速评·提炼骨架",
    TemplateCategory.DEEP_DIVE.value: "深度拆解·提炼骨架",
    TemplateCategory.TOOL_REVIEW.value: "工具实测·提炼骨架",
    TemplateCategory.OPINION_CLASH.value: "观点对垒·提炼骨架",
}

DEFAULT_IP_TONE_STYLE = (
    f"克制、实用、有清晰一线判断的「{settings.DEFAULT_IP_NAME}」口吻；"
    "先给核心结论再给事实依据，避免空泛情绪宣泄。"
)
DEFAULT_IP_FORBIDDEN_WORDS = [
    "颠覆一切",
    "震惊",
    "不转不是",
    "彻底杀死",
    "史诗级",
    "建议收藏",
]
DEFAULT_IP_CASE_PREFERENCES = (
    "优先引用近 48 小时内可追溯的真实发布、开源项目、实测耗时数据与明确来源链接，严禁虚构案例。"
)


def serialize_template(template: Template) -> dict[str, Any]:
    raw_hook = template.opening_hook if isinstance(template.opening_hook, dict) else {}
    opening_hook = {
        "hook_type": str(raw_hook.get("hook_type") or ""),
        "writing_instruction": str(raw_hook.get("writing_instruction") or ""),
        "suggested_words": int(raw_hook.get("suggested_words") or 120),
    }

    slots: list[dict[str, str]] = []
    for raw_slot in list(template.argument_slots or []):
        if isinstance(raw_slot, dict):
            slots.append(
                {
                    "slot_name": str(raw_slot.get("slot_name") or ""),
                    "progression_logic": str(raw_slot.get("progression_logic") or ""),
                    "writing_guidance": str(raw_slot.get("writing_guidance") or ""),
                }
            )

    return {
        "id": template.id,
        "name": template.name,
        "category": template.category,
        "target_ip": template.target_ip,
        "status": template.status,
        "title_formulas": list(template.title_formulas or []),
        "opening_hook": opening_hook,
        "argument_slots": slots,
        "case_citation_rules": template.case_citation_rules,
        "ending_action": template.ending_action,
        "tone_style": template.tone_style,
        "forbidden_words": list(template.forbidden_words or []),
        "case_preferences": template.case_preferences,
        "extraction_rationale": template.extraction_rationale,
        "source_article_id": template.source_article_id,
        "created_at": template.created_at.isoformat() if template.created_at else None,
        "updated_at": template.updated_at.isoformat() if template.updated_at else None,
    }


def list_templates(
    db: Session,
    category: str | None = None,
    status: str | None = None,
) -> list[dict[str, Any]]:
    stmt = select(Template)
    if category and category.strip() and category.strip().lower() != "all":
        cat_val = category.strip()
        if cat_val not in {c.value for c in TemplateCategory}:
            raise HTTPException(status_code=400, detail=f"无效的模板分类: {cat_val}")
        stmt = stmt.where(Template.category == cat_val)

    if status and status.strip() and status.strip().lower() != "all":
        status_val = status.strip()
        if status_val not in {s.value for s in TemplateStatus}:
            raise HTTPException(status_code=400, detail=f"无效的模板状态: {status_val}")
        stmt = stmt.where(Template.status == status_val)

    stmt = stmt.order_by(Template.id.asc())
    rows = db.scalars(stmt).all()
    return [serialize_template(row) for row in rows]


def get_template(db: Session, template_id: int) -> dict[str, Any]:
    template = db.get(Template, template_id)
    if template is None:
        raise HTTPException(status_code=404, detail=f"模板 #{template_id} 不存在")
    return serialize_template(template)


def create_template(db: Session, payload: TemplateCreate) -> dict[str, Any]:
    now = utcnow()
    template = Template(
        name=payload.name,
        category=payload.category.value,
        target_ip=payload.target_ip,
        status=payload.status.value,
        title_formulas=payload.title_formulas,
        opening_hook=payload.opening_hook.model_dump(),
        argument_slots=[slot.model_dump() for slot in payload.argument_slots],
        case_citation_rules=payload.case_citation_rules,
        ending_action=payload.ending_action,
        tone_style=payload.tone_style or DEFAULT_IP_TONE_STYLE,
        forbidden_words=payload.forbidden_words,
        case_preferences=payload.case_preferences or DEFAULT_IP_CASE_PREFERENCES,
        extraction_rationale=payload.extraction_rationale,
        source_article_id=payload.source_article_id,
        created_at=now,
        updated_at=now,
    )
    db.add(template)
    db.commit()
    db.refresh(template)
    return serialize_template(template)


def update_template(db: Session, template_id: int, payload: TemplateUpdate) -> dict[str, Any]:
    template = db.get(Template, template_id)
    if template is None:
        raise HTTPException(status_code=404, detail=f"模板 #{template_id} 不存在")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field in ("category", "status") and value is not None:
            setattr(template, field, value.value if hasattr(value, "value") else str(value))
        else:
            setattr(template, field, value)

    template.updated_at = utcnow()
    db.commit()
    db.refresh(template)
    return serialize_template(template)


def update_template_status(
    db: Session,
    template_id: int,
    payload: TemplateStatusUpdate,
) -> dict[str, Any]:
    template = db.get(Template, template_id)
    if template is None:
        raise HTTPException(status_code=404, detail=f"模板 #{template_id} 不存在")
    template.status = payload.status.value
    template.updated_at = utcnow()
    db.commit()
    db.refresh(template)
    return serialize_template(template)


def delete_template(db: Session, template_id: int) -> dict[str, Any]:
    template = db.get(Template, template_id)
    if template is None:
        raise HTTPException(status_code=404, detail=f"模板 #{template_id} 不存在")
    db.delete(template)
    db.commit()
    return {"deleted": True, "id": template_id}


async def extract_template_skeleton(payload: TemplateExtractRequest) -> dict[str, Any]:
    """Call LLM to reverse-extract a de-contextualized skeleton + default IP constraints."""
    if not payload.sample_articles or len(payload.sample_articles) > 3:
        raise HTTPException(status_code=400, detail="请提供 1 至 3 篇非空标杆爆文正文")

    llm_client = get_llm_client()
    extracted = await llm_client.extract_template(
        category=payload.category.value,
        sample_articles=payload.sample_articles,
        highlight_note=payload.highlight_note,
    )

    raw_hook = extracted.get("opening_hook")
    if not isinstance(raw_hook, dict):
        raw_hook = {}
    opening_hook = {
        "hook_type": str(raw_hook.get("hook_type") or "现象反差 + 核心结论前置"),
        "writing_instruction": str(
            raw_hook.get("writing_instruction")
            or "前 3 句点明行业现象与读者直觉的反差，快速抛出本文的核心判断，不铺陈过长背景。"
        ),
        "suggested_words": int(raw_hook.get("suggested_words") or 120),
    }

    raw_slots = extracted.get("argument_slots") or []
    argument_slots: list[dict[str, str]] = []
    for item in raw_slots:
        if isinstance(item, dict):
            argument_slots.append(
                {
                    "slot_name": str(item.get("slot_name") or "核心论点位"),
                    "progression_logic": str(item.get("progression_logic") or ""),
                    "writing_guidance": str(item.get("writing_guidance") or ""),
                }
            )

    suggested_name = str(
        extracted.get("suggested_name")
        or extracted.get("name")
        or CATEGORY_DEFAULT_NAMES.get(payload.category.value, "AI 提炼新模板")
    ).strip()

    return {
        "suggested_name": suggested_name,
        "category": payload.category.value,
        "title_formulas": list(extracted.get("title_formulas") or []),
        "opening_hook": opening_hook,
        "argument_slots": argument_slots,
        "case_citation_rules": str(
            extracted.get("case_citation_rules")
            or "每个核心论点位至少绑定 1 条原始素材事实或数据，正文以 [1][2] 标注来源，严禁脱离素材杜撰。"
        ),
        "ending_action": str(
            extracted.get("ending_action")
            or "用 2–3 条可执行清单收束全文，并在结尾抛出一个贴合读者工作场景的互动提问。"
        ),
        # 骨皮分离：默认绑定本 IP 的风格约束，交由人工校准
        "tone_style": str(extracted.get("tone_style") or DEFAULT_IP_TONE_STYLE),
        "forbidden_words": list(extracted.get("forbidden_words") or DEFAULT_IP_FORBIDDEN_WORDS),
        "case_preferences": str(
            extracted.get("case_preferences") or DEFAULT_IP_CASE_PREFERENCES
        ),
        "extraction_rationale": str(
            extracted.get("extraction_rationale")
            or f"基于输入的 {len(payload.sample_articles)} 篇标杆样本求同去内容化抽取出公共骨架，"
            "已剥离原案例中的具体产品与人物细节，请在校准步骤绑定本 IP 语气与禁用词。"
        ),
        "source_article_id": payload.source_article_id,
    }


async def run_trial_preview(
    db: Session,
    template_id: int,
    topic_id: int,
) -> dict[str, Any]:
    template = db.get(Template, template_id)
    if template is None:
        raise HTTPException(status_code=404, detail=f"模板 #{template_id} 不存在")

    topic = db.get(TopicBriefing, topic_id)
    if topic is None:
        raise HTTPException(status_code=404, detail=f"话题简报 #{topic_id} 不存在")

    links = db.scalars(
        select(TopicMaterialLink)
        .where(TopicMaterialLink.topic_id == topic.id)
        .order_by(TopicMaterialLink.id.asc())
    ).all()
    material_ids = [link.material_id for link in links]
    materials: list[Material] = []
    if material_ids:
        fetched = db.scalars(select(Material).where(Material.id.in_(material_ids))).all()
        by_id = {m.id: m for m in fetched}
        materials = [by_id[mid] for mid in material_ids if mid in by_id]

    template_dict = serialize_template(template)
    topic_dict = {
        "id": topic.id,
        "title": topic.title,
        "one_line_summary": topic.one_line_summary,
        "why_worth_writing": topic.why_worth_writing,
    }
    material_dicts = [
        {
            "id": m.id,
            "title": m.title,
            "url": m.url,
            "source_name": m.source_name,
            "summary": m.summary,
            "content": m.content[:800],
        }
        for m in materials
    ]

    llm_client = get_llm_client()
    result = await llm_client.trial_preview(
        template=template_dict,
        topic=topic_dict,
        materials=material_dicts,
    )

    return {
        "preview_title": str(result.get("preview_title") or topic.title),
        "preview_outline": list(result.get("preview_outline") or []),
        "preview_opening": str(result.get("preview_opening") or ""),
        "alignment_note": str(
            result.get("alignment_note")
            or f"已按「{template.name}」骨架与 {len(materials)} 条关联素材生成试写验证预览。"
        ),
    }
