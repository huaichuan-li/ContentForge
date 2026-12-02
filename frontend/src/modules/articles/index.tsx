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

function getArticleStatusVariant(
  status: ArticleStatus,
): 'slate' | 'amber' | 'indigo' | 'emerald' {
  switch (status) {
    case 'draft':
      return 'slate';
    case 'in_review':
      return 'amber';
    case 'ready':
      return 'indigo';
    case 'published':
      return 'emerald';
  }
}

function getSelfRatingVariant(
  rating: SelfRating | null,
): 'emerald' | 'amber' | 'rose' | 'slate' {
  if (rating === 'good') return 'emerald';
  if (rating === 'average') return 'amber';
  if (rating === 'poor') return 'rose';
  return 'slate';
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
            ? `《${updated.title}》已标记为「已发」并保存发布链接与复盘备注。`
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
    <div className="space-y-5">
      <PageHeader
        step="05 闭环层"
        title="稿件与复盘列表"
        description="承接流程 7–8 步：管理成稿进度、留存真实发布证明、按模板周复盘驱动结构迭代（严格不做复杂数据看板）。"
        actions={
          /* Subtle progress pill ONLY — strictly no heavy dashboard or charts */
          <div
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-sm ${
              targetReached
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-indigo-200 bg-indigo-50/90 text-indigo-800'
            }`}
          >
            {targetReached ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Target className="h-3.5 w-3.5 text-indigo-600" />
            )}
            <span className="tabular-nums">
              本周已发进度：{meta.published_count} / {meta.weekly_target} 篇（对齐
              W8 ≥ {meta.weekly_target} 篇）
            </span>
          </div>
        }
      />

      {fromMock && (
        <NoticeBanner variant="info" title="离线演示数据模式">
          当前使用内置演示稿件与复盘数据，筛选、发布回填弹窗、周度按模板分组复盘以及跳转模板库闭环均可直接交互体验。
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

      {/* View Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveTab('list')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all ${
              activeTab === 'list'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <ListChecks className="h-3.5 w-3.5" />
            稿件进度列表
            <span
              className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                activeTab === 'list'
                  ? 'bg-indigo-500 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {meta.total}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('weekly')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all ${
              activeTab === 'weekly'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            周度轻量复盘（按模板分组）
            <span
              className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                activeTab === 'weekly'
                  ? 'bg-indigo-500 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {meta.published_count} 篇已发
            </span>
          </button>
        </div>

        <Button
          variant="outline"
          size="sm"
          icon={<FileText className="h-3.5 w-3.5" />}
          onClick={() => navigate('/studio')}
        >
          去成稿工作台写新稿
        </Button>
      </div>

      {/* Tab 1: 稿件进度列表 */}
      {activeTab === 'list' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <Card padding="sm">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              {/* Status filter pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-medium text-slate-500">
                  按状态筛选：
                </span>
                {STATUS_FILTER_TABS.map((tab) => {
                  const isActive = statusFilter === tab.value;
                  return (
                    <button
                      key={tab.value || 'all'}
                      type="button"
                      onClick={() => setStatusFilter(tab.value)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'border border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-white hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Template filter select */}
              <div className="flex items-center gap-2">
                <label
                  htmlFor="articles-template-filter"
                  className="shrink-0 text-xs font-medium text-slate-500"
                >
                  所用模板：
                </label>
                <select
                  id="articles-template-filter"
                  value={templateFilter}
                  onChange={(e) => setTemplateFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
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
          </Card>

          {/* Articles Table */}
          {loadingList ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-14 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              正在加载稿件列表...
            </div>
          ) : articles.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5 text-slate-500" />}
              title="当前筛选条件下暂无稿件"
              description="可以清空状态或模板筛选条件，或前往「今日可写清单 / 成稿工作台」生成新的初稿。"
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setStatusFilter('');
                    setTemplateFilter('');
                  }}
                >
                  重置筛选条件
                </Button>
              }
            />
          ) : (
            <Card padding="none" className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="min-w-[230px] px-4 py-3">稿件标题</th>
                      <th className="min-w-[170px] px-4 py-3">关联话题</th>
                      <th className="min-w-[150px] px-4 py-3">所用模板</th>
                      <th className="whitespace-nowrap px-4 py-3">当前状态</th>
                      <th className="whitespace-nowrap px-4 py-3">发布链接</th>
                      <th className="whitespace-nowrap px-4 py-3">效果自评</th>
                      <th className="min-w-[190px] px-4 py-3">一句复盘备注</th>
                      <th className="whitespace-nowrap px-4 py-3">更新时间</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right">
                        操作
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {articles.map((article) => {
                      const isPublished = article.status === 'published';
                      const isGoodPublished =
                        isPublished && article.self_rating === 'good';

                      return (
                        <tr
                          key={article.id}
                          className="align-top transition-colors hover:bg-slate-50/70"
                        >
                          {/* 稿件标题 */}
                          <td className="px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/studio?articleId=${article.id}`)
                              }
                              className="text-left text-sm font-semibold leading-snug text-slate-900 hover:text-indigo-600"
                            >
                              {article.title}
                            </button>
                            <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                              <span>#{article.id}</span>
                              <span>·</span>
                              <span>v{article.generation_count} 版本</span>
                            </div>
                          </td>

                          {/* 关联话题 */}
                          <td className="px-4 py-3.5 text-slate-600">
                            {article.topic_title ? (
                              <span className="line-clamp-2 leading-relaxed">
                                {article.topic_title}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>

                          {/* 所用模板 */}
                          <td className="px-4 py-3.5">
                            {article.template_name ? (
                              <div className="space-y-1">
                                <p className="font-medium text-slate-800">
                                  {article.template_name}
                                </p>
                                {article.template_category && (
                                  <Badge variant="slate">
                                    {
                                      TEMPLATE_CATEGORY_LABELS[
                                        article.template_category
                                      ]
                                    }
                                  </Badge>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">未绑定模板</span>
                            )}
                          </td>

                          {/* 当前状态 */}
                          <td className="whitespace-nowrap px-4 py-3.5">
                            <Badge
                              variant={getArticleStatusVariant(article.status)}
                              dot
                            >
                              {ARTICLE_STATUS_LABELS[article.status]}
                            </Badge>
                          </td>

                          {/* 发布链接 */}
                          <td className="whitespace-nowrap px-4 py-3.5">
                            {article.publish_url ? (
                              <a
                                href={article.publish_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-800 hover:underline"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                公众号原文
                              </a>
                            ) : (
                              <span className="text-slate-400">未回填</span>
                            )}
                          </td>

                          {/* 效果自评标签 */}
                          <td className="whitespace-nowrap px-4 py-3.5">
                            {article.self_rating ? (
                              <Badge
                                variant={getSelfRatingVariant(
                                  article.self_rating,
                                )}
                              >
                                {SELF_RATING_LABELS[article.self_rating]}
                              </Badge>
                            ) : (
                              <span className="text-slate-400">待自评</span>
                            )}
                          </td>

                          {/* 一句复盘备注 */}
                          <td className="px-4 py-3.5 text-slate-600">
                            {article.review_note ? (
                              <p className="line-clamp-2 leading-relaxed">
                                {article.review_note}
                              </p>
                            ) : (
                              <span className="text-slate-400">暂无备注</span>
                            )}
                          </td>

                          {/* 更新时间 */}
                          <td className="whitespace-nowrap px-4 py-3.5 tabular-nums text-slate-500">
                            {formatUpdatedAt(article.updated_at)}
                          </td>

                          {/* Row Actions */}
                          <td className="whitespace-nowrap px-4 py-3.5 text-right">
                            <div className="flex flex-col items-end gap-1.5">
                              <div className="flex items-center gap-1.5">
                                <Button
                                  variant="outline"
                                  size="xs"
                                  icon={<Pencil className="h-3 w-3" />}
                                  onClick={() =>
                                    navigate(`/studio?articleId=${article.id}`)
                                  }
                                >
                                  去工作台编辑
                                </Button>
                                <Button
                                  variant={isPublished ? 'ghost' : 'secondary'}
                                  size="xs"
                                  icon={<ClipboardCheck className="h-3 w-3" />}
                                  onClick={() => setEditingArticle(article)}
                                >
                                  {isPublished ? '更新复盘' : '标记已发 / 回填复盘'}
                                </Button>
                              </div>

                              {isPublished && (
                                <Button
                                  variant={
                                    isGoodPublished ? 'primary' : 'outline'
                                  }
                                  size="xs"
                                  icon={<Sparkles className="h-3 w-3" />}
                                  onClick={() =>
                                    navigate(
                                      `/templates?extractFromArticleId=${article.id}`,
                                    )
                                  }
                                >
                                  送回模板库提炼
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Tab 2: 周度轻量复盘（按模板浏览） */}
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
