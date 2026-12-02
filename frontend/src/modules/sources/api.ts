import { apiRequestWithFallback } from '@/shared/api';
import { MOCK_MATERIALS, MOCK_SOURCES } from '@/shared/mockData';
import type {
  FetchResult,
  ManualMaterialPayload,
  ManualMaterialResult,
  Material,
  Source,
  SourcePayload,
} from '@/shared/types';

export type ManualMaterialResponse = ManualMaterialResult;

export interface ApiResult<T> {
  data: T;
  fromMock: boolean;
}

let mockSourcesStore: Source[] | null = null;
let mockMaterialsStore: Material[] | null = null;

function getMockSources(): Source[] {
  if (!mockSourcesStore) {
    mockSourcesStore = MOCK_SOURCES.map((item) => ({
      ...item,
      tags: [...item.tags],
    }));
  }
  return mockSourcesStore;
}

function getMockMaterials(): Material[] {
  if (!mockMaterialsStore) {
    mockMaterialsStore = MOCK_MATERIALS.map((item) => ({
      ...item,
      tags: [...item.tags],
    }));
  }
  return mockMaterialsStore;
}

function nextId(items: ReadonlyArray<{ id: number }>): number {
  return items.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}

export async function listSources(): Promise<ApiResult<Source[]>> {
  return apiRequestWithFallback<Source[]>('/sources', () =>
    [...getMockSources()].sort((a, b) => b.id - a.id),
  );
}

