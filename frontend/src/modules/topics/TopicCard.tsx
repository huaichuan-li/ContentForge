import { useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  EyeOff,
  FileText,
  GitMerge,
  Lightbulb,
  Pencil,
  RotateCcw,
  Sparkles,
  Star,
  X,
  Zap,
} from 'lucide-react';
import { Badge, Button, Card, ScoreBar } from '@/shared/components/ui';
import type { BadgeVariant } from '@/shared/components/ui';
import type { TopicBriefing, TopicStatus } from '@/shared/types';
import { TOPIC_STATUS_LABELS } from '@/shared/types';
import type { TopicUpdatePayload } from './api';
import { extractHost, formatShortDateTime } from './utils';

interface TopicCardProps {
  topic: TopicBriefing;
  rankIndex: number;
  mergeSelected: boolean;
  mergeDisabled: boolean;
  busy: boolean;
  onToggleMergeSelect: (topicId: number) => void;
  onQuickUpdate: (topicId: number, patch: TopicUpdatePayload) => Promise<void>;
  onGoStudio: (topicId: number) => void;
}

const STATUS_BADGE_VARIANT: Record<TopicStatus, BadgeVariant> = {
  pending: 'slate',
  starred: 'amber',
  selected: 'indigo',
  drafted: 'emerald',
  ignored: 'rose',
};

