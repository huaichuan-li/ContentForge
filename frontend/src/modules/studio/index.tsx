import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  ClipboardCopy,
  Download,
  ExternalLink,
  FileSearch,
  ImagePlus,
  Loader2,
  Maximize2,
  Minimize2,
  PanelLeft,
  PanelRight,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import {
  Button,
  NoticeBanner,
  PillChip,
  SectionLabel,
} from '@/shared/components/ui';
import {
  ARTICLE_STATUS_LABELS,
  TEMPLATE_CATEGORY_LABELS,
  type Article,
  type ArticleStatus,
  type Material,
  type StudioGeneratedImage,
  type StudioImageConfig,
  type Template,
  type TopicBriefing,
} from '@/shared/types';
import {
  exportStudioArticleWechat,
  fetchStudioArticleImages,
  fetchStudioContext,
  fetchStudioImageConfig,
  fetchTopicsForStudio,
  generateStudioDraft,
  generateStudioImage,
  regenerateStudioArticle,
  saveStudioArticle,
  type GenerateImagePayload,
} from './api';
import { DraftEditorPane } from './components/DraftEditorPane';
import { SourceTracePane } from './components/SourceTracePane';
import { StudioImagePanel } from './components/StudioImagePanel';
import { StudioInspectorPane } from './components/StudioInspectorPane';
import {
  copyWechatRichText,
  downloadMarkdownFile,
} from './wechatExport';

interface FeedbackBanner {
  variant: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

const STATUS_OPTIONS: ArticleStatus[] = [
  'draft',
  'in_review',
  'ready',
  'published',
];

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
  const focusMode = searchParams.get('focus') === '1';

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

  // Codex 3-pane & focus drawer UI state
  const [leftPaneOpen, setLeftPaneOpen] = useState<boolean>(true);
  const [rightPaneOpen, setRightPaneOpen] = useState<boolean>(true);
  const [leftTab, setLeftTab] = useState<'sources' | 'setup'>('sources');
  const [rightTab, setRightTab] = useState<'assistant' | 'images'>('assistant');
  const [mobilePane, setMobilePane] = useState<'left' | 'center' | 'right'>(
    'center',
  );
  const [focusSourceDrawerOpen, setFocusSourceDrawerOpen] =
    useState<boolean>(false);
  const [focusImageDrawerOpen, setFocusImageDrawerOpen] =
    useState<boolean>(false);

  // AI Image generation state (placeholder or connected real API)
  const [imageConfig, setImageConfig] = useState<StudioImageConfig | null>(null);
  const [articleImages, setArticleImages] = useState<StudioGeneratedImage[]>([]);
  const [isGeneratingImage, setIsGeneratingImage] = useState<boolean>(false);
  const [editorCursorPos, setEditorCursorPos] = useState<number | null>(null);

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
        const [ctxRes, topicsRes, imgCfgRes] = await Promise.all([
          fetchStudioContext(opts),
          fetchTopicsForStudio(),
          fetchStudioImageConfig(),
        ]);

        const ctx = ctxRes.data;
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
        setImageConfig(imgCfgRes.data);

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
        setLeftTab(ctx.article ? 'sources' : 'setup');

        if (ctx.article?.id && !ctxRes.fromMock) {
          try {
            const imgsRes = await fetchStudioArticleImages(ctx.article.id);
            setArticleImages(imgsRes.data);
          } catch {
            setArticleImages([]);
          }
        } else {
          setArticleImages([]);
        }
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

  useEffect(() => {
    if (!focusMode) {
      setFocusSourceDrawerOpen(false);
      setFocusImageDrawerOpen(false);
    }
  }, [focusMode]);

