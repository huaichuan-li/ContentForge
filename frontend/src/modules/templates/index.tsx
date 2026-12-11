import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getCached, invalidateCache, setCached } from '@/shared/cache';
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
  PillChip,
  SectionLabel,
} from '@/shared/components/ui';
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

const TEMPLATES_CACHE_KEY = 'templates:list';

interface TemplatesCache {
  templates: Template[];
  isMockMode: boolean;
}

export function TemplatesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const cachedInit = getCached<TemplatesCache>(TEMPLATES_CACHE_KEY);

  const [templates, setTemplates] = useState<Template[]>(() => cachedInit?.templates ?? []);
  const [topics, setTopics] = useState<TopicBriefing[]>(
    () => getCached<TopicBriefing[]>('topics:lite') ?? [],
  );
  const [loading, setLoading] = useState(() => !cachedInit);
  const [isMockMode, setIsMockMode] = useState(() => cachedInit?.isMockMode ?? false);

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

  const ensureTopicsLoaded = useCallback(async () => {
    const cachedTopics = getCached<TopicBriefing[]>('topics:lite');
    if (cachedTopics && cachedTopics.length > 0) {
      setTopics(cachedTopics);
      return;
    }
    try {
      const topicRes = await listTopicsForTrial();
      setTopics(topicRes.data);
      setCached('topics:lite', topicRes.data);
      if (topicRes.fromMock) {
        setIsMockMode(true);
      }
    } catch {
      // Non-blocking: trial & extract modals degrade cleanly when topic selector is empty
    }
  }, []);

  const loadData = useCallback(async (opts?: { background?: boolean }) => {
    const showLoading = !opts?.background && !getCached<TemplatesCache>(TEMPLATES_CACHE_KEY);
    if (showLoading) {
      setLoading(true);
    }
    try {
      const tplRes = await listTemplates();
      setTemplates(tplRes.data);
      setIsMockMode(tplRes.fromMock);
      setCached<TemplatesCache>(TEMPLATES_CACHE_KEY, {
        templates: tplRes.data,
        isMockMode: tplRes.fromMock,
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '加载写作模板失败',
        message: err instanceof Error ? err.message : '请检查本地服务状态',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData({ background: Boolean(getCached<TemplatesCache>(TEMPLATES_CACHE_KEY)) });
  }, [loadData]);

  // 跨模块闭环入口 1：来自「稿件与复盘」送回提炼 (?extractFromArticleId=<id>)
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
    void ensureTopicsLoaded();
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

  // 跨模块闭环入口 2：来自周度复盘聚焦停用 (?focusTemplateId=<id>)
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
        invalidateCache('templates:');
        invalidateCache('studio:');
        invalidateCache('topics:');
        setTemplates((prev) => prev.map((item) => (item.id === existingId ? res.data : item)));
        setFeedback({
          variant: 'success',
          message: `已保存模板「${res.data.name}」的骨架与风格修改`,
        });
      } else {
        const res = await createTemplate(payload);
        if (res.fromMock) setIsMockMode(true);
        invalidateCache('templates:');
        invalidateCache('studio:');
        invalidateCache('topics:');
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
      invalidateCache('templates:');
      invalidateCache('studio:');
      invalidateCache('topics:');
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
      invalidateCache('templates:');
      invalidateCache('studio:');
      invalidateCache('topics:');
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
    invalidateCache('templates:');
    invalidateCache('studio:');
    invalidateCache('topics:');
    setTemplates((prev) => [...prev, created]);
    setFeedback({
      variant: 'success',
      title: '爆款结构已沉淀为草稿模板',
      message: `「${created.name}」已保存为草稿待验证，完成试写预览后即可一键上线启用。`,
    });
  };

  const handleTemplateActivated = (activated: Template) => {
    invalidateCache('templates:');
    invalidateCache('studio:');
    invalidateCache('topics:');
    setTemplates((prev) => prev.map((item) => (item.id === activated.id ? activated : item)));
    setFeedback({
      variant: 'success',
      title: '模板已正式启用上线',
      message: `「${activated.name}」现已进入写作工作台的可用模板列表。`,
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
    <div className="space-y-6">
      <PageHeader
        title="写作模板"
        description="沉淀你的爆款结构与表达风格，支持从标杆好文中提炼复用骨架"
        badge={
          <Badge variant="teal">
            {activeCount} 个启用中 · 共 {templates.length} 套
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
                void ensureTopicsLoaded();
              }}
            >
              从爆款图文提炼
            </Button>
          </>
        }
      />

      {isMockMode ? (
        <p className="text-[12px] text-[#92918b]">
          当前正在使用内置示例模板预览，支持完整体验「从爆款图文提炼」4 步引导流与试写验证。
        </p>
      ) : null}

      {/* 来自周度复盘的聚焦定位快捷操作条 */}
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
              <Button size="xs" variant="outline" onClick={() => handleOpenEdit(focusedTemplate)}>
                编辑调优
              </Button>
            </div>
          }
        >
          已自动定位该模板卡片。若周度复盘表现偏弱，可直接点击右侧「立即停用该模板」，或进入编辑调优结构。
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

      {/* 分类 PillChip + 状态 PillChip */}
      <div className="space-y-3 border-b border-[#e5e3de] pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <SectionLabel className="mr-1">骨架分类</SectionLabel>
          <PillChip
            active={categoryFilter === 'all'}
            count={countsByCategory.all}
            onClick={() => setCategoryFilter('all')}
            className="px-3 py-1 text-[13px]"
          >
            全部骨架
          </PillChip>
          {CATEGORY_OPTIONS.map((opt) => (
            <PillChip
              key={opt.value}
              active={categoryFilter === opt.value}
              count={countsByCategory[opt.value]}
              onClick={() => setCategoryFilter(opt.value)}
              className="px-3 py-1 text-[13px]"
            >
              {opt.numberedLabel}
            </PillChip>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SectionLabel className="mr-1">模板状态</SectionLabel>
          {STATUS_FILTER_OPTIONS.map((opt) => (
            <PillChip
              key={opt.value}
              active={statusFilter === opt.value}
              onClick={() => setStatusFilter(opt.value)}
              className="px-3 py-1 text-[12px]"
            >
              {opt.label}
            </PillChip>
          ))}
        </div>
      </div>

      {/* 模板卡片网格 */}
      {loading ? (
        <Card padding="lg">
          <div className="py-12 text-center text-[14px] text-[#72706b]">正在加载写作模板…</div>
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
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredTemplates.map((tpl) => {
            const isFocused = focusedTemplateId === tpl.id;
            const isToggling = togglingTemplateId === tpl.id;
            const isDisabled = tpl.status === 'disabled';

            return (
              <Card
                key={tpl.id}
                id={`template-card-${tpl.id}`}
                padding="sm"
                highlighted={isFocused}
                className={isDisabled ? 'opacity-70' : undefined}
              >
                <div className="flex h-full flex-col justify-between gap-4">
                  <div className="space-y-3">
                    {/* 顶部定位与状态 */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={tpl.status === 'active' ? 'teal' : 'slate'}>
                            {tpl.status === 'active'
                              ? '启用中'
                              : TEMPLATE_STATUS_LABELS[tpl.status]}
                          </Badge>
                          <Badge variant="slate">{getNumberedCategoryLabel(tpl.category)}</Badge>
                          {tpl.source_article_id ? (
                            <Badge variant="ink">
                              <Sparkles className="h-3 w-3" />
                              自身爆文沉淀
                            </Badge>
                          ) : null}
                        </div>
                        <h3 className="text-[16px] font-medium leading-[1.4] text-[#27251e]">
                          {tpl.name}
                        </h3>
                        <p className="text-[12px] text-[#92918b]">适用 IP：{tpl.target_ip}</p>
                      </div>

                      {isFocused ? (
                        <button
                          type="button"
                          onClick={handleDismissFocus}
                          aria-label="取消高亮聚焦"
                          className="inline-flex items-center gap-1 rounded-full border border-[#d1d1cd] bg-[#f4f1ea] px-2.5 py-0.5 text-[11px] text-[#27251e] hover:bg-[#e5e3de]"
                        >
                          复盘定位
                          <X className="h-3 w-3" />
                        </button>
                      ) : null}
                    </div>

                    {/* 标题公式预览 */}
                    <div className="space-y-1.5 rounded-[12px] border border-[#e5e3de] bg-[#faf8f5] p-3">
                      <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#27251e]">
                        <BookOpen className="h-3.5 w-3.5 text-[#72706b]" />
                        <span>标题公式（{tpl.title_formulas.length} 条）</span>
                      </div>
                      <ul className="space-y-1 text-[12px] text-[#72706b]">
                        {tpl.title_formulas.slice(0, 2).map((formula, idx) => (
                          <li key={idx} className="truncate" title={formula}>
                            <span className="mr-1.5 text-[#92918b]">{idx + 1}.</span>
                            {formula}
                          </li>
                        ))}
                        {tpl.title_formulas.length > 2 ? (
                          <li className="text-[11px] text-[#92918b]">
                            + 其余 {tpl.title_formulas.length - 2} 条公式
                          </li>
                        ) : null}
                      </ul>
                    </div>

                    {/* 开头钩子 + 论点位摘要 */}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="rounded-[12px] border border-[#e5e3de] bg-[#faf8f5] p-2.5">
                        <div className="text-[11px] text-[#92918b]">开头钩子</div>
                        <div className="mt-0.5 flex items-center justify-between gap-2 text-[12px]">
                          <span className="truncate font-medium text-[#27251e]">
                            {tpl.opening_hook.hook_type}
                          </span>
                          <span className="shrink-0 text-[11px] text-[#92918b]">
                            约 {tpl.opening_hook.suggested_words} 字
                          </span>
                        </div>
                      </div>

                      <div className="rounded-[12px] border border-[#e5e3de] bg-[#faf8f5] p-2.5">
                        <div className="text-[11px] text-[#92918b]">结构论点位</div>
                        <div className="mt-0.5 flex items-center justify-between gap-2 text-[12px]">
                          <span className="shrink-0 font-medium text-[#27251e]">
                            {tpl.argument_slots.length} 段骨架
                          </span>
                          <span className="truncate text-[11px] text-[#72706b]">
                            {tpl.argument_slots.map((s) => s.slot_name.split('：')[0]).join(' → ')}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 风格约束与禁用词 */}
                    <div className="space-y-2 border-t border-[#e5e3de] pt-2.5">
                      <p className="text-[12px] leading-[1.5] text-[#72706b] line-clamp-2">
                        <span className="font-medium text-[#27251e]">语气约束：</span>
                        {tpl.tone_style}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#92918b]">
                          <AlertCircle className="h-3 w-3" />
                          禁用词：
                        </span>
                        {tpl.forbidden_words.length > 0 ? (
                          <>
                            {tpl.forbidden_words.slice(0, 5).map((word) => (
                              <span
                                key={word}
                                className="rounded-full border border-[#e5e3de] bg-[#f4f1ea] px-2 py-0.5 text-[11px] text-[#72706b]"
                              >
                                {word}
                              </span>
                            ))}
                            {tpl.forbidden_words.length > 5 ? (
                              <span className="text-[11px] text-[#92918b]">
                                +{tpl.forbidden_words.length - 5}
                              </span>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-[11px] text-[#92918b]">未设置</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 底部操作栏 */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5e3de] pt-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<Pencil className="h-3.5 w-3.5" />}
                        onClick={() => handleOpenEdit(tpl)}
                      >
                        编辑 / 详情
                      </Button>

                      <Button
                        size="sm"
                        variant="outline"
                        icon={<FlaskConical className="h-3.5 w-3.5" />}
                        onClick={() => {
                          setTrialTemplate(tpl);
                          void ensureTopicsLoaded();
                        }}
                      >
                        试写验证
                      </Button>
                    </div>

                    {tpl.status === 'active' ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Power className="h-3.5 w-3.5" />}
                        loading={isToggling}
                        onClick={() => void handleToggleStatus(tpl, 'disabled')}
                      >
                        停用
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="primary"
                        icon={<Power className="h-3.5 w-3.5" />}
                        loading={isToggling}
                        onClick={() => void handleToggleStatus(tpl, 'active')}
                      >
                        {tpl.status === 'draft_pending' ? '切换启用' : '重新启用'}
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