export function TopicCard({
  topic,
  rankIndex,
  mergeSelected,
  mergeDisabled,
  busy,
  onToggleMergeSelect,
  onQuickUpdate,
  onGoStudio,
}: TopicCardProps) {
  const [sourcesExpanded, setSourcesExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(topic.title);
  const [draftSummary, setDraftSummary] = useState(topic.one_line_summary);
  const [draftWhy, setDraftWhy] = useState(topic.why_worth_writing);
  const [savingInline, setSavingInline] = useState(false);

  const isStarred = topic.status === 'starred';
  const isIgnored = topic.status === 'ignored';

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

  const sourceListCount = Math.max(topic.source_count, topic.materials.length);

  return (
    <Card
      padding="md"
      highlighted={mergeSelected}
      className={isIgnored ? 'bg-slate-50/75 opacity-75' : undefined}
    >
      <div className="space-y-4">
        {/* 顶栏：序号、勾选合并、状态徽章、AI建议模板 */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <label
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-medium transition-colors ${
                mergeSelected
                  ? 'border-indigo-400 bg-indigo-50 text-indigo-700'
                  : mergeDisabled
                    ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
                    : 'cursor-pointer border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-600'
              }`}
              title={
                mergeDisabled
                  ? '每次最多勾选 2 条简报进行合并'
                  : '勾选 2 条简报即可一键合并'
              }
            >
              <input
                type="checkbox"
                checked={mergeSelected}
                disabled={mergeDisabled}
                onChange={() => onToggleMergeSelect(topic.id)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>合并选择</span>
            </label>

            <span className="inline-flex h-6 items-center rounded-md bg-slate-900 px-2 text-xs font-semibold tabular-nums text-white">
              #{rankIndex + 1}
            </span>

            <Badge variant={STATUS_BADGE_VARIANT[topic.status]} dot>
              {TOPIC_STATUS_LABELS[topic.status]}
            </Badge>

            {topic.is_manual ? (
              <Badge variant="amber">
                <Zap className="h-3 w-3" />
                插队旁路
              </Badge>
            ) : null}

            {topic.merged_from_ids.length > 0 ? (
              <Badge variant="sky">
                <GitMerge className="h-3 w-3" />
                已合并 {topic.merged_from_ids.length} 条
              </Badge>
            ) : null}

            {topic.recommended_template_name ? (
              <Badge variant="indigo">
                <Sparkles className="h-3 w-3" />
                AI 建议模板：{topic.recommended_template_name}
              </Badge>
            ) : null}
          </div>

          <span className="text-xs text-slate-400">
            简报日期 {topic.briefing_date} · 更新于 {formatShortDateTime(topic.updated_at)}
          </span>
        </div>

        {/* 主体内容区：话题名 + 摘要 + 为什么值得写（支持 inline 微调） */}
        {editing ? (
          <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-indigo-900">轻编辑微调话题信息</span>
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
                  保存微调
                </Button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">话题名</label>
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">一句话摘要</label>
              <textarea
                rows={2}
                value={draftSummary}
                onChange={(e) => setDraftSummary(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                为什么值得写
              </label>
              <textarea
                rows={2}
                value={draftWhy}
                onChange={(e) => setDraftWhy(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <h3 className="text-lg font-semibold leading-snug text-slate-900">{topic.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                {topic.one_line_summary}
              </p>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-amber-950">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <span className="font-semibold text-amber-900">为什么值得写：</span>
                <span>{topic.why_worth_writing}</span>
              </div>
            </div>
          </div>
        )}

        {/* 三项评分条：热度 / 时效 / IP 相关度 */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 sm:grid-cols-3">
          <ScoreBar label="综合热度（来源数/排名/衰减）" score={topic.heat_score} />
          <ScoreBar label="时效新鲜度" score={topic.timeliness_score} />
          <ScoreBar label="IP 定位相关度" score={topic.relevance_score} />
        </div>

        {/* 来源数 + 可展开查看原文链接列表 */}
        <div className="rounded-xl border border-slate-200/80 bg-white">
          <button
            type="button"
            onClick={() => setSourcesExpanded((prev) => !prev)}
            className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <span className="inline-flex items-center gap-2">
              <FileText className="h-3.5 w-3.5 text-indigo-500" />
              关联原始信源：共 <strong className="text-slate-900">{sourceListCount}</strong> 篇素材
              {topic.materials.length > 0 ? (
                <span className="hidden text-slate-400 sm:inline">
                  （点击{sourcesExpanded ? '收起' : '展开'}查看原文链接与摘录）
                </span>
              ) : null}
            </span>
            {sourcesExpanded ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>

          {sourcesExpanded ? (
            <div className="divide-y divide-slate-100 border-t border-slate-100 px-3.5 py-2">
              {topic.materials.length > 0 ? (
                topic.materials.map((mat, idx) => (
                  <div
                    key={mat.id}
                    className="flex flex-col gap-1.5 py-2.5 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex h-5 items-center rounded bg-indigo-50 px-1.5 text-[11px] font-semibold text-indigo-700">
                          [{idx + 1}]
                        </span>
                        <span className="text-xs font-medium text-slate-800">{mat.title}</span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-500 line-clamp-2">
                        {mat.summary || mat.content}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                        <span>来源：{mat.source_name || extractHost(mat.url)}</span>
                        <span>·</span>
                        <span>发布：{formatShortDateTime(mat.published_at)}</span>
                      </div>
                    </div>
                    {mat.url ? (
                      <a
                        href={mat.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 self-start rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                      >
                        查看原文
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}
                  </div>
                ))
              ) : (
                <p className="py-2 text-xs text-slate-400">
                  暂无展开的原文条目，进入工作台后可手动勾选原始素材池内容。
                </p>
              )}
            </div>
          ) : null}
        </div>

        {/* 底部操作栏：轻编辑（标星/微调/忽略） + Primary CTA「去写稿」 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant={isStarred ? 'secondary' : 'outline'}
              icon={
                <Star
                  className={`h-3.5 w-3.5 ${
                    isStarred ? 'fill-amber-400 text-amber-500' : 'text-slate-500'
                  }`}
                />
              }
              disabled={busy}
              onClick={handleToggleStar}
            >
              {isStarred ? '已标星' : '标星'}
            </Button>

            <Button
              size="sm"
              variant="outline"
              icon={<Pencil className="h-3.5 w-3.5" />}
              disabled={busy || editing}
              onClick={handleStartEdit}
            >
              微调摘要
            </Button>

            <Button
              size="sm"
              variant="ghost"
              icon={
                isIgnored ? (
                  <RotateCcw className="h-3.5 w-3.5" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" />
                )
              }
              disabled={busy}
              onClick={handleToggleIgnore}
            >
              {isIgnored ? '恢复待选' : '忽略'}
            </Button>
          </div>

          <Button
            size="md"
            variant="primary"
            icon={<ArrowRight className="h-4 w-4" />}
            onClick={() => onGoStudio(topic.id)}
          >
            去写稿
          </Button>
        </div>
      </div>
    </Card>
  );
}
