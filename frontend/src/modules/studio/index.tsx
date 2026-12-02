import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Compass,
  FileText,
  Lightbulb,
  Loader2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  NoticeBanner,
  PageHeader,
} from '@/shared/components/ui';
import {
  TEMPLATE_CATEGORY_LABELS,
  type Article,
  type ArticleStatus,
  type Material,
  type Template,
  type TopicBriefing,
} from '@/shared/types';
import {
  exportStudioArticleWechat,
  fetchStudioContext,
  fetchTopicsForStudio,
  generateStudioDraft,
  regenerateStudioArticle,
  saveStudioArticle,
} from './api';
import { DraftEditorPane } from './components/DraftEditorPane';
import { SourceTracePane } from './components/SourceTracePane';
import {
  copyWechatRichText,
  downloadMarkdownFile,
} from './wechatExport';

interface FeedbackBanner {
  variant: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

function parsePositiveInt(raw: string | null): number | null {
  if (!raw) return null;
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export function StudioPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const queryTopicId = parsePositiveInt(searchParams.get('topicId'));
  const queryArticleId = parsePositiveInt(searchParams.get('articleId'));

  const [loading, setLoading] = useState<boolean>(true);
  const [fromMock, setFromMock] = useState<boolean>(false);
  const [allTopics, setAllTopics] = useState<TopicBriefing[]>([]);
  const [topic, setTopic] = useState<TopicBriefing | null>(null);
  const [availableMaterials, setAvailableMaterials] = useState<Material[]>([]);
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<number[]>([]);
  const [activeTemplates, setActiveTemplates] = useState<Template[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(
    null,
  );
  const [recommendedTemplateId, setRecommendedTemplateId] = useState<
    number | null
  >(null);
  const [personalViewpoint, setPersonalViewpoint] = useState<string>('');

  // Editable article state
  const [article, setArticle] = useState<Article | null>(null);
  const [draftTitle, setDraftTitle] = useState<string>('');
  const [draftOutline, setDraftOutline] = useState<string[]>([]);
  const [draftMarkdown, setDraftMarkdown] = useState<string>('');
  const [draftStatus, setDraftStatus] = useState<ArticleStatus>('draft');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);

  // Citation trace synchronization
  const [activeRefIndex, setActiveRefIndex] = useState<number | null>(null);
  const [highlightToken, setHighlightToken] = useState<number>(0);

  // Async action states
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isRegenerating, setIsRegenerating] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isExportingWechat, setIsExportingWechat] = useState<boolean>(false);
  const [justCopiedWechat, setJustCopiedWechat] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);

  const applyArticleToEditor = useCallback((nextArticle: Article | null) => {
    setArticle(nextArticle);
    if (nextArticle) {
      setDraftTitle(nextArticle.title);
      setDraftOutline(nextArticle.outline);
      setDraftMarkdown(nextArticle.content_markdown);
      setDraftStatus(nextArticle.status);
      setPersonalViewpoint(nextArticle.personal_viewpoint || '');
      setHasUnsavedChanges(false);
    } else {
      setDraftTitle('');
      setDraftOutline([]);
      setDraftMarkdown('');
      setDraftStatus('draft');
      setHasUnsavedChanges(false);
    }
    setActiveRefIndex(null);
  }, []);

  const loadContext = useCallback(
    async (opts: { topicId?: number | null; articleId?: number | null }) => {
      setLoading(true);
      try {
        const [ctxRes, topicsRes] = await Promise.all([
          fetchStudioContext(opts),
          fetchTopicsForStudio(),
        ]);

        const ctx = ctxRes.data;
        // Strictly guarantee only `active` templates appear in Studio selector
        const strictlyActive = ctx.active_templates.filter(
          (tpl) => tpl.status === 'active',
        );

        setFromMock(ctxRes.fromMock || topicsRes.fromMock);
        setAllTopics(topicsRes.data);
        setTopic(ctx.topic);
        setAvailableMaterials(ctx.available_materials);
        setSelectedMaterialIds(ctx.selected_material_ids);
        setActiveTemplates(strictlyActive);
        setRecommendedTemplateId(ctx.recommended_template_id);

        const defaultTplId =
          (ctx.article?.template_id &&
          strictlyActive.some((t) => t.id === ctx.article?.template_id)
            ? ctx.article.template_id
            : null) ??
          (ctx.recommended_template_id &&
          strictlyActive.some((t) => t.id === ctx.recommended_template_id)
            ? ctx.recommended_template_id
            : null) ??
          strictlyActive[0]?.id ??
          null;

        setSelectedTemplateId(defaultTplId);
        applyArticleToEditor(ctx.article);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : '加载成稿工作台上下文失败';
        setFeedback({ variant: 'error', message: msg });
      } finally {
        setLoading(false);
      }
    },
    [applyArticleToEditor],
  );

  useEffect(() => {
    void loadContext({ topicId: queryTopicId, articleId: queryArticleId });
  }, [queryTopicId, queryArticleId, loadContext]);

  const linkedMaterialIds = useMemo(
    () => (topic?.materials ?? []).map((m) => m.id),
    [topic],
  );

  const selectedTemplate = useMemo(
    () => activeTemplates.find((t) => t.id === selectedTemplateId) ?? null,
    [activeTemplates, selectedTemplateId],
  );

  const selectedMaterials = useMemo(() => {
    const idSet = new Set(selectedMaterialIds);
    return availableMaterials.filter((m) => idSet.has(m.id));
  }, [availableMaterials, selectedMaterialIds]);

  const handleTopicSwitch = (nextTopicIdRaw: string) => {
    const nextTopicId = Number(nextTopicIdRaw);
    if (!nextTopicId) return;
    setSearchParams({ topicId: String(nextTopicId) });
  };

  const handleToggleMaterial = (materialId: number) => {
    setSelectedMaterialIds((prev) =>
      prev.includes(materialId)
        ? prev.filter((id) => id !== materialId)
        : [...prev, materialId],
    );
  };

  const handleSelectLinkedOnly = () => {
    if (linkedMaterialIds.length > 0) {
      setSelectedMaterialIds(linkedMaterialIds);
    }
  };

  const handleCitationClick = (refIndex: number) => {
    setActiveRefIndex(refIndex);
    setHighlightToken((n) => n + 1);
  };

  const handleGenerateDraft = async () => {
    if (!topic) {
      setFeedback({
        variant: 'warning',
        message: '请先选择一个今日话题，或从「今日可写清单」点击「去写稿」进入。',
      });
      return;
    }
    if (!selectedTemplateId) {
      setFeedback({
        variant: 'warning',
        message: '当前没有处于「启用」状态的模板，请先到模板库启用至少一个模板。',
      });
      return;
    }
    if (selectedMaterialIds.length === 0) {
      setFeedback({
        variant: 'warning',
        message: '硬约束要求「素材负责事实，严禁纯编」，请至少勾选 1 条原始素材再生成初稿。',
      });
      return;
    }

    setIsGenerating(true);
    setFeedback(null);
    try {
      const res = await generateStudioDraft(
        {
          topic_id: topic.id,
          material_ids: selectedMaterialIds,
          template_id: selectedTemplateId,
          personal_viewpoint: personalViewpoint.trim(),
        },
        {
          topic,
          materials: selectedMaterials,
          template: selectedTemplate,
        },
      );
      setFromMock((prev) => prev || res.fromMock);
      applyArticleToEditor(res.data);
      setFeedback({
        variant: 'success',
        message: `初稿已生成（v${res.data.generation_count}），共关联 ${res.data.citations.length} 条可核验出处。可点击正文 [1][2] 徽章核对左栏原文。`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '生成初稿失败';
      setFeedback({ variant: 'error', message: msg });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRegenerateWithTemplate = async (nextTemplateId: number) => {
    if (!article) return;
    const targetTemplate =
      activeTemplates.find((t) => t.id === nextTemplateId) ?? selectedTemplate;

    setIsRegenerating(true);
    setFeedback(null);
    try {
      const res = await regenerateStudioArticle(
        article.id,
        {
          template_id: nextTemplateId,
          personal_viewpoint: personalViewpoint.trim(),
          material_ids: selectedMaterialIds,
        },
        {
          existingArticle: article,
          topic,
          materials: selectedMaterials,
          template: targetTemplate,
        },
      );
      setFromMock((prev) => prev || res.fromMock);
      setSelectedTemplateId(nextTemplateId);
      applyArticleToEditor(res.data);
      setFeedback({
        variant: 'success',
        message: `已切换模板「${targetTemplate?.name ?? ''}」重新生成初稿，当前升级至 v${res.data.generation_count}。`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '换模板重新生成失败';
      setFeedback({ variant: 'error', message: msg });
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleRegenerateWithInstruction = async (instruction: string) => {
    if (!article) return;

    setIsRegenerating(true);
    setFeedback(null);
    try {
      const res = await regenerateStudioArticle(
        article.id,
        {
          template_id: selectedTemplateId ?? undefined,
          personal_viewpoint: personalViewpoint.trim(),
          instruction,
          material_ids: selectedMaterialIds,
        },
        {
          existingArticle: article,
          topic,
          materials: selectedMaterials,
          template: selectedTemplate,
        },
      );
      setFromMock((prev) => prev || res.fromMock);
      applyArticleToEditor(res.data);
      setFeedback({
        variant: 'success',
        message: `已按补充观点指令重新生成初稿，当前升级至 v${res.data.generation_count}。`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '按补充指令重新生成失败';
      setFeedback({ variant: 'error', message: msg });
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleSave = async () => {
    if (!article) return;
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await saveStudioArticle(
        article.id,
        {
          title: draftTitle.trim() || article.title,
          outline: draftOutline.filter((item) => item.trim().length > 0),
          content_markdown: draftMarkdown,
          status: draftStatus,
          personal_viewpoint: personalViewpoint.trim(),
        },
        article,
      );
      setFromMock((prev) => prev || res.fromMock);
      setArticle(res.data);
      setHasUnsavedChanges(false);
      setFeedback({
        variant: 'success',
        message: '稿件修改与状态已保存。',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '保存修改失败';
      setFeedback({ variant: 'error', message: msg });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyWechat = async () => {
    if (!article) return;
    setIsExportingWechat(true);
    try {
      // Persist unsaved edits first so backend export-wechat matches what user sees
      if (hasUnsavedChanges) {
        const saved = await saveStudioArticle(
          article.id,
          {
            title: draftTitle.trim() || article.title,
            outline: draftOutline.filter((item) => item.trim().length > 0),
            content_markdown: draftMarkdown,
            status: draftStatus,
            personal_viewpoint: personalViewpoint.trim(),
          },
          article,
        );
        setFromMock((prev) => prev || saved.fromMock);
        setArticle(saved.data);
        setHasUnsavedChanges(false);
      }

      const exportRes = await exportStudioArticleWechat(article.id, {
        title: draftTitle.trim() || article.title,
        content_markdown: draftMarkdown,
        citations: article.citations,
      });

      const mode = await copyWechatRichText(
        exportRes.data.html,
        exportRes.data.plain_text,
      );
      setJustCopiedWechat(true);
      window.setTimeout(() => setJustCopiedWechat(false), 2600);
      setFeedback({
        variant: 'success',
        message:
          mode === 'rich'
            ? '已复制带基础排版样式的公众号富文本（HTML + 纯文本），可直接粘贴到微信公众号后台！'
            : '当前浏览器环境不支持富文本剪贴板，已自动降级复制纯文本内容。',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '复制到公众号失败';
      setFeedback({ variant: 'error', message: msg });
    } finally {
      setIsExportingWechat(false);
    }
  };

  const handleDownloadMarkdown = () => {
    if (!article) return;
    downloadMarkdownFile(
      draftTitle.trim() || article.title,
      draftMarkdown,
      article.citations,
    );
    setFeedback({
      variant: 'info',
      message: `已导出 Markdown 文件：${draftTitle.trim() || article.title}.md`,
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        step="04 成稿层"
        title="成稿工作台"
        badge={<Badge variant="indigo">最核心体验区</Badge>}
        description="将「话题 + 启用模板 + 原始素材」转化为可编辑初稿，左右对照溯源核验，支撑人工在 20–30 分钟内改到可发。"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              icon={<ArrowLeft className="h-3.5 w-3.5" />}
              onClick={() => navigate('/topics')}
            >
              返回今日清单
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon={<FileText className="h-3.5 w-3.5" />}
              onClick={() => navigate('/articles')}
            >
              查看稿件列表
            </Button>
          </>
        }
      />

      {fromMock && (
        <NoticeBanner variant="info" title="离线演示数据模式">
          当前未检测到本地 FastAPI 后端，工作台已自动切换至内置演示数据，一键生成、微循环重生成、引用溯源定位与公众号复制均可完整体验。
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

      {/* Top Configuration Bar (生成前配置) */}
      <Card
        title="生成前配置 · 话题 × 启用模板 × 个人观点"
        description="仅展示状态为「启用」的模板骨架，默认带入简报推荐模板"
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-800">
            <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
            硬约束：模板负责结构，素材负责事实，严禁纯编
          </span>
        }
      >
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
            正在加载工作台上下文...
          </div>
        ) : (
          <div className="space-y-4">
            {/* Topic selector + summary */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-2 lg:col-span-6">
                <label
                  htmlFor="studio-topic-select"
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                >
                  <Compass className="h-3.5 w-3.5 text-indigo-600" />
                  当前选题（可快速切换）
                </label>
                <select
                  id="studio-topic-select"
                  value={topic?.id ?? ''}
                  onChange={(e) => handleTopicSwitch(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                >
                  {allTopics.length === 0 && (
                    <option value="">暂无可用话题</option>
                  )}
                  {allTopics.map((item) => (
                    <option key={item.id} value={item.id}>
                      #{item.id} {item.title}
                    </option>
                  ))}
                </select>

                {topic && (
                  <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs leading-relaxed text-slate-600">
                    <p className="font-medium text-slate-800">
                      {topic.one_line_summary}
                    </p>
                    {topic.why_worth_writing && (
                      <p className="mt-1 text-[11px] text-slate-500">
                        为什么值得写：{topic.why_worth_writing}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Strictly Active Templates Dropdown + Personal Viewpoint */}
              <div className="space-y-3 lg:col-span-6">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="studio-template-select"
                      className="text-xs font-semibold text-slate-700"
                    >
                      选择模板骨架（仅显示「启用」模板）
                    </label>
                    <span className="text-[11px] text-slate-400">
                      可用启用模板：{activeTemplates.length} 套
                    </span>
                  </div>
                  <select
                    id="studio-template-select"
                    value={selectedTemplateId ?? ''}
                    onChange={(e) =>
                      setSelectedTemplateId(
                        e.target.value ? Number(e.target.value) : null,
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                  >
                    {activeTemplates.length === 0 ? (
                      <option value="">暂无已启用模板</option>
                    ) : (
                      activeTemplates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          【{TEMPLATE_CATEGORY_LABELS[tpl.category]}】{tpl.name}
                          {tpl.id === recommendedTemplateId
                            ? ' ★ 简报推荐'
                            : ''}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="studio-viewpoint-input"
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                  >
                    <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                    一句话个人观点 / 切入角度（可选）
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="studio-viewpoint-input"
                      type="text"
                      value={personalViewpoint}
                      onChange={(e) => {
                        setPersonalViewpoint(e.target.value);
                        if (article) setHasUnsavedChanges(true);
                      }}
                      placeholder="例如：别盲目追全自动 Multi-Agent，带人工检查点的半自动流水线才是小团队正解..."
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                    />
                    <Button
                      variant="primary"
                      size="md"
                      loading={isGenerating}
                      icon={<Sparkles className="h-4 w-4" />}
                      onClick={() => void handleGenerateDraft()}
                      className="shrink-0"
                    >
                      一键生成初稿
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Split-Pane Workspace: Left Source Trace + Right Draft Editor */}
      {!loading && (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
          <div className="xl:col-span-5 xl:sticky xl:top-5">
            <SourceTracePane
              availableMaterials={availableMaterials}
              linkedMaterialIds={linkedMaterialIds}
              selectedMaterialIds={selectedMaterialIds}
              citations={article?.citations ?? []}
              activeRefIndex={activeRefIndex}
              highlightToken={highlightToken}
              onToggleMaterial={handleToggleMaterial}
              onSelectLinkedOnly={handleSelectLinkedOnly}
              onClearActiveRef={() => setActiveRefIndex(null)}
            />
          </div>

          <div className="xl:col-span-7">
            <DraftEditorPane
              article={article}
              activeTemplates={activeTemplates}
              selectedTemplate={selectedTemplate}
              draftTitle={draftTitle}
              draftOutline={draftOutline}
              draftMarkdown={draftMarkdown}
              draftStatus={draftStatus}
              hasUnsavedChanges={hasUnsavedChanges}
              activeRefIndex={activeRefIndex}
              isGenerating={isGenerating}
              isRegenerating={isRegenerating}
              isSaving={isSaving}
              isExportingWechat={isExportingWechat}
              justCopiedWechat={justCopiedWechat}
              onTitleChange={(next) => {
                setDraftTitle(next);
                setHasUnsavedChanges(true);
              }}
              onOutlineChange={(next) => {
                setDraftOutline(next);
                setHasUnsavedChanges(true);
              }}
              onMarkdownChange={(next) => {
                setDraftMarkdown(next);
                setHasUnsavedChanges(true);
              }}
              onStatusChange={(next) => {
                setDraftStatus(next);
                setHasUnsavedChanges(true);
              }}
              onCitationClick={handleCitationClick}
              onGenerateFirstDraft={() => void handleGenerateDraft()}
              onRegenerateWithTemplate={(tplId) =>
                void handleRegenerateWithTemplate(tplId)
              }
              onRegenerateWithInstruction={(inst) =>
                void handleRegenerateWithInstruction(inst)
              }
              onSave={() => void handleSave()}
              onCopyWechat={() => void handleCopyWechat()}
              onDownloadMarkdown={handleDownloadMarkdown}
              onGoToArticles={() => navigate('/articles')}
            />
          </div>
        </div>
      )}
    </div>
  );
}
