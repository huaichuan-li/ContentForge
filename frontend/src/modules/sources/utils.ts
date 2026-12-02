export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '尚未抓取';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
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
