import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  FlaskConical,
  Layers,
  Pencil,
  Plus,
  Power,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  NoticeBanner,
  PageHeader,
} from '@/shared/components/ui';
import type { BadgeVariant } from '@/shared/components/ui';
import type {
  Article,
  Template,
  TemplateCategory,
  TemplatePayload,
  TemplateStatus,
  TopicBriefing,
} from '@/shared/types';
import { TEMPLATE_STATUS_LABELS } from '@/shared/types';
import {
  createTemplate,
  deleteTemplate,
  fetchArticleById,
  listTemplates,
  listTopicsForTrial,
  updateTemplate,
  updateTemplateStatus,
} from './api';
import { ExtractTemplateModal } from './ExtractTemplateModal';
import { TemplateEditorModal } from './TemplateEditorModal';
import { TrialPreviewModal } from './TrialPreviewModal';
import {
  CATEGORY_OPTIONS,
  getNumberedCategoryLabel,
  STATUS_FILTER_OPTIONS,
} from './utils';

interface FeedbackState {
  variant: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  message: string;
}

const STATUS_BADGE_VARIANT: Record<TemplateStatus, BadgeVariant> = {
  active: 'emerald',
  draft_pending: 'amber',
  disabled: 'slate',
};

export function TemplatesPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [templates, setTemplates] = useState<Template[]>([]);
  const [topics, setTopics] = useState<TopicBriefing[]>([]);
  const [loading, setLoading] = useState(true);
  const [isMockMode, setIsMockMode] = useState(false);

  const [categoryFilter, setCategoryFilter] = useState<TemplateCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<TemplateStatus | 'all'>('all');

  const [extractModalOpen, setExtractModalOpen] = useState(false);
  const [prefillArticle, setPrefillArticle] = useState<Article | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [deletingTemplate, setDeletingTemplate] = useState(false);

  const [trialTemplate, setTrialTemplate] = useState<Template | null>(null);
  const [togglingTemplateId, setTogglingTemplateId] = useState<number | null>(null);

  const [focusedTemplateId, setFocusedTemplateId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const handledExtractArticleRef = useRef<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tplRes, topicRes] = await Promise.all([listTemplates(), listTopicsForTrial()]);
      setTemplates(tplRes.data);
      setTopics(topicRes.data);
      if (tplRes.fromMock || topicRes.fromMock) {
        setIsMockMode(true);
      }
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '加载模板库失败',
        message: err instanceof Error ? err.message : '请检查后端服务状态',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // 跨模块闭环入口 1：来自模块 5「送回模板库提炼」 (?extractFromArticleId=<id>)
  const extractFromArticleIdParam = searchParams.get('extractFromArticleId');
  useEffect(() => {
    if (!extractFromArticleIdParam) {
      handledExtractArticleRef.current = null;
      return;
    }
    if (handledExtractArticleRef.current === extractFromArticleIdParam) {
      return;
    }
    handledExtractArticleRef.current = extractFromArticleIdParam;

    const articleId = Number(extractFromArticleIdParam);
    if (Number.isNaN(articleId) || articleId <= 0) return;

    let cancelled = false;
    void (async () => {
      try {
        const res = await fetchArticleById(articleId);
        if (cancelled) return;
        if (res.fromMock) setIsMockMode(true);
        if (res.data) {
          setPrefillArticle(res.data);
          setExtractModalOpen(true);
        } else {
          setFeedback({
            variant: 'warning',
            title: '未找到指定回流稿件',
            message: `未能定位稿件 #${articleId}，已为你打开「从爆款图文提炼」以便手动粘贴正文。`,
          });
          setPrefillArticle(null);
          setExtractModalOpen(true);
        }
      } catch (err) {
        if (cancelled) return;
        setFeedback({
          variant: 'error',
          title: '加载回流稿件失败',
          message: err instanceof Error ? err.message : '无法读取稿件正文',
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [extractFromArticleIdParam]);

  // 跨模块闭环入口 2：来自模块 5 周度复盘「表现差？去模板库停用」 (?focusTemplateId=<id>)
  const focusTemplateIdParam = searchParams.get('focusTemplateId');
  useEffect(() => {
    if (!focusTemplateIdParam) return;
    const numericId = Number(focusTemplateIdParam);
    if (Number.isNaN(numericId) || numericId <= 0) return;

    setCategoryFilter('all');
    setStatusFilter('all');
    setFocusedTemplateId(numericId);
  }, [focusTemplateIdParam]);

  useEffect(() => {
    if (focusedTemplateId === null || loading) return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`template-card-${focusedTemplateId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [focusedTemplateId, loading]);

  const countsByCategory = useMemo(() => {
    const map: Record<TemplateCategory | 'all', number> = {
      all: templates.length,
      quick_comment: 0,
      deep_dive: 0,
      tool_review: 0,
      opinion_clash: 0,
    };
    for (const tpl of templates) {
      map[tpl.category] += 1;
    }
    return map;
  }, [templates]);

  const activeCount = useMemo(
    () => templates.filter((tpl) => tpl.status === 'active').length,
    [templates],
  );

  const filteredTemplates = useMemo(() => {
    return templates.filter((tpl) => {
      if (categoryFilter !== 'all' && tpl.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && tpl.status !== statusFilter) return false;
      return true;
    });
  }, [templates, categoryFilter, statusFilter]);

  const clearUrlParam = (key: string) => {
    const next = new URLSearchParams(searchParams);
    next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const handleCloseExtractModal = () => {
    setExtractModalOpen(false);
    setPrefillArticle(null);
    if (searchParams.has('extractFromArticleId')) {
      clearUrlParam('extractFromArticleId');
    }
  };

  const handleDismissFocus = () => {
    setFocusedTemplateId(null);
    if (searchParams.has('focusTemplateId')) {
      clearUrlParam('focusTemplateId');
    }
  };

  const handleOpenManualCreate = () => {
    setEditingTemplate(null);
    setEditorOpen(true);
  };

  const handleOpenEdit = (tpl: Template) => {
    setEditingTemplate(tpl);
    setEditorOpen(true);
  };

  const handleSaveTemplate = async (payload: TemplatePayload, existingId: number | null) => {
    setSavingTemplate(true);
    try {
      if (existingId !== null) {
        const res = await updateTemplate(existingId, payload);
        if (res.fromMock) setIsMockMode(true);
        setTemplates((prev) => prev.map((item) => (item.id === existingId ? res.data : item)));
        setFeedback({
          variant: 'success',
          message: `已保存模板「${res.data.name}」的骨架与风格修改`,
        });
      } else {
        const res = await createTemplate(payload);
        if (res.fromMock) setIsMockMode(true);
        setTemplates((prev) => [...prev, res.data]);
        setFeedback({
          variant: 'success',
          title: '模板创建成功',
          message: `已新建模板「${res.data.name}」（状态：${TEMPLATE_STATUS_LABELS[res.data.status]}），可点击「试写验证」预览效果。`,
        });
      }
      setEditorOpen(false);
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleDeleteTemplate = async (tpl: Template) => {
    setDeletingTemplate(true);
    try {
      const res = await deleteTemplate(tpl.id);
      if (res.fromMock) setIsMockMode(true);
      setTemplates((prev) => prev.filter((item) => item.id !== tpl.id));
      if (focusedTemplateId === tpl.id) {
        handleDismissFocus();
      }
      setEditorOpen(false);
      setFeedback({
        variant: 'info',
        message: `已删除模板「${tpl.name}」`,
      });
    } finally {
      setDeletingTemplate(false);
    }
  };

  const handleToggleStatus = async (tpl: Template, targetStatus: TemplateStatus) => {
    setTogglingTemplateId(tpl.id);
    try {
      const res = await updateTemplateStatus(tpl.id, targetStatus);
      if (res.fromMock) setIsMockMode(true);
      setTemplates((prev) => prev.map((item) => (item.id === tpl.id ? res.data : item)));
      setFeedback({
        variant: targetStatus === 'active' ? 'success' : 'info',
        message: `模板「${res.data.name}」状态已切换为「${TEMPLATE_STATUS_LABELS[targetStatus]}」`,
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        message: err instanceof Error ? err.message : '切换模板状态失败',
      });
    } finally {
      setTogglingTemplateId(null);
    }
  };

  const handleTemplateCreatedFromExtract = (created: Template) => {
    setTemplates((prev) => [...prev, created]);
    setFeedback({
      variant: 'success',
      title: '爆款结构已沉淀为草稿模板',
      message: `「${created.name}」已保存为草稿待验证，完成试写预览后即可一键上线启用。`,
    });
  };

  const handleTemplateActivated = (activated: Template) => {
    setTemplates((prev) => prev.map((item) => (item.id === activated.id ? activated : item)));
    setFeedback({
      variant: 'success',
      title: '模板已正式启用上线',
      message: `「${activated.name}」现已进入成稿工作台的可用模板列表，写作时可直接套用。`,
    });
  };

  const focusedTemplate = useMemo(
    () =>
      focusedTemplateId !== null
        ? templates.find((item) => item.id === focusedTemplateId) ?? null
        : null,
    [focusedTemplateId, templates],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        step="03 · 结构资产层（含模板提炼流）"
        title="模板库"
        description="沉淀头部博主与自身验证过的 4 类核心爆款骨架，做到“骨皮分离、填空即用”；支持从爆款图文反向提炼并经试写验证后上线。"
        badge={
          <Badge variant="emerald" dot>
            {activeCount} 个启用中 · 共 {templates.length} 套骨架
          </Badge>
        }
        actions={
          <>
            <Button
              variant="outline"
              icon={<Plus className="h-4 w-4" />}
              onClick={handleOpenManualCreate}
            >
              手动新建模板
            </Button>
            <Button
              variant="primary"
              icon={<Wand2 className="h-4 w-4" />}
              onClick={() => {
                setPrefillArticle(null);
                setExtractModalOpen(true);
              }}
            >
              从爆款图文提炼
            </Button>
          </>
        }
      />

      {isMockMode ? (
        <NoticeBanner variant="info" title="当前处于本地演示数据模式">
          已加载内置 4 类核心骨架模板，完整支持「从爆款图文提炼」4 步引导流、骨皮分离校准、历史话题试写预览与状态启停。
        </NoticeBanner>
      ) : null}

      {/* 来自模块 5 周度复盘的聚焦定位快捷操作条 */}
      {focusedTemplate ? (
        <NoticeBanner
          variant="warning"
          title={`来自周度复盘定位：模板「${focusedTemplate.name}」`}
          onDismiss={handleDismissFocus}
          action={
            <div className="flex flex-wrap items-center gap-1.5">
              {focusedTemplate.status !== 'disabled' ? (
                <Button
                  size="xs"
                  variant="danger"
                  icon={<Power className="h-3.5 w-3.5" />}
                  loading={togglingTemplateId === focusedTemplate.id}
                  onClick={() => void handleToggleStatus(focusedTemplate, 'disabled')}
                >
                  立即停用该模板
                </Button>
              ) : (
                <Badge variant="slate">已停用</Badge>
              )}
              <Button
                size="xs"
                variant="outline"
                onClick={() => handleOpenEdit(focusedTemplate)}
              >
                编辑调优
              </Button>
            </div>
          }
        >
          已自动高亮定位该模板卡片。若周度复盘效果持续偏弱，可直接点击右侧「立即停用该模板」（停用后不再出现在成稿工作台），或点击「编辑调优」迭代结构。
        </NoticeBanner>
      ) : null}

      {feedback ? (
        <NoticeBanner
          variant={feedback.variant}
          title={feedback.title}
          onDismiss={() => setFeedback(null)}
        >
          {feedback.message}
        </NoticeBanner>
      ) : null}

      {/* 分类 Pills（4 类核心骨架）+ 状态筛选 */}
      <Card padding="sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                categoryFilter === 'all'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
              }`}
            >
              <span>全部骨架</span>
              <span
                className={`rounded-full px-1.5 text-[11px] tabular-nums ${
                  categoryFilter === 'all' ? 'bg-indigo-500 text-white' : 'bg-white text-slate-500'
                }`}
              >
                {countsByCategory.all}
              </span>
            </button>

            {CATEGORY_OPTIONS.map((opt) => {
              const active = categoryFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setCategoryFilter(opt.value)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                  }`}
                >
                  <span>{opt.numberedLabel}</span>
                  <span
                    className={`rounded-full px-1.5 text-[11px] tabular-nums ${
                      active ? 'bg-indigo-500 text-white' : 'bg-white text-slate-500'
                    }`}
                  >
                    {countsByCategory[opt.value]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 lg:border-t-0 lg:pt-0">
            <span className="mr-1 text-xs text-slate-500">状态：</span>
            {STATUS_FILTER_OPTIONS.map((opt) => {
              const active = statusFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* 模板卡片网格 */}
      {loading ? (
        <Card padding="lg">
          <div className="py-12 text-center text-sm text-slate-500">正在加载结构资产模板库...</div>
        </Card>
      ) : filteredTemplates.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-5 w-5" />}
          title="当前筛选条件下暂无模板"
          description="点击「从爆款图文提炼」投喂 1–3 篇同类型标杆爆文，自动抽离结构骨架并完成本 IP 骨皮分离。"
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="primary"
                icon={<Wand2 className="h-4 w-4" />}
                onClick={() => {
                  setPrefillArticle(null);
                  setExtractModalOpen(true);
                }}
              >
                从爆款图文提炼
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setCategoryFilter('all');
                  setStatusFilter('all');
                }}
              >
                重置筛选
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {filteredTemplates.map((tpl) => {
            const isFocused = focusedTemplateId === tpl.id;
            const isToggling = togglingTemplateId === tpl.id;
            const isDisabled = tpl.status === 'disabled';

            return (
              <Card
                key={tpl.id}
                id={`template-card-${tpl.id}`}
                padding="md"
                highlighted={isFocused}
                className={isDisabled ? 'bg-slate-50/75 opacity-85' : undefined}
              >
                <div className="flex h-full flex-col justify-between gap-4">
                  <div className="space-y-3.5">
                    {/* 顶部定位与状态 */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="indigo">{getNumberedCategoryLabel(tpl.category)}</Badge>
                          <Badge variant={STATUS_BADGE_VARIANT[tpl.status]} dot>
                            {TEMPLATE_STATUS_LABELS[tpl.status]}
                          </Badge>
                          <Badge variant="sky">适用 IP：{tpl.target_ip}</Badge>
                          {tpl.source_article_id ? (
                            <Badge variant="emerald">
                              <Sparkles className="h-3 w-3" />
                              自身爆文沉淀
                            </Badge>
                          ) : null}
                        </div>
                        <h3 className="text-base font-semibold text-slate-900">{tpl.name}</h3>
                      </div>

                      {isFocused ? (
                        <button
                          type="button"
                          onClick={handleDismissFocus}
                          aria-label="取消高亮聚焦"
                          className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-200/70"
                        >
                          复盘定位
                          <X className="h-3 w-3" />
                        </button>
                      ) : null}
                    </div>

                    {/* 标题公式预览 */}
                    <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-3 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                        <span className="inline-flex items-center gap-1.5">
                          <BookOpen className="h-3.5 w-3.5 text-indigo-500" />
                          标题公式预览（{tpl.title_formulas.length} 条）
                        </span>
                      </div>
                      <ul className="space-y-1 text-xs text-slate-600">
                        {tpl.title_formulas.slice(0, 2).map((formula, idx) => (
                          <li key={idx} className="truncate" title={formula}>
                            <span className="mr-1.5 font-semibold text-slate-400">{idx + 1}.</span>
                            {formula}
                          </li>
                        ))}
                        {tpl.title_formulas.length > 2 ? (
                          <li className="text-[11px] text-slate-400">
                            + 其余 {tpl.title_formulas.length - 2} 条公式（点击编辑查看全部）
                          </li>
                        ) : null}
                      </ul>
                    </div>

                    {/* 开头钩子 + 论点位数量 */}
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                        <div className="text-[11px] font-medium text-slate-400">开头钩子类型</div>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-slate-800">
                            {tpl.opening_hook.hook_type}
                          </span>
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                            约 {tpl.opening_hook.suggested_words} 字
                          </span>
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                        <div className="text-[11px] font-medium text-slate-400">结构论点位</div>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-800">
                            {tpl.argument_slots.length} 段推进骨架
                          </span>
                          <span className="truncate text-[11px] text-slate-500">
                            {tpl.argument_slots.map((s) => s.slot_name.split('：')[0]).join(' → ')}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 风格约束摘要：语气 + 禁用词 */}
                    <div className="space-y-2 rounded-lg border border-slate-200/70 bg-white p-3">
                      <div className="text-xs text-slate-600 line-clamp-2">
                        <span className="font-semibold text-slate-800">本 IP 语气约束：</span>
                        {tpl.tone_style}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600">
                          <AlertCircle className="h-3 w-3" />
                          禁用词：
                        </span>
                        {tpl.forbidden_words.length > 0 ? (
                          <>
                            {tpl.forbidden_words.slice(0, 6).map((word) => (
                              <span
                                key={word}
                                className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] text-rose-700 ring-1 ring-inset ring-rose-200/70"
                              >
                                {word}
                              </span>
                            ))}
                            {tpl.forbidden_words.length > 6 ? (
                              <span className="text-[11px] text-slate-400">
                                +{tpl.forbidden_words.length - 6}
                              </span>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-[11px] text-slate-400">未设置</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 底部操作按钮 */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<Pencil className="h-3.5 w-3.5" />}
                        onClick={() => handleOpenEdit(tpl)}
                      >
                        编辑 / 查看详情
                      </Button>

                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<FlaskConical className="h-3.5 w-3.5" />}
                        onClick={() => setTrialTemplate(tpl)}
                      >
                        试写验证
                      </Button>
                    </div>

                    {tpl.status === 'active' ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Power className="h-3.5 w-3.5 text-rose-500" />}
                        loading={isToggling}
                        onClick={() => void handleToggleStatus(tpl, 'disabled')}
                      >
                        切换为停用
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant={tpl.status === 'draft_pending' ? 'success' : 'primary'}
                        icon={<Power className="h-3.5 w-3.5" />}
                        loading={isToggling}
                        onClick={() => void handleToggleStatus(tpl, 'active')}
                      >
                        {tpl.status === 'draft_pending' ? '切换为启用' : '重新启用'}
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ExtractTemplateModal
        open={extractModalOpen}
        topics={topics}
        prefillArticle={prefillArticle}
        onClose={handleCloseExtractModal}
        onTemplateCreated={handleTemplateCreatedFromExtract}
        onTemplateActivated={handleTemplateActivated}
      />

      <TemplateEditorModal
        open={editorOpen}
        initialTemplate={editingTemplate}
        submitting={savingTemplate}
        deleting={deletingTemplate}
        onClose={() => setEditorOpen(false)}
        onSave={handleSaveTemplate}
        onDelete={handleDeleteTemplate}
      />

      <TrialPreviewModal
        open={trialTemplate !== null}
        template={trialTemplate}
        topics={topics}
        onClose={() => setTrialTemplate(null)}
        onActivateTemplate={async (tpl) => {
          await handleToggleStatus(tpl, 'active');
        }}
      />
    </div>
  );
}