export async function createSource(payload: SourcePayload): Promise<ApiResult<Source>> {
  return apiRequestWithFallback<Source>(
    '/sources',
    () => {
      const store = getMockSources();
      const now = new Date().toISOString();
      const created: Source = {
        id: nextId(store),
        name: payload.name,
        source_type: payload.source_type,
        url: payload.url,
        fetch_interval_minutes: payload.fetch_interval_minutes,
        tags: [...payload.tags],
        ip_topic: payload.ip_topic,
        weight: payload.weight,
        is_active: payload.is_active ?? true,
        last_fetched_at: null,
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

export async function updateSource(
  sourceId: number,
  payload: SourcePayload,
): Promise<ApiResult<Source>> {
  return apiRequestWithFallback<Source>(
    `/sources/${sourceId}`,
    () => {
      const store = getMockSources();
      const idx = store.findIndex((item) => item.id === sourceId);
      const now = new Date().toISOString();
      const existing = idx >= 0 ? store[idx] : undefined;
      const updated: Source = {
        id: sourceId,
        name: payload.name,
        source_type: payload.source_type,
        url: payload.url,
        fetch_interval_minutes: payload.fetch_interval_minutes,
        tags: [...payload.tags],
        ip_topic: payload.ip_topic,
        weight: payload.weight,
        is_active: payload.is_active ?? existing?.is_active ?? true,
        last_fetched_at: existing?.last_fetched_at ?? null,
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

export async function deleteSource(sourceId: number): Promise<ApiResult<{ deleted: boolean }>> {
  return apiRequestWithFallback<{ deleted: boolean }>(
    `/sources/${sourceId}`,
    () => {
      const store = getMockSources();
      const idx = store.findIndex((item) => item.id === sourceId);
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

export async function toggleSource(sourceId: number): Promise<ApiResult<Source>> {
  return apiRequestWithFallback<Source>(
    `/sources/${sourceId}/toggle`,
    () => {
      const store = getMockSources();
      const target = store.find((item) => item.id === sourceId);
      const now = new Date().toISOString();
      if (!target) {
        throw new Error(`未找到 ID 为 ${sourceId} 的订阅源`);
      }
      target.is_active = !target.is_active;
      target.updated_at = now;
      return { ...target };
    },
    {
      method: 'PATCH',
    },
  );
}

export async function fetchSourceNow(sourceId: number): Promise<ApiResult<FetchResult>> {
  return apiRequestWithFallback<FetchResult>(
    `/sources/${sourceId}/fetch`,
    () => {
      const sources = getMockSources();
      const materials = getMockMaterials();
      const source = sources.find((item) => item.id === sourceId);
      const now = new Date().toISOString();
      if (source) {
        source.last_fetched_at = now;
        source.updated_at = now;
      }
      const newMaterial: Material = {
        id: nextId(materials),
        source_id: sourceId,
        title: `${source?.name ?? '订阅源'} 最新动态：AI 工作流进入多 Agent 协作落地阶段`,
        url: source?.url
          ? `${source.url.replace(/\/$/, '')}/post-${Date.now()}`
          : `https://example.com/articles/${Date.now()}`,
        summary: '结合最新一线实践案例，总结团队在工作流编排、成本控制与内容质检中的真实瓶颈。',
        content:
          '过去两周，多家头部团队开始将单点 Prompt 工具升级为多阶段编排工作流。核心收益并非“完全无人化”，而是将人工精力集中到选题判断、观点定调与最终精修，把前期收集和初稿搭建耗时压缩 60% 以上。',
        source_name: source?.name ?? 'RSS 订阅源',
        tags: source ? [...source.tags] : ['AI工具'],
        published_at: now,
        fetched_at: now,
        is_manual: false,
      };
      materials.unshift(newMaterial);
      return {
        source_id: sourceId,
        fetched_count: 3,
        inserted_count: 1,
        deduplicated_count: 2,
        materials: [newMaterial],
      };
    },
    {
      method: 'POST',
    },
  );
}

export async function fetchAllSources(): Promise<ApiResult<FetchResult>> {
  return apiRequestWithFallback<FetchResult>(
    '/sources/fetch-all',
    () => {
      const sources = getMockSources();
      const materials = getMockMaterials();
      const now = new Date().toISOString();
      const activeRss = sources.filter((item) => item.is_active && item.source_type === 'rss');
      const createdList: Material[] = [];

      activeRss.forEach((src, index) => {
        src.last_fetched_at = now;
        src.updated_at = now;
        if (index < 2) {
          const item: Material = {
            id: nextId(materials),
            source_id: src.id,
            title: `[实时抓取] ${src.name}：新一轮模型上下文与工具调用实测速报`,
            url: `https://example.com/feed/${src.id}/${Date.now() + index}`,
            summary: '实测对比多个主流模型在结构化提取与引用溯源任务中的稳定性与 token 消耗。',
            content:
              '针对内容生产中台最常见的“结构抽取 + 严格基于素材写作”场景，实测表明显式提供引用编号与禁用词列表能显著降低编造率，初稿返工率下降近一半。',
            source_name: src.name,
            tags: [...src.tags],
            published_at: now,
            fetched_at: now,
            is_manual: false,
          };
          materials.unshift(item);
          createdList.push(item);
        }
      });

      return {
        fetched_count: activeRss.length * 3,
        inserted_count: createdList.length,
        deduplicated_count: Math.max(activeRss.length * 3 - createdList.length, 0),
        materials: createdList,
      };
    },
    {
      method: 'POST',
    },
  );
}

export async function listMaterials(params?: {
  sourceId?: number | null;
  q?: string;
}): Promise<ApiResult<Material[]>> {
  const search = new URLSearchParams();
  if (params?.sourceId != null) {
    search.set('source_id', String(params.sourceId));
  }
  if (params?.q && params.q.trim()) {
    search.set('q', params.q.trim());
  }
  const queryStr = search.toString();
  const path = queryStr ? `/sources/materials?${queryStr}` : '/sources/materials';

  return apiRequestWithFallback<Material[]>(path, () => {
    const keyword = params?.q?.trim().toLowerCase() ?? '';
    return getMockMaterials()
      .filter((item) => {
        if (params?.sourceId != null && item.source_id !== params.sourceId) {
          return false;
        }
        if (keyword) {
          const haystack = [
            item.title,
            item.summary,
            item.content,
            item.source_name,
            item.tags.join(' '),
          ]
            .join(' ')
            .toLowerCase();
          return haystack.includes(keyword);
        }
        return true;
      })
      .sort((a, b) => new Date(b.fetched_at).getTime() - new Date(a.fetched_at).getTime());
  });
}

export async function createManualMaterial(
  payload: ManualMaterialPayload,
): Promise<ApiResult<ManualMaterialResponse>> {
  return apiRequestWithFallback<ManualMaterialResponse>(
    '/sources/materials/manual',
    () => {
      const materials = getMockMaterials();
      const now = new Date().toISOString();
      const summary =
        payload.summary && payload.summary.trim().length > 0
          ? payload.summary.trim()
          : payload.content.trim().slice(0, 110);
      const created: Material = {
        id: nextId(materials),
        source_id: null,
        title: payload.title.trim(),
        url: payload.url.trim(),
        summary,
        content: payload.content.trim(),
        source_name: payload.source_name?.trim() || '手动录入',
        tags: payload.tags ? [...payload.tags] : [],
        published_at: now,
        fetched_at: now,
        is_manual: true,
      };
      materials.unshift(created);
      return {
        material: created,
        created_topic_id: payload.create_topic_directly ? 1 : null,
      };
    },
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}
