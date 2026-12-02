import type { TopicStatus } from '@/shared/types';

export function formatShortDateTime(iso: string | null | undefined): string {
  if (!iso) return '时间未知';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}`;
}

export function getStatusFilterOptions(): Array<{ value: TopicStatus | 'all'; label: string }> {
  return [
    { value: 'all', label: '全部简报' },
    { value: 'pending', label: '待选' },
    { value: 'starred', label: '已标星' },
    { value: 'selected', label: '已选定' },
    { value: 'drafted', label: '已成稿' },
    { value: 'ignored', label: '已忽略' },
  ];
}

export function getScoreLevelLabel(score: number): string {
  if (score >= 85) return '高优';
  if (score >= 70) return '推荐';
  return '常规';
}

export function extractHost(url: string): string {
  if (!url) return '站内录入';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
