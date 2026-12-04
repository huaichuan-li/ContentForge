"""Unified LLM abstraction supporting deterministic Mock mode and OpenAI-compatible APIs."""

from __future__ import annotations

import json
import logging
import re
from abc import ABC, abstractmethod
from typing import Any

import httpx
from fastapi import HTTPException

from app.core.config import settings
from app.core.responses import TemplateCategory

logger = logging.getLogger(__name__)

_CATEGORY_LABELS: dict[str, str] = {
    TemplateCategory.QUICK_COMMENT.value: "快讯速评",
    TemplateCategory.DEEP_DIVE.value: "深度拆解",
    TemplateCategory.TOOL_REVIEW.value: "工具实测",
    TemplateCategory.OPINION_CLASH.value: "观点对垒",
}


class LLMClient(ABC):
    """Abstract interface for all AI capabilities across ContentForge modules."""

    @abstractmethod
    async def cluster_materials(
        self, materials: list[dict[str, Any]], ip_keywords: list[str]
    ) -> list[dict[str, Any]]:
        """Cluster raw materials into 3-5 writable daily topic briefings."""

    @abstractmethod
    async def extract_template(
        self, category: str, sample_articles: list[str], highlight_note: str = ""
    ) -> dict[str, Any]:
        """Reverse-engineer a de-contextualized structural skeleton from 1-3 benchmark posts."""

    @abstractmethod
    async def generate_draft(
        self,
        topic: dict[str, Any],
        materials: list[dict[str, Any]],
        template: dict[str, Any],
        personal_viewpoint: str = "",
        instruction: str = "",
    ) -> dict[str, Any]:
        """Generate 3 title options, outline, traceable Markdown draft, and citations."""

    @abstractmethod
    async def trial_preview(
        self,
        template: dict[str, Any],
        topic: dict[str, Any],
        materials: list[dict[str, Any]],
    ) -> dict[str, Any]:
        """Generate a lightweight trial preview to verify a draft template before activation."""


def _clean_text(text: str, max_len: int = 160) -> str:
    compact = re.sub(r"\s+", " ", (text or "")).strip()
    if len(compact) <= max_len:
        return compact
    return compact[: max_len - 1].rstrip() + "…"


def _extract_snippet(material: dict[str, Any], max_len: int = 120) -> str:
    raw = material.get("summary") or material.get("content") or material.get("title") or ""
    return _clean_text(str(raw), max_len=max_len)


def _scrub_forbidden(text: str, forbidden_words: list[str]) -> str:
    result = text
    for word in forbidden_words:
        token = str(word).strip()
        if token and token in result:
            result = result.replace(token, "")
    return re.sub(r"\s{2,}", " ", result).strip()


def _infer_category(text: str) -> str:
    lowered = text.lower()
    if any(k in lowered for k in ("实测", "工具", "插件", "开源", "github", "mcp", "cli", "评测")):
        return TemplateCategory.TOOL_REVIEW.value
    if any(k in lowered for k in ("争议", "同质化", "替代", "反方", "泡沫", "焦虑", "对垒", "争论")):
        return TemplateCategory.OPINION_CLASH.value
    if any(k in lowered for k in ("架构", "工作流", "拆解", "agent", "系统", "方法论", "深度")):
        return TemplateCategory.DEEP_DIVE.value
    return TemplateCategory.QUICK_COMMENT.value


def _fill_title_formula(formula: str, topic_title: str, angle: str, idx: int) -> str:
    subject = _clean_text(topic_title, max_len=24).rstrip("。！？")
    short_angle = _clean_text(angle, max_len=18).rstrip("。！？") if angle else "普通人也能直接复用的实战解法"

    filled = formula
    replacements = {
        "【事件/热点】": subject,
        "【事件】": subject,
        "【热点】": subject,
        "【对象】": subject,
        "【工具名】": subject,
        "【产品/方法】": subject,
        "【主题】": subject,
        "【争议话题】": subject,
        "【核心变化】": short_angle,
        "【反差结论】": short_angle,
        "【实战结论】": short_angle,
        "【场景痛点】": "高频信息整理与写稿提效",
        "【痛点场景】": "每天重复耗时的内容生产流程",
        "【核心观点】": short_angle,
        "【主流观点】": "只看工具参数",
        "【反方洞察】": short_angle,
        "【数字】": "3",
        "【时间】": "30 分钟",
    }
    for placeholder, value in replacements.items():
        if placeholder in filled:
            filled = filled.replace(placeholder, value)

    # Replace any remaining 【...】 tokens cleanly
    remaining = re.findall(r"【[^】]+】", filled)
    for token in remaining:
        filled = filled.replace(token, short_angle if idx % 2 == 1 else subject, 1)

    if filled == formula:
        templates = [
            f"{subject}：拆透背后的关键变化与实操路径",
            f"别只看热闹！{subject}真正值得关注的 3 个信号",
            f"实测与复盘：{subject}，{short_angle}",
        ]
        filled = templates[idx % len(templates)]

    return filled.strip()


