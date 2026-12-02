import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Filter,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Badge, Card } from '@/shared/components/ui';
import type { EnhancedFetchResult } from './types';
import { formatDedupReason, formatFetchModeLabel } from './utils';

export interface FetchSummaryState {
  title: string;
  result: EnhancedFetchResult;
}

interface FetchSummaryCardProps {
  summary: FetchSummaryState;
  onDismiss: () => void;
}

export function FetchSummaryCard({ summary, onDismiss }: FetchSummaryCardProps) {
  const [detailsExpanded, setDetailsExpanded] = useState(false);

  const { title, result } = summary;
  const modeInfo = formatFetchModeLabel(result.fetch_mode);
  const dedupDetails = result.dedup_details ?? [];

  const urlDedupCount =
    result.url_dedup_count ??
    dedupDetails.filter((item) => item.reason === 'url').length;
  const titleDedupCount =
    result.title_dedup_count ??
    dedupDetails.filter((item) => item.reason === 'title_similarity').length;
  const totalDedup = result.deduplicated_count ?? urlDedupCount + titleDedupCount;

  return (
    <Card padding="sm" className="border-emerald-200/90 bg-emerald-50/40">
      <div className="space-y-3">
        {/* 顶栏 */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            <span className="text-sm font-semibold text-slate-900">{title}</span>
            <Badge variant={modeInfo.variant} dot>
              {modeInfo.label}
            </Badge>
            {typeof result.sources_processed === 'number' ? (
              <Badge variant="slate">处理 {result.sources_processed} 个源</Badge>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="关闭抓取汇总"
            className="rounded-md p-1 text-slate-400 transition-colors hover:bg-white hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 核心指标四宫格 */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-200/80 bg-white px-3 py-2">
            <div className="text-[11px] text-slate-500">共扫描条目</div>
            <div className="mt-0.5 text-base font-semibold tabular-nums text-slate-900">
              {result.fetched_count} <span className="text-xs font-normal text-slate-400">条</span>
            </div>
          </div>

          <div className="rounded-lg border border-emerald-200/80 bg-white px-3 py-2">
            <div className="text-[11px] text-emerald-700">新增入库</div>
            <div className="mt-0.5 text-base font-semibold tabular-nums text-emerald-700">
              {result.inserted_count} <span className="text-xs font-normal text-emerald-500">条</span>
            </div>
          </div>

          <div className="rounded-lg border border-indigo-200/70 bg-white px-3 py-2">
            <div className="text-[11px] text-indigo-700">URL 去重过滤</div>
            <div className="mt-0.5 text-base font-semibold tabular-nums text-indigo-700">
              {urlDedupCount} <span className="text-xs font-normal text-indigo-400">条</span>
            </div>
          </div>

          <div className="rounded-lg border border-amber-200/80 bg-white px-3 py-2">
            <div className="text-[11px] text-amber-700">标题相似去重</div>
            <div className="mt-0.5 text-base font-semibold tabular-nums text-amber-700">
              {titleDedupCount} <span className="text-xs font-normal text-amber-500">条</span>
            </div>
          </div>
        </div>

        {result.error_message ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-800">
            抓取备注：{result.error_message}
          </p>
        ) : null}

        {/* 可展开的去重过滤明细 */}
        {dedupDetails.length > 0 ? (
          <div className="rounded-lg border border-slate-200/90 bg-white">
            <button
              type="button"
              onClick={() => setDetailsExpanded((prev) => !prev)}
              className="flex w-full items-center justify-between px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                查看去重过滤明细（共跳过 {totalDedup} 条，展示前 {dedupDetails.length} 条）
              </span>
              {detailsExpanded ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {detailsExpanded ? (
              <div className="divide-y divide-slate-100 border-t border-slate-100 px-3 py-1">
                {dedupDetails.map((item, idx) => (
                  <div
                    key={`${item.url}-${idx}`}
                    className="flex flex-col gap-1 py-2 text-xs sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={item.reason === 'url' ? 'indigo' : 'amber'}>
                          <Filter className="h-3 w-3" />
                          {formatDedupReason(item.reason, item.similarity)}
                        </Badge>
                        <span className="font-medium text-slate-800">{item.title}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        命中既有素材：
                        <span className="font-medium text-slate-700">
                          「{item.matched_title || '已入库记录'}」
                        </span>
                      </div>
                    </div>

                    {item.url ? (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 self-start text-[11px] text-indigo-600 hover:underline"
                      >
                        原链接
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : totalDedup === 0 && result.fetched_count === 0 ? (
          <p className="text-xs text-slate-500">当前没有需要处理的新条目或到期源。</p>
        ) : null}
      </div>
    </Card>
  );
}
