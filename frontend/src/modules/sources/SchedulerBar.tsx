import { Clock, Play, Timer } from 'lucide-react';
import { Badge, Button, Card } from '@/shared/components/ui';
import type { SchedulerStatus } from './types';
import {
  formatSchedulerSummary,
  formatShortDateTime,
  SCHEDULER_TICK_OPTIONS,
} from './utils';

interface SchedulerBarProps {
  status: SchedulerStatus | null;
  loading: boolean;
  toggling: boolean;
  fetchingDue: boolean;
  onToggleEnabled: (nextEnabled: boolean) => void;
  onChangeTickSeconds: (tickSeconds: number) => void;
  onFetchDue: () => void;
}

export function SchedulerBar({
  status,
  loading,
  toggling,
  fetchingDue,
  onToggleEnabled,
  onChangeTickSeconds,
  onFetchDue,
}: SchedulerBarProps) {
  const enabled = status?.enabled ?? false;
  const tickSeconds = status?.tick_seconds ?? 300;
  const dueCount = status?.due_sources_count ?? 0;
  const lastRunSummary = formatSchedulerSummary(status?.last_run_summary);

  const selectedTick = SCHEDULER_TICK_OPTIONS.some((opt) => opt.seconds === tickSeconds)
    ? tickSeconds
    : 300;

  return (
    <Card padding="sm" className="border-slate-200/90 bg-gradient-to-r from-white via-white to-slate-50/80">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* 左侧：定时采集开关 + 轮询周期 + 到期状态 */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                enabled ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-500'
              }`}
            >
              <Timer className="h-4 w-4" />
            </span>
            <div className="text-xs">
              <div className="font-semibold text-slate-900">定时自动采集调度</div>
              <div className="text-[11px] text-slate-500">
                {loading
                  ? '正在读取调度器状态...'
                  : enabled
                    ? '后台按周期自动抓取到期 RSS 源'
                    : '已暂停自动轮询，可随时手动触发'}
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            disabled={loading || toggling}
            onClick={() => onToggleEnabled(!enabled)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                enabled ? 'bg-indigo-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                  enabled ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>
            <span>{enabled ? '定时开启' : '定时关闭'}</span>
          </button>

          <select
            aria-label="调度轮询频率"
            value={selectedTick}
            disabled={loading || toggling}
            onChange={(e) => onChangeTickSeconds(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-50"
          >
            {SCHEDULER_TICK_OPTIONS.map((opt) => (
              <option key={opt.seconds} value={opt.seconds}>
                {opt.label}
              </option>
            ))}
          </select>

          <Badge variant={dueCount > 0 ? 'amber' : 'emerald'} dot>
            {dueCount > 0 ? `${dueCount} 个 RSS 源已到期待抓` : '所有启用 RSS 源均为最新'}
          </Badge>
        </div>

        {/* 右侧：上次自动调度结果 + 仅抓到期源 */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-2.5 lg:justify-end lg:border-t-0 lg:pt-0">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            {status?.last_run_at ? (
              <span>
                上次调度 <strong className="font-medium text-slate-700">{formatShortDateTime(status.last_run_at)}</strong>
                {lastRunSummary ? <span className="ml-1.5 text-slate-600">（{lastRunSummary}）</span> : null}
              </span>
            ) : (
              <span>尚无自动调度记录</span>
            )}
          </div>

          <Button
            size="sm"
            variant={dueCount > 0 ? 'secondary' : 'outline'}
            icon={<Play className="h-3.5 w-3.5" />}
            loading={fetchingDue}
            disabled={loading}
            onClick={onFetchDue}
          >
            仅抓到期源{dueCount > 0 ? ` (${dueCount})` : ''}
          </Button>
        </div>
      </div>
    </Card>
  );
}
