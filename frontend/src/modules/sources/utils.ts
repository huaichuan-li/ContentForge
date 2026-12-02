import type { DedupReason, FetchMode, RecommendedFeedPreset } from './types';

export const RECOMMENDED_RSS_PRESETS: RecommendedFeedPreset[] = [
  {
    name: 'OpenAI News',
    url: 'https://openai.com/news/rss.xml',
    tags: ['大模型', '模型发布', 'Agent'],
    ip_topic: 'AI 提效实战派',
    weight: 10,
    fetch_interval_minutes: 180,
    description: '一手模型发布与安全研究公告',
  },
  {
    name: 'Anthropic News',
    url: 'https://www.anthropic.com/news/rss.xml',
    tags: ['Agent', 'MCP', '编程助手'],
    ip_topic: 'AI 提效实战派',
    weight: 9,
    fetch_interval_minutes: 240,
    description: 'Claude、MCP 与工程实践更新',
  },
  {
    name: 'Hacker News · AI',
    url: 'https://hnrss.org/newest?q=LLM+OR+Agent',
    tags: ['开源', '工程实战', '开发者'],
    ip_topic: 'AI 提效实战派',
    weight: 7,
    fetch_interval_minutes: 180,
    description: '一线开发者实时讨论与开源项目',
  },
  {
    name: '少数派 · 效率工作流',
    url: 'https://sspai.com/feed',
    tags: ['效率工具', '实测', '工作流'],
    ip_topic: 'AI 提效实战派',
    weight: 8,
    fetch_interval_minutes: 360,
    description: '中文效率工具测评与个人工作流',
  },
];

export const TIME_WINDOW_OPTIONS: Array<{ label: string; hours: number | null; hint?: string }> = [
  { label: '全部时间', hours: null },
  { label: '近 24 小时', hours: 24 },
  { label: '近 48 小时（聚类窗口）', hours: 48, hint: '对齐模块 2 AI 聚类范围' },
  { label: '近 7 天', hours: 168 },
];

export const SCHEDULER_TICK_OPTIONS: Array<{ seconds: number; label: string }> = [
  { seconds: 300, label: '每 5 分钟检查' },
  { seconds: 900, label: '每 15 分钟检查' },
  { seconds: 1800, label: '每 30 分钟检查' },
  { seconds: 3600, label: '每 60 分钟检查' },
];

export function formatDateTime(iso: string | null | undefined, emptyText = '尚未抓取'): string {
  if (!iso) return emptyText;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function formatShortDateTime(iso: string | null | undefined, emptyText = '--'): string {
  if (!iso) return emptyText;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}`;
}

export function formatInterval(minutes: number): string {
  if (minutes <= 0) return '仅手动';
  if (minutes < 60) return `每 ${minutes} 分钟`;
  const hours = minutes / 60;
  if (Number.isInteger(hours)) {
    if (hours === 24) return '每日 1 次';
    return `每 ${hours} 小时`;
  }
  return `每 ${minutes} 分钟`;
}

export function parseTagsInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[,，、\s]+/)
        .map((item) => item.trim())
        .filter((item) => item.length > 0),
    ),
  );
}

export function formatTagsInput(tags: readonly string[]): string {
  return tags.join(', ');
}

export function extractDomain(url: string): string {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function formatFetchModeLabel(mode?: FetchMode): {
  label: string;
  variant: 'emerald' | 'sky' | 'amber';
} {
  if (mode === 'live') {
    return { label: '实时 RSS 抓取', variant: 'emerald' };
  }
  if (mode === 'mixed') {
    return { label: '混合模式（实时 + 兜底）', variant: 'sky' };
  }
  return { label: '离线 / 兜底示例', variant: 'amber' };
}

export function formatDedupReason(
  reason: DedupReason | null | undefined,
  similarity?: number | null,
): string {
  if (reason === 'url') {
    return 'URL 完全 / 追踪参数归一命中';
  }
  if (reason === 'title_similarity') {
    const pct =
      typeof similarity === 'number' && !Number.isNaN(similarity)
        ? `${Math.round(similarity * 100)}%`
        : '≥85%';
    return `标题相似度 ${pct} 命中`;
  }
  return '去重规则命中';
}

export function formatSchedulerSummary(
  summary: string | Record<string, unknown> | null | undefined,
): string | null {
  if (!summary) return null;
  if (typeof summary === 'string') return summary;
  const due = typeof summary.due_count === 'number' ? summary.due_count : null;
  const inserted = typeof summary.inserted_count === 'number' ? summary.inserted_count : null;
  const dedup =
    typeof summary.deduplicated_count === 'number' ? summary.deduplicated_count : null;
  const fetched = typeof summary.fetched_count === 'number' ? summary.fetched_count : null;
  if (inserted !== null && dedup !== null) {
    const parts: string[] = [];
    if (due !== null) parts.push(`到期 ${due} 源`);
    if (fetched !== null) parts.push(`扫描 ${fetched} 条`);
    parts.push(`新增 ${inserted} 条`);
    parts.push(`去重 ${dedup} 条`);
    return parts.join(' · ');
  }
  if (typeof summary.message === 'string') return summary.message;
  return null;
}

export function extractFirstNonEmptyLine(text: string): string {
  const line = text
    .split(/\r?\n/)
    .map((l) => l.replace(/^#+\s*/, '').trim())
    .find((l) => l.length > 0);
  return line ? line.slice(0, 100) : '';
}
