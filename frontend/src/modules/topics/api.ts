import { apiRequest, apiRequestWithFallback } from '@/shared/api';
import {
  MOCK_ARTICLES,
  MOCK_MATERIALS,
  MOCK_TEMPLATES,
  MOCK_TOPICS,
} from '@/shared/mockData';
import type {
  Article,
  ArticleListResult,
  ManualMaterialResult,
  ManualTopicPayload,
  Template,
  TopicBriefing,
  TopicStatus,
} from '@/shared/types';
import {
  detectUrlInInput,
  extractIdeaTitle,
  resolveTopicRecommendation,
  sortTopicsByLens,
  type TopicRecommendationSort,
} from './utils';
import { readCachedWeeklyTarget } from '@/shared/weeklyTarget';

export interface ApiResult<T> {
  data: T;
  fromMock: boolean;
}

export interface TopicUpdatePayload {
  status?: TopicStatus;
  title?: string;
  one_line_summary?: string;
  why_worth_writing?: string;
  recommended_template_id?: number | null;
}

export interface TopicMergePayload {
  source_topic_id: number;
  target_topic_id: number;
  merged_title?: string;
  merged_summary?: string;
}

export type HeroSubmitMode = 'studio' | 'pool';

export interface HeroSubmitResult {
  mode: HeroSubmitMode;
  createdTopicId: number | null;
  title: string;
  fromMock: boolean;
  wasUrl: boolean;
}

export interface SyncClusterResult {
  topics: TopicBriefing[];
  fetchedInserted: number;
  fromMock: boolean;
}

let mockTopicsStore: TopicBriefing[] | null = null;

function enrichMockTopic(topic: TopicBriefing): TopicBriefing {
  const matchedTpl = MOCK_TEMPLATES.find(
    (tpl) => tpl.id === topic.recommended_template_id,
  );
  const withTpl: TopicBriefing = {
    ...topic,
    recommended_template_category:
      topic.recommended_template_category ?? matchedTpl?.category ?? null,
    merged_from_ids: [...topic.merged_from_ids],
    materials: topic.materials.map((mat) => ({ ...mat, tags: [...mat.tags] })),
  };
  const rec = resolveTopicRecommendation(withTpl);
  return {
    ...withTpl,
    composite_score: withTpl.composite_score ?? rec.compositeScore,
    recommendation_dimension: withTpl.recommendation_dimension ?? rec.dimension,
    recommendation_label: withTpl.recommendation_label ?? rec.label,
    recommendation_reason: withTpl.recommendation_reason ?? rec.reason,
    dimension_scores: withTpl.dimension_scores ?? rec.scores,
  };
}

function getMockTopics(): TopicBriefing[] {
  if (!mockTopicsStore) {
    mockTopicsStore = MOCK_TOPICS.map(enrichMockTopic);
  }
  return mockTopicsStore;
}

function nextTopicId(items: ReadonlyArray<TopicBriefing>): number {
  return items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}

export async function listTopics(params?: {
  status?: TopicStatus | 'all';
  date?: string;
  sortBy?: TopicRecommendationSort;
}): Promise<ApiResult<TopicBriefing[]>> {
  const search = new URLSearchParams();
  if (params?.status && params.status !== 'all') {
    search.set('status', params.status);
  }
  if (params?.date) {
    search.set('date', params.date);
  }
  if (params?.sortBy) {
    search.set('sort_by', params.sortBy);
  }
  const queryStr = search.toString();
  const path = queryStr ? `/topics?${queryStr}` : '/topics';

  return apiRequestWithFallback<TopicBriefing[]>(path, () => {
    const list = getMockTopics().filter((item) => {
      if (params?.status && params.status !== 'all' && item.status !== params.status) {
        return false;
      }
      if (params?.date && item.briefing_date !== params.date) {
        return false;
      }
      return true;
    });
    return sortTopicsByLens(list, params?.sortBy ?? 'heat');
  });
}

