import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileText,
  Layers,
  ListChecks,
  Loader2,
  Pencil,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  NoticeBanner,
  PageHeader,
  PillChip,
} from '@/shared/components/ui';
import {
  ARTICLE_STATUS_LABELS,
  SELF_RATING_LABELS,
  TEMPLATE_CATEGORY_LABELS,
  type Article,
  type ArticleStatus,
  type SelfRating,
  type Template,
  type WeeklyReviewGroup,
} from '@/shared/types';
import {
  backfillArticlePublish,
  fetchArticlesList,
  fetchTemplatesForFilter,
  fetchWeeklyReview,
  type PublishBackfillPayload,
} from './api';
import { PublishBackfillModal } from './components/PublishBackfillModal';
import { WeeklyReviewTab } from './components/WeeklyReviewTab';

type ViewTab = 'list' | 'weekly';

const STATUS_FILTER_TABS: Array<{ value: ArticleStatus | ''; label: string }> = [
  { value: '', label: '全部' },
  { value: 'draft', label: ARTICLE_STATUS_LABELS.draft },
  { value: 'in_review', label: ARTICLE_STATUS_LABELS.in_review },
  { value: 'ready', label: ARTICLE_STATUS_LABELS.ready },
  { value: 'published', label: ARTICLE_STATUS_LABELS.published },
];

function renderSelfRatingBadge(rating: SelfRating | null) {
  if (!rating) return null;
  if (rating === 'good') {
    return <Badge variant="teal">自评：{SELF_RATING_LABELS.good}</Badge>;
  }
  if (rating === 'poor') {
    return (
      <span className="inline-flex items-center rounded-full border border-[#dec7ba] bg-[#f7f0eb] px-2.5 py-0.5 text-[11px] font-medium leading-[1.43] text-[#9a3412]">
        自评：{SELF_RATING_LABELS.poor}
      </span>
    );
  }
  return <Badge variant="default">自评：{SELF_RATING_LABELS.average}</Badge>;
}

function formatUpdatedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 16);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${month}-${day} ${hour}:${min}`;
}

export function ArticlesPage() {
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<ViewTab>('list');
  const [statusFilter, setStatusFilter] = useState<ArticleStatus | ''>('');
  const [templateFilter, setTemplateFilter] = useState<string>('');

  const [articles, setArticles] = useState<Article[]>([]);
  const [allArticlesCache, setAllArticlesCache] = useState<Article[]>([]);
  const [meta, setMeta] = useState<{
    total: number;
    published_count: number;
    weekly_target: number;
  }>({
    total: 0,
    published_count: 0,
    weekly_target: 5,
  });
  const [templates, setTemplates] = useState<Template[]>([]);
  const [weeklyGroups, setWeeklyGroups] = useState<WeeklyReviewGroup[]>([]);

  const [loadingList, setLoadingList] = useState<boolean>(true);
  const [loadingWeekly, setLoadingWeekly] = useState<boolean>(false);
  const [fromMock, setFromMock] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    variant: 'info' | 'success' | 'error';
    message: string;
  } | null>(null);

  // Publish backfill modal state
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [isSubmittingBackfill, setIsSubmittingBackfill] =
    useState<boolean>(false);

  const parsedTemplateId = useMemo(
    () => (templateFilter ? Number(templateFilter) : null),
    [templateFilter],
  );

  const loadListData = useCallback(async () => {
    setLoadingList(true);
    try {
      const [listRes, tplRes] = await Promise.all([
        fetchArticlesList({
          status: statusFilter,
          templateId: parsedTemplateId,
        }),
        fetchTemplatesForFilter(),
      ]);

      setFromMock(listRes.fromMock || tplRes.fromMock);
      setArticles(listRes.data.items);
      setMeta(listRes.data.meta);
      setTemplates(tplRes.data);

      // Keep full list cache when unfiltered so offline mock edits stay consistent
      if (!statusFilter && parsedTemplateId == null) {
        setAllArticlesCache(listRes.data.items);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '加载稿件列表失败';
      setFeedback({ variant: 'error', message: msg });
    } finally {
      setLoadingList(false);
    }
  }, [statusFilter, parsedTemplateId]);

  const loadWeeklyData = useCallback(
    async (overrideFallbackArticles?: Article[]) => {
      setLoadingWeekly(true);
      try {
        const res = await fetchWeeklyReview(
          overrideFallbackArticles ??
            (allArticlesCache.length > 0 ? allArticlesCache : undefined),
        );
        setFromMock((prev) => prev || res.fromMock);
        setWeeklyGroups(res.data);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '加载周度复盘失败';
        setFeedback({ variant: 'error', message: msg });
      } finally {
        setLoadingWeekly(false);
      }
    },
    [allArticlesCache],
  );

  useEffect(() => {
    void loadListData();
  }, [loadListData]);

  useEffect(() => {
    if (activeTab === 'weekly') {
      void loadWeeklyData();
    }
  }, [activeTab, loadWeeklyData]);

  const handleSubmitBackfill = async (
    articleId: number,
    payload: PublishBackfillPayload,
  ) => {
    if (!editingArticle) return;
    setIsSubmittingBackfill(true);
    setFeedback(null);

    try {
      const res = await backfillArticlePublish(articleId, payload, editingArticle);
      const updated = res.data;

      setArticles((prev) => {
        const next = prev.map((item) =>
          item.id === updated.id ? { ...item, ...updated } : item,
        );
        if (statusFilter) {
          return next.filter((item) => item.status === statusFilter);
        }
        return next;
      });

      const nextCache =
        allArticlesCache.length > 0
          ? allArticlesCache.map((item) =>
              item.id === updated.id ? { ...item, ...updated } : item,
            )
          : [updated];
      setAllArticlesCache(nextCache);

      if (res.fromMock) {
        const pubCount = nextCache.filter(
          (item) => item.status === 'published',
        ).length;
        setMeta((prev) => ({ ...prev, published_count: pubCount }));
      } else {
        await loadListData();
      }

      if (activeTab === 'weekly') {
        await loadWeeklyData(res.fromMock ? nextCache : undefined);
      }

      setEditingArticle(null);
      setFeedback({
        variant: 'success',
        message:
          updated.status === 'published'
            ? `《${updated.title}》已标记为「已发」并留存发布链接与复盘。`
            : `《${updated.title}》状态与复盘信息已更新。`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '回填发布信息失败';
      setFeedback({ variant: 'error', message: msg });
    } finally {
      setIsSubmittingBackfill(false);
    }
  };

  const targetReached = meta.published_count >= meta.weekly_target;

  return (
    <div className="space-y-6">
      <PageHeader
        title="稿件与复盘"
        description="跟踪成稿进度、留存发布链接，并按模板做轻量周度复盘"
        actions={
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-medium tabular-nums ${
              targetReached
                ? 'border-[#27251e] bg-[#27251e] text-[#faf8f5]'
                : 'border-[#d1d1cd] bg-[#fdfbfa] text-[#27251e]'
            }`}
          >
            {targetReached ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <Target className="h-3.5 w-3.5 text-[#72706b]" />
            )}
            本周已发 {meta.published_count} / {meta.weekly_target} 篇
          </span>
        }
      />

      {fromMock && (
        <NoticeBanner variant="info" title="演示模式">
          当前展示本地演示稿件与复盘记录，筛选、发布回填弹窗与跳转模板库提炼均可完整体验。
        </NoticeBanner>
      )}

      {feedback && (
        <NoticeBanner
          variant={feedback.variant}
          onDismiss={() => setFeedback(null)}
        >
          {feedback.message}
        </NoticeBanner>
      )}

      {/* PillChip View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <PillChip
            active={activeTab === 'list'}
            onClick={() => setActiveTab('list')}
            icon={<ListChecks className="h-3.5 w-3.5" />}
            count={meta.total}
          >
            全部稿件
          </PillChip>
          <PillChip
            active={activeTab === 'weekly'}
            onClick={() => setActiveTab('weekly')}
            icon={<Layers className="h-3.5 w-3.5" />}
            count={meta.published_count}
          >
            周度复盘
          </PillChip>
        </div>

        <Button
          variant="outline"
          size="sm"
          icon={<FileText className="h-3.5 w-3.5" />}
          onClick={() => navigate('/studio')}
        >
          去写作工作台
        </Button>
      </div>

      {/* Tab 1: 全部稿件 */}
      {activeTab === 'list' && (
        <div className="space-y-4">
          {/* Clean Filter Strip */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {STATUS_FILTER_TABS.map((tab) => (
                <PillChip
                  key={tab.value || 'all'}
                  active={statusFilter === tab.value}
                  onClick={() => setStatusFilter(tab.value)}
                  className="px-3 py-1 text-[13px]"
                >
                  {tab.label}
                </PillChip>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="articles-template-filter"
                className="shrink-0 text-[12px] font-normal text-[#72706b]"
              >
                模板
              </label>
              <select
                id="articles-template-filter"
                value={templateFilter}
                onChange={(e) => setTemplateFilter(e.target.value)}
                className="rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3 py-1.5 text-[13px] font-normal text-[#27251e] transition-colors focus:border-[#016a71]/60 focus:outline-none focus:ring-2 focus:ring-[#016a71]/15"
              >
                <option value="">全部模板</option>
                {templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    【{TEMPLATE_CATEGORY_LABELS[tpl.category]}】{tpl.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Serene Soft Paper Editorial List */}
          {loadingList ? (
            <div className="flex items-center justify-center gap-2 rounded-[16px] border border-[#e5e3de] bg-[#fdfbfa] py-14 text-[14px] font-normal text-[#72706b] shadow-subtle">
              <Loader2 className="h-4 w-4 animate-spin text-[#27251e]" />
              正在加载稿件列表...
            </div>
          ) : articles.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5 text-[#72706b]" />}
              title="当前筛选条件下暂无稿件"
              description="可以清空状态或模板筛选，或前往「今日选题 / 写作工作台」起草新稿。"
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setStatusFilter('');
                    setTemplateFilter('');
                  }}
                >
                  重置筛选
                </Button>
              }
            />
          ) : (
            <Card padding="none" className="overflow-hidden">
              <div className="divide-y divide-[#e5e3de]">
                {articles.map((article) => {
                  const isPublished = article.status === 'published';
                  const isGoodPublished =
                    isPublished && article.self_rating === 'good';

                  return (
                    <article
                      key={article.id}
                      className="flex flex-col gap-4 px-5 py-4 transition-colors hover:bg-[#f4f1ea]/45 lg:flex-row lg:items-start lg:justify-between"
                    >
                      {/* Main editorial info */}
                      <div className="min-w-0 flex-1 space-y-2">
                        {/* Status + Self-rating + Version + Timestamp */}
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={isPublished ? 'ink' : 'default'}
                            dot
                          >
                            {ARTICLE_STATUS_LABELS[article.status]}
                          </Badge>

                          {renderSelfRatingBadge(article.self_rating)}

                          <span className="text-[12px] font-normal text-[#92918b] tabular-nums">
                            v{article.generation_count} · 更新于{' '}
                            {formatUpdatedAt(article.updated_at)}
                          </span>
                        </div>

                        {/* Title */}
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/studio?articleId=${article.id}`)
                            }
                            className="text-left text-[16px] font-medium leading-[1.45] text-[#27251e] transition-colors hover:text-[#016a71]"
                          >
                            {article.title}
                          </button>
                        </div>

                        {/* Quiet metadata line: Topic · Template · Publish Link */}
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] font-normal text-[#72706b]">
                          {article.topic_title && (
                            <span className="max-w-md truncate">
                              话题：{article.topic_title}
                            </span>
                          )}

                          {article.topic_title && article.template_name && (
                            <span className="text-[#d1d1cd]">·</span>
                          )}

                          {article.template_name && (
                            <span>
                              模板：{article.template_name}
                              {article.template_category
                                ? `（${TEMPLATE_CATEGORY_LABELS[article.template_category]}）`
                                : ''}
                            </span>
                          )}

                          {article.publish_url ? (
                            <>
                              <span className="text-[#d1d1cd]">·</span>
                              <a
                                href={article.publish_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#27251e] underline decoration-[#d1d1cd] underline-offset-4 transition-colors hover:text-[#016a71] hover:decoration-[#016a71]"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                公众号原文
                              </a>
                            </>
                          ) : (
                            <>
                              <span className="text-[#d1d1cd]">·</span>
                              <span className="text-[#92918b]">
                                未回填发布链接
                              </span>
                            </>
                          )}
                        </div>

                        {/* Review note quote */}
                        {article.review_note && (
                          <p className="border-l-2 border-[#d1d1cd] pl-3 text-[13px] font-normal leading-[1.5] text-[#72706b]">
                            {article.review_note}
                          </p>
                        )}
                      </div>

                      {/* Right actions */}
                      <div className="flex shrink-0 flex-wrap items-center gap-2 lg:flex-col lg:items-end">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="xs"
                            icon={<Pencil className="h-3 w-3" />}
                            onClick={() =>
                              navigate(`/studio?articleId=${article.id}`)
                            }
                          >
                            继续编辑
                          </Button>
                          <Button
                            variant="outline"
                            size="xs"
                            icon={<ClipboardCheck className="h-3 w-3" />}
                            onClick={() => setEditingArticle(article)}
                          >
                            发布与复盘
                          </Button>
                        </div>

                        {isPublished && (
                          <Button
                            variant={isGoodPublished ? 'primary' : 'outline'}
                            size="xs"
                            icon={<Sparkles className="h-3 w-3" />}
                            onClick={() =>
                              navigate(
                                `/templates?extractFromArticleId=${article.id}`,
                              )
                            }
                          >
                            送回提炼模板
                          </Button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Tab 2: 周度复盘 */}
      {activeTab === 'weekly' && (
        <WeeklyReviewTab
          groups={weeklyGroups}
          loading={loadingWeekly}
          onFocusTemplateToDisable={(templateId) =>
            navigate(`/templates?focusTemplateId=${templateId}`)
          }
          onSendArticleToExtract={(articleId) =>
            navigate(`/templates?extractFromArticleId=${articleId}`)
          }
          onEditArticle={(articleId) =>
            navigate(`/studio?articleId=${articleId}`)
          }
        />
      )}

      {/* Publish Backfill Modal */}
      <PublishBackfillModal
        open={editingArticle !== null}
        article={editingArticle}
        submitting={isSubmittingBackfill}
        onClose={() => setEditingArticle(null)}
        onSubmit={handleSubmitBackfill}
      />
    </div>
  );
}
