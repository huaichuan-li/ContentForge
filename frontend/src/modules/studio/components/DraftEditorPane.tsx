import { useState } from 'react';
import {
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
import {
  Badge,
  Button,
  EmptyState,
  PillChip,
  SectionLabel,
} from '@/shared/components/ui';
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
      <div className="flex h-full flex-col rounded-[16px] border border-[#d1d1cd] bg-[#fdfbfa] p-5 shadow-subtle">
        <EmptyState
          icon={<Sparkles className="h-5 w-5 text-[#27251e]" />}
          title="尚未起草初稿 · 选好左侧素材与上方模板即可开始"
          description="系统将按所选结构模板起草，并严格基于勾选素材标注 [1][2] 来源编号，方便对照原文核验与精修。"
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
          <div className="mt-5 rounded-[12px] border border-[#e5e3de] bg-[#faf8f5] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[#72706b]" />
                <span className="text-[13px] font-medium text-[#27251e]">
                  已选结构预览：{selectedTemplate.name}
                </span>
              </div>
              <Badge variant="default">
                {TEMPLATE_CATEGORY_LABELS[selectedTemplate.category]}
              </Badge>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 text-[12px] sm:grid-cols-2">
              <div className="rounded-[12px] border border-[#e5e3de] bg-[#fdfbfa] p-3">
                <p className="font-medium text-[#27251e]">开头钩子</p>
                <p className="mt-1 font-normal text-[#72706b]">
                  {selectedTemplate.opening_hook.hook_type}（建议约{' '}
                  {selectedTemplate.opening_hook.suggested_words} 字）
                </p>
                <p className="mt-1 text-[12px] leading-[1.5] text-[#92918b]">
                  {selectedTemplate.opening_hook.writing_instruction}
                </p>
              </div>

              <div className="rounded-[12px] border border-[#e5e3de] bg-[#fdfbfa] p-3">
                <p className="font-medium text-[#27251e]">
                  论点推进（{selectedTemplate.argument_slots.length} 段）
                </p>
                <ol className="mt-1 list-decimal space-y-0.5 pl-4 font-normal text-[#72706b]">
                  {selectedTemplate.argument_slots.map((slot, idx) => (
                    <li key={idx}>{slot.slot_name}</li>
                  ))}
                </ol>
              </div>
            </div>

            {selectedTemplate.forbidden_words.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-[#92918b]">
                <span className="text-[#72706b]">禁用词规避：</span>
                {selectedTemplate.forbidden_words.map((word) => (
                  <span
                    key={word}
                    className="rounded-full border border-[#d1d1cd] bg-[#f2efe9] px-2 py-0.5 text-[#72706b]"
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
    <div className="flex flex-col overflow-hidden rounded-[16px] border border-[#d1d1cd] bg-[#fdfbfa] shadow-subtle">
      {/* Meta Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e3de] px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[15px] font-medium leading-[1.35] text-[#27251e]">
            正文精修
          </h2>
          <Badge variant="default">v{article.generation_count}</Badge>
          {article.template_name && (
            <Badge variant="default">{article.template_name}</Badge>
          )}
          <Badge variant={draftStatus === 'published' ? 'ink' : 'default'} dot>
            {ARTICLE_STATUS_LABELS[draftStatus]}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[12px] font-normal text-[#92918b]">
          <span className="tabular-nums">
            约 {charCount.toLocaleString('zh-CN')} 字 · 阅读约 {estReadMinutes}{' '}
            分钟
          </span>
          <span className="text-[#d1d1cd]">|</span>
          {hasUnsavedChanges ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#27251e]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#016a71]" />
              有未保存修改
            </span>
          ) : (
            <span className="text-[#92918b]">已保存</span>
          )}
        </div>
      </div>

      {/* Main Editable Paper Area */}
      <div className="space-y-6 p-5">
        {/* 1. 3版备选标题 + Clean Borderless-feeling 18px Title Input */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <SectionLabel>备选标题（点击采用，也可直接改写下方标题）</SectionLabel>
            <span className="text-[11px] font-normal text-[#92918b]">
              按模板公式生成
            </span>
          </div>

          {article.title_options.length > 0 && (
            <div className="space-y-1.5">
              {article.title_options.slice(0, 3).map((option, idx) => {
                const isActive = draftTitle.trim() === option.trim();
                return (
                  <button
                    key={`${idx}-${option}`}
                    type="button"
                    onClick={() => onTitleChange(option)}
                    className={`flex w-full items-start gap-2.5 rounded-[12px] border px-3.5 py-2.5 text-left text-[14px] font-normal leading-[1.43] transition-colors ${
                      isActive
                        ? 'border-[#016a71] bg-[#f4f1ea] text-[#27251e]'
                        : 'border-[#e5e3de] bg-[#faf8f5]/70 text-[#72706b] hover:border-[#d1d1cd] hover:bg-[#f2efe9] hover:text-[#27251e]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-medium ${
                        isActive
                          ? 'bg-[#016a71] text-[#faf8f5]'
                          : 'border border-[#d1d1cd] bg-[#fdfbfa] text-[#72706b]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="flex-1">{option}</span>
                    {isActive && (
                      <span className="shrink-0 rounded-full bg-[#016a71] px-2 py-0.5 text-[11px] font-medium text-[#faf8f5]">
                        当前采用
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div className="pt-1">
            <input
              id="studio-title-input"
              type="text"
              value={draftTitle}
              onChange={(e) => onTitleChange(e.target.value)}
              placeholder="输入或精修最终文章标题..."
              aria-label="文章标题"
              className="w-full border-b border-[#e5e3de] bg-transparent px-1 py-2 text-[18px] font-medium leading-[1.4] text-[#27251e] placeholder:text-[#92918b] transition-colors focus:border-[#016a71] focus:outline-none"
            />
          </div>
        </section>

        {/* 2. Quiet Collapsible 文章大纲 */}
        <section className="rounded-[12px] border border-[#e5e3de] bg-[#faf8f5]/70">
          <button
            type="button"
            onClick={() => setOutlineOpen((prev) => !prev)}
            className="flex w-full items-center justify-between px-4 py-2.5 text-left transition-colors hover:bg-[#f4f1ea]/60"
          >
            <div className="flex items-center gap-2">
              {outlineOpen ? (
                <ChevronDown className="h-4 w-4 text-[#72706b]" />
              ) : (
                <ChevronRight className="h-4 w-4 text-[#72706b]" />
              )}
              <ListTree className="h-4 w-4 text-[#72706b]" />
              <span className="text-[13px] font-medium text-[#27251e]">
                文章大纲（{draftOutline.length} 段）
              </span>
            </div>
            <span className="text-[12px] font-normal text-[#92918b]">
              {outlineOpen ? '收起' : '展开调整'}
            </span>
          </button>

          {outlineOpen && (
            <div className="space-y-2 border-t border-[#e5e3de] px-4 py-3">
              {draftOutline.map((item, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="w-5 shrink-0 text-right font-mono text-[11px] font-normal text-[#92918b]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <input
                    type="text"
                    value={item}
                    onChange={(e) => handleOutlineItemChange(idx, e.target.value)}
                    className="flex-1 rounded-[10px] border border-[#d1d1cd] bg-[#fdfbfa] px-3 py-1.5 text-[13px] font-normal text-[#27251e] transition-colors focus:border-[#016a71]/60 focus:outline-none focus:ring-2 focus:ring-[#016a71]/15"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveOutlineItem(idx)}
                    aria-label="删除该大纲条目"
                    className="rounded-[6px] p-1 text-[#92918b] transition-colors hover:bg-[#f7f0eb] hover:text-[#9a3412]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={handleAddOutlineItem}
                className="inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[12px] font-normal text-[#72706b] transition-colors hover:bg-[#f2efe9] hover:text-[#27251e]"
              >
                <Plus className="h-3.5 w-3.5" />
                补充大纲节点
              </button>
            </div>
          )}
        </section>

        {/* 3. Interactive Citation Quick-Bar */}
        {article.citations.length > 0 && (
          <section className="rounded-[12px] border border-[#e5e3de] bg-[#f4f1ea]/70 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionLabel>引用溯源 · 点击编号定位左侧原文</SectionLabel>
              <span className="text-[11px] font-normal text-[#92918b]">
                共 {article.citations.length} 条出处
              </span>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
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
                    className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-normal transition-colors ${
                      isActive
                        ? 'border-[#016a71] bg-[#016a71] text-[#faf8f5]'
                        : 'border-[#d1d1cd] bg-[#fdfbfa] text-[#27251e] hover:bg-[#f2efe9]'
                    }`}
                  >
                    <span className="font-mono font-medium">
                      [{citation.ref_index}]
                    </span>
                    <span className="max-w-[200px] truncate">
                      {citation.source_name} · {citation.title}
                    </span>
                    {!citedInBody && (
                      <span
                        className={`text-[11px] ${
                          isActive ? 'text-[#faf8f5]/80' : 'text-[#92918b]'
                        }`}
                      >
                        未标注
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* 4. Edit / Preview PillChip Toggle + Paper Editor */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <PillChip
                active={viewMode === 'edit'}
                onClick={() => setViewMode('edit')}
                icon={<Pencil className="h-3.5 w-3.5" />}
                className="px-3 py-1 text-[13px]"
              >
                编辑
              </PillChip>
              <PillChip
                active={viewMode === 'preview'}
                onClick={() => setViewMode('preview')}
                icon={<Eye className="h-3.5 w-3.5" />}
                className="px-3 py-1 text-[13px]"
              >
                阅读预览
              </PillChip>
            </div>

            <span className="text-[12px] font-normal text-[#92918b]">
              {viewMode === 'preview'
                ? '点击正文 [1][2] 徽章可定位左侧原文核验'
                : '保留 [1][2] 标记维持溯源 · Ctrl+S 快速保存'}
            </span>
          </div>

          {viewMode === 'edit' ? (
            <textarea
              value={draftMarkdown}
              onChange={(e) => onMarkdownChange(e.target.value)}
              rows={18}
              placeholder="在此精修正文内容..."
              className="w-full rounded-[12px] border border-[#d1d1cd] bg-[#faf8f5]/50 px-4 py-3.5 font-mono text-[14px] font-normal leading-[1.7] text-[#27251e] placeholder:text-[#92918b] transition-colors focus:border-[#016a71]/60 focus:bg-[#fdfbfa] focus:outline-none focus:ring-2 focus:ring-[#016a71]/15"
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

        {/* 5. Quiet Micro-Loop Bar */}
        <section className="rounded-[12px] border border-[#e5e3de] bg-[#f4f1ea] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[13px] font-medium text-[#27251e]">
                微循环调优
              </p>
              <p className="mt-0.5 text-[12px] font-normal text-[#72706b]">
                初稿不合意时直接换骨架或补一句指令重写，当前第 v
                {article.generation_count} 版
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                icon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() =>
                  setMicroLoopMode((prev) =>
                    prev === 'switch_template' ? 'none' : 'switch_template',
                  )
                }
                className={
                  microLoopMode === 'switch_template'
                    ? 'border-[#016a71] bg-[#016a71] text-[#faf8f5] hover:bg-[#016a71] hover:text-[#faf8f5]'
                    : undefined
                }
              >
                换个模板重写
              </Button>
              <Button
                variant="outline"
                size="sm"
                icon={<MessageSquarePlus className="h-3.5 w-3.5" />}
                onClick={() =>
                  setMicroLoopMode((prev) =>
                    prev === 'add_instruction' ? 'none' : 'add_instruction',
                  )
                }
                className={
                  microLoopMode === 'add_instruction'
                    ? 'border-[#016a71] bg-[#016a71] text-[#faf8f5] hover:bg-[#016a71] hover:text-[#faf8f5]'
                    : undefined
                }
              >
                补充观点微调
              </Button>
            </div>
          </div>

          {microLoopMode === 'switch_template' && (
            <div className="mt-3 flex flex-col gap-2.5 rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] p-3 sm:flex-row sm:items-center">
              <select
                value={resolvedAltTemplateId}
                onChange={(e) => setAltTemplateId(e.target.value)}
                className="flex-1 rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3 py-2 text-[13px] font-normal text-[#27251e] transition-colors focus:border-[#016a71]/60 focus:outline-none focus:ring-2 focus:ring-[#016a71]/15"
              >
                {activeTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    【{TEMPLATE_CATEGORY_LABELS[tpl.category]}】{tpl.name}
                    {tpl.id === currentTemplateId ? '（当前）' : ''}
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
                  确认重写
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
            <div className="mt-3 space-y-2.5 rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] p-3">
              <textarea
                value={microInstruction}
                onChange={(e) => setMicroInstruction(e.target.value)}
                rows={2}
                placeholder="输入补充观点或微调指令，例如：开头强化数据反差感，结尾给出 3 条可落地检查动作..."
                className="w-full rounded-[12px] border border-[#d1d1cd] bg-[#faf8f5]/50 px-3 py-2 text-[13px] font-normal leading-[1.5] text-[#27251e] placeholder:text-[#92918b] transition-colors focus:border-[#016a71]/60 focus:bg-[#fdfbfa] focus:outline-none focus:ring-2 focus:ring-[#016a71]/15"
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
                  按指令重写
                </Button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Clean Action Bar */}
      <div className="flex flex-col gap-4 border-t border-[#e5e3de] bg-[#f4f1ea]/70 px-5 py-4 xl:flex-row xl:items-center xl:justify-between">
        {/* Status PillChip Group */}
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_SEQUENCE.map((statusKey) => (
            <PillChip
              key={statusKey}
              active={draftStatus === statusKey}
              onClick={() => onStatusChange(statusKey)}
              className="px-2.5 py-1 text-[12px]"
            >
              {ARTICLE_STATUS_LABELS[statusKey]}
            </PillChip>
          ))}

          {draftStatus === 'published' && (
            <button
              type="button"
              onClick={onGoToArticles}
              className="ml-1 text-[12px] font-normal text-[#27251e] underline decoration-[#d1d1cd] underline-offset-4 transition-colors hover:text-[#016a71] hover:decoration-[#016a71]"
            >
              去回填发布链接 →
            </button>
          )}
        </div>

        {/* Export / Save / Copy to WeChat Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            icon={<Download className="h-3.5 w-3.5" />}
            onClick={onDownloadMarkdown}
          >
            导出 Markdown
          </Button>
          <Button
            variant="outline"
            size="sm"
            loading={isSaving}
            icon={<Save className="h-3.5 w-3.5" />}
            onClick={onSave}
            title="保存修改（快捷键 Ctrl+S / Cmd+S）"
          >
            保存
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
            {justCopiedWechat ? '已复制到剪贴板' : '复制到公众号'}
          </Button>
        </div>
      </div>
    </div>
  );
}
