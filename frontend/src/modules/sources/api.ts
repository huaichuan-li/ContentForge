import { apiRequestWithFallback } from '@/shared/api';
import { MOCK_MATERIALS, MOCK_SOURCES } from '@/shared/mockData';
import type {
  ManualMaterialPayload,
  Material,
  Source,
  SourcePayload,
} from '@/shared/types';
import type {
  DedupDetailItem,
  EnhancedFetchResult,
  EnhancedManualMaterialResult,
  EnrichedSource,
  EnrichMaterialResult,
  FetchMode,
  FetchRunHistoryItem,
  ListMaterialsParams,
  ListSourcesParams,
  MaterialToTopicResult,
  MaterialUpdatePayload,
  OpmlExportResult,
  OpmlImportPayload,
  OpmlImportResult,
  ParseUrlResult,
  PerSourceFetchResult,
  SchedulerStatus,
  SingleFetchStatus,
  SourceHealth,
  SourceHealthSummary,
  TestFeedResult,
} from './types';
import { extractDomain } from './utils';

export type ManualMaterialResponse = EnhancedManualMaterialResult;

export interface ApiResult<T> {
  data: T;
  fromMock: boolean;
}

let mockSourcesStore: Source[] | null = null;
let mockMaterialsStore: Material[] | null = null;
const mockSourceHealthMap = new Map<number, SourceHealth>();
const mockFetchHistory: FetchRunHistoryItem[] = [];
let mockSchedulerState: SchedulerStatus = {
  enabled: false,
  tick_seconds: 300,
  due_sources_count: 1,
  last_run_at: null,
  last_run_summary: null,
};

function getMockSources(): Source[] {
  if (!mockSourcesStore) {
    mockSourcesStore = MOCK_SOURCES.map((item) => ({
      ...item,
      tags: [...item.tags],
    }));
    const now = new Date().toISOString();
    mockSourcesStore.forEach((src, index) => {
      if (src.source_type === 'rss' && index < 3) {
        mockSourceHealthMap.set(src.id, {
          last_status: index === 0 ? 'live' : index === 1 ? 'not_modified' : 'live',
          last_error: null,
          consecutive_failures: 0,
          last_duration_ms: 420 + index * 135,
          last_fetched_count: index === 1 ? 0 : 4,
          last_inserted_count: index === 1 ? 0 : 2,
          last_checked_at: src.last_fetched_at ?? now,
        });
      }
    });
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

function recordMockRun(item: FetchRunHistoryItem): void {
  mockFetchHistory.unshift(item);
  if (mockFetchHistory.length > 30) {
    mockFetchHistory.length = 30;
  }
}

const TRACKING_PARAMS = new Set([
  'spm',
  'from',
  'ref',
  'fbclid',
  'gclid',
  'igshid',
  'chksm',
  'scene',
  'mpshare',
  'srcid',
]);

function normalizeUrlForMock(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const kept: Array<[string, string]> = [];
    parsed.searchParams.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (lower.startsWith('utm_') || TRACKING_PARAMS.has(lower)) {
        return;
      }
      kept.push([key, value]);
    });
    kept.sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
    const query = kept.length > 0 ? `?${new URLSearchParams(kept).toString()}` : '';
    const pathname = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.protocol.toLowerCase()}//${parsed.host.toLowerCase()}${pathname}${query}`;
  } catch {
    return trimmed.replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase();
  }
}

function normalizeTitleForMock(title: string): string {
  const stripped = title.replace(/^(?:【[^】]+】|\[[^\]]+\]|（[^）]+）|快讯[:：]|重磅[:：]|breaking[:：])\s*/i, '');
  return stripped
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, '');
}