class MockLLMClient(LLMClient):
    """Deterministic, realistic Chinese mock LLM adhering strictly to ContentForge constraints."""

    async def cluster_materials(
        self, materials: list[dict[str, Any]], ip_keywords: list[str]
    ) -> list[dict[str, Any]]:
        if not materials:
            return []

        buckets: dict[str, list[dict[str, Any]]] = {
            TemplateCategory.DEEP_DIVE.value: [],
            TemplateCategory.TOOL_REVIEW.value: [],
            TemplateCategory.QUICK_COMMENT.value: [],
            TemplateCategory.OPINION_CLASH.value: [],
        }

        for mat in materials:
            blob = " ".join(
                [
                    str(mat.get("title", "")),
                    str(mat.get("summary", "")),
                    " ".join(str(t) for t in (mat.get("tags") or [])),
                ]
            )
            cat = _infer_category(blob)
            buckets[cat].append(mat)

        # Keep only non-empty clusters first
        grouped: list[tuple[str, list[dict[str, Any]]]] = [
            (cat, items) for cat, items in buckets.items() if items
        ]

        # If we have enough materials (>= 3) but fewer than 3 clusters, split largest bucket
        while len(grouped) < min(3, len(materials)):
            grouped.sort(key=lambda pair: len(pair[1]), reverse=True)
            top_cat, top_items = grouped[0]
            if len(top_items) < 2:
                break
            mid = len(top_items) // 2
            grouped[0] = (top_cat, top_items[:mid])
            grouped.append((top_cat, top_items[mid:]))

        # Cap at 5 daily briefings per PDF rule (3-5 briefings)
        grouped = grouped[:5]

        results: list[dict[str, Any]] = []
        kw_sample = "、".join(ip_keywords[:3]) if ip_keywords else "AI 提效"

        for idx, (cat, items) in enumerate(grouped):
            lead = items[0]
            lead_title = _clean_text(str(lead.get("title", f"今日热点选题 {idx + 1}")), max_len=36)
            lead_summary = _extract_snippet(lead, max_len=90)
            source_names = list(
                dict.fromkeys(str(m.get("source_name") or "订阅源") for m in items)
            )
            mat_ids = list(
                dict.fromkeys(int(m["id"]) for m in items if m.get("id") is not None)
            )

            matched_kws = [
                kw
                for kw in ip_keywords
                if any(
                    kw.lower()
                    in (
                        f"{m.get('title', '')} {m.get('summary', '')} {' '.join(m.get('tags') or [])}"
                    ).lower()
                    for m in items
                )
            ]
            focus_kw = " / ".join(matched_kws[:3]) if matched_kws else kw_sample

            if len(items) > 1:
                topic_title = f"{lead_title}（聚合 {len(items)} 篇一线信源）"
                one_line = (
                    f"综合「{'、'.join(source_names[:3])}」等 {len(items)} 条最新素材：{lead_summary}"
                )
            else:
                topic_title = lead_title
                one_line = f"来自「{source_names[0]}」的一手动态：{lead_summary}"

            why_map = {
                TemplateCategory.DEEP_DIVE.value: (
                    f"强命中「{focus_kw}」方向，适合用结构化拆解讲清底层工作流，"
                    "帮读者把行业动态直接转成可复用方法。"
                ),
                TemplateCategory.TOOL_REVIEW.value: (
                    f"聚焦「{focus_kw}」可落地工具，自带实操与避坑价值，"
                    "收藏与转发意愿高，适合出 30 分钟实测图文。"
                ),
                TemplateCategory.QUICK_COMMENT.value: (
                    f"热点窗口期短且直接触达「{focus_kw}」受众，用三段快讯速评"
                    "抢占当日第一波讨论视角。"
                ),
                TemplateCategory.OPINION_CLASH.value: (
                    f"围绕「{focus_kw}」存在明显正反分歧，适合用观点对垒骨架"
                    "激发评论区互动并强化 IP 独立判断力。"
                ),
            }

            results.append(
                {
                    "title": topic_title,
                    "one_line_summary": one_line,
                    "why_worth_writing": why_map[cat],
                    "material_ids": mat_ids,
                    "recommended_category": cat,
                    "timeliness_score": max(72, 94 - idx * 5),
                }
            )

        return results

    async def extract_template(
        self, category: str, sample_articles: list[str], highlight_note: str = ""
    ) -> dict[str, Any]:
        norm_cat = (
            category
            if category in _CATEGORY_LABELS
            else TemplateCategory.DEEP_DIVE.value
        )
        valid_samples = [s.strip() for s in sample_articles if s and s.strip()]
        sample_count = max(1, len(valid_samples))
        avg_chars = (
            sum(len(s) for s in valid_samples) // sample_count if valid_samples else 1200
        )
        has_numbered = any(re.search(r"(^|\n)\s*[1-3一二三][\.、\)]", s) for s in valid_samples)
        has_question = any("？" in s or "?" in s for s in valid_samples)

        presets: dict[str, dict[str, Any]] = {
            TemplateCategory.QUICK_COMMENT.value: {
                "suggested_name": "去内容化提炼 · 热点三段速评骨架",
                "title_formulas": [
                    "刚刚！【事件/热点】落地，背后藏着这【数字】个关键信号",
                    "别只看热闹：【事件/热点】背后，【核心变化】才最值得警惕",
                    "3 分钟看懂【事件/热点】：对普通从业者意味着什么？",
                ],
                "opening_hook": {
                    "hook_type": "事实速报 + 反差定性",
                    "writing_instruction": (
                        "第 1 句用客观素材交代发生了什么，第 2 句立刻抛出一句反常识判断，"
                        "避免冗长铺垫，直接把读者带入利害关系。"
                    ),
                    "suggested_words": 120,
                },
                "argument_slots": [
                    {
                        "slot_name": "论点位 1：核心事实与关键变量",
                        "progression_logic": "先对齐基准事实，再挑出最容易被忽略的 1 个变量",
                        "writing_guidance": "只引用已核验素材中的时间、数据与核心动作，用短段落列出。",
                    },
                    {
                        "slot_name": "论点位 2：为什么这件事现在才发生",
                        "progression_logic": "由表象切入底层驱动力（成本 / 效率 / 生态拐点）",
                        "writing_guidance": "结合 2 条以上素材交叉印证，给出清晰因果链条。",
                    },
                    {
                        "slot_name": "论点位 3：给读者的 2 条当下动作建议",
                        "progression_logic": "从宏观热点落回到读者明天就能执行的动作",
                        "writing_guidance": "给出「该做 / 先别盲跟」的二元实操建议，增强收藏价值。",
                    },
                ],
                "case_citation_rules": (
                    "每个核心事实句必须附带素材来源编号 [1]/[2]；严禁脱离原始素材补充未经证实的数据。"
                ),
                "ending_action": (
                    "用 1 句凝练判断收束全文，并在文末抛出开放式二选一问题引导读者在评论区表态。"
                ),
            },
            TemplateCategory.DEEP_DIVE.value: {
                "suggested_name": "去内容化提炼 · 结构化深度拆解骨架",
                "title_formulas": [
                    "拆透【产品/方法】：为什么别人提效 3 倍，你却越用越累？",
                    "深度复盘【主题】：把复杂流程缩成【数字】步的底层设计",
                    "别再零散试错了！【主题】可复用的完整工作流一次讲透",
                ],
                "opening_hook": {
                    "hook_type": "场景痛点共鸣 + 结果承诺",
                    "writing_instruction": (
                        "先描绘读者高频遇到的卡点场景，再用对比给出本文拆解后的可复用收益，"
                        "明确告诉读者读完能带走什么。"
                    ),
                    "suggested_words": 160,
                },
                "argument_slots": [
                    {
                        "slot_name": "论点位 1：破除常见误区（为什么旧做法失效）",
                        "progression_logic": "先破后立，指出表层做法与本质需求的错位",
                        "writing_guidance": "用素材中的具体失败/瓶颈现象佐证，避免空泛说教。",
                    },
                    {
                        "slot_name": "论点位 2：拆解核心机制与关键步骤",
                        "progression_logic": "按「输入 → 处理 → 输出」顺序把隐性经验显性化",
                        "writing_guidance": "每个步骤配 1 条可核验的素材案例，保持清晰小标题与短句节奏。",
                    },
                    {
                        "slot_name": "论点位 3：边界条件与防踩坑清单",
                        "progression_logic": "补充适用边界，建立专业可信度",
                        "writing_guidance": "明确列出 2–3 个不适用场景或常见误用，体现克制与实战感。",
                    },
                ],
                "case_citation_rules": (
                    "核心方法论每段至少锚定 1 条真实素材 [n]；案例只抽取机制与结果，不照搬原文修辞。"
                ),
                "ending_action": (
                    "总结 3 条可直接抄作业的行动清单，并引导读者点赞收藏、在评论区留词领取延伸思路。"
                ),
            },
            TemplateCategory.TOOL_REVIEW.value: {
                "suggested_name": "去内容化提炼 · 工具实战评测骨架",
                "title_formulas": [
                    "实测【工具名】【时间】：它真能解决【场景痛点】吗？",
                    "把【工具名】放进真实工作流跑了一遍，这【数字】个优缺点必须说透",
                    "别急着冲！【工具名】上手实测：适合谁、不适合谁一文看清",
                ],
                "opening_hook": {
                    "hook_type": "先给结论 + 测试场景交代",
                    "writing_instruction": (
                        "开头直接亮出「值不值得用」的一句话结论，随后交代本次测试的真实工作流场景与评判维度。"
                    ),
                    "suggested_words": 140,
                },
                "argument_slots": [
                    {
                        "slot_name": "论点位 1：核心能力与上手体验",
                        "progression_logic": "从部署门槛、核心功能闭环切入",
                        "writing_guidance": "严格依据素材中提到的功能参数与体验细节展开，标注来源 [1]。",
                    },
                    {
                        "slot_name": "论点位 2：真实亮点 vs 明显短板",
                        "progression_logic": "优点不吹爆、缺点不回避，用对比提升客观度",
                        "writing_guidance": "分条列出「最惊艳的点」与「当下仍卡壳的点」，每点对应素材证据。",
                    },
                    {
                        "slot_name": "论点位 3：人群分层建议（谁该立刻用 / 谁先观望）",
                        "progression_logic": "帮读者快速做决策，减少选择焦虑",
                        "writing_guidance": "按新手、重度效率用户、团队协作三类人群给出明确推荐结论。",
                    },
                ],
                "case_citation_rules": (
                    "所有参数、价格、开源协议或实测表现必须来自原始素材并标号 [1]/[2]，严禁脑补未给出的跑分。"
                ),
                "ending_action": (
                    "给出一句决策口诀，邀请读者在评论区分享自己当前在用的同类替代工具。"
                ),
            },
            TemplateCategory.OPINION_CLASH.value: {
                "suggested_name": "去内容化提炼 · 争议双面观点对垒骨架",
                "title_formulas": [
                    "都在吵【争议话题】，其实正反双方都漏看了最关键的一层",
                    "关于【争议话题】，为什么我不赞同「【主流观点】」？",
                    "【争议话题】引发激辩：【反方洞察】才是真正分水岭",
                ],
                "opening_hook": {
                    "hook_type": "观点冲突引爆 + 立场亮明",
                    "writing_instruction": (
                        "先并排呈现行业里截然相反的两种声音，制造张力，再用 1 句话点明本篇要跳出非黑即白的第三视角。"
                    ),
                    "suggested_words": 150,
                },
                "argument_slots": [
                    {
                        "slot_name": "论点位 1：正方最强论据与合理之处",
                        "progression_logic": "先公平呈现主流/正方观点，避免稻草人谬误",
                        "writing_guidance": "援引素材中支持该观点的真实案例与数据 [1]。",
                    },
                    {
                        "slot_name": "论点位 2：反方隐忧与现实盲区",
                        "progression_logic": "反转切入，指出被忽略的代价与结构性限制",
                        "writing_guidance": "结合另一侧素材证据 [2]，点破表层繁荣下的真实约束。",
                    },
                    {
                        "slot_name": "论点位 3：跳出对立的实战判断框架",
                        "progression_logic": "给出更高维度的区分标准，沉淀 IP 独立判断",
                        "writing_guidance": "提出 2 个可验证的判断维度，帮读者看清长期演进方向。",
                    },
                ],
                "case_citation_rules": (
                    "正反两方论据均需对应具体素材编号 [n]，严禁把作者主观推测包装成既定行业事实。"
                ),
                "ending_action": (
                    "用一句反问定格核心张力，引导读者在评论区站队并说明自己的实际经历。"
                ),
            },
        }

        skeleton = presets[norm_cat]
        structure_signals: list[str] = []
        if has_numbered:
            structure_signals.append("编号递进式分段")
        if has_question:
            structure_signals.append("设问钩子牵引阅读")
        if not structure_signals:
            structure_signals.append("短段落节奏 + 观点先行")

        highlight_clause = (
            f"；已重点吸收你标注的亮点要求「{_clean_text(highlight_note, 60)}」"
            if highlight_note.strip()
            else ""
        )
        rationale = (
            f"基于传入的 {sample_count} 篇「{_CATEGORY_LABELS[norm_cat]}」标杆样文（篇均约 {avg_chars} 字）完成多篇求同与去内容化拆解："
            f"已自动剥离原文章的具体产品名、人名与单次事件，提取出「{'、'.join(structure_signals)}」公共骨架"
            f"{highlight_clause}。请在下步完成「骨皮分离」人工校准（替换本 IP 语气与禁用词）后再试写验证。"
        )

        return {
            "suggested_name": skeleton["suggested_name"],
            "category": norm_cat,
            "title_formulas": list(skeleton["title_formulas"]),
            "opening_hook": dict(skeleton["opening_hook"]),
            "argument_slots": [dict(slot) for slot in skeleton["argument_slots"]],
            "case_citation_rules": skeleton["case_citation_rules"],
            "ending_action": skeleton["ending_action"],
            "tone_style": "克制、务实、说人话，先给结论再拆过程，像一线实战者在复盘而非宏大叙事",
            "forbidden_words": ["颠覆", "震撼", "炸裂", "史诗级", "吊打", "全网疯传", "家人们"],
            "case_preferences": "优先引用一手开源项目、官方文档、真实工作流耗时对比与可核验数据",
            "extraction_rationale": rationale,
        }

    async def generate_draft(
        self,
        topic: dict[str, Any],
        materials: list[dict[str, Any]],
        template: dict[str, Any],
        personal_viewpoint: str = "",
        instruction: str = "",
    ) -> dict[str, Any]:
        topic_title = str(topic.get("title") or "今日 AI 实战选题").strip()
        topic_summary = str(topic.get("one_line_summary") or "").strip()
        why_worth = str(topic.get("why_worth_writing") or "").strip()
        forbidden = [str(w) for w in (template.get("forbidden_words") or [])]

        # Build traceable citations strictly from passed materials
        citations: list[dict[str, Any]] = []
        for idx, mat in enumerate(materials, start=1):
            citations.append(
                {
                    "ref_index": idx,
                    "material_id": mat.get("id"),
                    "title": str(mat.get("title") or f"参考素材 {idx}"),
                    "url": str(mat.get("url") or ""),
                    "source_name": str(mat.get("source_name") or "原始素材"),
                    "snippet": _extract_snippet(mat, max_len=130),
                }
            )

        angle_hint = personal_viewpoint.strip() or why_worth or "从效率与落地视角看清真实变化"
        formulas = [str(f) for f in (template.get("title_formulas") or []) if str(f).strip()]
        while len(formulas) < 3:
            formulas.append(f"【事件/热点】：{len(formulas) + 1} 个值得立刻复盘的实战洞察")

        title_options = [
            _scrub_forbidden(_fill_title_formula(formulas[i], topic_title, angle_hint, i), forbidden)
            for i in range(3)
        ]
        chosen_title = title_options[0]

        opening_hook = template.get("opening_hook") or {}
        hook_type = str(opening_hook.get("hook_type") or "痛点切入 + 结论先行")
        argument_slots = list(template.get("argument_slots") or [])
        if not argument_slots:
            argument_slots = [
                {
                    "slot_name": "核心事实拆解",
                    "progression_logic": "对齐事实基线",
                    "writing_guidance": "梳理关键变化与出处",
                },
                {
                    "slot_name": "底层影响与落地建议",
                    "progression_logic": "落回实操行动",
                    "writing_guidance": "提炼 2-3 条可执行动作",
                },
            ]
        ending_action = str(
            template.get("ending_action") or "总结可复用动作清单，并在文末引导评论区讨论。"
        )
        tone_style = str(template.get("tone_style") or "克制、务实、结构清晰")

        # Build structured outline
        outline: list[str] = [f"开头（{hook_type}）：交代核心事件并亮明判断"]
        for slot in argument_slots:
            slot_name = str(slot.get("slot_name") or "核心论点")
            logic = str(slot.get("progression_logic") or "").strip()
            outline.append(f"{slot_name}：{logic}" if logic else slot_name)
        outline.append("结尾收束与互动引导")

        # Assemble grounded Markdown body (template provides structure, materials provide facts)
        sections: list[str] = [f"# {chosen_title}", ""]

        if citations:
            lead_cite = citations[0]
            opening_lines = [
                f"> 模板骨架：{template.get('name', '标准模板')} ｜ 语气约束：{tone_style}",
                "",
                (
                    f"最近在「{lead_cite['source_name']}」等一手信息源中，关于**{topic_title}**的讨论迅速升温 "
                    f"[{lead_cite['ref_index']}]。{topic_summary or lead_cite['snippet']}"
                ),
            ]
        else:
            opening_lines = [
                f"> 模板骨架：{template.get('name', '标准模板')} ｜ 语气约束：{tone_style}",
                "",
                f"围绕**{topic_title}**，{topic_summary or '当前尚未关联原始素材，请先在左侧勾选参考素材以补齐可核验事实。'}",
            ]

        if personal_viewpoint.strip():
            opening_lines.append("")
            opening_lines.append(
                f"结合一线实战观察，我的核心判断很直接：**{personal_viewpoint.strip()}**"
            )
        elif why_worth:
            opening_lines.append("")
            opening_lines.append(f"之所以值得今天专门拆透，是因为：{why_worth}")

        if instruction.strip():
            opening_lines.append("")
            opening_lines.append(
                f"（本次微循环调优重点：已按「{instruction.strip()}」强化论述节奏与切入视角。）"
            )

        sections.extend(opening_lines)
        sections.append("")

        for slot_idx, slot in enumerate(argument_slots):
            slot_name = str(slot.get("slot_name") or f"核心拆解 {slot_idx + 1}")
            progression = str(slot.get("progression_logic") or "").strip()
            guidance = str(slot.get("writing_guidance") or "").strip()

            sections.append(f"## {slot_name}")
            sections.append("")

            if citations:
                primary_cite = citations[slot_idx % len(citations)]
                secondary_cite = (
                    citations[(slot_idx + 1) % len(citations)] if len(citations) > 1 else None
                )

                mat_obj = materials[slot_idx % len(materials)]
                raw_content = str(mat_obj.get("content") or mat_obj.get("summary") or "").strip()
                paragraphs = [p.strip() for p in re.split(r"\n+", raw_content) if p.strip()]
                fact_excerpt = (
                    _clean_text(paragraphs[0], max_len=220)
                    if paragraphs
                    else primary_cite["snippet"]
                )

                if progression:
                    sections.append(
                        f"从「{progression}」这一层来看，来自「{primary_cite['source_name']}」的原始信息给出了清晰锚点："
                        f"{fact_excerpt} [{primary_cite['ref_index']}]"
                    )
                else:
                    sections.append(
                        f"根据「{primary_cite['source_name']}」披露的事实：{fact_excerpt} [{primary_cite['ref_index']}]"
                    )

                if secondary_cite and secondary_cite["ref_index"] != primary_cite["ref_index"]:
                    sections.append("")
                    sections.append(
                        f"同时，结合「{secondary_cite['source_name']}」的补充信息——"
                        f"{secondary_cite['snippet']} [{secondary_cite['ref_index']}]——"
                        "可以看到这并非孤立个案，而是正在成形的共性趋势。"
                    )

                if personal_viewpoint.strip() and slot_idx == len(argument_slots) - 1:
                    sections.append("")
                    sections.append(
                        f"回到开头提出的切入点（「{personal_viewpoint.strip()}」），"
                        "落到日常执行中，建议先用最小闭环验证，再决定是否纳入固定工作流。"
                    )
                elif guidance:
                    sections.append("")
                    sections.append(f"- **实操要点**：结合以上已核验素材，{guidance}")
            else:
                sections.append(
                    f"【待补充事实素材】本区块结构目标为「{progression or slot_name}」。"
                    "当前未勾选参考素材，系统已按硬约束暂停编造事实，请先补充素材后重新生成。"
                )

            sections.append("")

        sections.append("## 写在最后")
        sections.append("")
        sections.append(
            f"回头看**{topic_title}**，真正拉开差距的从来不是追了多少条热点，而是能否把一手事实沉淀成可复用的判断与步骤。"
            f"{ending_action}"
        )

        if citations:
            sections.append("")
            sections.append("---")
            sections.append("### 参考素材溯源")
            for c in citations:
                url_part = f" ({c['url']})" if c["url"] else ""
                sections.append(f"- [{c['ref_index']}] {c['source_name']}：《{c['title']}》{url_part}")

        content_markdown = _scrub_forbidden("\n".join(sections), forbidden)

        return {
            "title": chosen_title,
            "title_options": title_options,
            "outline": outline,
            "content_markdown": content_markdown,
            "citations": citations,
        }

    async def trial_preview(
        self,
        template: dict[str, Any],
        topic: dict[str, Any],
        materials: list[dict[str, Any]],
    ) -> dict[str, Any]:
        topic_title = str(topic.get("title") or "历史选题验证")
        why_worth = str(topic.get("why_worth_writing") or "把热点转成可复用工作流")
        forbidden = [str(w) for w in (template.get("forbidden_words") or [])]

        formulas = [str(f) for f in (template.get("title_formulas") or []) if str(f).strip()]
        base_formula = formulas[0] if formulas else "【事件/热点】：一次看透背后的实操解法"
        preview_title = _scrub_forbidden(
            _fill_title_formula(base_formula, topic_title, why_worth, 0), forbidden
        )

        opening_hook = template.get("opening_hook") or {}
        hook_type = str(opening_hook.get("hook_type") or "痛点切入 + 结论先行")
        suggested_words = int(opening_hook.get("suggested_words") or 140)
        argument_slots = list(template.get("argument_slots") or [])

        preview_outline = [f"开头（{hook_type}，约 {suggested_words} 字）"]
        for idx, slot in enumerate(argument_slots, start=1):
            name = str(slot.get("slot_name") or f"论点位 {idx}")
            logic = str(slot.get("progression_logic") or "").strip()
            preview_outline.append(f"{name}（{logic}）" if logic else name)
        preview_outline.append(f"结尾动作：{_clean_text(str(template.get('ending_action') or '引导互动'), 45)}")

        if materials:
            lead = materials[0]
            lead_source = str(lead.get("source_name") or "参考素材")
            lead_snippet = _extract_snippet(lead, max_len=110)
            preview_opening = _scrub_forbidden(
                f"最近「{lead_source}」释放出一条很值得实战者留意的信号：{lead_snippet} [1]。"
                f"很多人看到「{topic_title}」只会顺手点个收藏，但真正跑通工作流的人，已经开始把这套变化拆成可复用步骤。"
                "下面按固定结构，把背后的关键机制、真实边界与可直接照搬的动作一次讲清。",
                forbidden,
            )
        else:
            preview_opening = _scrub_forbidden(
                f"围绕「{topic_title}」，表面上看是一次行业热点，实则考验的是能否建立稳定的实战判断框架。"
                "（提示：关联真实素材后将自动补入带 [1] 编号的事实锚点。）",
                forbidden,
            )

        forbidden_preview = "、".join(forbidden[:4]) if forbidden else "无"
        alignment_note = (
            f"试写对齐检查通过：完整命中 {len(argument_slots)} 个论点位，开头符合「{hook_type}」写法指令，"
            f"未触发禁用词（{forbidden_preview}），且事实锚点可追溯至关联素材。"
            "若确认语气与结构未跑偏，可直接点击「切换为启用」。"
        )

        return {
            "preview_title": preview_title,
            "preview_outline": preview_outline,
            "preview_opening": preview_opening,
            "alignment_note": alignment_note,
        }


