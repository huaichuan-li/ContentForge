import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  Download,
  Eye,
  ListTree,
  MessageSquarePlus,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Badge, Button, EmptyState } from '@/shared/components/ui';
import {
  ARTICLE_STATUS_LABELS,
  TEMPLATE_CATEGORY_LABELS,
  type Article,
  type ArticleStatus,
  type Template,
} from '@/shared/types';
import { MarkdownPreview } from './MarkdownPreview';

interface DraftEditorPaneProps {
  article: Article | null;
  activeTemplates: Template[];
  selectedTemplate: Template | null;
  draftTitle: string;
  draftOutline: string[];
  draftMarkdown: string;
  draftStatus: ArticleStatus;
  hasUnsavedChanges: boolean;
  activeRefIndex: number | null;
  isGenerating: boolean;
  isRegenerating: boolean;
  isSaving: boolean;
  isExportingWechat: boolean;
  justCopiedWechat: boolean;
  onTitleChange: (next: string) => void;
  onOutlineChange: (next: string[]) => void;
  onMarkdownChange: (next: string) => void;
  onStatusChange: (next: ArticleStatus) => void;
  onCitationClick: (refIndex: number) => void;
  onGenerateFirstDraft: () => void;
  onRegenerateWithTemplate: (templateId: number) => void;
  onRegenerateWithInstruction: (instruction: string) => void;
  onSave: () => void;
  onCopyWechat: () => void;
  onDownloadMarkdown: () => void;
  onGoToArticles: () => void;
}

const STATUS_SEQUENCE: ArticleStatus[] = [
  'draft',
  'in_review',
  'ready',
  'published',
];

