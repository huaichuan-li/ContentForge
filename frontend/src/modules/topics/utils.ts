import type {
  TopicBriefing,
  TopicDimensionScores,
  TopicStatus,
} from '@/shared/types';

export type TopicDeskFilter = 'writable' | 'starred' | 'drafted' | 'ignored' | 'all';

export type TopicRecommendationSort =
  | 'balanced'
  | 'diversity'
  | 'timeliness'
  | 'relevance'
  | 'depth'
  | 'heat';

export const TOPIC_RECOMMENDATION_LENSES: Array<{
  value: TopicRecommendationSort;
  label: string;
  hint: string;
}> = [
  { value: 'balanced', label: '综合多维', hint: '综合热度、时效、契合度、扎实度与模板表现' },
  { value: 'diversity', label: '多维互补', hint: '优先排开不同角度，避免选题同质化' },
  { value: 'timeliness', label: '抢时效', hint: '按最新窗口期从高到低推荐' },
  { value: 'relevance', label: '强契合', hint: '按本账号定位与关键词命中排序' },
  { value: 'depth', label: '深度扎实', hint: '优先多源交叉印证的长文素材包' },
  { value: 'heat', label: '高热度', hint: '按原始全网讨论热度排序' },
];

export interface ResolvedTopicRecommendation {
  compositeScore: number;
  dimension: string;
  label: string;
  reason: string;
  scores: TopicDimensionScores;
}

export function resolveTopicRecommendation(
  topic: TopicBriefing,
): ResolvedTopicRecommendation {
  if (
    typeof topic.composite_score === 'number' &&
    topic.dimension_scores &&
    topic.recommendation_label &&
    topic.recommendation_reason &&
    topic.recommendation_dimension
  ) {
    return {
      compositeScore: topic.composite_score,
      dimension: topic.recommendation_dimension,
      label: topic.recommendation_label,
      reason: topic.recommendation_reason,
      scores: topic.dimension_scores,
    };
  }

  const heat = Math.max(0, Math.min(100, Math.round(topic.heat_score)));
  const timeliness = Math.max(0, Math.min(100, Math.round(topic.timeliness_score)));
  const relevance = Math.max(0, Math.min(100, Math.round(topic.relevance_score)));
  const mats = topic.materials ?? [];
  const matCount = Math.max(topic.source_count, mats.length, 1);
  const distinctSources = new Set(
    mats.map((m) => (m.source_name || '').trim()).filter(Boolean),
  ).size;
  const totalChars = mats.reduce(
    (sum, m) => sum + (m.content || m.summary || '').length,
    0,
  );
  const depth = Math.max(
    25,
    Math.min(
      100,
      Math.min(35, matCount * 12) +
        Math.min(25, Math.max(1, distinctSources) * 12) +
        Math.min(40, Math.round(Math.min(1800, totalChars) / 45)),
    ),
  );
  const trackRecord = 65;
  const bonus = topic.is_manual || topic.status === 'starred' ? 4 : 0;
  const compositeScore = Math.min(
    100,
    Math.round(
      0.28 * heat +
        0.24 * timeliness +
        0.26 * relevance +
        0.14 * depth +
        0.08 * trackRecord,
    ) + bonus,
  );

  const cat = topic.recommended_template_category;
  let dimension = 'ip_fit';
  let label = '强契合 · IP 必写';
  let reason = `IP 契合 ${relevance} 分 · 热度 ${heat} 分，高度贴合定位`;

  if (cat === 'opinion_clash') {
    dimension = 'debate';
    label = '高互动 · 争议观点';
    reason = `存在正反立场张力 · 契合 ${relevance} 分，适合引发评论讨论`;
  } else if (cat === 'tool_review') {
    dimension = 'practical';
    label = '可落地 · 工具实操';
    reason = `关联 ${matCount} 份实测素材 · 扎实度 ${depth} 分，适合高收藏教程`;
  } else if (
    timeliness >= 84 &&
    (cat === 'quick_comment' || timeliness >= Math.max(relevance, depth))
  ) {
    dimension = 'breaking';
    label = '抢时效 · 热点快评';
    reason = `时效 ${timeliness} 分 · 热度 ${heat} 分，趁窗口期快速抢发`;
  } else if (depth >= 76 && (cat === 'deep_dive' || depth >= relevance)) {
    dimension = 'deep_value';
    label = '高收藏 · 深度扎实';
    reason = `${matCount} 份来源交叉印证 · 扎实度 ${depth} 分，适合深拆长文`;
  }

  return {
    compositeScore,
    dimension,
    label,
    reason,
    scores: {
      heat,
      timeliness,
      relevance,
      depth,
      track_record: trackRecord,
    },
  };
}