  useEffect(() => {
    if (!focusSourceDrawerOpen && !focusImageDrawerOpen) return;
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setFocusSourceDrawerOpen(false);
        setFocusImageDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [focusSourceDrawerOpen, focusImageDrawerOpen]);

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

  const charCount = draftMarkdown.replace(/\s+/g, '').length;
  const estReadMinutes = Math.max(1, Math.round(charCount / 400));

  const setFocusMode = (nextFocus: boolean) => {
    const nextParams = new URLSearchParams(searchParams);
    if (nextFocus) {
      nextParams.set('focus', '1');
    } else {
      nextParams.delete('focus');
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleTopicSwitch = (nextTopicIdRaw: string) => {
    const nextTopicId = Number(nextTopicIdRaw);
    if (!nextTopicId) return;
    const nextParams = new URLSearchParams();
    nextParams.set('topicId', String(nextTopicId));
    if (focusMode) {
      nextParams.set('focus', '1');
    }
    setSearchParams(nextParams);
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
    if (focusMode) {
      setFocusSourceDrawerOpen(true);
    } else {
      setLeftPaneOpen(true);
      setLeftTab('sources');
      setMobilePane('left');
    }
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
      setLeftTab('sources');
      setMobilePane('center');
      setFeedback({
        variant: 'success',
        message: `初稿已生成（v${res.data.generation_count}），共关联 ${res.data.citations.length} 条可核验出处。`,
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
        message: `已按补充指令重新起草，当前为 v${res.data.generation_count}。`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '按补充观点重写失败';
      setFeedback({ variant: 'error', message: msg });
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleSave = useCallback(async () => {
    if (!article || isSaving) return false;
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
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '保存修改失败';
      setFeedback({ variant: 'error', message: msg });
      return false;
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

  // Global Ctrl+S / Cmd+S shortcut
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

  const handleOpenDedicatedPage = async () => {
    if (article && hasUnsavedChanges && !isSaving) {
      await handleSave();
    }
    const nextParams = new URLSearchParams();
    if (article) {
      nextParams.set('articleId', String(article.id));
    } else if (topic) {
      nextParams.set('topicId', String(topic.id));
    }
    nextParams.set('focus', '1');
    const url = `/studio?${nextParams.toString()}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopyWechat = async () => {
    if (!article) return;
    setIsExportingWechat(true);
    try {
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

  const handleOpenImagesPanel = () => {
    if (focusMode) {
      setFocusImageDrawerOpen(true);
    } else {
      setRightPaneOpen(true);
      setRightTab('images');
      setMobilePane('right');
    }
  };

  const handleGenerateImage = async (payload: GenerateImagePayload) => {
    setIsGeneratingImage(true);
    setFeedback(null);
    try {
      const res = await generateStudioImage(payload);
      setFromMock((prev) => prev || res.fromMock);
      setArticleImages((prev) => [res.data, ...prev]);
      setFeedback({
        variant: res.data.is_placeholder ? 'info' : 'success',
        message: res.data.is_placeholder
          ? '已生成 AI 占位配图，可直接插入正文预览效果（后续接真图 API 自动替换出图）。'
          : '配图生成完成，可一键插入到文首或正文光标处。',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '生成配图失败';
      setFeedback({ variant: 'error', message: msg });
    } finally {
      setIsGeneratingImage(false);
    }
  };

  const handleInsertImageMarkdown = (
    markdownSnippet: string,
    placement: 'top' | 'cursor' | 'end',
  ) => {
    if (!article) {
      setFeedback({
        variant: 'warning',
        message: '请先生成初稿，再将配图插入正文。',
      });
      return;
    }

    setDraftMarkdown((prev) => {
      const trimmedPrev = prev.trimEnd();
      if (placement === 'top') {
        const headingMatch = prev.match(/^#\s[^\r\n]+\r?\n?/);
        if (headingMatch) {
          const head = headingMatch[0].trimEnd();
          const rest = prev.slice(headingMatch[0].length).replace(/^\s+/, '');
          return `${head}\n\n${markdownSnippet}${rest ? `\n\n${rest}` : ''}`;
        }
        return `${markdownSnippet}${prev.trimStart() ? `\n\n${prev.trimStart()}` : ''}`;
      }

      if (placement === 'cursor' && editorCursorPos != null) {
        const safePos = Math.max(0, Math.min(prev.length, editorCursorPos));
        const before = prev.slice(0, safePos).replace(/\n+$/, '');
        const after = prev.slice(safePos).replace(/^\n+/, '');
        return `${before ? `${before}\n\n` : ''}${markdownSnippet}${after ? `\n\n${after}` : ''}`;
      }

      return `${trimmedPrev ? `${trimmedPrev}\n\n` : ''}${markdownSnippet}`;
    });

    setHasUnsavedChanges(true);
    setMobilePane('center');
    setFocusImageDrawerOpen(false);
    setFeedback({
      variant: 'success',
      message: '已将配图插入正文（按 Ctrl+S 或点右上「保存」即可写入稿件）。',
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-[#faf8f5]">
      {/* Slim Top Command Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#d1d1cd] bg-[#f4f1ea]/85 px-4 py-2.5">
        {/* Left: Back Navigation + Context Title & Status */}
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          {focusMode ? (
            <Button
              variant="outline"
              size="xs"
              icon={<ArrowLeft className="h-3.5 w-3.5" />}
              onClick={() => setFocusMode(false)}
            >
              返回三栏工作台
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="xs"
              icon={<ArrowLeft className="h-3.5 w-3.5" />}
              onClick={() => navigate('/topics')}
            >
              今日选题
            </Button>
          )}

          <div className="hidden h-4 w-px bg-[#d1d1cd] sm:block" />

          <div className="flex min-w-0 items-center gap-2">
            <h1 className="max-w-[200px] truncate text-[14px] font-medium text-[#27251e] sm:max-w-[280px]">
              {draftTitle || topic?.title || '写作工作台'}
            </h1>

            {article && (
              <>
                <span className="hidden rounded-full border border-[#d1d1cd] bg-[#fdfbfa] px-2 py-0.5 text-[11px] font-normal text-[#72706b] tabular-nums sm:inline-flex">
                  v{article.generation_count} · {charCount.toLocaleString('zh-CN')} 字 · 约 {estReadMinutes} 分钟
                </span>

                <select
                  value={draftStatus}
                  onChange={(e) => {
                    setDraftStatus(e.target.value as ArticleStatus);
                    setHasUnsavedChanges(true);
                  }}
                  aria-label="稿件状态"
                  className="rounded-full border border-[#d1d1cd] bg-[#fdfbfa] px-2.5 py-0.5 text-[11px] font-medium text-[#27251e] transition-colors focus:border-[#016a71]/60 focus:outline-none"
                >
                  {STATUS_OPTIONS.map((statusKey) => (
                    <option key={statusKey} value={statusKey}>
                      {ARTICLE_STATUS_LABELS[statusKey]}
                    </option>
                  ))}
                </select>

                {hasUnsavedChanges ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#27251e]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#016a71]" />
                    未保存
                  </span>
                ) : (
                  <span className="hidden text-[11px] font-normal text-[#92918b] md:inline">
                    已保存
                  </span>
                )}

                {draftStatus === 'published' && (
                  <button
                    type="button"
                    onClick={() => navigate('/articles')}
                    className="hidden text-[11px] font-normal text-[#27251e] underline decoration-[#d1d1cd] underline-offset-4 hover:text-[#016a71] sm:inline"
                  >
                    回填链接 →
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right: Codex Pane Toggles + Dedicated Page + Save & Export */}
        <div className="flex flex-wrap items-center gap-1.5">
          {!focusMode ? (
            <>
              <button
                type="button"
                onClick={() => setLeftPaneOpen((prev) => !prev)}
                title={leftPaneOpen ? '收起左侧素材栏' : '展开左侧素材栏'}
                className={`hidden items-center gap-1 rounded-[6px] border px-2 py-1 text-[12px] font-normal transition-colors lg:inline-flex ${
                  leftPaneOpen
                    ? 'border-[#016a71] bg-[#016a71] text-[#faf8f5]'
                    : 'border-[#d1d1cd] bg-[#fdfbfa] text-[#72706b] hover:text-[#27251e]'
                }`}
              >
                <PanelLeft className="h-3.5 w-3.5" />
                素材
              </button>
              <button
                type="button"
                onClick={() => setRightPaneOpen((prev) => !prev)}
                title={rightPaneOpen ? '收起右侧助手栏' : '展开右侧助手栏'}
                className={`hidden items-center gap-1 rounded-[6px] border px-2 py-1 text-[12px] font-normal transition-colors lg:inline-flex ${
                  rightPaneOpen
                    ? 'border-[#016a71] bg-[#016a71] text-[#faf8f5]'
                    : 'border-[#d1d1cd] bg-[#fdfbfa] text-[#72706b] hover:text-[#27251e]'
                }`}
              >
                <PanelRight className="h-3.5 w-3.5" />
                助手
              </button>
            </>
          ) : (
            <Button
              variant="outline"
              size="xs"
              icon={<FileSearch className="h-3.5 w-3.5" />}
              onClick={() => setFocusSourceDrawerOpen(true)}
            >
              查看素材溯源
            </Button>
          )}

          <Button
            variant="outline"
            size="xs"
            icon={<ImagePlus className="h-3.5 w-3.5" />}
            onClick={handleOpenImagesPanel}
          >
            AI 配图{articleImages.length > 0 ? ` (${articleImages.length})` : ''}
          </Button>

          <Button
            variant="outline"
            size="xs"
            icon={
              focusMode ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )
            }
            onClick={() => setFocusMode(!focusMode)}
          >
            {focusMode ? '退出专注' : '独立展开'}
          </Button>

          <Button
            variant="ghost"
            size="xs"
            icon={<ExternalLink className="h-3.5 w-3.5" />}
            onClick={() => void handleOpenDedicatedPage()}
            title="在新浏览器标签页中打开全屏长文编辑页"
          >
            新页编辑
          </Button>

          {article && (
            <>
              <div className="hidden h-4 w-px bg-[#d1d1cd] sm:block" />
              <Button
                variant="outline"
                size="xs"
                icon={<Download className="h-3.5 w-3.5" />}
                onClick={handleDownloadMarkdown}
                className="hidden sm:inline-flex"
              >
                导出 MD
              </Button>
              <Button
                variant="outline"
                size="xs"
                loading={isSaving}
                icon={<Save className="h-3.5 w-3.5" />}
                onClick={() => void handleSave()}
                title="保存修改（快捷键 Ctrl+S / Cmd+S）"
              >
                保存
              </Button>
              <Button
                variant="primary"
                size="xs"
                loading={isExportingWechat}
                icon={
                  justCopiedWechat ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <ClipboardCopy className="h-3.5 w-3.5" />
                  )
                }
                onClick={() => void handleCopyWechat()}
              >
                {justCopiedWechat ? '已复制' : '复制到公众号'}
              </Button>
            </>
          )}
        </div>
      </header>

      {/* Slim Dismissible Notice Strip */}
      {(fromMock || feedback) && (
        <div className="shrink-0 space-y-2 border-b border-[#e5e3de] bg-[#faf8f5] px-4 py-2">
          {fromMock && (
            <NoticeBanner variant="info" title="演示模式">
              当前使用本地演示数据；线上接入后端后可实时调用真实模型起草与溯源保存。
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
        </div>
      )}

      {/* Mobile Pane Switcher (when not in Focus Mode) */}
      {!focusMode && !loading && (
        <div className="flex shrink-0 items-center gap-1.5 border-b border-[#e5e3de] bg-[#f4f1ea]/50 px-4 py-2 lg:hidden">
          <PillChip
            active={mobilePane === 'left'}
            onClick={() => setMobilePane('left')}
            className="px-2.5 py-1 text-[12px]"
          >
            选题与素材 ({selectedMaterialIds.length})
          </PillChip>
          <PillChip
            active={mobilePane === 'center'}
            onClick={() => setMobilePane('center')}
            className="px-2.5 py-1 text-[12px]"
          >
            正文画布
          </PillChip>
          <PillChip
            active={mobilePane === 'right'}
            onClick={() => setMobilePane('right')}
            className="px-2.5 py-1 text-[12px]"
          >
            助手与大纲
          </PillChip>
        </div>
      )}

      {/* Main Codex 3-Pane Body */}
      {loading ? (
        <div className="flex min-h-0 flex-1 items-center justify-center gap-2 text-[14px] font-normal text-[#72706b]">
          <Loader2 className="h-4 w-4 animate-spin text-[#27251e]" />
          正在载入写作工作台上下文...
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
          {/* LEFT PANE: Topic & Setup + Traceable Sources */}
          {!focusMode && (
            <aside
              className={[
                'min-h-0 flex-col border-b border-[#d1d1cd] bg-[#faf8f5] lg:w-[310px] lg:shrink-0 lg:border-b-0 lg:border-r xl:w-[340px]',
                leftPaneOpen ? 'lg:flex' : 'lg:hidden',
                mobilePane === 'left' ? 'flex flex-1 lg:flex-none' : 'hidden',
              ].join(' ')}
            >
              {/* Left Sub-Tabs */}
              <div className="flex shrink-0 items-center gap-1.5 border-b border-[#e5e3de] px-3.5 py-2.5">
                <PillChip
                  active={leftTab === 'sources'}
                  onClick={() => setLeftTab('sources')}
                  count={availableMaterials.length}
                  className="px-2.5 py-1 text-[12px]"
                >
                  参考素材
                </PillChip>
                <PillChip
                  active={leftTab === 'setup'}
                  onClick={() => setLeftTab('setup')}
                  className="px-2.5 py-1 text-[12px]"
                >
                  选题与起草
                </PillChip>
              </div>

              {leftTab === 'sources' ? (
                <div className="min-h-0 flex-1">
                  <SourceTracePane
                    availableMaterials={availableMaterials}
                    linkedMaterialIds={linkedMaterialIds}
                    selectedMaterialIds={selectedMaterialIds}
                    citations={article?.citations ?? []}
                    activeRefIndex={activeRefIndex}
                    highlightToken={highlightToken}
                    embedded
                    onToggleMaterial={handleToggleMaterial}
                    onSelectLinkedOnly={handleSelectLinkedOnly}
                    onClearActiveRef={() => setActiveRefIndex(null)}
                  />
                </div>
              ) : (
                <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5">
                  <div className="space-y-1.5">
                    <SectionLabel>
                      <label htmlFor="studio-topic-select">当前选题</label>
                    </SectionLabel>
                    <select
                      id="studio-topic-select"
                      value={topic?.id ?? ''}
                      onChange={(e) => handleTopicSwitch(e.target.value)}
                      className="w-full rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3 py-2 text-[13px] font-normal text-[#27251e] transition-colors focus:border-[#016a71]/60 focus:outline-none focus:ring-2 focus:ring-[#016a71]/15"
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
                    {topic?.one_line_summary && (
                      <p className="text-[12px] font-normal leading-[1.5] text-[#72706b]">
                        {topic.one_line_summary}
                      </p>
                    )}
                    {topic?.why_worth_writing && (
                      <p className="rounded-[10px] border border-[#e5e3de] bg-[#f4f1ea]/70 px-3 py-2 text-[12px] leading-[1.5] text-[#72706b]">
                        切入参考：{topic.why_worth_writing}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <SectionLabel>
                        <label htmlFor="studio-template-select">
                          结构模板（仅启用）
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
                      className="w-full rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3 py-2 text-[13px] font-normal text-[#27251e] transition-colors focus:border-[#016a71]/60 focus:outline-none focus:ring-2 focus:ring-[#016a71]/15"
                    >
                      {activeTemplates.length === 0 ? (
                        <option value="">暂无已启用模板</option>
                      ) : (
                        activeTemplates.map((tpl) => (
                          <option key={tpl.id} value={tpl.id}>
                            【{TEMPLATE_CATEGORY_LABELS[tpl.category]}】
                            {tpl.name}
                            {tpl.id === recommendedTemplateId ? ' · 推荐' : ''}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <SectionLabel>
                      <label htmlFor="studio-viewpoint-input">
                        个人观点或切入角度（可选）
                      </label>
                    </SectionLabel>
                    <textarea
                      id="studio-viewpoint-input"
                      rows={3}
                      value={personalViewpoint}
                      onChange={(e) => {
                        setPersonalViewpoint(e.target.value);
                        if (article) setHasUnsavedChanges(true);
                      }}
                      placeholder="例如：真正拖慢更新速度的不是文笔，而是缺少模板与素材拆开管理..."
                      className="w-full resize-none rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3 py-2 text-[13px] font-normal leading-[1.5] text-[#27251e] placeholder:text-[#92918b] transition-colors focus:border-[#016a71]/60 focus:outline-none focus:ring-2 focus:ring-[#016a71]/15"
                    />
                  </div>

                  <div className="space-y-2 border-t border-[#e5e3de] pt-3">
                    <div className="flex items-center justify-between text-[12px] font-normal text-[#72706b]">
                      <span>已勾选参考素材</span>
                      <span className="font-medium tabular-nums text-[#27251e]">
                        {selectedMaterialIds.length} / {availableMaterials.length} 条
                      </span>
                    </div>
                    <Button
                      variant="primary"
                      size="md"
                      loading={isGenerating}
                      icon={<Sparkles className="h-4 w-4" />}
                      onClick={() => void handleGenerateDraft()}
                      className="w-full"
                    >
                      {article ? '按当前选择重生成初稿' : '一键生成初稿'}
                    </Button>
                    <p className="text-center text-[11px] font-normal text-[#92918b]">
                      模板负责结构 · 素材负责事实
                    </p>
                  </div>
                </div>
              )}
            </aside>
          )}

          {/* CENTER PANE: Distraction-Free Long-Form Writing / Split Preview */}
          <section
            className={[
              'min-h-0 flex-1 flex-col bg-[#fdfbfa]',
              focusMode
                ? 'flex'
                : mobilePane === 'center'
                  ? 'flex'
                  : 'hidden lg:flex',
            ].join(' ')}
          >
            <DraftEditorPane
              article={article}
              selectedTemplate={selectedTemplate}
              draftTitle={draftTitle}
              draftMarkdown={draftMarkdown}
              activeRefIndex={activeRefIndex}
              focusMode={focusMode}
              isGenerating={isGenerating}
              onTitleChange={(next) => {
                setDraftTitle(next);
                setHasUnsavedChanges(true);
              }}
              onMarkdownChange={(next) => {
                setDraftMarkdown(next);
                setHasUnsavedChanges(true);
              }}
              onCursorChange={setEditorCursorPos}
              onCitationClick={handleCitationClick}
              onGenerateFirstDraft={() => void handleGenerateDraft()}
              onToggleFocusMode={() => setFocusMode(!focusMode)}
            />
          </section>

          {/* RIGHT PANE: Copilot / AI Image / Title Options / Outline Inspector */}
          {!focusMode && (
            <aside
              className={[
                'min-h-0 flex-col border-t border-[#d1d1cd] bg-[#faf8f5] lg:w-[300px] lg:shrink-0 lg:border-l lg:border-t-0 xl:w-[330px]',
                rightPaneOpen ? 'lg:flex' : 'lg:hidden',
                mobilePane === 'right' ? 'flex flex-1 lg:flex-none' : 'hidden',
              ].join(' ')}
            >
              <StudioInspectorPane
                article={article}
                activeTemplates={activeTemplates}
                selectedTemplate={selectedTemplate}
                draftTitle={draftTitle}
                draftOutline={draftOutline}
                personalViewpoint={personalViewpoint}
                isRegenerating={isRegenerating}
                activeTab={rightTab}
                imageConfig={imageConfig}
                articleImages={articleImages}
                isGeneratingImage={isGeneratingImage}
                onTabChange={setRightTab}
                onTitleChange={(next) => {
                  setDraftTitle(next);
                  setHasUnsavedChanges(true);
                }}
                onOutlineChange={(next) => {
                  setDraftOutline(next);
                  setHasUnsavedChanges(true);
                }}
                onPersonalViewpointChange={(next) => {
                  setPersonalViewpoint(next);
                  setHasUnsavedChanges(true);
                }}
                onRegenerateWithTemplate={(tplId) =>
                  void handleRegenerateWithTemplate(tplId)
                }
                onRegenerateWithInstruction={(inst) =>
                  void handleRegenerateWithInstruction(inst)
                }
                onGenerateImage={handleGenerateImage}
                onInsertImageMarkdown={handleInsertImageMarkdown}
                onGoToTemplates={() => navigate('/templates')}
              />
            </aside>
          )}
        </div>
      )}

      {/* Focus Mode Slide-Over AI Image Drawer */}
      {focusMode && focusImageDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-[#27251e]/25"
            onClick={() => setFocusImageDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-[380px] max-w-[92vw] flex-col border-l border-[#d1d1cd] bg-[#faf8f5]">
            <div className="flex shrink-0 items-center justify-between border-b border-[#e5e3de] px-4 py-3">
              <span className="text-[14px] font-medium text-[#27251e]">
                AI 配图工作台
              </span>
              <button
                type="button"
                onClick={() => setFocusImageDrawerOpen(false)}
                aria-label="关闭配图抽屉"
                className="rounded-[6px] p-1 text-[#72706b] hover:bg-[#ece8df] hover:text-[#27251e]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
              <StudioImagePanel
                articleId={article?.id ?? null}
                draftTitle={draftTitle}
                draftOutline={draftOutline}
                imageConfig={imageConfig}
                images={articleImages}
                generating={isGeneratingImage}
                onGenerateImage={handleGenerateImage}
                onInsertMarkdown={handleInsertImageMarkdown}
              />
            </div>
          </div>
        </div>
      )}

      {/* Focus Mode Slide-Over Source Trace Drawer */}
      {focusMode && focusSourceDrawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#27251e]/25"
            onClick={() => setFocusSourceDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-[400px] max-w-[92vw] flex-col border-r border-[#d1d1cd] bg-[#faf8f5]">
            <div className="flex shrink-0 items-center justify-between border-b border-[#e5e3de] px-4 py-3">
              <span className="text-[14px] font-medium text-[#27251e]">
                参考素材与出处核验
              </span>
              <button
                type="button"
                onClick={() => setFocusSourceDrawerOpen(false)}
                aria-label="关闭素材抽屉"
                className="rounded-[6px] p-1 text-[#72706b] hover:bg-[#ece8df] hover:text-[#27251e]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <SourceTracePane
                availableMaterials={availableMaterials}
                linkedMaterialIds={linkedMaterialIds}
                selectedMaterialIds={selectedMaterialIds}
                citations={article?.citations ?? []}
                activeRefIndex={activeRefIndex}
                highlightToken={highlightToken}
                embedded
                onToggleMaterial={handleToggleMaterial}
                onSelectLinkedOnly={handleSelectLinkedOnly}
                onClearActiveRef={() => setActiveRefIndex(null)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
