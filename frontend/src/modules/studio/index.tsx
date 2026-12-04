import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  Button,
  Card,
  NoticeBanner,
  PageHeader,
  SectionLabel,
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
          err instanceof Error ? err.message : '加载写作工作台上下文失败';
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
        message: '请先选择一个选题，或从「今日选题」进入写作。',
      });
      return;
    }
    if (!selectedTemplateId) {
      setFeedback({
        variant: 'warning',
        message: '当前没有处于「启用」状态的模板，请先在「写作模板」中启用至少一套模板。',
      });
      return;
    }
    if (selectedMaterialIds.length === 0) {
      setFeedback({
        variant: 'warning',
        message: '请至少勾选 1 条参考素材再起草初稿（模板负责结构 · 素材负责事实）。',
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
        message: `初稿已生成（v${res.data.generation_count}），共关联 ${res.data.citations.length} 条可核验出处。点击正文 [1][2] 可定位左栏原文。`,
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
        message: `已切换模板「${targetTemplate?.name ?? ''}」重写初稿，当前为 v${res.data.generation_count}。`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '换模板重写失败';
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
        message: `已按补充观点重新起草，当前为 v${res.data.generation_count}。`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '按补充观点重写失败';
      setFeedback({ variant: 'error', message: msg });
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleSave = useCallback(async () => {
    if (!article || isSaving) return;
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
  }, [
    article,
    isSaving,
    draftTitle,
    draftOutline,
    draftMarkdown,
    draftStatus,
    personalViewpoint,
  ]);

  // Global Ctrl+S / Cmd+S shortcut for effortless saving
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (article && !isSaving) {
          void handleSave();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [article, isSaving, handleSave]);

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
            ? '已复制带排版样式的公众号富文本，可直接粘贴到公众号编辑器。'
            : '当前浏览器不支持富文本剪贴板，已自动降级复制纯文本内容。',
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
      message: `已导出 Markdown：${draftTitle.trim() || article.title}.md`,
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="写作工作台"
        description="基于已选素材与结构模板起草初稿，对照原文溯源完成精修与导出"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              icon={<ArrowLeft className="h-3.5 w-3.5" />}
              onClick={() => navigate('/topics')}
            >
              返回今日选题
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon={<FileText className="h-3.5 w-3.5" />}
              onClick={() => navigate('/articles')}
            >
              稿件与复盘
            </Button>
          </>
        }
      />

      {fromMock && (
        <NoticeBanner variant="info" title="演示模式">
          当前使用本地演示数据，起草初稿、引用溯源定位、微循环重写与公众号复制均可直接体验。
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

      {/* Clean Top Writing Strip */}
      <Card padding="md">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-[14px] font-normal text-[#72706b]">
            <Loader2 className="h-4 w-4 animate-spin text-[#27251e]" />
            正在载入写作上下文...
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Topic selector */}
              <div className="space-y-1.5 lg:col-span-6">
                <SectionLabel>
                  <label htmlFor="studio-topic-select">当前选题</label>
                </SectionLabel>
                <select
                  id="studio-topic-select"
                  value={topic?.id ?? ''}
                  onChange={(e) => handleTopicSwitch(e.target.value)}
                  className="w-full rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3.5 py-2 text-[14px] font-normal text-[#27251e] transition-colors focus:border-[#016a71]/60 focus:outline-none focus:ring-2 focus:ring-[#016a71]/15"
                >
                  {allTopics.length === 0 && (
                    <option value="">暂无可用选题</option>
                  )}
                  {allTopics.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
                {topic && (
                  <p className="line-clamp-2 text-[12px] font-normal leading-[1.45] text-[#72706b]">
                    {topic.one_line_summary}
                  </p>
                )}
              </div>

              {/* Strictly Active Templates Dropdown */}
              <div className="space-y-1.5 lg:col-span-6">
                <div className="flex items-center justify-between gap-2">
                  <SectionLabel>
                    <label htmlFor="studio-template-select">
                      结构模板（仅展示启用模板）
                    </label>
                  </SectionLabel>
                  <span className="text-[11px] font-normal text-[#92918b]">
                    可用 {activeTemplates.length} 套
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
                  className="w-full rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3.5 py-2 text-[14px] font-normal text-[#27251e] transition-colors focus:border-[#016a71]/60 focus:outline-none focus:ring-2 focus:ring-[#016a71]/15"
                >
                  {activeTemplates.length === 0 ? (
                    <option value="">暂无已启用模板</option>
                  ) : (
                    activeTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        【{TEMPLATE_CATEGORY_LABELS[tpl.category]}】{tpl.name}
                        {tpl.id === recommendedTemplateId ? ' · 推荐' : ''}
                      </option>
                    ))
                  )}
                </select>
                {topic?.why_worth_writing && (
                  <p className="line-clamp-2 text-[12px] font-normal leading-[1.45] text-[#92918b]">
                    切入参考：{topic.why_worth_writing}
                  </p>
                )}
              </div>
            </div>

            {/* Inline Personal Viewpoint + Primary Ink CTA */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="cf-hero-glow flex flex-1 items-center rounded-[12px] border border-[#d1d1cd] bg-[#faf8f5]/60 px-3.5 py-0.5">
                <input
                  id="studio-viewpoint-input"
                  type="text"
                  value={personalViewpoint}
                  onChange={(e) => {
                    setPersonalViewpoint(e.target.value);
                    if (article) setHasUnsavedChanges(true);
                  }}
                  placeholder="补充你的个人观点或切入角度（可选）"
                  aria-label="补充你的个人观点或切入角度"
                  className="w-full bg-transparent py-2 text-[14px] font-normal text-[#27251e] placeholder:text-[#92918b] focus:outline-none"
                />
              </div>
              <Button
                variant="primary"
                size="lg"
                loading={isGenerating}
                icon={<Sparkles className="h-4 w-4" />}
                onClick={() => void handleGenerateDraft()}
                className="shrink-0"
              >
                一键生成初稿
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-normal text-[#92918b]">
              <span>模板负责结构 · 素材负责事实</span>
              <span>已勾选 {selectedMaterialIds.length} 条参考素材</span>
            </div>
          </div>
        )}
      </Card>

      {/* Split Paper Workspace: Left Source Trace + Right Draft Editor */}
      {!loading && (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
          <div className="xl:col-span-5 xl:sticky xl:top-6">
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