export function sortTopicsByLens(
  items: TopicBriefing[],
  lens: TopicRecommendationSort,
): TopicBriefing[] {
  if (lens === 'heat') {
    return [...items].sort((a, b) => b.heat_score - a.heat_score || b.id - a.id);
  }
  if (lens === 'timeliness') {
    return [...items].sort(
      (a, b) =>
        b.timeliness_score - a.timeliness_score ||
        resolveTopicRecommendation(b).compositeScore -
          resolveTopicRecommendation(a).compositeScore ||
        b.id - a.id,
    );
  }
  if (lens === 'relevance') {
    return [...items].sort(
      (a, b) =>
        b.relevance_score - a.relevance_score ||
        resolveTopicRecommendation(b).compositeScore -
          resolveTopicRecommendation(a).compositeScore ||
        b.id - a.id,
    );
  }
  if (lens === 'depth') {
    return [...items].sort(
      (a, b) =>
        resolveTopicRecommendation(b).scores.depth -
          resolveTopicRecommendation(a).scores.depth ||
        resolveTopicRecommendation(b).compositeScore -
          resolveTopicRecommendation(a).compositeScore ||
        b.id - a.id,
    );
  }
  if (lens === 'balanced') {
    return [...items].sort(
      (a, b) =>
        resolveTopicRecommendation(b).compositeScore -
          resolveTopicRecommendation(a).compositeScore ||
        b.heat_score - a.heat_score ||
        b.id - a.id,
    );
  }

  // diversity: interleave strongest topics across distinct editorial angles
  const ordered = [...items].sort(
    (a, b) =>
      resolveTopicRecommendation(b).compositeScore -
        resolveTopicRecommendation(a).compositeScore ||
      b.heat_score - a.heat_score ||
      b.id - a.id,
  );
  const buckets = new Map<string, TopicBriefing[]>();
  const dimOrder: string[] = [];
  for (const item of ordered) {
    const dim = resolveTopicRecommendation(item).dimension;
    if (!buckets.has(dim)) {
      buckets.set(dim, []);
      dimOrder.push(dim);
    }
    buckets.get(dim)?.push(item);
  }
  const result: TopicBriefing[] = [];
  while (result.length < ordered.length) {
    let progressed = false;
    for (const dim of dimOrder) {
      const nextItem = buckets.get(dim)?.shift();
      if (nextItem) {
        result.push(nextItem);
        progressed = true;
      }
    }
    if (!progressed) break;
  }
  return result;
}

export function formatShortDateTime(iso: string | null | undefined): string {
  if (!iso) return '时间未知';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}`;
}

export function getDeskFilterOptions(): Array<{ value: TopicDeskFilter; label: string }> {
  return [
    { value: 'writable', label: '今日可写' },
    { value: 'starred', label: '已标星' },
    { value: 'drafted', label: '已成稿' },
    { value: 'ignored', label: '已忽略' },
    { value: 'all', label: '全部' },
  ];
}

export function isWritableStatus(status: TopicStatus): boolean {
  return status === 'pending' || status === 'starred' || status === 'selected';
}

export function matchesDeskFilter(topic: TopicBriefing, filter: TopicDeskFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'writable') return isWritableStatus(topic.status);
  return topic.status === filter;
}

export function extractHost(url: string): string {
  if (!url) return '站内录入';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function detectUrlInInput(raw: string): { url: string | null; remainder: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { url: null, remainder: '' };

  const match = trimmed.match(/https?:\/\/[^\s<>"']+/i);
  if (!match) {
    return { url: null, remainder: trimmed };
  }
  const url = match[0].replace(/[),.;，。；！!？?]+$/, '');
  const remainder = trimmed.replace(match[0], '').trim();
  return { url, remainder };
}

export function extractIdeaTitle(raw: string): string {
  const firstLine = raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^#+\s*/, '').trim())
    .find((line) => line.length > 0);
  if (!firstLine) return '临时灵感选题';
  return firstLine.length > 60 ? `${firstLine.slice(0, 60)}…` : firstLine;
}

export function formatChineseToday(): string {
  const now = new Date();
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return `${now.getMonth() + 1} 月 ${now.getDate()} 日 · ${weekdays[now.getDay()]}`;
}
