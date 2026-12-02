import type {
  ArgumentSlot,
  Template,
  TemplateCategory,
  TemplateExtractResult,
  TemplatePayload,
  TemplateStatus,
} from '@/shared/types';

export const CATEGORY_OPTIONS: Array<{
  value: TemplateCategory;
  shortLabel: string;
  numberedLabel: string;
  description: string;
}> = [
  {
    value: 'quick_comment',
    shortLabel: '快讯速评',
    numberedLabel: '① 快讯速评',
    description: '热点爆发 24h 内快速定调，事实锚定 + 犀利判断',
  },
  {
    value: 'deep_dive',
    shortLabel: '深度拆解',
    numberedLabel: '② 深度拆解',
    description: '剖析机制、产品与行业拐点，高收藏长文骨架',
  },
  {
    value: 'tool_review',
    shortLabel: '工具实测',
    numberedLabel: '③ 工具实测',
    description: '真实任务跑测 + 优缺点边界 + 适用人群结论',
  },
  {
    value: 'opinion_clash',
    shortLabel: '观点对垒',
    numberedLabel: '④ 观点对垒',
    description: '拆穿主流误区、亮明鲜明立场，强评论互动结构',
  },
];

export const STATUS_FILTER_OPTIONS: Array<{
  value: TemplateStatus | 'all';
  label: string;
}> = [
  { value: 'all', label: '全部状态' },
  { value: 'active', label: '启用' },
  { value: 'draft_pending', label: '草稿待验证' },
  { value: 'disabled', label: '停用' },
];

export function getNumberedCategoryLabel(category: TemplateCategory): string {
  const found = CATEGORY_OPTIONS.find((item) => item.value === category);
  return found ? found.numberedLabel : category;
}

export function createEmptyArgumentSlot(index: number): ArgumentSlot {
  return {
    slot_name: `论点位 ${index + 1}`,
    progression_logic: '',
    writing_guidance: '',
  };
}

export function createEmptyTemplatePayload(
  category: TemplateCategory = 'quick_comment',
): TemplatePayload {
  return {
    name: '',
    category,
    target_ip: 'AI 提效实战派',
    status: 'draft_pending',
    title_formulas: [
      '【事实+判断】{事件主体}刚发布的{新变化}，为什么最值得关注的是第 2 点？',
      '实测拆解：{产品/趋势}到底值不值得跟进？3 个关键结论一次说清',
    ],
    opening_hook: {
      hook_type: '反常识结论先行',
      writing_instruction: '前 3 句话交代事实背景并直接抛出核心判断，不铺垫宏大叙事。',
      suggested_words: 120,
    },
    argument_slots: [
      {
        slot_name: '论点位 1：发生了什么（一手事实去噪）',
        progression_logic: '对齐关键时间点、数据和官方原话，排除夸大传言',
        writing_guidance: '优先引用关联素材中的原文数据并标注 [1]。',
      },
      {
        slot_name: '论点位 2：为什么重要（机制变化）',
        progression_logic: '从单点新闻推导出工作流或成本结构的变化',
        writing_guidance: '用对比方式讲清前后差异，配 1 个具体场景例子。',
      },
      {
        slot_name: '论点位 3：给读者的实操建议（迁移落地）',
        progression_logic: '把行业观察落到个人或小团队的下一步动作',
        writing_guidance: '给出 2–3 条清晰可执行清单，避免空话。',
      },
    ],
    case_citation_rules:
      '所有数据与案例必须来自原始素材库并标注 [1]/[2] 溯源编号；素材未提及的信息严禁凭空编造。',
    ending_action: '用一句总结判断收尾，并提出一个具体问题引导读者在评论区交流自身体验。',
    tone_style: '克制、务实、同行视角复盘，多用短句与清晰小标题',
    forbidden_words: ['颠覆', '炸裂', '史诗级', '震惊', '弯道超车'],
    case_preferences: '优先引用官方文档、实测耗时对比与一线真实业务场景',
    extraction_rationale: '',
    source_article_id: null,
  };
}