function calcTitleSimilarity(a: string, b: string): number {
  const na = normalizeTitleForMock(a);
  const nb = normalizeTitleForMock(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const shorter = na.length < nb.length ? na : nb;
  const longer = na.length < nb.length ? nb : na;
  if (longer.includes(shorter) && shorter.length / longer.length >= 0.85) {
    return shorter.length / longer.length;
  }
  const setA = new Set(na.split(''));
  const setB = new Set(nb.split(''));
  let overlap = 0;
  setA.forEach((ch) => {
    if (setB.has(ch)) overlap += 1;
  });
  return (2 * overlap) / (setA.size + setB.size);
}

function enrichMockSource(source: Source): EnrichedSource {
  const materials = getMockMaterials();
  const materialCount = materials.filter((item) => item.source_id === source.id).length;
  const health = mockSourceHealthMap.get(source.id) ?? null;

  if (source.source_type !== 'rss' || !source.is_active) {
    return {
      ...source,
      material_count: materialCount,
      next_fetch_at: null,
      is_due: false,
      health,
    };
  }
  const nowMs = Date.now();
  if (!source.last_fetched_at) {
    return {
      ...source,
      material_count: materialCount,
      next_fetch_at: new Date(nowMs).toISOString(),
      is_due: true,
      health,
    };
  }
  const lastMs = new Date(source.last_fetched_at).getTime();
  const nextMs = lastMs + Math.max(5, source.fetch_interval_minutes) * 60_000;
  return {
    ...source,
    material_count: materialCount,
    next_fetch_at: new Date(nextMs).toISOString(),
    is_due: nextMs <= nowMs,
    health,
  };
}

function countMockDueSources(): number {
  return getMockSources()
    .map(enrichMockSource)
    .filter((item) => item.is_due).length;
}

export async function listSources(
  params?: ListSourcesParams,
): Promise<ApiResult<EnrichedSource[]>> {
  const search = new URLSearchParams();
  if (params?.sourceType && params.sourceType !== 'all') {
    search.set('source_type', params.sourceType);
  }
  if (params?.isActive !== undefined && params.isActive !== 'all') {
    search.set('is_active', String(params.isActive));
  }
  if (params?.q && params.q.trim()) {
    search.set('q', params.q.trim());
  }
  if (params?.sortBy && params.sortBy !== 'id') {
    search.set('sort_by', params.sortBy);
  }
  const queryStr = search.toString();
  const path = queryStr ? `/sources?${queryStr}` : '/sources';

  return apiRequestWithFallback<EnrichedSource[]>(path, () => {
    const keyword = params?.q?.trim().toLowerCase() ?? '';
    const enriched = getMockSources()
      .map(enrichMockSource)
      .filter((item) => {
        if (
          params?.sourceType &&
          params.sourceType !== 'all' &&
          item.source_type !== params.sourceType
        ) {
          return false;
        }
        if (
          params?.isActive !== undefined &&
          params.isActive !== 'all' &&
          item.is_active !== params.isActive
        ) {
          return false;
        }
        if (keyword) {
          const hay = [item.name, item.ip_topic, item.url, item.tags.join(' ')]
            .join(' ')
            .toLowerCase();
          return hay.includes(keyword);
        }
        return true;
      });

    const sortBy = params?.sortBy ?? 'id';
    return enriched.sort((a, b) => {
      if (sortBy === 'weight') {
        return b.weight - a.weight || b.id - a.id;
      }
      if (sortBy === 'last_fetched_at') {
        const ta = a.last_fetched_at ? new Date(a.last_fetched_at).getTime() : 0;
        const tb = b.last_fetched_at ? new Date(b.last_fetched_at).getTime() : 0;
        return tb - ta || b.id - a.id;
      }
      return b.id - a.id;
    });
  });
}

export async function createSource(payload: SourcePayload): Promise<ApiResult<EnrichedSource>> {
  return apiRequestWithFallback<EnrichedSource>(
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
      return enrichMockSource(created);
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
): Promise<ApiResult<EnrichedSource>> {
  return apiRequestWithFallback<EnrichedSource>(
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
      return enrichMockSource(updated);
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
      mockSourceHealthMap.delete(sourceId);
      return { deleted: true };
    },
    {
      method: 'DELETE',
    },
  );
}

export async function toggleSource(sourceId: number): Promise<ApiResult<EnrichedSource>> {
  return apiRequestWithFallback<EnrichedSource>(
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
      return enrichMockSource(target);
    },
    {
      method: 'PATCH',
    },
  );
}

