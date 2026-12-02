import {
  AlertTriangle,
  ExternalLink,
  Layers,
  Pencil,
  Sparkles,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  NoticeBanner,
} from '@/shared/components/ui';
import {
  SELF_RATING_LABELS,
  TEMPLATE_CATEGORY_LABELS,
  TEMPLATE_STATUS_LABELS,
  type SelfRating,
  type TemplateStatus,
  type WeeklyReviewGroup,
} from '@/shared/types';

interface WeeklyReviewTabProps {
  groups: WeeklyReviewGroup[];
  loading: boolean;
  onFocusTemplateToDisable: (templateId: number) => void;
  onSendArticleToExtract: (articleId: number) => void;
  onEditArticle: (articleId: number) => void;
}

function getTemplateStatusVariant(
  status: TemplateStatus | null,
): 'emerald' | 'amber' | 'slate' {
  if (status === 'active') return 'emerald';
  if (status === 'draft_pending') return 'amber';
  return 'slate';
}

function getRatingVariant(
  rating: SelfRating | null,
): 'emerald' | 'amber' | 'rose' | 'slate' {
  if (rating === 'good') return 'emerald';
  if (rating === 'average') return 'amber';
  if (rating === 'poor') return 'rose';
  return 'slate';
}

function formatDateCompact(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${month}-${day}`;
}

export function WeeklyReviewTab({
  groups,
  loading,
  onFocusTemplateToDisable,
  onSendArticleToExtract,
  onEditArticle,
}: WeeklyReviewTabProps) {
  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
        正在整理本周按模板分组的复盘记录...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <NoticeBanner variant="info" title="轻量周度复盘原则（闭环第 8 步）">
        不堆砌复杂统计图表，每周仅按模板浏览已发稿件与一句自评备注：表现差的模板直接去模板库切为「停用」；自身写出的高赞好文，一键送回模板库「从爆款图文提炼」，反哺沉淀新的好开头与好结构。
      </NoticeBanner>

      {groups.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-5 w-5 text-slate-500" />}
          title="本周暂无已发布的复盘稿件"
          description="当稿件在外部公众号发布并回填发布链接（状态切为「已发」）后，将自动按所用模板归集到这里进行周度轻量复盘。"
        />
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const hasPoorRating = group.rating_summary.poor > 0;
            const templateId = group.template_id;
            const groupKey =
              templateId != null
                ? `tpl-${templateId}`
                : `tpl-none-${group.template_name}`;

            return (
              <Card
                key={groupKey}
                padding="none"
                className={
                  hasPoorRating ? 'border-rose-200/90' : undefined
                }
              >
                {/* Template Group Header */}
                <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {group.template_name}
                      </h3>
                      {group.template_category && (
                        <Badge variant="indigo">
                          {TEMPLATE_CATEGORY_LABELS[group.template_category]}
                        </Badge>
                      )}
                      {group.template_status && (
                        <Badge
                          variant={getTemplateStatusVariant(
                            group.template_status,
                          )}
                          dot
                        >
                          {TEMPLATE_STATUS_LABELS[group.template_status]}
                        </Badge>
                      )}
                    </div>

                    {/* Compact rating summary counts ONLY (no heavy dashboard) */}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span>已发 {group.articles.length} 篇</span>
                      <span className="text-slate-300">|</span>
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                        好 {group.rating_summary.good}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                        一般 {group.rating_summary.average}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-rose-700">
                        差 {group.rating_summary.poor}
                      </span>
                    </div>
                  </div>

                  {/* Closed-loop action 1: Disable weak template */}
                  {templateId != null && (
                    <div className="shrink-0">
                      <Button
                        variant={hasPoorRating ? 'danger' : 'outline'}
                        size="sm"
                        icon={<AlertTriangle className="h-3.5 w-3.5" />}
                        onClick={() => onFocusTemplateToDisable(templateId)}
                      >
                        表现差？去模板库停用
                      </Button>
                    </div>
                  )}
                </div>

                {/* Published Articles in this Template Group */}
                <div className="divide-y divide-slate-100">
                  {group.articles.map((article) => {
                    const isGood = article.self_rating === 'good';
                    return (
                      <div
                        key={article.id}
                        className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between"
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={getRatingVariant(article.self_rating)}>
                              自评：
                              {article.self_rating
                                ? SELF_RATING_LABELS[article.self_rating]
                                : '未自评'}
                            </Badge>
                            <span className="text-xs text-slate-400">
                              更新于 {formatDateCompact(article.updated_at)}
                            </span>
                            {article.publish_url && (
                              <a
                                href={article.publish_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800 hover:underline"
                              >
                                <ExternalLink className="h-3 w-3" />
                                查看公众号原文
                              </a>
                            )}
                          </div>

                          <p className="text-sm font-semibold text-slate-900">
                            {article.title}
                          </p>

                          <p className="text-xs leading-relaxed text-slate-600">
                            <span className="font-medium text-slate-500">
                              复盘备注：
                            </span>
                            {article.review_note || '暂无一句复盘备注'}
                          </p>
                        </div>

                        {/* Closed-loop action 2: Send high-performing article back to template extraction */}
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <Button
                            variant="ghost"
                            size="xs"
                            icon={<Pencil className="h-3 w-3" />}
                            onClick={() => onEditArticle(article.id)}
                          >
                            看正文
                          </Button>
                          <Button
                            variant={isGood ? 'secondary' : 'outline'}
                            size="sm"
                            icon={<Sparkles className="h-3.5 w-3.5" />}
                            onClick={() => onSendArticleToExtract(article.id)}
                          >
                            送回提炼爆款结构
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