export function templateToPayload(tpl: Template): TemplatePayload {
  return {
    name: tpl.name,
    category: tpl.category,
    target_ip: tpl.target_ip,
    status: tpl.status,
    title_formulas: [...tpl.title_formulas],
    opening_hook: { ...tpl.opening_hook },
    argument_slots: tpl.argument_slots.map((slot) => ({ ...slot })),
    case_citation_rules: tpl.case_citation_rules,
    ending_action: tpl.ending_action,
    tone_style: tpl.tone_style,
    forbidden_words: [...tpl.forbidden_words],
    case_preferences: tpl.case_preferences,
    extraction_rationale: tpl.extraction_rationale,
    source_article_id: tpl.source_article_id,
  };
}

export function extractResultToPayload(
  result: TemplateExtractResult,
  sourceArticleId: number | null,
): TemplatePayload {
  return {
    name: result.suggested_name,
    category: result.category,
    target_ip: 'AI 提效实战派',
    status: 'draft_pending',
    title_formulas:
      result.title_formulas.length > 0 ? [...result.title_formulas] : ['{核心话题}深度拆解'],
    opening_hook: { ...result.opening_hook },
    argument_slots:
      result.argument_slots.length > 0
        ? result.argument_slots.map((slot) => ({ ...slot }))
        : [createEmptyArgumentSlot(0), createEmptyArgumentSlot(1)],
    case_citation_rules: result.case_citation_rules,
    ending_action: result.ending_action,
    tone_style: result.tone_style,
    forbidden_words: [...result.forbidden_words],
    case_preferences: result.case_preferences,
    extraction_rationale: result.extraction_rationale,
    source_article_id: sourceArticleId,
  };
}

export function validateTemplatePayload(payload: TemplatePayload): string | null {
  if (!payload.name.trim()) return '请填写模板名称';
  if (!payload.target_ip.trim()) return '请填写适用 IP';
  const nonEmptyTitles = payload.title_formulas.filter((t) => t.trim().length > 0);
  if (nonEmptyTitles.length < 1) return '请至少填写 1 条标题公式（建议 2–3 条）';
  if (!payload.opening_hook.hook_type.trim() || !payload.opening_hook.writing_instruction.trim()) {
    return '请完善开头钩子的类型与写法指令';
  }
  const validSlots = payload.argument_slots.filter((s) => s.slot_name.trim().length > 0);
  if (validSlots.length < 2) return '请至少配置 2 个论点位（建议 2–4 个）';
  if (!payload.tone_style.trim()) return '请填写本 IP 的语气风格约束';
  return null;
}

export function sanitizeTemplatePayload(payload: TemplatePayload): TemplatePayload {
  return {
    ...payload,
    name: payload.name.trim(),
    target_ip: payload.target_ip.trim(),
    title_formulas: payload.title_formulas.map((t) => t.trim()).filter((t) => t.length > 0),
    opening_hook: {
      hook_type: payload.opening_hook.hook_type.trim(),
      writing_instruction: payload.opening_hook.writing_instruction.trim(),
      suggested_words: Math.min(
        800,
        Math.max(20, Number(payload.opening_hook.suggested_words) || 120),
      ),
    },
    argument_slots: payload.argument_slots
      .map((slot) => ({
        slot_name: slot.slot_name.trim(),
        progression_logic: slot.progression_logic.trim(),
        writing_guidance: slot.writing_guidance.trim(),
      }))
      .filter((slot) => slot.slot_name.length > 0),
    case_citation_rules: payload.case_citation_rules.trim(),
    ending_action: payload.ending_action.trim(),
    tone_style: payload.tone_style.trim(),
    forbidden_words: Array.from(
      new Set(payload.forbidden_words.map((w) => w.trim()).filter((w) => w.length > 0)),
    ),
    case_preferences: payload.case_preferences.trim(),
    extraction_rationale: payload.extraction_rationale.trim(),
  };
}
