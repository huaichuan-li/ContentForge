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
    <Card padding="sm">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* 左侧：定时采集开关 + 轮询周期 + 到期状态 */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-[12px]">
            <div className="font-medium text-[#27251e]">定时自动采集</div>
            <div className="text-[11px] text-[#92918b]">
              {loading
                ? '读取状态中…'
                : enabled
                  ? '后台按周期自动抓取到期 RSS 源'
                  : '已暂停自动轮询，可随时手动触发'}
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            disabled={loading || toggling}
            onClick={() => onToggleEnabled(!enabled)}
            className="inline-flex items-center gap-2 rounded-[6px] border border-[#d1d1cd] bg-[#faf8f5] px-2.5 py-1.5 text-[12px] text-[#27251e] transition-colors hover:bg-[#f2efe9] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                enabled ? 'bg-[#016a71]' : 'bg-[#d1d1cd]'
              }`}
            >
              <span
                className={`inline-block h-3 w-3 transform rounded-full bg-[#faf8f5] transition-transform ${
                  enabled ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>
            <span>{enabled ? '已开启' : '已关闭'}</span>
          </button>

          <select
            aria-label="调度轮询频率"
            value={selectedTick}
            disabled={loading || toggling}
            onChange={(e) => onChangeTickSeconds(Number(e.target.value))}
            className="rounded-[8px] border border-[#d1d1cd] bg-[#faf8f5] px-2.5 py-1.5 text-[12px] text-[#27251e] focus:border-[#016a71] focus:outline-none disabled:opacity-50"
          >
            {SCHEDULER_TICK_OPTIONS.map((opt) => (
              <option key={opt.seconds} value={opt.seconds}>
                {opt.label}
              </option>
            ))}
          </select>

          <Badge variant={dueCount > 0 ? 'teal' : 'slate'}>
            {dueCount > 0 ? `${dueCount} 个源待抓` : '全部最新'}
          </Badge>
        </div>

        {/* 右侧：上次调度 + 仅抓到期源 */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#e5e3de] pt-2.5 lg:justify-end lg:border-t-0 lg:pt-0">
          <div className="text-[12px] text-[#72706b]">
            {status?.last_run_at ? (
              <span>
                上次调度{' '}
                <span className="font-medium text-[#27251e]">
                  {formatShortDateTime(status.last_run_at)}
                </span>
                {lastRunSummary ? (
                  <span className="ml-1 text-[#72706b]">（{lastRunSummary}）</span>
                ) : null}
              </span>
            ) : (
              <span className="text-[#92918b]">尚无调度记录</span>
            )}
          </div>

          <Button
            size="sm"
            variant="outline"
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
