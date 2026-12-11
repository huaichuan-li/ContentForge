import { apiRequestWithFallback } from '@/shared/api';
import { MOCK_ARTICLES, MOCK_TEMPLATES, MOCK_TOPICS } from '@/shared/mockData';
import type {
  Article,
  Template,
  TemplateCategory,
  TemplateExtractRequest,
  TemplateExtractResult,
  TemplatePayload,
  TemplateStatus,
  TopicBriefing,
  TrialPreviewResult,
} from '@/shared/types';

export interface ApiResult<T> {
  data: T;
  fromMock: boolean;
}

let mockTemplatesStore: Template[] | null = null;

function getMockTemplates(): Template[] {
  if (!mockTemplatesStore) {
    mockTemplatesStore = MOCK_TEMPLATES.map((tpl) => ({
      ...tpl,
      title_formulas: [...tpl.title_formulas],
      opening_hook: { ...tpl.opening_hook },
      argument_slots: tpl.argument_slots.map((slot) => ({ ...slot })),
      forbidden_words: [...tpl.forbidden_words],
    }));
  }
  return mockTemplatesStore;
}

function nextTemplateId(items: ReadonlyArray<Template>): number {
  return items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}

export async function listTemplates(params?: {
  category?: TemplateCategory | 'all';
  status?: TemplateStatus | 'all';
}): Promise<ApiResult<Template[]>> {
  const search = new URLSearchParams();
  if (params?.category && params.category !== 'all') {
    search.set('category', params.category);
  }
  if (params?.status && params.status !== 'all') {
    search.set('status', params.status);
  }
  const queryStr = search.toString();
  const path = queryStr ? `/templates?${queryStr}` : '/templates';

  return apiRequestWithFallback<Template[]>(path, () =>
    getMockTemplates()
      .filter((tpl) => {
        if (params?.category && params.category !== 'all' && tpl.category !== params.category) {
          return false;
        }
        if (params?.status && params.status !== 'all' && tpl.status !== params.status) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.id - b.id),
  );
}

export async function createTemplate(payload: TemplatePayload): Promise<ApiResult<Template>> {
  return apiRequestWithFallback<Template>(
    '/templates',
    () => {
      const store = getMockTemplates();
      const now = new Date().toISOString();
      const created: Template = {
        ...payload,
        id: nextTemplateId(store),
        title_formulas: [...payload.title_formulas],
        opening_hook: { ...payload.opening_hook },
        argument_slots: payload.argument_slots.map((slot) => ({ ...slot })),
        forbidden_words: [...payload.forbidden_words],
        created_at: now,
        updated_at: now,
      };
      store.push(created);
      return created;
    },
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function updateTemplate(
  templateId: number,
  payload: TemplatePayload,
): Promise<ApiResult<Template>> {
  return apiRequestWithFallback<Template>(
    `/templates/${templateId}`,
    () => {
      const store = getMockTemplates();
      const idx = store.findIndex((item) => item.id === templateId);
      const now = new Date().toISOString();
      const existing = idx >= 0 ? store[idx] : undefined;
      const updated: Template = {
        ...payload,
        id: templateId,
        title_formulas: [...payload.title_formulas],
        opening_hook: { ...payload.opening_hook },
        argument_slots: payload.argument_slots.map((slot) => ({ ...slot })),
        forbidden_words: [...payload.forbidden_words],
        created_at: existing?.created_at ?? now,
        updated_at: now,
      };
      if (idx >= 0) {
        store[idx] = updated;
      }
      return updated;
    },
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  );
}

export async function updateTemplateStatus(
  templateId: number,
  status: TemplateStatus,
): Promise<ApiResult<Template>> {
  return apiRequestWithFallback<Template>(
    `/templates/${templateId}/status`,
    () => {
      const store = getMockTemplates();
      const target = store.find((item) => item.id === templateId);
      if (!target) {
        throw new Error(`未找到 ID 为 ${templateId} 的模板`);
      }
      target.status = status;
      target.updated_at = new Date().toISOString();
      return { ...target };
    },
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    },
  );
}

export async function deleteTemplate(templateId: number): Promise<ApiResult<{ deleted: boolean }>> {
  return apiRequestWithFallback<{ deleted: boolean }>(
    `/templates/${templateId}`,
    () => {
      const store = getMockTemplates();
      const idx = store.findIndex((item) => item.id === templateId);
      if (idx >= 0) {
        store.splice(idx, 1);
      }
      return { deleted: true };
    },
    {
      method: 'DELETE',
    },
  );
}

export async function extractTemplateFromSamples(
  payload: TemplateExtractRequest,
): Promise<ApiResult<TemplateExtractResult>> {
  return apiRequestWithFallback<TemplateExtractResult>(
    '/templates/extract',
    () => {
      const sampleCount = payload.sample_articles.filter((s) => s.trim().length > 0).length;
      const categoryDefaults: Record<TemplateCategory, { name: string; hookType: string }> = {
        quick_comment: { name: '热点快评 · 3分钟看懂版', hookType: '反常识结论先行 + 事实锚点' },
        deep_dive: { name: '结构化深度拆解 · 机制剖面版', hookType: '现象反差切入 + 核心问题抛锚' },
        tool_review: { name: 'AI 工具实战评测 · 场景通关版', hookType: '真实痛点任务开场 + 结果前置' },
        opinion_clash: { name: '双面观点对垒 · 破除误区版', hookType: '主流共识挑战 + 立场亮明' },
      };
      const preset = categoryDefaults[payload.category];
      const highlightHint = payload.highlight_note?.trim()
        ? `结合你标注的亮点「${payload.highlight_note.trim()}」，`
        : '';

      return {
        suggested_name: preset.name,
        category: payload.category,
        title_formulas: [
          '【数字/反转】别再只看{表层热词}了，{事件对象}真正改变的是这 3 件事',
          '实测拆解：{产品/趋势}背后的底层逻辑，为什么大多数人用错了？',
          '{事件/现象}刷屏后：冷静看懂{关键指标}，普通团队该怎么跟进',
        ],
        opening_hook: {
          hook_type: preset.hookType,
          writing_instruction:
            '首段 3 句话内完成“事件事实 -> 反直觉判断 -> 读者收益承诺”，避免铺垫背景与宏大叙事，直接给出一个可核验的细节或数据锚点。',
          suggested_words: 120,
        },
        argument_slots: [
          {
            slot_name: '论点位 1：还原关键事实（去噪）',
            progression_logic: '先对齐核心事实与边界条件，剔除二手传播中的夸大说法',
            writing_guidance: '必须绑定原始素材中的时间、数据或原文表述，用 [1] 标注来源。',
          },
          {
            slot_name: '论点位 2：拆解真正的变化机制（深挖）',
            progression_logic: '从“发生了什么”推进到“为什么这次不一样 / 瓶颈卡在哪”',
            writing_guidance: '使用“表象 vs 实质”或“旧范式 vs 新范式”的对比结构展开，控制在 2–3 个小点。',
          },
          {
            slot_name: '论点位 3：给出可落地的判断框架或行动清单（迁移）',
            progression_logic: '把行业观察落回到目标读者的具体工作场景',
            writing_guidance: '提炼 2–3 条可立即执行的动作或避坑建议，严禁空泛喊口号。',
          },
        ],
        case_citation_rules:
          '所有数据、功能参数与引言必须来自关联原始素材，正文中以 [1]、[2] 显式标号；若素材未覆盖细节，宁可留白提示人工补充，严禁臆测补齐。',
        ending_action:
          '用一句凝练的长期判断收束全文，并附一个具体可回答的互动提问（引导读者在评论区分享自己的实操场景或投票站队）。',
        tone_style: '克制、清晰、像懂业务的一线同行复盘；短句为主，多用小标题与清单提升手机端可读性',
        forbidden_words: ['颠覆', '炸裂', '史诗级', '震惊', '弯道超车', '家人们', '重磅来袭'],
        case_preferences: '优先引用一手官方文档、真实工作流耗时对比、带具体前提条件的团队复盘案例',
        extraction_rationale: `${highlightHint}已对输入的 ${sampleCount} 篇标杆样文执行去内容化抽离（自动剥离具体人名、公司名与事件细节），提取出共同的“事实锚定 -> 机制反差 -> 行动迁移”三段式推进骨架，并预置本 IP 语气与禁用词供人工校准（骨皮分离）。`,
      };
    },
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function runTemplateTrialPreview(
  templateId: number,
  topicId: number,
): Promise<ApiResult<TrialPreviewResult>> {
  return apiRequestWithFallback<TrialPreviewResult>(
    `/templates/${templateId}/trial-preview`,
    () => {
      const tpl = getMockTemplates().find((item) => item.id === templateId);
      const topic = MOCK_TOPICS.find((item) => item.id === topicId) ?? MOCK_TOPICS[0];
      const topicTitle = topic?.title ?? '近期热点话题';
      const slots = tpl?.argument_slots ?? [];

      return {
        preview_title: `别被表象带偏：深度拆解「${topicTitle.slice(0, 22)}」背后的 3 个真实信号`,
        preview_outline:
          slots.length > 0
            ? [
                `开头钩子（${tpl?.opening_hook.hook_type ?? '结论先行'} · 约 ${tpl?.opening_hook.suggested_words ?? 120} 字）`,
                ...slots.map((s) => `${s.slot_name}：${s.progression_logic}`),
                `结尾收束：${tpl?.ending_action.slice(0, 40) ?? '核心判断 + 评论区互动'}`,
              ]
            : ['开头钩子：反直觉切入', '事实核验与去噪', '核心机制拆解', '行动建议与互动结尾'],
        preview_opening: `过去 24 小时，「${topicTitle}」在圈内迅速刷屏 [1]。但如果你把情绪化的转发放在一边，只看原始信源里的几个关键数字，会发现大家讨论的重点其实偏了——真正值得一线团队立刻跟进的，不是新闻本身，而是它暴露出的工作流切换临界点 [2]。这篇文章我们不谈宏大趋势，直接把一手信息拆成 3 个可验证的判断。`,
        alignment_note: `试写结构与模板「${tpl?.name ?? `#${templateId}`}」的 ${slots.length || 3} 个论点位保持一致；未触发禁用词（${(tpl?.forbidden_words ?? []).slice(0, 4).join('、') || '无'}）；开头字数约 128 字，符合预设要求，可确认上线启用。`,
      };
    },
    {
      method: 'POST',
      body: JSON.stringify({ topic_id: topicId }),
    },
  );
}

export async function listTopicsForTrial(): Promise<ApiResult<TopicBriefing[]>> {
  return apiRequestWithFallback<TopicBriefing[]>('/topics?lite=true', () => [...MOCK_TOPICS]);
}

export async function fetchArticleById(articleId: number): Promise<ApiResult<Article | null>> {
  return apiRequestWithFallback<Article | null>(`/articles/${articleId}`, () => {
    const found = MOCK_ARTICLES.find((item) => item.id === articleId);
    return found ?? null;
  });
}
