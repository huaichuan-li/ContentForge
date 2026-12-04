import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Filter,
  ListChecks,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Badge, Card } from '@/shared/components/ui';
import type { EnhancedFetchResult, FetchMode } from './types';
import {
  formatDedupReason,
  formatDurationMs,
  formatFetchModeLabel,
} from './utils';

export interface FetchSummaryState {
  title: string;
  result: EnhancedFetchResult;
}

interface FetchSummaryCardProps {
  summary: FetchSummaryState;
  onDismiss: () => void;
}

function getCardToneClasses(mode: FetchMode, hasFailures: boolean): string {
  if (mode === 'failed' || (mode === 'mixed' && hasFailures)) {
    return 'border-[#dec7ba] bg-[#f7f0eb]';
  }
  return 'border-[#d1d1cd] bg-[#fdfbfa]';
}

export function FetchSummaryCard({ summary, onDismiss }: FetchSummaryCardProps) {
  const { title, result } = summary;
  const fetchMode = result.fetch_mode ?? 'live';
  const perSourceResults = result.results ?? [];
  const hasFailures =
    fetchMode === 'failed' ||
    (result.failed_sources_count ?? 0) > 0 ||
    perSourceResults.some((item) => item.fetch_mode === 'failed');

  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [perSourceExpanded, setPerSourceExpanded] = useState(
    hasFailures && perSourceResults.length > 0,
  );

  useEffect(() => {
    setDetailsExpanded(false);
    setPerSourceExpanded(hasFailures && perSourceResults.length > 0);
  }, [summary, hasFailures, perSourceResults.length]);

  const modeInfo = formatFetchModeLabel(fetchMode, hasFailures);
  const dedupDetails = result.dedup_details ?? [];

  const urlDedupCount =
    result.url_dedup_count ??
    dedupDetails.filter((item) => item.reason === 'url').length;
  const titleDedupCount =
    result.title_dedup_count ??
    dedupDetails.filter((item) => item.reason === 'title_similarity').length;
  const totalDedup = result.deduplicated_count ?? urlDedupCount + titleDedupCount;
  const failedSourcesCount =
    result.failed_sources_count ??
    perSourceResults.filter((item) => item.fetch_mode === 'failed').length;
  const durationLabel = formatDurationMs(result.duration_ms);

  return (
    <Card padding="sm" className={getCardToneClasses(fetchMode, hasFailures)}>
      <div className="space-y-3">
        {/* 顶栏 */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {fetchMode === 'failed' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-[#9a3412]" />
            ) : fetchMode === 'mixed' && hasFailures ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#9a3412]" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#27251e]" />
            )}

            <span className="text-[14px] font-medium text-[#27251e]">{title}</span>
            <Badge variant={modeInfo.variant}>{modeInfo.label}</Badge>

            {typeof result.sources_processed === 'number' ? (
              <Badge variant="slate">处理 {result.sources_processed} 个源</Badge>
            ) : null}

            {failedSourcesCount > 0 ? (
              <Badge variant="rose">失败 {failedSourcesCount} 个源</Badge>
            ) : null}

            {durationLabel ? (
              <span className="inline-flex items-center gap-1 text-[12px] text-[#92918b]">
                <Clock className="h-3 w-3" />
                {durationLabel}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="关闭抓取汇总"
            className="rounded-[6px] p-1 text-[#92918b] transition-colors hover:bg-[#f2efe9] hover:text-[#27251e]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 失败模式诚实报错横幅（克制锈红，明确未写入假数据） */}
        {fetchMode === 'failed' ? (
          <div className="space-y-1 rounded-[12px] border border-[#dec7ba] bg-[#fdfbfa] px-3.5 py-2.5 text-[12px] text-[#9a3412]">
            <p className="font-medium">
              抓取失败原因：{result.error_message || '目标地址不可达、超时或返回了非法的 RSS/Atom 格式。'}
            </p>
            <p className="text-[#72706b]">
              系统严格拒绝伪造数据，本次未向素材池写入任何假条目（新增入库 0 条）。建议先点击「编辑 → 测试连通并预览」排查链接或网络代理。
            </p>
          </div>
        ) : null}

        {/* 304 缓存命中说明 */}
        {fetchMode === 'not_modified' ? (
          <div className="rounded-[12px] border border-[#e5e3de] bg-[#faf8f5] px-3.5 py-2 text-[12px] text-[#72706b]">
            目标源响应 <span className="font-medium text-[#27251e]">HTTP 304 Not Modified</span>
            （ETag / Last-Modified 缓存命中），自上次抓取后暂无新发布内容，已跳过重复解析。
          </div>
        ) : null}

        {/* 核心指标四宫格 */}
        {fetchMode !== 'failed' ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-[12px] border border-[#e5e3de] bg-[#faf8f5] px-3 py-2">
              <div className="text-[11px] text-[#92918b]">共扫描条目</div>
              <div className="mt-0.5 text-[16px] font-medium tabular-nums text-[#27251e]">
                {result.fetched_count}{' '}
                <span className="text-[12px] font-normal text-[#92918b]">条</span>
              </div>
            </div>

            <div className="rounded-[12px] border border-[#e5e3de] bg-[#faf8f5] px-3 py-2">
              <div className="text-[11px] text-[#72706b]">新增入库</div>
              <div className="mt-0.5 text-[16px] font-medium tabular-nums text-[#27251e]">
                {result.inserted_count}{' '}
                <span className="text-[12px] font-normal text-[#92918b]">条</span>
              </div>
            </div>

            <div className="rounded-[12px] border border-[#e5e3de] bg-[#faf8f5] px-3 py-2">
              <div className="text-[11px] text-[#92918b]">URL 去重过滤</div>
              <div className="mt-0.5 text-[16px] font-medium tabular-nums text-[#27251e]">
                {urlDedupCount} <span className="text-[12px] font-normal text-[#92918b]">条</span>
              </div>
            </div>

            <div className="rounded-[12px] border border-[#e5e3de] bg-[#faf8f5] px-3 py-2">
              <div className="text-[11px] text-[#92918b]">标题相似去重</div>
              <div className="mt-0.5 text-[16px] font-medium tabular-nums text-[#27251e]">
                {titleDedupCount} <span className="text-[12px] font-normal text-[#92918b]">条</span>
              </div>
            </div>
          </div>
        ) : null}

        {fetchMode !== 'failed' && result.error_message ? (
          <p className="rounded-[12px] border border-[#dec7ba] bg-[#f7f0eb] px-3 py-2 text-[12px] text-[#9a3412]">
            抓取备注：{result.error_message}
          </p>
        ) : null}

        {/* 批量抓取分源结果表 */}
        {perSourceResults.length > 0 ? (
          <div className="rounded-[12px] border border-[#e5e3de] bg-[#fdfbfa]">
            <button
              type="button"
              onClick={() => setPerSourceExpanded((prev) => !prev)}
              className="flex w-full items-center justify-between px-3 py-2 text-[12px] font-medium text-[#27251e] hover:bg-[#f4f1ea]"
            >
              <span className="inline-flex items-center gap-1.5">
                <ListChecks className="h-3.5 w-3.5 text-[#72706b]" />
                查看各订阅源抓取明细（共 {perSourceResults.length} 个源
                {failedSourcesCount > 0 ? `，其中 ${failedSourcesCount} 个失败` : ''}）
              </span>
              {perSourceExpanded ? (
                <ChevronUp className="h-4 w-4 text-[#92918b]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#92918b]" />
              )}
            </button>

            {perSourceExpanded ? (
              <div className="overflow-x-auto border-t border-[#e5e3de]">
                <table className="min-w-full divide-y divide-[#e5e3de] text-[12px]">
                  <thead className="bg-[#f4f1ea] text-[#72706b]">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium">订阅源</th>
                      <th className="px-3 py-2 text-left font-medium">状态</th>
                      <th className="px-3 py-2 text-right font-medium">扫描 / 新增 / 去重</th>
                      <th className="px-3 py-2 text-right font-medium">耗时</th>
                      <th className="px-3 py-2 text-left font-medium">说明 / 错误原因</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e3de]">
                    {perSourceResults.map((row) => {
                      const rowMode = formatFetchModeLabel(row.fetch_mode);
                      return (
                        <tr
                          key={row.source_id}
                          className={row.fetch_mode === 'failed' ? 'bg-[#f7f0eb]/60' : undefined}
                        >
                          <td className="whitespace-nowrap px-3 py-2 font-medium text-[#27251e]">
                            {row.source_name}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2">
                            <Badge variant={rowMode.variant}>{rowMode.label}</Badge>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-[#72706b]">
                            {row.fetched_count} /{' '}
                            <span className="font-medium text-[#27251e]">{row.inserted_count}</span>{' '}
                            / {row.deduplicated_count}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-[#92918b]">
                            {formatDurationMs(row.duration_ms) || '--'}
                          </td>
                          <td className="px-3 py-2 text-[#72706b]">
                            {row.error_message ? (
                              <span className="text-[#9a3412]">{row.error_message}</span>
                            ) : row.fetch_mode === 'not_modified' ? (
                              <span>304 无更新</span>
                            ) : (
                              <span className="text-[#92918b]">正常</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* 可展开的去重过滤明细 */}
        {dedupDetails.length > 0 ? (
          <div className="rounded-[12px] border border-[#e5e3de] bg-[#fdfbfa]">
            <button
              type="button"
              onClick={() => setDetailsExpanded((prev) => !prev)}
              className="flex w-full items-center justify-between px-3 py-2 text-[12px] font-medium text-[#27251e] hover:bg-[#f4f1ea]"
            >
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#72706b]" />
                查看去重过滤明细（共跳过 {totalDedup} 条，展示前 {dedupDetails.length} 条）
              </span>
              {detailsExpanded ? (
                <ChevronUp className="h-4 w-4 text-[#92918b]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#92918b]" />
              )}
            </button>

            {detailsExpanded ? (
              <div className="divide-y divide-[#e5e3de] border-t border-[#e5e3de] px-3 py-1">
                {dedupDetails.map((item, idx) => (
                  <div
                    key={`${item.url}-${idx}`}
                    className="flex flex-col gap-1 py-2 text-[12px] sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="slate">
                          <Filter className="h-3 w-3" />
                          {formatDedupReason(item.reason, item.similarity)}
                        </Badge>
                        <span className="font-medium text-[#27251e]">{item.title}</span>
                      </div>
                      <div className="text-[11px] text-[#72706b]">
                        命中既有素材：
                        <span className="font-medium text-[#27251e]">
                          「{item.matched_title || '已入库记录'}」
                        </span>
                      </div>
                    </div>

                    {item.url ? (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 self-start text-[11px] text-[#72706b] hover:text-[#27251e] hover:underline"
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
        ) : fetchMode !== 'failed' &&
          fetchMode !== 'not_modified' &&
          totalDedup === 0 &&
          result.fetched_count === 0 ? (
          <p className="text-[12px] text-[#72706b]">当前没有需要处理的新条目或到期源。</p>
        ) : null}
      </div>
    </Card>
  );
}
