import { useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  EyeOff,
  Pencil,
  RotateCcw,
  Star,
  X,
} from 'lucide-react';
import { Badge, Button, Card } from '@/shared/components/ui';
import type { TopicBriefing, TopicStatus } from '@/shared/types';
import { TOPIC_STATUS_LABELS } from '@/shared/types';
import type { TopicUpdatePayload } from './api';
import {
  extractHost,
  formatShortDateTime,
  getPresetDisplayLabel,
  resolveTopicRecommendation,
} from './utils';

interface TopicCardProps {
  topic: TopicBriefing;
  isTopRecommended: boolean;
  mergeMode: boolean;
  mergeSelected: boolean;
  mergeDisabled: boolean;
  busy: boolean;
  onToggleMergeSelect: (topicId: number) => void;
  onQuickUpdate: (topicId: number, patch: TopicUpdatePayload) => Promise<void>;
  onGoStudio: (topicId: number) => void;
}

export function TopicCard({
  topic,
  isTopRecommended,
  mergeMode,
  mergeSelected,
  mergeDisabled,
  busy,
  onToggleMergeSelect,
  onQuickUpdate,
  onGoStudio,
}: TopicCardProps) {
  const [sourcesExpanded, setSourcesExpanded] = useState(false);
  const [breakdownExpanded, setBreakdownExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(topic.title);
  const [draftSummary, setDraftSummary] = useState(topic.one_line_summary);
  const [draftWhy, setDraftWhy] = useState(topic.why_worth_writing);
  const [savingInline, setSavingInline] = useState(false);

  const isStarred = topic.status === 'starred';
  const isIgnored = topic.status === 'ignored';
  const sourceListCount = Math.max(topic.source_count, topic.materials.length);
  const rec = resolveTopicRecommendation(topic);
  const signals = rec.scientificSignals;
  const signalTags = signals.signal_tags.slice(0, 3);

  const handleStartEdit = () => {
    setDraftTitle(topic.title);
    setDraftSummary(topic.one_line_summary);
    setDraftWhy(topic.why_worth_writing);
    setEditing(true);
  };

  const handleSaveInline = async () => {
    if (!draftTitle.trim()) return;
    setSavingInline(true);
    try {
      await onQuickUpdate(topic.id, {
        title: draftTitle.trim(),
        one_line_summary: draftSummary.trim(),
        why_worth_writing: draftWhy.trim(),
      });
      setEditing(false);
    } finally {
      setSavingInline(false);
    }
  };

  const handleToggleStar = () => {
    const nextStatus: TopicStatus = isStarred ? 'pending' : 'starred';
    void onQuickUpdate(topic.id, { status: nextStatus });
  };

  const handleToggleIgnore = () => {
    const nextStatus: TopicStatus = isIgnored ? 'pending' : 'ignored';
    void onQuickUpdate(topic.id, { status: nextStatus });
  };

  return (
    <Card
      padding="sm"
      highlighted={mergeSelected}
      className={`flex h-full flex-col justify-between transition-colors hover:border-[#d1d1cd] ${
        isIgnored ? 'opacity-65' : ''
      }`}
    >
      <div className="flex h-full flex-col justify-between gap-3.5">
        <div className="space-y-3">
          {/* 顶部克制元信息行 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {mergeMode ? (
                <label
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] transition-colors ${
                    mergeSelected
                      ? 'border-[#016a71] bg-[#016a71] text-[#faf8f5]'
                      : mergeDisabled
                        ? 'cursor-not-allowed border-[#e5e3de] text-[#92918b]'
                        : 'cursor-pointer border-[#d1d1cd] text-[#72706b] hover:border-[#27251e] hover:text-[#27251e]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={mergeSelected}
                    disabled={mergeDisabled}
                    onChange={() => onToggleMergeSelect(topic.id)}
                    className="h-3 w-3 accent-[#016a71]"
                  />
                  <span>{mergeSelected ? '已选' : '选择'}</span>
                </label>
              ) : null}

              {isTopRecommended ? (
                <Badge variant="teal">综合推荐 · {rec.label}</Badge>
              ) : (
                <Badge variant="default">{rec.label}</Badge>
              )}

              {topic.is_manual ? (
                <Badge variant="teal">插队</Badge>
              ) : topic.status !== 'pending' ? (
                <Badge variant="default">{TOPIC_STATUS_LABELS[topic.status]}</Badge>
              ) : null}

              {topic.recommended_template_name ? (
                <span className="text-[12px] text-[#72706b]">
                  {topic.recommended_template_name}
                </span>
              ) : null}

              {topic.merged_from_ids.length > 0 ? (
                <span className="text-[12px] text-[#92918b]">
                  · 已合并 {topic.merged_from_ids.length} 条
                </span>
              ) : null}
            </div>

            <span className="text-[11px] tabular-nums text-[#92918b]">
              综合 {rec.compositeScore} · 热度 {rec.scores.heat} · 时效 {rec.scores.timeliness} · 契合 {rec.scores.relevance} · 扎实 {rec.scores.depth} · 新颖 {rec.novelty}
            </span>
          </div>

          {/* 标题、摘要与为什么值得写（或轻编辑态） */}
          {editing ? (
            <div className="space-y-2.5 rounded-[12px] border border-[#d1d1cd] bg-[#faf8f5] p-3">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-medium text-[#27251e]">微调选题信息</span>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="xs"
                    variant="ghost"
                    icon={<X className="h-3.5 w-3.5" />}
                    onClick={() => setEditing(false)}
                    disabled={savingInline}
                  >
                    取消
                  </Button>
                  <Button
                    size="xs"
                    variant="primary"
                    icon={<Check className="h-3.5 w-3.5" />}
                    loading={savingInline}
                    onClick={() => void handleSaveInline()}
                  >
                    保存
                  </Button>
                </div>
              </div>

              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="话题标题"
                className="w-full rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3 py-1.5 text-[14px] font-medium text-[#27251e] focus:border-[#016a71] focus:outline-none"
              />

              <textarea
                rows={2}
                value={draftSummary}
                onChange={(e) => setDraftSummary(e.target.value)}
                placeholder="一句话摘要"
                className="w-full rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3 py-1.5 text-[13px] text-[#27251e] focus:border-[#016a71] focus:outline-none"
              />

              <textarea
                rows={2}
                value={draftWhy}
                onChange={(e) => setDraftWhy(e.target.value)}
                placeholder="为什么值得写"
                className="w-full rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3 py-1.5 text-[13px] text-[#27251e] focus:border-[#016a71] focus:outline-none"
              />
            </div>
          ) : (
            <div className="space-y-2.5">
              <h3 className="text-[16px] font-medium leading-[1.4] text-[#27251e]">
                {topic.title}
              </h3>

              <p className="text-[14px] font-normal leading-[1.5] text-[#72706b] line-clamp-2">
                {topic.one_line_summary}
              </p>

              {topic.why_worth_writing ? (
                <p className="border-l-2 border-[#d1d1cd] pl-2.5 text-[13px] leading-[1.45] text-[#72706b]">
                  为什么值得写：{topic.why_worth_writing}
                </p>
              ) : null}

              <p className="text-[11px] font-normal leading-[1.45] text-[#92918b]">
                推荐依据：{rec.reason}
              </p>

              {signalTags.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {signalTags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center rounded-full border border-[#e5e3de] bg-[#f4f1ea] px-2 py-0.5 text-[11px] font-normal leading-[1.35] text-[#72706b]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              ) : null}

              {signals.similar_covered_title ? (
                <p className="rounded-[8px] border border-[#e5e3de] bg-[#f4f1ea]/75 px-2.5 py-1.5 text-[11px] font-normal leading-[1.45] text-[#72706b]">
                  与近期《{signals.similar_covered_title}》略有重合，建议切入差异视角
                </p>
              ) : null}
            </div>
          )}

          {/* 克制的原始来源与六维评分拆解展开区 */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setSourcesExpanded((prev) => !prev)}
                aria-expanded={sourcesExpanded}
                className="inline-flex items-center gap-1 text-[12px] text-[#72706b] transition-colors hover:text-[#27251e]"
              >
                <span>查看 {sourceListCount} 篇原始来源</span>
                {sourcesExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setBreakdownExpanded((prev) => !prev)}
                aria-expanded={breakdownExpanded}
                className="inline-flex items-center gap-1 text-[12px] text-[#72706b] transition-colors hover:text-[#27251e]"
              >
                <span>评分拆解</span>
                {breakdownExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {breakdownExpanded ? (
              <div className="space-y-3 rounded-[12px] border border-[#e5e3de] bg-[#faf8f5] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e3de] pb-2 text-[11px] tabular-nums text-[#92918b]">
                  <span>
                    策略：{getPresetDisplayLabel(signals.preset)} · 半衰期 {signals.half_life_hours}h · 独立信源 {signals.independent_sources} 个
                  </span>
                  <span>
                    实证密度 {signals.evidence_density}
                    {signals.feedback_adjustment !== 0
                      ? ` · 偏好微调 ${signals.feedback_adjustment > 0 ? '+' : ''}${signals.feedback_adjustment}`
                      : ''}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {signals.breakdown.map((item) => {
                    const clamped = Math.max(0, Math.min(100, Math.round(item.score)));
                    const weightPct = Math.round(item.weight * 100);
                    return (
                      <div key={item.key} className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-[12px] font-medium text-[#27251e]">
                              {item.label}
                            </span>
                            <span className="text-[11px] tabular-nums text-[#92918b]">
                              权重 {weightPct}%
                            </span>
                          </div>
                          <span className="text-[12px] font-medium tabular-nums text-[#27251e]">
                            {clamped}
                            <span className="font-normal text-[#92918b]"> / 100</span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e5e3de]">
                          <div
                            className="h-full rounded-full bg-[#016a71] transition-all duration-300"
                            style={{ width: `${clamped}%` }}
                          />
                        </div>
                        {item.note ? (
                          <p className="text-[11px] font-normal leading-[1.4] text-[#72706b]">
                            {item.note}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>

                {signals.matched_keywords.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-[#e5e3de] pt-2">
                    <span className="text-[11px] text-[#92918b]">命中关键词</span>
                    {signals.matched_keywords.map((kw) => (
                      <span
                        key={kw}
                        className="rounded-full border border-[#e5e3de] bg-[#f4f1ea] px-2 py-0.5 text-[11px] font-normal text-[#72706b]"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {sourcesExpanded ? (
              <div className="divide-y divide-[#e5e3de] rounded-[12px] border border-[#e5e3de] bg-[#faf8f5] px-3 py-1">
                {topic.materials.length > 0 ? (
                  topic.materials.map((mat, idx) => (
                    <div
                      key={mat.id}
                      className="flex items-start justify-between gap-2 py-2 text-[12px]"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="font-medium text-[#27251e]">
                          <span className="mr-1 text-[#92918b]">[{idx + 1}]</span>
                          {mat.title}
                        </div>
                        <div className="text-[11px] text-[#92918b]">
                          {mat.source_name || extractHost(mat.url)} ·{' '}
                          {formatShortDateTime(mat.published_at)}
                        </div>
                      </div>
                      {mat.url ? (
                        <a
                          href={mat.url}
                          target="_blank"
                          rel="noreferrer"
                          aria-label="打开原始来源"
                          className="mt-0.5 shrink-0 rounded-[6px] p-1 text-[#72706b] hover:bg-[#f2efe9] hover:text-[#27251e]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : null}
                    </div>
                  ))
                ) : (
                  <p className="py-2 text-[12px] text-[#92918b]">
                    进入写作工作台后可按需勾选原始素材池条目。
                  </p>
                )}
              </div>
            ) : null}
          </div>
        </div>

        {/* 底部操作行：左 Ghost 轻量动作 + 右 Ink 主按钮 */}
        <div className="flex items-center justify-between gap-2 border-t border-[#e5e3de] pt-3">
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={busy}
              onClick={handleToggleStar}
              title={isStarred ? '取消标星' : '标星收藏'}
              className={`inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[12px] transition-colors disabled:opacity-50 ${
                isStarred
                  ? 'bg-[#f2efe9] text-[#27251e]'
                  : 'text-[#72706b] hover:bg-[#f2efe9] hover:text-[#27251e]'
              }`}
            >
              <Star
                className={`h-3.5 w-3.5 ${
                  isStarred ? 'fill-[#27251e] text-[#27251e]' : 'text-[#72706b]'
                }`}
              />
              <span>{isStarred ? '已标星' : '标星'}</span>
            </button>

            <button
              type="button"
              disabled={busy || editing}
              onClick={handleStartEdit}
              title="微调标题与摘要"
              className="inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[12px] text-[#72706b] transition-colors hover:bg-[#f2efe9] hover:text-[#27251e] disabled:opacity-50"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>微调</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleToggleIgnore}
              title={isIgnored ? '恢复至今日可写' : '忽略该选题'}
              className="inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[12px] text-[#72706b] transition-colors hover:bg-[#f2efe9] hover:text-[#27251e] disabled:opacity-50"
            >
              {isIgnored ? (
                <RotateCcw className="h-3.5 w-3.5" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" />
              )}
              <span>{isIgnored ? '恢复' : '忽略'}</span>
            </button>
          </div>

          <Button
            size="sm"
            variant="primary"
            onClick={() => onGoStudio(topic.id)}
          >
            <span>去写稿</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </Card>
  );
}
