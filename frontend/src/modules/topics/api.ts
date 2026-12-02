import { apiRequestWithFallback } from '@/shared/api';
import { MOCK_MATERIALS, MOCK_TEMPLATES, MOCK_TOPICS } from '@/shared/mockData';
import type {
  ManualTopicPayload,
  Template,
  TopicBriefing,
  TopicStatus,
} from '@/shared/types';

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

let mockTopicsStore: TopicBriefing[] | null = null;

function getMockTopics(): TopicBriefing[] {
  if (!mockTopicsStore) {
    mockTopicsStore = MOCK_TOPICS.map((item) => ({
      ...item,
      merged_from_ids: [...item.merged_from_ids],
      materials: item.materials.map((mat) => ({ ...mat, tags: [...mat.tags] })),
    }));
  }
  return mockTopicsStore;
}

function nextTopicId(items: ReadonlyArray<TopicBriefing>): number {
  return items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}

export async function listTopics(params?: {
  status?: TopicStatus | 'all';
  date?: string;
}): Promise<ApiResult<TopicBriefing[]>> {
  const search = new URLSearchParams();
  if (params?.status && params.status !== 'all') {
    search.set('status', params.status);
  }
  if (params?.date) {
    search.set('date', params.date);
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
    return [...list].sort((a, b) => b.heat_score - a.heat_score || b.id - a.id);
  });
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
        one_line_summary: '多家研发团队披露 AI 生成代码量突破 40%，真正瓶颈已转移到架构边界与 Review 规范。',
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
          : '人工识别突发热点，通过插队旁路跳过采集聚类直接进入成稿。';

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
            source_name: '插队旁路 · 手动输入',
            tags: ['突发热点', '手动插队'],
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