def _normalize_chat_endpoint(base_url: str) -> str:
    cleaned = (base_url or "").strip().rstrip("/")
    if not cleaned:
        cleaned = "https://api.openai.com/v1"
    if cleaned.endswith("/chat/completions"):
        return cleaned
    return f"{cleaned}/chat/completions"


def _is_reasoning_model(model: str) -> bool:
    lowered = (model or "").strip().lower()
    if not lowered:
        return False
    return (
        "reasoner" in lowered
        or "r1" in lowered
        or lowered.startswith(("o1", "o3", "o4-mini"))
    )


def _extract_upstream_error_detail(response: httpx.Response) -> str:
    try:
        payload = response.json()
    except Exception:  # noqa: BLE001
        text = (response.text or "").strip()
        return text[:180] if text else f"HTTP {response.status_code}"

    if isinstance(payload, dict):
        err = payload.get("error")
        if isinstance(err, dict):
            msg = str(err.get("message") or "").strip()
            if msg:
                return msg[:180]
        msg = str(payload.get("message") or payload.get("detail") or "").strip()
        if msg:
            return msg[:180]
    return f"HTTP {response.status_code}"


def _translate_llm_error(
    exc: Exception,
    *,
    model: str,
    base_url: str,
    timeout: float,
) -> HTTPException:
    if isinstance(exc, HTTPException):
        return exc

    if isinstance(exc, httpx.TimeoutException):
        return HTTPException(
            status_code=504,
            detail=f"模型（{model}）响应超时（超过 {int(timeout)} 秒），请稍后重试或适当精简参考素材。",
        )

    if isinstance(exc, httpx.HTTPStatusError):
        status = exc.response.status_code
        if status == 401:
            return HTTPException(
                status_code=502,
                detail="模型 API 鉴权失败（HTTP 401），请检查 Vercel/本地环境变量中的 LLM_API_KEY 是否正确且无多余空格。",
            )
        if status == 402:
            return HTTPException(
                status_code=502,
                detail="模型账户余额不足（HTTP 402），请先在 DeepSeek 控制台充值后重试。",
            )
        if status == 404:
            return HTTPException(
                status_code=502,
                detail=f"模型接口或模型名不存在（HTTP 404），请核对 LLM_BASE_URL（{base_url}）与 LLM_MODEL（{model}）。",
            )
        if status == 429:
            return HTTPException(
                status_code=502,
                detail="模型请求触发频率或并发限制（HTTP 429），请稍等片刻后重试。",
            )
        upstream_msg = _extract_upstream_error_detail(exc.response)
        return HTTPException(
            status_code=502,
            detail=f"模型接口返回异常（HTTP {status}）：{upstream_msg}",
        )

    if isinstance(exc, httpx.RequestError):
        return HTTPException(
            status_code=502,
            detail=f"无法连接到模型接口（{base_url}），请检查网络或 LLM_BASE_URL 配置。",
        )

    if isinstance(exc, (json.JSONDecodeError, ValueError, TypeError, KeyError, IndexError)):
        return HTTPException(
            status_code=502,
            detail=f"模型（{model}）返回内容未按预期 JSON 结构输出，请重试一次。",
        )

    return HTTPException(
        status_code=502,
        detail=f"模型调用失败（{model}），请稍后重试。",
    )