export async function getHealthSummary(): Promise<ApiResult<SourceHealthSummary>> {
  return apiRequestWithFallback<SourceHealthSummary>('/sources/health-summary', () => {
    const rssSources = getMockSources().filter((src) => src.source_type === 'rss');
    let healthyCount = 0;
    let failingCount = 0;
    let untestedCount = 0;

    for (const src of rssSources) {
      const health = mockSourceHealthMap.get(src.id);
      if (!health) {
        untestedCount += 1;
      } else if (health.last_status === 'failed') {
        failingCount += 1;
      } else {
        healthyCount += 1;
      }
    }

    return {
      total_rss: rssSources.length,
      healthy_count: healthyCount,
      failing_count: failingCount,
      untested_count: untestedCount,
      recent_runs: [...mockFetchHistory],
    };
  });
}

export async function importOpmlSources(
  payload: OpmlImportPayload,
): Promise<ApiResult<OpmlImportResult>> {
  return apiRequestWithFallback<OpmlImportResult>(
    '/sources/opml/import',
    () => {
      const xml = payload.opml_xml.trim();
      const outlineRegex = /<outline\b([^>]+)\/?>/gi;
      const attrRegex = /([a-zA-Z0-9_-]+)\s*=\s*["']([^"']*)["']/g;

      const store = getMockSources();
      const existingNormUrls = new Set(
        store.filter((s) => s.url).map((s) => normalizeUrlForMock(s.url)),
      );

      let totalFound = 0;
      const imported: EnrichedSource[] = [];
      const skippedUrls: string[] = [];
      const now = new Date().toISOString();

      let match: RegExpExecArray | null = outlineRegex.exec(xml);
      while (match !== null) {
        const attrs: Record<string, string> = {};
        let attrMatch: RegExpExecArray | null = attrRegex.exec(match[1]);
        while (attrMatch !== null) {
          attrs[attrMatch[1].toLowerCase()] = attrMatch[2].trim();
          attrMatch = attrRegex.exec(match[1]);
        }
        const xmlUrl = attrs.xmlurl || '';
        if (xmlUrl) {
          totalFound += 1;
          let isValidHttpUrl = false;
          try {
            const parsedUrl = new URL(xmlUrl);
            isValidHttpUrl =
              (parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:') &&
              Boolean(parsedUrl.hostname);
          } catch {
            isValidHttpUrl = false;
          }
          if (!isValidHttpUrl) {
            skippedUrls.push(xmlUrl);
          } else {
            const norm = normalizeUrlForMock(xmlUrl);
            if (existingNormUrls.has(norm)) {
              skippedUrls.push(xmlUrl);
            } else {
              existingNormUrls.add(norm);
              const created: Source = {
                id: nextId(store),
                name: attrs.title || attrs.text || extractDomain(xmlUrl) || 'OPML 导入源',
                source_type: 'rss',
                url: xmlUrl,
                fetch_interval_minutes: payload.default_interval_minutes ?? 360,
                tags: ['OPML导入'],
                ip_topic: payload.default_ip_topic?.trim() || 'AI 提效实战派',
                weight: payload.default_weight ?? 7,
                is_active: true,
                last_fetched_at: null,
                created_at: now,
                updated_at: now,
              };
              store.unshift(created);
              imported.push(enrichMockSource(created));
            }
          }
        }
        match = outlineRegex.exec(xml);
      }

      return {
        total_found: totalFound,
        imported_count: imported.length,
        skipped_count: skippedUrls.length,
        sources: imported,
        skipped_urls: skippedUrls,
      };
    },
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function exportOpmlSources(): Promise<ApiResult<OpmlExportResult>> {
  return apiRequestWithFallback<OpmlExportResult>('/sources/opml/export', () => {
    const rssSources = getMockSources().filter((src) => src.source_type === 'rss' && src.url);
    const esc = (v: string): string =>
      v
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const outlines = rssSources
      .map(
        (src) =>
          `      <outline type="rss" text="${esc(src.name)}" title="${esc(src.name)}" xmlUrl="${esc(
            src.url,
          )}" />`,
      )
      .join('\n');
    const opmlXml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<opml version="2.0">',
      '  <head>',
      '    <title>ContentForge RSS Subscriptions</title>',
      '  </head>',
      '  <body>',
      '    <outline text="ContentForge 信息源" title="ContentForge 信息源">',
      outlines,
      '    </outline>',
      '  </body>',
      '</opml>',
    ].join('\n');

    return {
      filename: 'contentforge-sources.opml',
      opml_xml: opmlXml,
      source_count: rssSources.length,
    };
  });
}

export async function testRssFeed(url: string): Promise<ApiResult<TestFeedResult>> {
  return apiRequestWithFallback<TestFeedResult>(
    '/sources/test-feed',
    () => {
      const trimmed = url.trim();
      if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
        return {
          reachable: false,
          feed_title: '',
          feed_format: 'unknown',
          item_count: 0,
          sample_items: [],
          error: '请输入以 http:// 或 https:// 开头的有效 RSS/Atom 订阅地址',
        };
      }
      const host = extractDomain(trimmed);
      const now = new Date().toISOString();
      return {
        reachable: true,
        feed_title: `${host || 'RSS'} 行业精选订阅源`,
        feed_format: trimmed.includes('atom') ? 'atom' : 'rss',
        item_count: 12,
        sample_items: [
          {
            title: `[预览] ${host}：多 Agent 内容工作流进入半自动精修时代`,
            url: `${trimmed.replace(/\/$/, '')}/entry-1`,
            summary: '复盘小团队如何用结构化模板与溯源引用把单篇精修时间压缩至 25 分钟以内。',
            published_at: now,
          },
          {
            title: `[预览] ${host}：RSS + 去重素材池为何比盲目全网爬虫更适合日更`,
            url: `${trimmed.replace(/\/$/, '')}/entry-2`,
            summary: '控制信源信噪比、显式权重打分和手动插队兜底，是稳定产稿的关键前提。',
            published_at: now,
          },
          {
            title: `[预览] ${host}：长上下文缓存降价后，批量信息聚类成本实测`,
            url: `${trimmed.replace(/\/$/, '')}/entry-3`,
            summary: '近 48 小时素材聚合的 Token 消耗与聚类稳定性对比实测记录。',
            published_at: now,
          },
        ],
        error: null,
      };
    },
    {
      method: 'POST',
      body: JSON.stringify({ url }),
    },
  );
}

export async function fetchSourceNow(sourceId: number): Promise<ApiResult<EnhancedFetchResult>> {
  return apiRequestWithFallback<EnhancedFetchResult>(
    `/sources/${sourceId}/fetch`,
    () => {
      const sources = getMockSources();
      const materials = getMockMaterials();
      const source = sources.find((item) => item.id === sourceId);
      const now = new Date().toISOString();
      const isMockScheme = Boolean(source?.url.startsWith('mock://'));
      const fetchMode: FetchMode = isMockScheme ? 'fallback' : 'live';

      if (source) {
        source.last_fetched_at = now;
        source.updated_at = now;
      }
      const existingFirst = materials.find((m) => m.source_id === sourceId) ?? materials[0];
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

      const dedupDetails: DedupDetailItem[] = [
        {
          title: existingFirst?.title ?? '既有文章（带 utm_source 追踪参数）',
          url: `${existingFirst?.url || 'https://example.com/post-1'}?utm_source=rss&ref=feed`,
          reason: 'url',
          similarity: null,
          matched_title: existingFirst?.title ?? '既有入库素材',
        },
        {
          title: `${(existingFirst?.title ?? 'AI 效率工作流').slice(0, 26)}（转载快讯版）`,
          url: `https://mirror.example.com/repost-${Date.now()}`,
          reason: 'title_similarity',
          similarity: 0.91,
          matched_title: existingFirst?.title ?? '既有入库素材',
        },
      ];

      const durationMs = 460;
      mockSourceHealthMap.set(sourceId, {
        last_status: isMockScheme ? 'fallback' : 'live',
        last_error: null,
        consecutive_failures: 0,
        last_duration_ms: durationMs,
        last_fetched_count: 3,
        last_inserted_count: 1,
        last_checked_at: now,
      });
      recordMockRun({
        timestamp: now,
        scope: 'single',
        source_id: sourceId,
        source_name: source?.name ?? `源 #${sourceId}`,
        fetch_mode: fetchMode,
        fetched_count: 3,
        inserted_count: 1,
        deduplicated_count: 2,
        duration_ms: durationMs,
        error_message: null,
      });

      return {
        source_id: sourceId,
        fetched_count: 3,
        inserted_count: 1,
        deduplicated_count: 2,
        url_dedup_count: 1,
        title_dedup_count: 1,
        fetch_mode: fetchMode,
        duration_ms: durationMs,
        dedup_details: dedupDetails,
        materials: [newMaterial],
        error_message: null,
      };
    },
    {
      method: 'POST',
    },
  );
}

export async function fetchAllSources(): Promise<ApiResult<EnhancedFetchResult>> {
  return apiRequestWithFallback<EnhancedFetchResult>(
    '/sources/fetch-all',
    () => {
      const sources = getMockSources();
      const materials = getMockMaterials();
      const now = new Date().toISOString();
      const activeRss = sources.filter((item) => item.is_active && item.source_type === 'rss');
      const createdList: Material[] = [];
      const dedupDetails: DedupDetailItem[] = [];
      const perResults: PerSourceFetchResult[] = [];

      activeRss.forEach((src, index) => {
        src.last_fetched_at = now;
        src.updated_at = now;
        const existing = materials.find((m) => m.source_id === src.id) ?? materials[0];
        let insertedHere = 0;
        let dedupHere = 0;
        if (index < 2) {
          const item: Material = {
            id: nextId(materials),
            source_id: src.id,
            title: `[批量抓取] ${src.name}：新一轮模型上下文与工具调用实测速报`,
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
          insertedHere = 1;
        }
        if (existing) {
          dedupDetails.push({
            title: existing.title,
            url: `${existing.url}?utm_medium=rss`,
            reason: index % 2 === 0 ? 'url' : 'title_similarity',
            similarity: index % 2 === 0 ? null : 0.89,
            matched_title: existing.title,
          });
          dedupHere = 1;
        }
        const mode: SingleFetchStatus = src.url.startsWith('mock://')
          ? 'fallback'
          : insertedHere === 0 && dedupHere === 0
            ? 'not_modified'
            : 'live';
        const duration = 350 + index * 110;
        mockSourceHealthMap.set(src.id, {
          last_status: mode,
          last_error: null,
          consecutive_failures: 0,
          last_duration_ms: duration,
          last_fetched_count: insertedHere + dedupHere,
          last_inserted_count: insertedHere,
          last_checked_at: now,
        });
        perResults.push({
          source_id: src.id,
          source_name: src.name,
          fetched_count: insertedHere + dedupHere,
          inserted_count: insertedHere,
          deduplicated_count: dedupHere,
          url_dedup_count: index % 2 === 0 ? dedupHere : 0,
          title_dedup_count: index % 2 === 0 ? 0 : dedupHere,
          fetch_mode: mode,
          error_message: null,
          duration_ms: duration,
        });
      });

      const urlDedupCount = dedupDetails.filter((d) => d.reason === 'url').length;
      const titleDedupCount = dedupDetails.filter((d) => d.reason === 'title_similarity').length;
      const totalDuration = 820;

      recordMockRun({
        timestamp: now,
        scope: 'fetch_all',
        source_id: null,
        source_name: `全部启用 RSS 源 (${activeRss.length})`,
        fetch_mode: 'live',
        fetched_count: createdList.length + dedupDetails.length,
        inserted_count: createdList.length,
        deduplicated_count: dedupDetails.length,
        duration_ms: totalDuration,
        error_message: null,
      });

      return {
        sources_processed: activeRss.length,
        failed_sources_count: 0,
        duration_ms: totalDuration,
        fetched_count: createdList.length + dedupDetails.length,
        inserted_count: createdList.length,
        deduplicated_count: dedupDetails.length,
        url_dedup_count: urlDedupCount,
        title_dedup_count: titleDedupCount,
        fetch_mode: 'live',
        dedup_details: dedupDetails,
        materials: createdList,
        results: perResults,
        error_message: null,
      };
    },
    {
      method: 'POST',
    },
  );
}

export async function fetchDueSources(): Promise<ApiResult<EnhancedFetchResult>> {
  return apiRequestWithFallback<EnhancedFetchResult>(
    '/sources/fetch-due',
    () => {
      const sources = getMockSources();
      const materials = getMockMaterials();
      const now = new Date().toISOString();
      const dueSources = sources.filter((src) => enrichMockSource(src).is_due);
      const createdList: Material[] = [];
      const dedupDetails: DedupDetailItem[] = [];
      const perResults: PerSourceFetchResult[] = [];

      dueSources.forEach((src, index) => {
        src.last_fetched_at = now;
        src.updated_at = now;
        const item: Material = {
          id: nextId(materials),
          source_id: src.id,
          title: `[到期自动抓取] ${src.name}：最新效率工作流与 Agent 实践观察`,
          url: `https://example.com/due/${src.id}/${Date.now() + index}`,
          summary: '按抓取周期到期自动触发拉取，已执行 URL 归一化与标题相似度去重。',
          content:
            '定时采集调度器按各源配置的抓取频率自动拉取更新，避免重复全量抓取造成的噪声与上游限流。',
          source_name: src.name,
          tags: [...src.tags],
          published_at: now,
          fetched_at: now,
          is_manual: false,
        };
        materials.unshift(item);
        createdList.push(item);

        const existing = materials.find((m) => m.source_id === src.id && m.id !== item.id);
        let dedupHere = 0;
        if (existing) {
          dedupDetails.push({
            title: existing.title,
            url: `${existing.url}?from=scheduler`,
            reason: 'url',
            similarity: null,
            matched_title: existing.title,
          });
          dedupHere = 1;
        }
        const duration = 410 + index * 90;
        mockSourceHealthMap.set(src.id, {
          last_status: 'live',
          last_error: null,
          consecutive_failures: 0,
          last_duration_ms: duration,
          last_fetched_count: 1 + dedupHere,
          last_inserted_count: 1,
          last_checked_at: now,
        });
        perResults.push({
          source_id: src.id,
          source_name: src.name,
          fetched_count: 1 + dedupHere,
          inserted_count: 1,
          deduplicated_count: dedupHere,
          url_dedup_count: dedupHere,
          title_dedup_count: 0,
          fetch_mode: 'live',
          error_message: null,
          duration_ms: duration,
        });
      });

      const summaryObj = {
        due_count: dueSources.length,
        sources_processed: dueSources.length,
        fetched_count: createdList.length + dedupDetails.length,
        inserted_count: createdList.length,
        deduplicated_count: dedupDetails.length,
        failed_sources_count: 0,
      };
      mockSchedulerState = {
        ...mockSchedulerState,
        due_sources_count: 0,
        last_run_at: now,
        last_run_summary: summaryObj,
      };

      recordMockRun({
        timestamp: now,
        scope: 'fetch_due',
        source_id: null,
        source_name: `到期 RSS 源 (${dueSources.length})`,
        fetch_mode: dueSources.length > 0 ? 'live' : 'not_modified',
        fetched_count: createdList.length + dedupDetails.length,
        inserted_count: createdList.length,
        deduplicated_count: dedupDetails.length,
        duration_ms: 520,
        error_message: null,
      });

      return {
        due_count: dueSources.length,
        sources_processed: dueSources.length,
        failed_sources_count: 0,
        duration_ms: 520,
        fetched_count: createdList.length + dedupDetails.length,
        inserted_count: createdList.length,
        deduplicated_count: dedupDetails.length,
        url_dedup_count: dedupDetails.length,
        title_dedup_count: 0,
        fetch_mode: dueSources.length > 0 ? 'live' : 'not_modified',
        dedup_details: dedupDetails,
        materials: createdList,
        results: perResults,
        error_message: null,
      };
    },
    {
      method: 'POST',
    },
  );
}

export async function getSchedulerStatus(): Promise<ApiResult<SchedulerStatus>> {
  return apiRequestWithFallback<SchedulerStatus>('/sources/scheduler/status', () => ({
    ...mockSchedulerState,
    due_sources_count: countMockDueSources(),
  }));
}

export async function toggleScheduler(payload: {
  enabled: boolean;
  tick_seconds?: number;
}): Promise<ApiResult<SchedulerStatus>> {
  return apiRequestWithFallback<SchedulerStatus>(
    '/sources/scheduler/toggle',
    () => {
      mockSchedulerState = {
        ...mockSchedulerState,
        enabled: payload.enabled,
        tick_seconds: payload.tick_seconds ?? mockSchedulerState.tick_seconds,
        due_sources_count: countMockDueSources(),
      };
      return { ...mockSchedulerState };
    },
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function listMaterials(
  params?: ListMaterialsParams,
): Promise<ApiResult<Material[]>> {
  const search = new URLSearchParams();
  if (params?.sourceId != null) {
    search.set('source_id', String(params.sourceId));
  }
  if (params?.q && params.q.trim()) {
    search.set('q', params.q.trim());
  }
  if (params?.tag && params.tag.trim()) {
    search.set('tag', params.tag.trim());
  }
  if (params?.hours != null && params.hours > 0) {
    search.set('hours', String(params.hours));
  }
  if (params?.onlyManual) {
    search.set('only_manual', 'true');
  }
  search.set('include_content', params?.includeContent === true ? 'true' : 'false');
  const queryStr = search.toString();
  const path = queryStr ? `/sources/materials?${queryStr}` : '/sources/materials';

  return apiRequestWithFallback<Material[]>(path, () => {
    const keyword = params?.q?.trim().toLowerCase() ?? '';
    const tagFilter = params?.tag?.trim().toLowerCase() ?? '';
    const cutoffMs =
      params?.hours != null && params.hours > 0 ? Date.now() - params.hours * 3_600_000 : null;

    return getMockMaterials()
      .filter((item) => {
        if (params?.onlyManual && !item.is_manual && item.source_id !== null) {
          return false;
        }
        if (params?.sourceId != null && item.source_id !== params.sourceId) {
          return false;
        }
        if (tagFilter && !item.tags.some((t) => t.toLowerCase() === tagFilter)) {
          return false;
        }
        if (cutoffMs !== null) {
          const itemTime = new Date(item.fetched_at).getTime();
          if (!Number.isNaN(itemTime) && itemTime < cutoffMs) {
            return false;
          }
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

export async function parseWebpageUrl(url: string): Promise<ApiResult<ParseUrlResult>> {
  return apiRequestWithFallback<ParseUrlResult>(
    '/sources/materials/parse-url',
    () => {
      const trimmed = url.trim();
      if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
        return {
          success: false,
          url: trimmed,
          title: '',
          summary: '',
          content: '',
          source_name: '',
          suggested_tags: [],
          error: '请输入有效的 http:// 或 https:// 网页链接',
        };
      }
      const domain = extractDomain(trimmed);
      return {
        success: true,
        url: trimmed,
        title: `【网页解析示例】来自 ${domain} 的一线 AI 实践拆解`,
        summary:
          '演示模式已自动提取网页标题、正文主体段落、来源域名与候选标签；连接在线后端后将实时抓取并解析真实网页 HTML（支持公众号正文提取）。',
        content:
          `原始链接：${trimmed}\n\n1. 核心事实：团队通过建立“信源采集 → 去重素材池 → 结构化模板 → 人工精修”四步流水线，将每周图文产出稳定在 5 篇以上。\n\n2. 关键经验：在非 RSS 场景（如邮件 Newsletter、公众号网页或行业研报页）下，使用网页链接自动解析 + 手动正文补录，可确保每篇成稿都具备可溯源的一手事实依据。`,
        source_name: domain || '网页解析',
        suggested_tags: ['网页解析', 'AI工作流', '一手观察'],
        error: null,
      };
    },
    {
      method: 'POST',
      body: JSON.stringify({ url }),
    },
  );
}

export async function getMaterialDetail(
  materialId: number,
): Promise<ApiResult<Material>> {
  return apiRequestWithFallback<Material>(
    `/sources/materials/${materialId}`,
    () => {
      const found = getMockMaterials().find((item) => item.id === materialId);
      if (!found) {
        throw new Error(`未找到 ID 为 ${materialId} 的素材`);
      }
      return { ...found, tags: [...found.tags] };
    },
  );
}

export async function createManualMaterial(
  payload: ManualMaterialPayload,
): Promise<ApiResult<EnhancedManualMaterialResult>> {
  return apiRequestWithFallback<EnhancedManualMaterialResult>(
    '/sources/materials/manual',
    () => {
      const materials = getMockMaterials();
      const normUrl = normalizeUrlForMock(payload.url);

      if (normUrl) {
        const urlMatch = materials.find(
          (item) => item.url && normalizeUrlForMock(item.url) === normUrl,
        );
        if (urlMatch) {
          return {
            material: urlMatch,
            created_topic_id: payload.create_topic_directly ? 1 : null,
            deduplicated: true,
            dedup_reason: 'url',
            dedup_similarity: null,
            matched_title: urlMatch.title,
          };
        }
      }

      if (payload.title.trim()) {
        for (const item of materials) {
          const sim = calcTitleSimilarity(payload.title, item.title);
          if (sim >= 0.85) {
            return {
              material: item,
              created_topic_id: payload.create_topic_directly ? 1 : null,
              deduplicated: true,
              dedup_reason: 'title_similarity',
              dedup_similarity: Number(sim.toFixed(2)),
              matched_title: item.title,
            };
          }
        }
      }

      const now = new Date().toISOString();
      const resolvedTitle =
        payload.title.trim() ||
        `来自 ${extractDomain(payload.url) || '网页链接'} 的手动补料素材`;
      const contentBody =
        payload.content.trim() ||
        `来自链接 ${payload.url.trim()} 的手动补料素材，请在成稿工作台核验原文事实。`;
      const summary =
        payload.summary && payload.summary.trim().length > 0
          ? payload.summary.trim()
          : contentBody.slice(0, 120);

      const created: Material = {
        id: nextId(materials),
        source_id: null,
        title: resolvedTitle,
        url: payload.url.trim(),
        summary,
        content: contentBody,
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
        deduplicated: false,
        dedup_reason: null,
        dedup_similarity: null,
        matched_title: null,
      };
    },
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function updateMaterial(
  materialId: number,
  payload: MaterialUpdatePayload,
): Promise<ApiResult<Material>> {
  return apiRequestWithFallback<Material>(
    `/sources/materials/${materialId}`,
    () => {
      const store = getMockMaterials();
      const idx = store.findIndex((item) => item.id === materialId);
      if (idx < 0) {
        throw new Error(`未找到 ID 为 ${materialId} 的素材`);
      }
      const existing = store[idx];
      const updated: Material = {
        ...existing,
        title: payload.title !== undefined ? payload.title.trim() : existing.title,
        url: payload.url !== undefined ? payload.url.trim() : existing.url,
        summary: payload.summary !== undefined ? payload.summary.trim() : existing.summary,
        content: payload.content !== undefined ? payload.content.trim() : existing.content,
        source_name:
          payload.source_name !== undefined ? payload.source_name.trim() : existing.source_name,
        tags: payload.tags !== undefined ? [...payload.tags] : existing.tags,
      };
      store[idx] = updated;
      return updated;
    },
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  );
}

export async function enrichMaterialContent(
  materialId: number,
): Promise<ApiResult<EnrichMaterialResult>> {
  return apiRequestWithFallback<EnrichMaterialResult>(
    `/sources/materials/${materialId}/enrich-content`,
    () => {
      const store = getMockMaterials();
      const target = store.find((item) => item.id === materialId);
      if (!target) {
        throw new Error(`未找到 ID 为 ${materialId} 的素材`);
      }
      if (!target.url) {
        return {
          material: target,
          enriched: false,
          added_chars: 0,
          error: '该素材未配置原文 URL，无法抓取全文',
        };
      }
      const extraText =
        '\n\n【全文补全段落】结合原文完整上下文补充：作者列出了详细的实测步骤、参数配置与成本对比，强调在生产环境中应保留人工核验与引用溯源机制，避免盲目全自动生成带来的事实偏差。';
      const beforeLen = target.content.length;
      target.content = `${target.content}${extraText}`;
      const addedChars = target.content.length - beforeLen;
      return {
        material: { ...target },
        enriched: true,
        added_chars: addedChars,
        error: null,
      };
    },
    {
      method: 'POST',
    },
  );
}

export async function deleteMaterial(
  materialId: number,
): Promise<ApiResult<{ deleted: boolean; id: number }>> {
  return apiRequestWithFallback<{ deleted: boolean; id: number }>(
    `/sources/materials/${materialId}`,
    () => {
      const store = getMockMaterials();
      const idx = store.findIndex((item) => item.id === materialId);
      if (idx >= 0) {
        store.splice(idx, 1);
      }
      return { deleted: true, id: materialId };
    },
    {
      method: 'DELETE',
    },
  );
}

export async function convertMaterialToTopic(
  materialId: number,
): Promise<ApiResult<MaterialToTopicResult>> {
  return apiRequestWithFallback<MaterialToTopicResult>(
    `/sources/materials/${materialId}/to-topic`,
    () => {
      const found = getMockMaterials().find((item) => item.id === materialId);
      return {
        topic_id: 1,
        material_id: materialId,
        title: found?.title ?? `素材 #${materialId}`,
      };
    },
    {
      method: 'POST',
    },
  );
}
