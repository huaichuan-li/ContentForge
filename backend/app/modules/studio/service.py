"""Business logic for Module 4: Studio (成稿工作台 · 初稿生成、微循环调优与公众号导出)."""

from __future__ import annotations

import html as html_lib
import re
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.image_gen import (
    SUPPORTED_IMAGE_RATIOS,
    SUPPORTED_IMAGE_STYLES,
    SUPPORTED_IMAGE_USAGES,
    get_image_generator_client,
    is_safe_image_url,
)
from app.core.llm import get_llm_client
from app.core.models import (
    Article,
    Material,
    RuntimeKV,
    Template,
    TopicBriefing,
    TopicMaterialLink,
    utcnow,
)
from app.core.responses import ArticleStatus, TemplateStatus, TopicStatus
from app.modules.studio.schemas import (
    StudioArticleSaveRequest,
    StudioGenerateRequest,
    StudioImageGenerateRequest,
    StudioRegenerateRequest,
)

MAX_IMAGES_PER_ARTICLE = 12


def _serialize_material(material: Material) -> dict[str, Any]:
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


def _serialize_template(template: Template) -> dict[str, Any]:
    raw_hook = template.opening_hook if isinstance(template.opening_hook, dict) else {}
    return {
        "id": template.id,
        "name": template.name,
        "category": template.category,
        "target_ip": template.target_ip,
        "status": template.status,
        "title_formulas": list(template.title_formulas or []),
        "opening_hook": {
            "hook_type": str(raw_hook.get("hook_type") or ""),
            "writing_instruction": str(raw_hook.get("writing_instruction") or ""),
            "suggested_words": int(raw_hook.get("suggested_words") or 120),
        },
        "argument_slots": list(template.argument_slots or []),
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


def _get_topic_linked_materials(db: Session, topic_id: int) -> list[Material]:
    links = db.scalars(
        select(TopicMaterialLink)
        .where(TopicMaterialLink.topic_id == topic_id)
        .order_by(TopicMaterialLink.id.asc())
    ).all()
    mat_ids = list(dict.fromkeys(link.material_id for link in links))
    if not mat_ids:
        return []
    rows = db.scalars(select(Material).where(Material.id.in_(mat_ids))).all()
    by_id = {m.id: m for m in rows}
    return [by_id[mid] for mid in mat_ids if mid in by_id]


def _serialize_topic(
    db: Session,
    topic: TopicBriefing,
    linked_materials: list[Material],
) -> dict[str, Any]:
    rec_tpl_name: str | None = None
    if topic.recommended_template_id is not None:
        rec_tpl = db.get(Template, topic.recommended_template_id)
        rec_tpl_name = rec_tpl.name if rec_tpl else None

    return {
        "id": topic.id,
        "title": topic.title,
        "one_line_summary": topic.one_line_summary,
        "why_worth_writing": topic.why_worth_writing,
        "source_count": max(topic.source_count, len(linked_materials)),
        "heat_score": topic.heat_score,
        "timeliness_score": topic.timeliness_score,
        "relevance_score": topic.relevance_score,
        "recommended_template_id": topic.recommended_template_id,
        "recommended_template_name": rec_tpl_name,
        "status": topic.status,
        "is_manual": topic.is_manual,
        "merged_from_ids": list(topic.merged_from_ids or []),
        "briefing_date": topic.briefing_date,
        "materials": [_serialize_material(m) for m in linked_materials],
        "created_at": topic.created_at.isoformat() if topic.created_at else None,
        "updated_at": topic.updated_at.isoformat() if topic.updated_at else None,
    }


def _serialize_article(db: Session, article: Article) -> dict[str, Any]:
    topic_title: str | None = None
    if article.topic_id is not None:
        topic = db.get(TopicBriefing, article.topic_id)
        topic_title = topic.title if topic else None

    template_name: str | None = None
    template_category: str | None = None
    if article.template_id is not None:
        tpl = db.get(Template, article.template_id)
        if tpl is not None:
            template_name = tpl.name
            template_category = tpl.category

    return {
        "id": article.id,
        "topic_id": article.topic_id,
        "template_id": article.template_id,
        "topic_title": topic_title,
        "template_name": template_name,
        "template_category": template_category,
        "title": article.title,
        "title_options": list(article.title_options or []),
        "outline": list(article.outline or []),
        "content_markdown": article.content_markdown,
        "citations": list(article.citations or []),
        "personal_viewpoint": article.personal_viewpoint,
        "status": article.status,
        "publish_url": article.publish_url,
        "self_rating": article.self_rating,
        "review_note": article.review_note,
        "generation_count": article.generation_count,
        "created_at": article.created_at.isoformat() if article.created_at else None,
        "updated_at": article.updated_at.isoformat() if article.updated_at else None,
    }


def _fetch_materials_ordered(db: Session, material_ids: list[int]) -> list[Material]:
    unique_ids = list(dict.fromkeys(material_ids))
    if not unique_ids:
        return []
    rows = db.scalars(select(Material).where(Material.id.in_(unique_ids))).all()
    by_id = {m.id: m for m in rows}
    return [by_id[mid] for mid in unique_ids if mid in by_id]


def _material_to_llm_dict(material: Material) -> dict[str, Any]:
    return {
        "id": material.id,
        "title": material.title,
        "url": material.url,
        "source_name": material.source_name,
        "summary": material.summary,
        "content": material.content,
        "tags": list(material.tags or []),
    }


def _normalize_citations(
    raw_citations: Any,
    materials: list[Material],
) -> list[dict[str, Any]]:
    normalized: list[dict[str, Any]] = []
    if isinstance(raw_citations, list):
        for idx, item in enumerate(raw_citations, start=1):
            if not isinstance(item, dict):
                continue
            normalized.append(
                {
                    "ref_index": int(item.get("ref_index") or idx),
                    "material_id": item.get("material_id"),
                    "title": str(item.get("title") or f"参考素材 {idx}"),
                    "url": str(item.get("url") or ""),
                    "source_name": str(item.get("source_name") or "原始素材"),
                    "snippet": str(item.get("snippet") or ""),
                }
            )
    if normalized:
        return normalized

    return [
        {
            "ref_index": idx,
            "material_id": mat.id,
            "title": mat.title,
            "url": mat.url,
            "source_name": mat.source_name,
            "snippet": mat.summary or mat.content[:140],
        }
        for idx, mat in enumerate(materials, start=1)
    ]


def get_studio_context(
    db: Session,
    topic_id: int | None = None,
    article_id: int | None = None,
) -> dict[str, Any]:
    active_templates = list(
        db.scalars(
            select(Template)
            .where(Template.status == TemplateStatus.ACTIVE.value)
            .order_by(Template.id.asc())
        ).all()
    )
    active_template_ids = {tpl.id for tpl in active_templates}

    article: Article | None = None
    if article_id is not None:
        article = db.get(Article, article_id)
        if article is None:
            raise HTTPException(status_code=404, detail=f"稿件 #{article_id} 不存在")

    topic: TopicBriefing | None = None
    if topic_id is not None:
        topic = db.get(TopicBriefing, topic_id)
        if topic is None:
            raise HTTPException(status_code=404, detail=f"话题简报 #{topic_id} 不存在")
    elif article is not None and article.topic_id is not None:
        topic = db.get(TopicBriefing, article.topic_id)
    else:
        topic = db.scalar(
            select(TopicBriefing)
            .where(TopicBriefing.status != TopicStatus.IGNORED.value)
            .order_by(TopicBriefing.updated_at.desc(), TopicBriefing.id.desc())
            .limit(1)
        )

    linked_materials: list[Material] = (
        _get_topic_linked_materials(db, topic.id) if topic is not None else []
    )

    cited_ids: list[int] = []
    if article is not None and isinstance(article.citations, list):
        for cite in article.citations:
            if isinstance(cite, dict) and isinstance(cite.get("material_id"), int):
                cited_ids.append(cite["material_id"])
    cited_materials = _fetch_materials_ordered(db, cited_ids)

    recent_materials = list(
        db.scalars(
            select(Material)
            .order_by(Material.fetched_at.desc(), Material.id.desc())
            .limit(20)
        ).all()
    )

    available_materials: list[Material] = []
    seen_mat_ids: set[int] = set()
    for mat in [*linked_materials, *cited_materials, *recent_materials]:
        if mat.id not in seen_mat_ids:
            seen_mat_ids.add(mat.id)
            available_materials.append(mat)

    if cited_materials:
        selected_material_ids = [m.id for m in cited_materials]
    elif linked_materials:
        selected_material_ids = [m.id for m in linked_materials]
    else:
        selected_material_ids = [m.id for m in available_materials[:3]]

    recommended_template_id: int | None = None
    if article is not None and article.template_id in active_template_ids:
        recommended_template_id = article.template_id
    elif topic is not None and topic.recommended_template_id in active_template_ids:
        recommended_template_id = topic.recommended_template_id
    elif active_templates:
        recommended_template_id = active_templates[0].id

    return {
        "topic": _serialize_topic(db, topic, linked_materials) if topic is not None else None,
        "available_materials": [_serialize_material(m) for m in available_materials],
        "selected_material_ids": selected_material_ids,
        "active_templates": [_serialize_template(t) for t in active_templates],
        "recommended_template_id": recommended_template_id,
        "article": _serialize_article(db, article) if article is not None else None,
    }


async def generate_article_draft(
    db: Session,
    payload: StudioGenerateRequest,
) -> dict[str, Any]:
    topic = db.get(TopicBriefing, payload.topic_id)
    if topic is None:
        raise HTTPException(status_code=404, detail=f"话题简报 #{payload.topic_id} 不存在")

    template = db.get(Template, payload.template_id)
    if template is None:
        raise HTTPException(status_code=404, detail=f"模板 #{payload.template_id} 不存在")
    if template.status != TemplateStatus.ACTIVE.value:
        raise HTTPException(
            status_code=400,
            detail="成稿工作台仅允许使用「启用」状态的模板，请先在模板库完成验证并启用该模板",
        )

    if payload.material_ids:
        materials = _fetch_materials_ordered(db, payload.material_ids)
    else:
        materials = _get_topic_linked_materials(db, topic.id)

    if not materials:
        raise HTTPException(
            status_code=400,
            detail="请至少勾选 1 条原始素材，遵循「模板负责结构，素材负责事实，严禁纯编」硬约束",
        )

    topic_dict = {
        "id": topic.id,
        "title": topic.title,
        "one_line_summary": topic.one_line_summary,
        "why_worth_writing": topic.why_worth_writing,
    }
    template_dict = _serialize_template(template)
    material_dicts = [_material_to_llm_dict(m) for m in materials]

    llm_client = get_llm_client()
    draft = await llm_client.generate_draft(
        topic=topic_dict,
        materials=material_dicts,
        template=template_dict,
        personal_viewpoint=payload.personal_viewpoint,
    )

    title_options = [
        str(opt).strip() for opt in (draft.get("title_options") or []) if str(opt).strip()
    ]
    title = str(draft.get("title") or (title_options[0] if title_options else topic.title)).strip()
    if not title_options:
        title_options = [title]
    outline = [str(item).strip() for item in (draft.get("outline") or []) if str(item).strip()]
    content_markdown = str(draft.get("content_markdown") or "").strip()
    citations = _normalize_citations(draft.get("citations"), materials)

    now = utcnow()
    article = Article(
        topic_id=topic.id,
        template_id=template.id,
        title=title,
        title_options=title_options,
        outline=outline,
        content_markdown=content_markdown,
        citations=citations,
        personal_viewpoint=payload.personal_viewpoint,
        status=ArticleStatus.DRAFT.value,
        publish_url="",
        self_rating=None,
        review_note="",
        generation_count=1,
        created_at=now,
        updated_at=now,
    )
    db.add(article)

    topic.status = TopicStatus.DRAFTED.value
    topic.updated_at = now

    db.commit()
    db.refresh(article)
    return _serialize_article(db, article)


async def regenerate_article_draft(
    db: Session,
    article_id: int,
    payload: StudioRegenerateRequest,
) -> dict[str, Any]:
    article = db.get(Article, article_id)
    if article is None:
        raise HTTPException(status_code=404, detail=f"稿件 #{article_id} 不存在")

    target_template_id = payload.template_id or article.template_id
    if target_template_id is None:
        raise HTTPException(status_code=400, detail="请指定用于重新生成的启用模板")

    template = db.get(Template, target_template_id)
    if template is None:
        raise HTTPException(status_code=404, detail=f"模板 #{target_template_id} 不存在")
    if template.status != TemplateStatus.ACTIVE.value:
        raise HTTPException(
            status_code=400,
            detail="仅支持切换至「启用」状态的模板进行重新生成",
        )

    topic = db.get(TopicBriefing, article.topic_id) if article.topic_id else None
    topic_dict = (
        {
            "id": topic.id,
            "title": topic.title,
            "one_line_summary": topic.one_line_summary,
            "why_worth_writing": topic.why_worth_writing,
        }
        if topic is not None
        else {
            "id": None,
            "title": article.title,
            "one_line_summary": article.title,
            "why_worth_writing": "",
        }
    )

    materials: list[Material] = []
    if payload.material_ids is not None and len(payload.material_ids) > 0:
        materials = _fetch_materials_ordered(db, payload.material_ids)
    else:
        cited_ids = [
            cite["material_id"]
            for cite in (article.citations or [])
            if isinstance(cite, dict) and isinstance(cite.get("material_id"), int)
        ]
        if cited_ids:
            materials = _fetch_materials_ordered(db, cited_ids)
        elif topic is not None:
            materials = _get_topic_linked_materials(db, topic.id)

    if not materials:
        materials = list(
            db.scalars(
                select(Material).order_by(Material.fetched_at.desc(), Material.id.desc()).limit(3)
            ).all()
        )
    if not materials:
        raise HTTPException(status_code=400, detail="缺少可用参考素材，无法重新生成初稿")

    viewpoint = (
        payload.personal_viewpoint
        if payload.personal_viewpoint is not None
        else (article.personal_viewpoint or "")
    )
    instruction = payload.instruction or ""

    llm_client = get_llm_client()
    draft = await llm_client.generate_draft(
        topic=topic_dict,
        materials=[_material_to_llm_dict(m) for m in materials],
        template=_serialize_template(template),
        personal_viewpoint=viewpoint,
        instruction=instruction,
    )

    title_options = [
        str(opt).strip() for opt in (draft.get("title_options") or []) if str(opt).strip()
    ]
    title = str(draft.get("title") or (title_options[0] if title_options else article.title)).strip()
    if not title_options:
        title_options = [title]

    article.template_id = template.id
    article.title = title
    article.title_options = title_options
    article.outline = [
        str(item).strip() for item in (draft.get("outline") or []) if str(item).strip()
    ]
    article.content_markdown = str(draft.get("content_markdown") or "").strip()
    article.citations = _normalize_citations(draft.get("citations"), materials)
    article.personal_viewpoint = viewpoint
    article.generation_count = (article.generation_count or 1) + 1
    article.updated_at = utcnow()

    db.commit()
    db.refresh(article)
    return _serialize_article(db, article)


def save_article_edits(
    db: Session,
    article_id: int,
    payload: StudioArticleSaveRequest,
) -> dict[str, Any]:
    article = db.get(Article, article_id)
    if article is None:
        raise HTTPException(status_code=404, detail=f"稿件 #{article_id} 不存在")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "status" and value is not None:
            setattr(article, field, value.value if hasattr(value, "value") else str(value))
        else:
            setattr(article, field, value)

    article.updated_at = utcnow()
    db.commit()
    db.refresh(article)
    return _serialize_article(db, article)


def _render_inline_wechat(text: str) -> str:
    escaped = html_lib.escape(text)
    # Inline code
    escaped = re.sub(
        r"`([^`]+)`",
        (
            r'<code style="background:#F1F5F9;color:#4338CA;padding:2px 6px;'
            r'border-radius:4px;font-size:13px;">\1</code>'
        ),
        escaped,
    )
    # Bold
    escaped = re.sub(
        r"\*\*([^*]+)\*\*",
        r'<strong style="color:#0F172A;font-weight:700;">\1</strong>',
        escaped,
    )
    # Italic
    escaped = re.sub(r"\*([^*]+)\*", r"<em>\1</em>", escaped)
    # Markdown links [label](url)
    escaped = re.sub(
        r"\[([^\]]+)\]\((https?://[^\s)]+)\)",
        r'<a href="\2" style="color:#4F46E5;text-decoration:underline;">\1</a>',
        escaped,
    )
    # Citation markers [1], [2]
    escaped = re.sub(
        r"\[(\d+)\]",
        (
            r'<sup style="color:#4F46E5;font-weight:600;'
            r'font-size:11px;margin:0 2px;">[\1]</sup>'
        ),
        escaped,
    )
    return escaped


def _markdown_to_wechat_html(markdown_text: str, citations: list[dict[str, Any]]) -> str:
    """Convert Markdown into clean inline-styled HTML compatible with WeChat MP editor."""
    lines = (markdown_text or "").splitlines()
    blocks: list[str] = []
    paragraph_buf: list[str] = []
    list_buf: list[str] = []
    list_tag: str | None = None

    def flush_paragraph() -> None:
        if paragraph_buf:
            joined = " ".join(paragraph_buf).strip()
            blocks.append(
                '<p style="margin:0 0 16px 0;font-size:15px;line-height:1.85;'
                f'color:#334155;letter-spacing:0.3px;">{_render_inline_wechat(joined)}</p>'
            )
            paragraph_buf.clear()

    def flush_list() -> None:
        nonlocal list_tag
        if list_buf and list_tag:
            items_html = "".join(
                f'<li style="margin:6px 0;line-height:1.75;color:#334155;">'
                f"{_render_inline_wechat(item)}</li>"
                for item in list_buf
            )
            blocks.append(
                f'<{list_tag} style="margin:0 0 16px 0;padding-left:22px;font-size:15px;">'
                f"{items_html}</{list_tag}>"
            )
            list_buf.clear()
            list_tag = None

    for raw_line in lines:
        line = raw_line.strip()
        if not line:
            flush_paragraph()
            flush_list()
            continue

        if re.match(r"^-{3,}$|^\*{3,}$", line):
            flush_paragraph()
            flush_list()
            blocks.append(
                '<hr style="border:none;border-top:1px solid #E2E8F0;margin:24px 0;" />'
            )
            continue

        if line.startswith("### "):
            flush_paragraph()
            flush_list()
            blocks.append(
                '<h3 style="margin:22px 0 10px 0;font-size:16px;font-weight:700;'
                f'color:#1E293B;">{_render_inline_wechat(line[4:].strip())}</h3>'
            )
            continue

        if line.startswith("## "):
            flush_paragraph()
            flush_list()
            blocks.append(
                '<h2 style="margin:28px 0 14px 0;padding-left:10px;'
                "border-left:4px solid #4F46E5;font-size:18px;font-weight:700;"
                f'color:#0F172A;line-height:1.4;">{_render_inline_wechat(line[3:].strip())}</h2>'
            )
            continue

        if line.startswith("# "):
            flush_paragraph()
            flush_list()
            blocks.append(
                '<h1 style="margin:0 0 20px 0;font-size:22px;font-weight:700;'
                f'color:#0F172A;line-height:1.35;">{_render_inline_wechat(line[2:].strip())}</h1>'
            )
            continue

        if line.startswith("> "):
            flush_paragraph()
            flush_list()
            blocks.append(
                '<blockquote style="margin:16px 0;padding:12px 16px;background:#F8FAFC;'
                "border-left:3px solid #6366F1;color:#475569;font-size:14px;"
                f'line-height:1.75;border-radius:0 6px 6px 0;">{_render_inline_wechat(line[2:].strip())}</blockquote>'
            )
            continue

        img_match = re.match(r"^!\[([^\]]*)\]\((\S+)\)$", line)
        if img_match:
            flush_paragraph()
            flush_list()
            img_alt = img_match.group(1).strip()
            img_url = img_match.group(2).strip()
            if is_safe_image_url(img_url):
                escaped_url = html_lib.escape(img_url, quote=True)
                escaped_alt = html_lib.escape(img_alt or "文章配图", quote=True)
                caption_html = (
                    f'<figcaption style="margin-top:8px;font-size:12px;color:#72706b;">'
                    f"{html_lib.escape(img_alt)}</figcaption>"
                    if img_alt
                    else ""
                )
                blocks.append(
                    '<figure style="margin:20px 0;text-align:center;">'
                    f'<img src="{escaped_url}" alt="{escaped_alt}" '
                    'style="max-width:100%;height:auto;border-radius:8px;display:block;margin:0 auto;" />'
                    f"{caption_html}</figure>"
                )
            continue

        ul_match = re.match(r"^[-*+]\s+(.*)$", line)
        if ul_match:
            flush_paragraph()
            if list_tag and list_tag != "ul":
                flush_list()
            list_tag = "ul"
            list_buf.append(ul_match.group(1).strip())
            continue

        ol_match = re.match(r"^\d+\.\s+(.*)$", line)
        if ol_match:
            flush_paragraph()
            if list_tag and list_tag != "ol":
                flush_list()
            list_tag = "ol"
            list_buf.append(ol_match.group(1).strip())
            continue

        flush_list()
        paragraph_buf.append(line)

    flush_paragraph()
    flush_list()

    if citations and "参考素材溯源" not in markdown_text:
        cite_rows = "".join(
            '<p style="margin:4px 0;font-size:13px;color:#64748B;line-height:1.6;">'
            f"[{c.get('ref_index', idx)}] {html_lib.escape(str(c.get('source_name', '来源')))}："
            f"《{html_lib.escape(str(c.get('title', '')))}》"
            f"{(' ' + html_lib.escape(str(c.get('url', '')))) if c.get('url') else ''}"
            "</p>"
            for idx, c in enumerate(citations, start=1)
        )
        blocks.append(
            '<section style="margin-top:28px;padding-top:14px;border-top:1px solid #E2E8F0;">'
            '<p style="margin:0 0 8px 0;font-size:13px;font-weight:700;color:#475569;">参考来源</p>'
            f"{cite_rows}</section>"
        )

    inner = "\n".join(blocks)
    return (
        '<section style="font-family:-apple-system,BlinkMacSystemFont,\'PingFang SC\','
        "'Hiragino Sans GB','Microsoft YaHei',sans-serif;max-width:680px;"
        f'margin:0 auto;padding:8px 4px;color:#1E293B;">\n{inner}\n</section>'
    )


def _markdown_to_plain_text(markdown_text: str) -> str:
    text = re.sub(
        r"!\[([^\]]*)\]\([^)\s]+\)",
        lambda m: f"[配图：{m.group(1).strip() or '插图'}]",
        markdown_text or "",
    )
    text = re.sub(r"^#{1,6}\s*", "", text, flags=re.MULTILINE)
    text = re.sub(r"^>\s*", "", text, flags=re.MULTILINE)
    text = re.sub(r"\*\*([^*]+)\*\*", r"\1", text)
    text = re.sub(r"\*([^*]+)\*", r"\1", text)
    text = re.sub(r"`([^`]+)`", r"\1", text)
    text = re.sub(r"\[([^\]]+)\]\((https?://[^\s)]+)\)", r"\1 (\2)", text)
    return text.strip()


def export_article_wechat(db: Session, article_id: int) -> dict[str, Any]:
    article = db.get(Article, article_id)
    if article is None:
        raise HTTPException(status_code=404, detail=f"稿件 #{article_id} 不存在")

    citations = list(article.citations or [])
    html_output = _markdown_to_wechat_html(article.content_markdown, citations)
    plain_text = _markdown_to_plain_text(article.content_markdown)
    return {
        "html": html_output,
        "plain_text": plain_text,
        "title": article.title,
    }


def _image_kv_key(article_id: int) -> str:
    return f"studio_images:{article_id}"


def list_article_images(db: Session, article_id: int) -> list[dict[str, Any]]:
    """Return previously generated AI images associated with an article."""
    if db.get(Article, article_id) is None:
        raise HTTPException(status_code=404, detail=f"稿件 #{article_id} 不存在")
    row = db.get(RuntimeKV, _image_kv_key(article_id))
    if row is None or not isinstance(row.value, dict):
        return []
    raw_items = row.value.get("items")
    if not isinstance(raw_items, list):
        return []
    return [dict(item) for item in raw_items if isinstance(item, dict)][:MAX_IMAGES_PER_ARTICLE]


def _save_article_image_record(db: Session, article_id: int, record: dict[str, Any]) -> None:
    kv_key = _image_kv_key(article_id)
    now = utcnow()
    row = db.get(RuntimeKV, kv_key)
    existing: list[dict[str, Any]] = []
    if row is not None and isinstance(row.value, dict) and isinstance(row.value.get("items"), list):
        existing = [dict(item) for item in row.value["items"] if isinstance(item, dict)]

    updated_items = [record, *existing][:MAX_IMAGES_PER_ARTICLE]
    if row is None:
        try:
            db.add(RuntimeKV(key=kv_key, value={"items": updated_items}, updated_at=now))
            db.commit()
        except IntegrityError:
            db.rollback()
            row = db.get(RuntimeKV, kv_key)
            if row is not None:
                prev_items = (
                    list(row.value.get("items", []))
                    if isinstance(row.value, dict)
                    else []
                )
                row.value = {"items": [record, *prev_items][:MAX_IMAGES_PER_ARTICLE]}
                row.updated_at = now
                db.commit()
    else:
        row.value = {"items": updated_items}
        row.updated_at = now
        db.commit()


async def generate_studio_image(
    db: Session,
    payload: StudioImageGenerateRequest,
) -> dict[str, Any]:
    """Generate a placeholder or real AI illustration and optionally save to article gallery."""
    if payload.aspect_ratio not in SUPPORTED_IMAGE_RATIOS:
        raise HTTPException(
            status_code=400,
            detail=f"不支持的图片比例: {payload.aspect_ratio}",
        )
    if payload.style not in SUPPORTED_IMAGE_STYLES:
        raise HTTPException(
            status_code=400,
            detail=f"不支持的配图风格: {payload.style}",
        )
    if payload.usage not in SUPPORTED_IMAGE_USAGES:
        raise HTTPException(
            status_code=400,
            detail=f"不支持的配图用途: {payload.usage}",
        )

    if payload.article_id is not None and db.get(Article, payload.article_id) is None:
        raise HTTPException(status_code=404, detail=f"稿件 #{payload.article_id} 不存在")

    client = get_image_generator_client()
    result = await client.generate_image(
        prompt=payload.prompt,
        style=payload.style,
        aspect_ratio=payload.aspect_ratio,
        usage=payload.usage,
        alt_text=payload.alt_text,
    )
    result["article_id"] = payload.article_id

    if payload.article_id is not None:
        _save_article_image_record(db, payload.article_id, result)

    return result