def _parse_json_object(raw_content: str) -> dict[str, Any]:
    cleaned = re.sub(r"<think>.*?</think>", "", raw_content or "", flags=re.DOTALL).strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned).strip()

    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass

    fenced = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, flags=re.DOTALL)
    if fenced:
        try:
            parsed = json.loads(fenced.group(1))
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError:
            pass

    decoder = json.JSONDecoder()
    for idx, ch in enumerate(cleaned):
        if ch != "{":
            continue
        try:
            obj, _ = decoder.raw_decode(cleaned, idx)
        except json.JSONDecodeError:
            continue
        if isinstance(obj, dict):
            return obj

    raise ValueError("LLM response does not contain a valid JSON object.")


class OpenAICompatibleLLMClient(LLMClient):
    """OpenAI-compatible chat completions client (DeepSeek/OpenAI) with explicit error handling."""

    def __init__(
        self,
        api_key: str,
        base_url: str,
        model: str,
        timeout: float = 120.0,
        fallback_to_mock: bool = False,
    ) -> None:
        self.api_key = api_key.strip()
        self.base_url = base_url.rstrip("/")
        self.model = model.strip()
        self.timeout = timeout
        self.fallback_to_mock = fallback_to_mock
        self._fallback = MockLLMClient()

    async def _call_json(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        max_tokens: int = 4096,
    ) -> dict[str, Any]:
        if not self.api_key:
            if self.fallback_to_mock:
                raise RuntimeError("LLM_API_KEY is empty; falling back to MockLLMClient.")
            raise HTTPException(
                status_code=503,
                detail="当前已启用真实模型模式，但尚未配置 LLM_API_KEY，请在环境变量中补充后重新部署。",
            )

        endpoint = _normalize_chat_endpoint(self.base_url)
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

        reasoning_model = _is_reasoning_model(self.model)
        effective_system_prompt = (
            f"{system_prompt}\n请仅输出一个合法的 JSON 对象，不要包含额外说明或 Markdown 代码块。"
            if reasoning_model
            else system_prompt
        )
        payload: dict[str, Any] = {
            "model": self.model,
            "max_tokens": max_tokens,
            "messages": [
                {"role": "system", "content": effective_system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        if not reasoning_model:
            payload["temperature"] = 0.4
            payload["response_format"] = {"type": "json_object"}

        async with httpx.AsyncClient(timeout=self.timeout) as client:
            response = await client.post(endpoint, headers=headers, json=payload)
            if (
                response.status_code == 400
                and "response_format" in payload
                and "response_format" in (response.text or "").lower()
            ):
                retry_payload = {k: v for k, v in payload.items() if k != "response_format"}
                response = await client.post(endpoint, headers=headers, json=retry_payload)

            response.raise_for_status()
            body = response.json()
            content = str(body["choices"][0]["message"].get("content") or "")
            return _parse_json_object(content)

    async def cluster_materials(
        self, materials: list[dict[str, Any]], ip_keywords: list[str]
    ) -> list[dict[str, Any]]:
        if not materials:
            return []
        system_prompt = (
            "你是 ContentForge 图文线中台的选题策划助手。请从多维度角度把输入的原始素材聚类为 4-5 条今日可写话题简报"
            "（尽量兼顾抢时效快评、底层深度拆解、工具实测攻略与观点争鸣四类互补角度，素材较少时至少输出 3 条）。"
            "严格返回 JSON 对象：{\"clusters\": [{\"title\": str, \"one_line_summary\": str, "
            "\"why_worth_writing\": str, \"material_ids\": [int], "
            "\"recommended_category\": \"quick_comment\"|\"deep_dive\"|\"tool_review\"|\"opinion_clash\", "
            "\"timeliness_score\": int}]}。只能使用输入的 material id，严禁编造不存在的素材。"
        )
        user_payload = {
            "ip_keywords": ip_keywords,
            "materials": [
                {
                    "id": m.get("id"),
                    "title": m.get("title"),
                    "summary": _extract_snippet(m, 160),
                    "source_name": m.get("source_name"),
                    "tags": m.get("tags", []),
                }
                for m in materials
            ],
        }
        try:
            data = await self._call_json(
                system_prompt, json.dumps(user_payload, ensure_ascii=False)
            )
            clusters = data.get("clusters")
            if isinstance(clusters, list) and clusters:
                valid_ids = {int(m["id"]) for m in materials if m.get("id") is not None}
                cleaned: list[dict[str, Any]] = []
                for item in clusters[:5]:
                    m_ids = [
                        int(mid)
                        for mid in (item.get("material_ids") or [])
                        if int(mid) in valid_ids
                    ]
                    if not m_ids:
                        continue
                    cat = str(item.get("recommended_category") or "quick_comment")
                    if cat not in _CATEGORY_LABELS:
                        cat = "quick_comment"
                    cleaned.append(
                        {
                            "title": str(item.get("title") or "今日热点选题"),
                            "one_line_summary": str(item.get("one_line_summary") or ""),
                            "why_worth_writing": str(item.get("why_worth_writing") or ""),
                            "material_ids": list(dict.fromkeys(m_ids)),
                            "recommended_category": cat,
                            "timeliness_score": int(item.get("timeliness_score") or 80),
                        }
                    )
                if cleaned:
                    return cleaned
            raise ValueError("LLM cluster response missing valid clusters")
        except Exception as exc:
            if self.fallback_to_mock:
                logger.warning("OpenAI cluster_materials failed (%s); falling back to mock.", exc)
                return await self._fallback.cluster_materials(materials, ip_keywords)
            logger.error("LLM cluster_materials failed (model=%s): %s", self.model, exc)
            raise _translate_llm_error(
                exc, model=self.model, base_url=self.base_url, timeout=self.timeout
            ) from exc

    async def extract_template(
        self, category: str, sample_articles: list[str], highlight_note: str = ""
    ) -> dict[str, Any]:
        system_prompt = (
            "你是 ContentForge 模板提炼专家。请对用户粘贴的 1-3 篇同类型爆文执行「多篇求同、去内容化抽骨架」："
            "必须彻底剥离原文具体事件、人名、产品名，输出通用结构骨架与一句拆解依据。"
            "严格返回 JSON 对象，包含字段：suggested_name, category, title_formulas (2-3条), "
            "opening_hook ({hook_type, writing_instruction, suggested_words}), "
            "argument_slots (2-4个 {slot_name, progression_logic, writing_guidance}), "
            "case_citation_rules, ending_action, tone_style, forbidden_words (字符串数组), "
            "case_preferences, extraction_rationale。"
        )
        user_payload = {
            "category": category,
            "highlight_note": highlight_note,
            "sample_articles": [s[:4000] for s in sample_articles[:3]],
        }
        try:
            data = await self._call_json(
                system_prompt, json.dumps(user_payload, ensure_ascii=False)
            )
            required = {"suggested_name", "title_formulas", "opening_hook", "argument_slots"}
            if required.issubset(data.keys()):
                data.setdefault("category", category)
                data.setdefault("case_citation_rules", "正文事实需标注素材来源编号 [1]/[2]，严禁纯编。")
                data.setdefault("ending_action", "文末总结行动清单并引导评论互动。")
                data.setdefault("tone_style", "克制、务实、说人话")
                data.setdefault("forbidden_words", ["颠覆", "震撼", "炸裂"])
                data.setdefault("case_preferences", "优先引用一手文档与实测数据")
                data.setdefault("extraction_rationale", "已完成多篇求同与去内容化骨架抽取。")
                return data
            raise ValueError("LLM extract_template response missing required fields")
        except Exception as exc:
            if self.fallback_to_mock:
                logger.warning("OpenAI extract_template failed (%s); falling back to mock.", exc)
                return await self._fallback.extract_template(category, sample_articles, highlight_note)
            logger.error("LLM extract_template failed (model=%s): %s", self.model, exc)
            raise _translate_llm_error(
                exc, model=self.model, base_url=self.base_url, timeout=self.timeout
            ) from exc

    async def generate_draft(
        self,
        topic: dict[str, Any],
        materials: list[dict[str, Any]],
        template: dict[str, Any],
        personal_viewpoint: str = "",
        instruction: str = "",
    ) -> dict[str, Any]:
        system_prompt = (
            "你是 ContentForge 成稿工作台写作助手。硬约束：模板负责结构，素材负责事实，严禁纯编！"
            "正文必须严格按模板区块撰写，所有事实必须来自给定 materials，并在句末用 [1]、[2] 标注对应素材编号，"
            "绝不能出现模板禁用词。严格返回 JSON 对象："
            "{title, title_options (3条), outline (字符串数组), content_markdown, "
            "citations ([{ref_index, material_id, title, url, source_name, snippet}])}。"
        )
        indexed_materials = [
            {
                "ref_index": idx,
                "material_id": m.get("id"),
                "title": m.get("title"),
                "url": m.get("url", ""),
                "source_name": m.get("source_name", ""),
                "summary": m.get("summary", ""),
                "content": str(m.get("content", ""))[:1800],
            }
            for idx, m in enumerate(materials, start=1)
        ]
        user_payload = {
            "topic": topic,
            "template": template,
            "materials": indexed_materials,
            "personal_viewpoint": personal_viewpoint,
            "instruction": instruction,
        }
        try:
            data = await self._call_json(
                system_prompt,
                json.dumps(user_payload, ensure_ascii=False),
                max_tokens=6000,
            )
            if data.get("content_markdown") and data.get("title_options"):
                data.setdefault("title", data["title_options"][0])
                data.setdefault("outline", [])
                if not data.get("citations"):
                    data["citations"] = [
                        {
                            "ref_index": m["ref_index"],
                            "material_id": m["material_id"],
                            "title": str(m["title"] or ""),
                            "url": str(m["url"] or ""),
                            "source_name": str(m["source_name"] or ""),
                            "snippet": _clean_text(str(m["summary"] or m["content"]), 130),
                        }
                        for m in indexed_materials
                    ]
                return data
            raise ValueError("LLM generate_draft response missing content_markdown or title_options")
        except Exception as exc:
            if self.fallback_to_mock:
                logger.warning("OpenAI generate_draft failed (%s); falling back to mock.", exc)
                return await self._fallback.generate_draft(
                    topic, materials, template, personal_viewpoint, instruction
                )
            logger.error("LLM generate_draft failed (model=%s): %s", self.model, exc)
            raise _translate_llm_error(
                exc, model=self.model, base_url=self.base_url, timeout=self.timeout
            ) from exc

    async def trial_preview(
        self,
        template: dict[str, Any],
        topic: dict[str, Any],
        materials: list[dict[str, Any]],
    ) -> dict[str, Any]:
        system_prompt = (
            "你是 ContentForge 模板试写验证助手。请按给定模板骨架与风格约束，结合历史话题与真实素材生成试写预览，"
            "严禁编造事实。严格返回 JSON 对象："
            "{preview_title, preview_outline (字符串数组), preview_opening, alignment_note}。"
        )
        user_payload = {
            "template": template,
            "topic": topic,
            "materials": [
                {
                    "ref_index": idx,
                    "title": m.get("title"),
                    "source_name": m.get("source_name"),
                    "summary": _extract_snippet(m, 150),
                }
                for idx, m in enumerate(materials[:3], start=1)
            ],
        }
        try:
            data = await self._call_json(
                system_prompt, json.dumps(user_payload, ensure_ascii=False)
            )
            required = {"preview_title", "preview_outline", "preview_opening", "alignment_note"}
            if required.issubset(data.keys()):
                return data
            raise ValueError("LLM trial_preview response missing required fields")
        except Exception as exc:
            if self.fallback_to_mock:
                logger.warning("OpenAI trial_preview failed (%s); falling back to mock.", exc)
                return await self._fallback.trial_preview(template, topic, materials)
            logger.error("LLM trial_preview failed (model=%s): %s", self.model, exc)
            raise _translate_llm_error(
                exc, model=self.model, base_url=self.base_url, timeout=self.timeout
            ) from exc


def get_llm_client() -> LLMClient:
    """Return the configured LLM client (Mock or OpenAI-compatible such as DeepSeek)."""
    mode = settings.LLM_MODE.strip().lower()
    if mode in {"openai", "deepseek"}:
        base_url = settings.LLM_BASE_URL.strip()
        if mode == "deepseek" and base_url.rstrip("/") == "https://api.openai.com/v1":
            base_url = "https://api.deepseek.com/v1"
        return OpenAICompatibleLLMClient(
            api_key=settings.LLM_API_KEY,
            base_url=base_url,
            model=settings.LLM_MODEL,
            timeout=settings.LLM_TIMEOUT_SECONDS,
            fallback_to_mock=settings.LLM_FALLBACK_TO_MOCK,
        )
    return MockLLMClient()