function getStatusBadgeVariant(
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

export function DraftEditorPane({
  article,
  activeTemplates,
  selectedTemplate,
  draftTitle,
  draftOutline,
  draftMarkdown,
  draftStatus,
  hasUnsavedChanges,
  activeRefIndex,
  isGenerating,
  isRegenerating,
  isSaving,
  isExportingWechat,
  justCopiedWechat,
  onTitleChange,
  onOutlineChange,
  onMarkdownChange,
  onStatusChange,
  onCitationClick,
  onGenerateFirstDraft,
  onRegenerateWithTemplate,
  onRegenerateWithInstruction,
  onSave,
  onCopyWechat,
  onDownloadMarkdown,
  onGoToArticles,
}: DraftEditorPaneProps) {
  const [viewMode, setViewMode] = useState<'preview' | 'edit'>('preview');
  const [outlineOpen, setOutlineOpen] = useState<boolean>(true);
  const [microLoopMode, setMicroLoopMode] = useState<
    'none' | 'switch_template' | 'add_instruction'
  >('none');
  const [altTemplateId, setAltTemplateId] = useState<string>('');
  const [microInstruction, setMicroInstruction] = useState<string>('');

  const charCount = draftMarkdown.replace(/\s+/g, '').length;
  const estReadMinutes = Math.max(1, Math.round(charCount / 400));

  if (!article) {
    return (
      <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <EmptyState
          icon={<Sparkles className="h-5 w-5 text-indigo-600" />}
          title="尚未生成初稿 · 选好左侧素材与上方模板即可一键成稿"
          description="系统将严格遵循「模板负责结构，素材负责事实，严禁纯编」硬约束，输出 3 版备选标题、结构大纲、带 [1][2] 溯源编号的正文初稿。"
          action={
            <Button
              variant="primary"
              size="lg"
              loading={isGenerating}
              icon={<Sparkles className="h-4 w-4" />}
              onClick={onGenerateFirstDraft}
            >
              一键生成初稿
            </Button>
          }
        />

        {selectedTemplate && (
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-indigo-600" />
                <span className="text-xs font-semibold text-slate-900">
                  已选骨架预览：{selectedTemplate.name}
                </span>
              </div>
              <Badge variant="indigo">
                {TEMPLATE_CATEGORY_LABELS[selectedTemplate.category]}
              </Badge>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200/80 bg-white p-3">
                <p className="font-semibold text-slate-700">开头钩子要求</p>
                <p className="mt-1 text-slate-600">
                  {selectedTemplate.opening_hook.hook_type}（建议约{' '}
                  {selectedTemplate.opening_hook.suggested_words} 字）
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  {selectedTemplate.opening_hook.writing_instruction}
                </p>
              </div>

              <div className="rounded-lg border border-slate-200/80 bg-white p-3">
                <p className="font-semibold text-slate-700">
                  论点位推进（{selectedTemplate.argument_slots.length} 段）
                </p>
                <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-slate-600">
                  {selectedTemplate.argument_slots.map((slot, idx) => (
                    <li key={idx}>{slot.slot_name}</li>
                  ))}
                </ol>
              </div>
            </div>

            {selectedTemplate.forbidden_words.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                <span className="font-medium text-slate-600">IP 禁用词拦截：</span>
                {selectedTemplate.forbidden_words.map((word) => (
                  <span
                    key={word}
                    className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-700"
                  >
                    {word}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  const currentTemplateId = article.template_id;
  const resolvedAltTemplateId =
    altTemplateId ||
    String(
      activeTemplates.find((t) => t.id !== currentTemplateId)?.id ??
        activeTemplates[0]?.id ??
        '',
    );

  const handleConfirmSwitchTemplate = () => {
    const parsedId = Number(resolvedAltTemplateId);
    if (!parsedId) return;
    onRegenerateWithTemplate(parsedId);
    setMicroLoopMode('none');
  };

  const handleConfirmInstruction = () => {
    if (!microInstruction.trim()) return;
    onRegenerateWithInstruction(microInstruction.trim());
    setMicroInstruction('');
    setMicroLoopMode('none');
  };

  const handleOutlineItemChange = (index: number, value: string) => {
    const next = [...draftOutline];
    next[index] = value;
    onOutlineChange(next);
  };

  const handleAddOutlineItem = () => {
    onOutlineChange([...draftOutline, '新增段落要点']);
  };

  const handleRemoveOutlineItem = (index: number) => {
    onOutlineChange(draftOutline.filter((_, idx) => idx !== index));
  };

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
      {/* Meta Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-900">初稿精修编辑器</h2>
          <Badge variant="indigo">v{article.generation_count} 初稿</Badge>
          {article.template_name && (
            <Badge variant="slate">{article.template_name}</Badge>
          )}
          <Badge variant={getStatusBadgeVariant(draftStatus)} dot>
            {ARTICLE_STATUS_LABELS[draftStatus]}
          </Badge>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span className="tabular-nums">
            约 {charCount} 字 · 预计阅读 {estReadMinutes} 分钟
          </span>
          {hasUnsavedChanges ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-700">
              ● 有未保存修改
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
              已同步
            </span>
          )}
        </div>
      </div>

      {/* Main Editable Body */}
      <div className="space-y-5 p-5">
        {/* 1. 3版备选标题 Selector + Editable Title Input */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="studio-title-input"
              className="text-xs font-semibold uppercase tracking-wide text-slate-500"
            >
              3 版备选标题（点击切换并可自由精修）
            </label>
            <span className="text-[11px] text-slate-400">
              基于模板标题公式生成
            </span>
          </div>

          {article.title_options.length > 0 && (
            <div className="grid grid-cols-1 gap-2">
              {article.title_options.slice(0, 3).map((option, idx) => {
                const isActive = draftTitle.trim() === option.trim();
                return (
                  <button
                    key={`${idx}-${option}`}
                    type="button"
                    onClick={() => onTitleChange(option)}
                    className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-left text-sm transition-all ${
                      isActive
                        ? 'border-indigo-500 bg-indigo-50/70 text-indigo-950 shadow-sm ring-1 ring-indigo-300'
                        : 'border-slate-200 bg-slate-50/50 text-slate-700 hover:border-indigo-300 hover:bg-white'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                        isActive
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="flex-1 leading-snug font-medium">
                      {option}
                    </span>
                    {isActive && (
                      <span className="shrink-0 rounded bg-indigo-100 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                        当前采用
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <input
            id="studio-title-input"
            type="text"
            value={draftTitle}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="输入或精修最终推送标题..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base font-semibold text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
        </section>

        {/* 2. Collapsible 结构大纲 */}
        <section className="rounded-xl border border-slate-200 bg-slate-50/60">
          <button
            type="button"
            onClick={() => setOutlineOpen((prev) => !prev)}
            className="flex w-full items-center justify-between px-4 py-2.5 text-left"
          >
            <div className="flex items-center gap-2">
              {outlineOpen ? (
                <ChevronDown className="h-4 w-4 text-slate-500" />
              ) : (
                <ChevronRight className="h-4 w-4 text-slate-500" />
              )}
              <ListTree className="h-4 w-4 text-indigo-600" />
              <span className="text-xs font-semibold text-slate-800">
                结构大纲（{draftOutline.length} 段推进）
              </span>
            </div>
            <span className="text-xs text-slate-500">
              {outlineOpen ? '收起大纲' : '展开查看与调整'}
            </span>
          </button>

          {outlineOpen && (
            <div className="space-y-2 border-t border-slate-200/80 px-4 py-3">
              {draftOutline.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="w-5 shrink-0 text-right font-mono text-xs font-semibold text-indigo-600">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <input
                    type="text"
                    value={item}
                    onChange={(e) => handleOutlineItemChange(idx, e.target.value)}
                    className="flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-200"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveOutlineItem(idx)}
                    aria-label="删除该大纲条目"
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={handleAddOutlineItem}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
              >
                <Plus className="h-3.5 w-3.5" />
                补充大纲节点
              </button>
            </div>
          )}
        </section>

        {/* 3. Interactive Citation Quick-Bar */}
        <section className="rounded-xl border border-indigo-100 bg-indigo-50/40 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-indigo-950">
              正文引用溯源快捷栏（点击编号立即定位左侧原始素材核验事实）
            </span>
            <span className="text-[11px] text-indigo-600">
              共 {article.citations.length} 条可核验出处
            </span>
          </div>

          {article.citations.length === 0 ? (
            <p className="mt-1.5 text-xs text-slate-500">
              当前初稿暂无结构化引用清单，可勾选左侧素材后重新生成。
            </p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {article.citations.map((citation) => {
                const isActive = activeRefIndex === citation.ref_index;
                const citedInBody = draftMarkdown.includes(
                  `[${citation.ref_index}]`,
                );
                return (
                  <button
                    key={citation.ref_index}
                    type="button"
                    onClick={() => onCitationClick(citation.ref_index)}
                    className={`inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-all ${
                      isActive
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                        : 'border-indigo-200 bg-white text-slate-700 hover:border-indigo-400 hover:bg-indigo-50'
                    }`}
                  >
                    <span
                      className={`font-mono font-bold ${
                        isActive ? 'text-white' : 'text-indigo-600'
                      }`}
                    >
                      [{citation.ref_index}]
                    </span>
                    <span className="max-w-[200px] truncate font-medium">
                      {citation.source_name} · {citation.title}
                    </span>
                    {!citedInBody && (
                      <span
                        className={`text-[10px] ${
                          isActive ? 'text-indigo-100' : 'text-slate-400'
                        }`}
                      >
                        (未显式标注)
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* 4. Editor / Interactive Rendered Preview Switcher */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('preview')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
                  viewMode === 'preview'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                预览与溯源核验
              </button>
              <button
                type="button"
                onClick={() => setViewMode('edit')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
                  viewMode === 'edit'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Pencil className="h-3.5 w-3.5" />
                Markdown 精修编辑
              </button>
            </div>

            <span className="text-[11px] text-slate-400">
              {viewMode === 'preview'
                ? '点击正文蓝色 [1][2] 徽章，左侧自动滚动高亮原文'
                : '保留 [1][2] 标记即可维持溯源映射，支持标准 Markdown'}
            </span>
          </div>

          {viewMode === 'edit' ? (
            <textarea
              value={draftMarkdown}
              onChange={(e) => onMarkdownChange(e.target.value)}
              rows={18}
              placeholder="在此精修 Markdown 正文初稿..."
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3.5 font-mono text-sm leading-relaxed text-slate-800 shadow-inner placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
            />
          ) : (
            <MarkdownPreview
              markdown={draftMarkdown}
              citations={article.citations}
              activeRefIndex={activeRefIndex}
              onCitationClick={onCitationClick}
            />
          )}
        </section>

        {/* 5. 微循环调优区 (Micro-loop Bar) */}
        <section className="rounded-xl border border-slate-200 bg-slate-50/90 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <RefreshCw className="h-3.5 w-3.5 text-indigo-600" />
                微循环调优（初稿不满意时快速迭代，保留版本号追踪）
              </h3>
              <p className="mt-0.5 text-[11px] text-slate-500">
                支持不离开工作台直接切换骨架或补充观点指令重新生成，当前第 v
                {article.generation_count} 版
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant={microLoopMode === 'switch_template' ? 'secondary' : 'outline'}
                size="sm"
                icon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() =>
                  setMicroLoopMode((prev) =>
                    prev === 'switch_template' ? 'none' : 'switch_template',
                  )
                }
              >
                换模板重新生成
              </Button>
              <Button
                variant={microLoopMode === 'add_instruction' ? 'secondary' : 'outline'}
                size="sm"
                icon={<MessageSquarePlus className="h-3.5 w-3.5" />}
                onClick={() =>
                  setMicroLoopMode((prev) =>
                    prev === 'add_instruction' ? 'none' : 'add_instruction',
                  )
                }
              >
                补充观点指令重新生成
              </Button>
            </div>
          </div>

          {microLoopMode === 'switch_template' && (
            <div className="mt-3 flex flex-col gap-2.5 rounded-lg border border-indigo-200 bg-white p-3 sm:flex-row sm:items-center">
              <select
                value={resolvedAltTemplateId}
                onChange={(e) => setAltTemplateId(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              >
                {activeTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    【{TEMPLATE_CATEGORY_LABELS[tpl.category]}】{tpl.name}
                    {tpl.id === currentTemplateId ? '（当前模板）' : ''}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  loading={isRegenerating}
                  onClick={handleConfirmSwitchTemplate}
                >
                  确认换模板重生成
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setMicroLoopMode('none')}
                >
                  取消
                </Button>
              </div>
            </div>
          )}

          {microLoopMode === 'add_instruction' && (
            <div className="mt-3 space-y-2.5 rounded-lg border border-indigo-200 bg-white p-3">
              <textarea
                value={microInstruction}
                onChange={(e) => setMicroInstruction(e.target.value)}
                rows={2}
                placeholder="输入补充观点或改写指令，例如：开头强化中小团队 30 元月成本的反差感，结尾给出 3 条可立即执行的权限检查动作..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              />
              <div className="flex items-center justify-end gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setMicroLoopMode('none')}
                >
                  取消
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  loading={isRegenerating}
                  disabled={!microInstruction.trim()}
                  onClick={handleConfirmInstruction}
                >
                  按补充指令重生成
                </Button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Action Bar: Status Stepper + Save + Copy to WeChat + Export Markdown */}
      <div className="flex flex-col gap-4 border-t border-slate-200 bg-slate-50/80 px-5 py-4 xl:flex-row xl:items-center xl:justify-between">
        {/* Status Stepper */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-slate-500">
            稿件状态：
          </span>
          {STATUS_SEQUENCE.map((statusKey, idx) => {
            const isSelected = draftStatus === statusKey;
            const currentIndex = STATUS_SEQUENCE.indexOf(draftStatus);
            const isPassed = idx < currentIndex;
            return (
              <div key={statusKey} className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onStatusChange(statusKey)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition-all ${
                    isSelected
                      ? statusKey === 'published'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-indigo-600 text-white shadow-sm'
                      : isPassed
                        ? 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                        : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  {ARTICLE_STATUS_LABELS[statusKey]}
                </button>
                {idx < STATUS_SEQUENCE.length - 1 && (
                  <ArrowRight className="h-3 w-3 text-slate-300" />
                )}
              </div>
            );
          })}

          {draftStatus === 'published' && (
            <button
              type="button"
              onClick={onGoToArticles}
              className="ml-1 text-xs font-medium text-emerald-700 underline-offset-2 hover:underline"
            >
              去回填公众号链接 →
            </button>
          )}
        </div>

        {/* Save & Export Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            loading={isSaving}
            icon={<Save className="h-3.5 w-3.5" />}
            onClick={onSave}
          >
            保存修改
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={isExportingWechat}
            icon={
              justCopiedWechat ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <ClipboardCopy className="h-3.5 w-3.5" />
              )
            }
            onClick={onCopyWechat}
          >
            {justCopiedWechat ? '已复制公众号富文本' : '一键复制到公众号'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={<Download className="h-3.5 w-3.5" />}
            onClick={onDownloadMarkdown}
          >
            导出 Markdown
          </Button>
        </div>
      </div>
    </div>
  );
}