export async function fetchLatestDraft(): Promise<ApiResult<Article | null>> {
  const res = await apiRequestWithFallback<ArticleListResult>(
    '/articles?status=draft',
    () => {
      const drafts = MOCK_ARTICLES.filter((item) => item.status === 'draft');
      return {
        items: drafts,
        meta: {
          total: drafts.length,
          published_count: MOCK_ARTICLES.filter((a) => a.status === 'published').length,
          weekly_target: readCachedWeeklyTarget(),
        },
      };
    },
  );
  const sorted = [...res.data.items].sort(
    (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime(),
  );
  return {
    data: sorted[0] ?? null,
    fromMock: res.fromMock,
  };
}

export async function clusterTodayTopics(): Promise<ApiResult<TopicBriefing[]>> {
  return apiRequestWithFallback<TopicBriefing[]>(
    '/topics/cluster',
    () => {
      const store = getMockTopics();
      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      const firstTemplate = MOCK_TEMPLATES.find((t) => t.status === 'active') ?? MOCK_TEMPLATES[0];
      const sampleMaterials = MOCK_MATERIALS.slice(0, 2);

      const generated: TopicBriefing = {
        id: nextTopicId(store),
        title: 'AI 编程助手进入团队规范化治理：从“个人提效”转向“代码评审防线”',
        one_line_summary:
          '多家研发团队披露 AI 生成代码量突破 40%，真正瓶颈已转移到架构边界与 Review 规范。',
        why_worth_writing:
          '直击技术管理者与一线开发者最真实的痛点，既有海外案例数据又有实操清单，适合输出高收藏深度文章。',
        source_count: Math.max(sampleMaterials.length, 2),
        heat_score: 91,
        timeliness_score: 94,
        relevance_score: 93,
        recommended_template_id: firstTemplate?.id ?? null,
        recommended_template_name: firstTemplate?.name ?? '深度拆解',
        status: 'pending',
        is_manual: false,
        merged_from_ids: [],
        briefing_date: today,
        materials: sampleMaterials,
        created_at: now,
        updated_at: now,
      };
      store.unshift(generated);
      return [generated];
    },
    {
      method: 'POST',
    },
  );
}

export async function syncDueAndCluster(): Promise<SyncClusterResult> {
  let fetchedInserted = 0;
  try {
    const fetchRes = await apiRequest<{ inserted_count?: number }>('/sources/fetch-due', {
      method: 'POST',
    });
    fetchedInserted = typeof fetchRes.inserted_count === 'number' ? fetchRes.inserted_count : 0;
  } catch {
    // Gracefully continue clustering even if due-source sync is offline or partial.
  }
  const clusterRes = await clusterTodayTopics();
  return {
    topics: clusterRes.data,
    fetchedInserted,
    fromMock: clusterRes.fromMock,
  };
}

export async function createManualTopic(
  payload: ManualTopicPayload,
): Promise<ApiResult<TopicBriefing>> {
  return apiRequestWithFallback<TopicBriefing>(
    '/topics/manual',
    () => {
      const store = getMockTopics();
      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      const matchedTemplate = MOCK_TEMPLATES.find((t) => t.id === payload.recommended_template_id);
      const createdId = nextTopicId(store);
      const summary =
        payload.one_line_summary && payload.one_line_summary.trim()
          ? payload.one_line_summary.trim()
          : payload.content.trim().slice(0, 100) || '手动插队热点选题，已附原始素材。';
      const whyWorth =
        payload.why_worth_writing && payload.why_worth_writing.trim()
          ? payload.why_worth_writing.trim()
          : '人工识别突发热点，通过快捷入口直接进入写作工作台。';

      const created: TopicBriefing = {
        id: createdId,
        title: payload.title.trim(),
        one_line_summary: summary,
        why_worth_writing: whyWorth,
        source_count: 1,
        heat_score: 88,
        timeliness_score: 98,
        relevance_score: 92,
        recommended_template_id: payload.recommended_template_id ?? matchedTemplate?.id ?? null,
        recommended_template_name: matchedTemplate?.name ?? null,
        status: 'selected',
        is_manual: true,
        merged_from_ids: [],
        briefing_date: today,
        materials: [
          {
            id: 9000 + createdId,
            source_id: null,
            title: payload.title.trim(),
            url: payload.url.trim(),
            summary,
            content: payload.content.trim(),
            source_name: '首页快捷录入',
            tags: ['灵感速记'],
            published_at: now,
            fetched_at: now,
            is_manual: true,
          },
        ],
        created_at: now,
        updated_at: now,
      };
      store.unshift(created);
      return created;
    },
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function submitHeroInput(params: {
  text: string;
  mode: HeroSubmitMode;
  recommendedTemplateId: number | null;
}): Promise<HeroSubmitResult> {
  const trimmed = params.text.trim();
  const { url, remainder } = detectUrlInInput(trimmed);

  if (url) {
    const manualRes = await apiRequestWithFallback<ManualMaterialResult>(
      '/sources/materials/manual',
      () => {
        const now = new Date().toISOString();
        const fallbackTitle = remainder
          ? extractIdeaTitle(remainder)
          : `来自 ${url.replace(/^https?:\/\//i, '').split('/')[0]} 的链接素材`;
        let createdTopicId: number | null = null;
        if (params.mode === 'studio') {
          const store = getMockTopics();
          createdTopicId = nextTopicId(store);
          const matchedTemplate = MOCK_TEMPLATES.find(
            (t) => t.id === params.recommendedTemplateId,
          );
          store.unshift({
            id: createdTopicId,
            title: fallbackTitle,
            one_line_summary: remainder || `已从链接 ${url} 自动提取核心信息。`,
            why_worth_writing: '通过首页快捷链接入口直接建题写作。',
            source_count: 1,
            heat_score: 88,
            timeliness_score: 96,
            relevance_score: 90,
            recommended_template_id: params.recommendedTemplateId,
            recommended_template_name: matchedTemplate?.name ?? null,
            status: 'selected',
            is_manual: true,
            merged_from_ids: [],
            briefing_date: now.slice(0, 10),
            materials: [
              {
                id: 9500 + createdTopicId,
                source_id: null,
                title: fallbackTitle,
                url,
                summary: remainder || fallbackTitle,
                content: remainder || `原始链接：${url}`,
                source_name: '首页链接速递',
                tags: ['首页速记'],
                published_at: now,
                fetched_at: now,
                is_manual: true,
              },
            ],
            created_at: now,
            updated_at: now,
          });
        }
        return {
          material: {
            id: Date.now(),
            source_id: null,
            title: fallbackTitle,
            url,
            summary: remainder || fallbackTitle,
            content: remainder || `原始链接：${url}`,
            source_name: '首页链接速递',
            tags: ['首页速记'],
            published_at: now,
            fetched_at: now,
            is_manual: true,
          },
          created_topic_id: createdTopicId,
        };
      },
      {
        method: 'POST',
        body: JSON.stringify({
          title: '',
          url,
          content: remainder,
          create_topic_directly: params.mode === 'studio',
        }),
      },
    );

    const createdTopicId = manualRes.data.created_topic_id;
    if (
      params.mode === 'studio' &&
      createdTopicId !== null &&
      params.recommendedTemplateId !== null
    ) {
      try {
        await updateTopic(createdTopicId, {
          recommended_template_id: params.recommendedTemplateId,
        });
      } catch {
        // Non-blocking template pre-selection.
      }
    }

    return {
      mode: params.mode,
      createdTopicId,
      title: manualRes.data.material.title || url,
      fromMock: manualRes.fromMock,
      wasUrl: true,
    };
  }

  const title = extractIdeaTitle(trimmed);
  if (params.mode === 'studio') {
    const topicRes = await createManualTopic({
      title,
      url: '',
      content: trimmed,
      one_line_summary: trimmed.slice(0, 120),
      recommended_template_id: params.recommendedTemplateId,
    });
    return {
      mode: 'studio',
      createdTopicId: topicRes.data.id,
      title: topicRes.data.title,
      fromMock: topicRes.fromMock,
      wasUrl: false,
    };
  }

  const poolRes = await apiRequestWithFallback<ManualMaterialResult>(
    '/sources/materials/manual',
    () => {
      const now = new Date().toISOString();
      return {
        material: {
          id: Date.now(),
          source_id: null,
          title,
          url: '',
          summary: trimmed.slice(0, 120),
          content: trimmed,
          source_name: '首页灵感速记',
          tags: ['灵感速记'],
          published_at: now,
          fetched_at: now,
          is_manual: true,
        },
        created_topic_id: null,
      };
    },
    {
      method: 'POST',
      body: JSON.stringify({
        title,
        url: '',
        content: trimmed,
        summary: trimmed.slice(0, 120),
        source_name: '首页灵感速记',
        tags: ['灵感速记'],
        create_topic_directly: false,
      }),
    },
  );

  return {
    mode: 'pool',
    createdTopicId: null,
    title: poolRes.data.material.title || title,
    fromMock: poolRes.fromMock,
    wasUrl: false,
  };
}

export async function updateTopic(
  topicId: number,
  payload: TopicUpdatePayload,
): Promise<ApiResult<TopicBriefing>> {
  return apiRequestWithFallback<TopicBriefing>(
    `/topics/${topicId}`,
    () => {
      const store = getMockTopics();
      const target = store.find((item) => item.id === topicId);
      if (!target) {
        throw new Error(`未找到 ID 为 ${topicId} 的选题简报`);
      }
      if (payload.status !== undefined) target.status = payload.status;
      if (payload.title !== undefined) target.title = payload.title;
      if (payload.one_line_summary !== undefined) {
        target.one_line_summary = payload.one_line_summary;
      }
      if (payload.why_worth_writing !== undefined) {
        target.why_worth_writing = payload.why_worth_writing;
      }
      if (payload.recommended_template_id !== undefined) {
        target.recommended_template_id = payload.recommended_template_id;
        const tpl = MOCK_TEMPLATES.find((item) => item.id === payload.recommended_template_id);
        target.recommended_template_name = tpl?.name ?? null;
      }
      target.updated_at = new Date().toISOString();
      return { ...target, materials: [...target.materials] };
    },
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export async function mergeTopics(payload: TopicMergePayload): Promise<ApiResult<TopicBriefing>> {
  return apiRequestWithFallback<TopicBriefing>(
    '/topics/merge',
    () => {
      const store = getMockTopics();
      const source = store.find((item) => item.id === payload.source_topic_id);
      const target = store.find((item) => item.id === payload.target_topic_id);
      if (!source || !target) {
        throw new Error('请选择两条有效的简报进行合并');
      }

      const existingIds = new Set(target.materials.map((m) => m.id));
      for (const mat of source.materials) {
        if (!existingIds.has(mat.id)) {
          target.materials.push(mat);
          existingIds.add(mat.id);
        }
      }
      target.source_count = target.materials.length;
      if (payload.merged_title && payload.merged_title.trim()) {
        target.title = payload.merged_title.trim();
      }
      if (payload.merged_summary && payload.merged_summary.trim()) {
        target.one_line_summary = payload.merged_summary.trim();
      }
      if (!target.merged_from_ids.includes(source.id)) {
        target.merged_from_ids = [...target.merged_from_ids, source.id];
      }
      target.heat_score = Math.min(100, Math.max(target.heat_score, source.heat_score) + 3);
      target.updated_at = new Date().toISOString();

      source.status = 'ignored';
      source.updated_at = new Date().toISOString();

      return { ...target, materials: [...target.materials] };
    },
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function listActiveTemplates(): Promise<ApiResult<Template[]>> {
  return apiRequestWithFallback<Template[]>('/templates?status=active', () =>
    MOCK_TEMPLATES.filter((item) => item.status === 'active'),
  );
}
