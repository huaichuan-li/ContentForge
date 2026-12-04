import { useState } from 'react';
import {
  BookOpen,
  Columns2,
  Eye,
  Maximize2,
  Minimize2,
  Pencil,
  Sparkles,
} from 'lucide-react';
import { Badge, Button, EmptyState, PillChip } from '@/shared/components/ui';
import {
  TEMPLATE_CATEGORY_LABELS,
  type Article,
  type Template,
} from '@/shared/types';
import { MarkdownPreview } from './MarkdownPreview';

type EditorViewMode = 'edit' | 'split' | 'preview';

interface DraftEditorPaneProps {
  article: Article | null;
  selectedTemplate: Template | null;
  draftTitle: string;
  draftMarkdown: string;
  activeRefIndex: number | null;
  focusMode: boolean;
  isGenerating: boolean;
  onTitleChange: (next: string) => void;
  onMarkdownChange: (next: string) => void;
  onCursorChange?: (cursorPos: number) => void;
  onCitationClick: (refIndex: number) => void;
  onGenerateFirstDraft: () => void;
  onToggleFocusMode: () => void;
}

export function DraftEditorPane({
  article,
  selectedTemplate,
  draftTitle,
  draftMarkdown,
  activeRefIndex,
  focusMode,
  isGenerating,
  onTitleChange,
  onMarkdownChange,
  onCursorChange,
  onCitationClick,
  onGenerateFirstDraft,
  onToggleFocusMode,
}: DraftEditorPaneProps) {
  const [viewMode, setViewMode] = useState<EditorViewMode>('edit');

  if (!article) {
    return (
      <div className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto bg-[#fdfbfa] p-6">
        <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col justify-center">
          <EmptyState
            icon={<Sparkles className="h-5 w-5 text-[#27251e]" />}
            title="尚未起草初稿 · 选好左侧素材与模板即可开始"
            description="系统将按所选结构模板起草，并严格基于勾选素材标注 [1][2] 来源编号，生成后可直接在专注长文画布精修或双栏预览。"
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
                    已选结构：{selectedTemplate.name}
                  </span>
                </div>
                <Badge variant="default">
                  {TEMPLATE_CATEGORY_LABELS[selectedTemplate.category]}
                </Badge>
              </div>
              <p className="mt-2 text-[12px] leading-[1.55] text-[#72706b]">
                开头钩子：{selectedTemplate.opening_hook.hook_type} ·{' '}
                {selectedTemplate.opening_hook.writing_instruction}
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-[#fdfbfa]">
      {/* Clean Mode Sub-Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e5e3de] px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-1.5">
          <PillChip
            active={viewMode === 'edit'}
            onClick={() => setViewMode('edit')}
            icon={<Pencil className="h-3.5 w-3.5" />}
            className="px-3 py-1 text-[13px]"
          >
            编辑
          </PillChip>
          <PillChip
            active={viewMode === 'split'}
            onClick={() => setViewMode('split')}
            icon={<Columns2 className="h-3.5 w-3.5" />}
            className="hidden px-3 py-1 text-[13px] md:inline-flex"
          >
            双栏对照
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

        <div className="flex items-center gap-3 text-[12px] font-normal text-[#92918b]">
          <span className="hidden sm:inline">
            {viewMode === 'edit'
              ? '保留 [1][2] 维持溯源 · Ctrl+S 保存'
              : '点击正文 [1][2] 自动定位来源原文'}
          </span>
          <button
            type="button"
            onClick={onToggleFocusMode}
            className="inline-flex items-center gap-1 rounded-[6px] border border-[#d1d1cd] bg-[#faf8f5] px-2 py-1 text-[12px] font-normal text-[#27251e] transition-colors hover:bg-[#f2efe9]"
          >
            {focusMode ? (
              <>
                <Minimize2 className="h-3 w-3" />
                退出专注
              </>
            ) : (
              <>
                <Maximize2 className="h-3 w-3" />
                独立展开
              </>
            )}
          </button>
        </div>
      </div>

      {/* Slim Horizontal Citation Quick-Bar */}
      {article.citations.length > 0 && (
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[#e5e3de] bg-[#faf8f5]/75 px-4 py-2 sm:px-6">
          <span className="shrink-0 text-[11px] font-normal text-[#92918b]">
            溯源引用：
          </span>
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
                title={`${citation.source_name} · ${citation.title}`}
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-normal transition-colors ${
                  isActive
                    ? 'border-[#016a71] bg-[#016a71] text-[#faf8f5]'
                    : 'border-[#d1d1cd] bg-[#fdfbfa] text-[#27251e] hover:bg-[#f2efe9]'
                }`}
              >
                <span className="font-mono font-medium">
                  [{citation.ref_index}]
                </span>
                <span className="max-w-[140px] truncate">
                  {citation.source_name || citation.title}
                </span>
                {!citedInBody && (
                  <span
                    className={
                      isActive ? 'text-[#faf8f5]/80' : 'text-[#92918b]'
                    }
                  >
                    ·未标
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Long-Form Writing / Reading / Split Surface */}
      {viewMode === 'edit' && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div
            className={`mx-auto flex min-h-full w-full flex-col px-5 py-6 sm:px-8 ${
              focusMode ? 'max-w-[860px] sm:py-8' : 'max-w-[780px]'
            }`}
          >
            <input
              id="studio-title-input"
              type="text"
              value={draftTitle}
              onChange={(e) => onTitleChange(e.target.value)}
              placeholder="输入或精修最终文章标题..."
              aria-label="文章标题"
              className="shrink-0 border-b border-[#e5e3de] bg-transparent pb-3 text-[22px] font-medium leading-[1.35] text-[#27251e] placeholder:text-[#92918b] transition-colors focus:border-[#016a71] focus:outline-none"
            />
            <textarea
              value={draftMarkdown}
              onChange={(e) => {
                onMarkdownChange(e.target.value);
                onCursorChange?.(e.currentTarget.selectionStart ?? e.target.value.length);
              }}
              onSelect={(e) =>
                onCursorChange?.(e.currentTarget.selectionStart ?? 0)
              }
              onClick={(e) =>
                onCursorChange?.(e.currentTarget.selectionStart ?? 0)
              }
              onKeyUp={(e) =>
                onCursorChange?.(e.currentTarget.selectionStart ?? 0)
              }
              placeholder="在此专注撰写与精修长文正文..."
              aria-label="正文 Markdown 编辑器"
              className="mt-4 min-h-[480px] flex-1 w-full resize-none bg-transparent pb-12 text-[15px] font-normal leading-[1.85] text-[#27251e] placeholder:text-[#92918b] focus:outline-none"
            />
          </div>
        </div>
      )}

      {viewMode === 'split' && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="shrink-0 border-b border-[#e5e3de] px-5 py-3 sm:px-6">
            <input
              id="studio-title-input"
              type="text"
              value={draftTitle}
              onChange={(e) => onTitleChange(e.target.value)}
              placeholder="输入或精修最终文章标题..."
              aria-label="文章标题"
              className="w-full bg-transparent text-[19px] font-medium leading-[1.35] text-[#27251e] placeholder:text-[#92918b] focus:outline-none"
            />
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-[#e5e3de] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            <div className="flex min-h-0 flex-col bg-[#faf8f5]/45">
              <div className="shrink-0 border-b border-[#e5e3de] px-5 py-2 text-[11px] font-normal text-[#92918b]">
                Markdown 编辑区
              </div>
              <textarea
                value={draftMarkdown}
                onChange={(e) => {
                  onMarkdownChange(e.target.value);
                  onCursorChange?.(e.currentTarget.selectionStart ?? e.target.value.length);
                }}
                onSelect={(e) =>
                  onCursorChange?.(e.currentTarget.selectionStart ?? 0)
                }
                onClick={(e) =>
                  onCursorChange?.(e.currentTarget.selectionStart ?? 0)
                }
                onKeyUp={(e) =>
                  onCursorChange?.(e.currentTarget.selectionStart ?? 0)
                }
                placeholder="在此精修正文 Markdown..."
                aria-label="正文 Markdown 编辑器"
                className="min-h-[340px] flex-1 w-full resize-none overflow-y-auto bg-transparent px-5 py-4 font-mono text-[14px] font-normal leading-[1.75] text-[#27251e] placeholder:text-[#92918b] focus:outline-none"
              />
            </div>

            <div className="min-h-0 overflow-y-auto bg-[#fdfbfa] px-6 py-5">
              <div className="mb-3 text-[11px] font-normal text-[#92918b]">
                实时阅读预览
              </div>
              <MarkdownPreview
                markdown={draftMarkdown}
                citations={article.citations}
                activeRefIndex={activeRefIndex}
                onCitationClick={onCitationClick}
                seamless
              />
            </div>
          </div>
        </div>
      )}

      {viewMode === 'preview' && (
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8">
          <div
            className={`mx-auto w-full pb-12 ${
              focusMode ? 'max-w-[820px] sm:py-2' : 'max-w-[740px]'
            }`}
          >
            <h1 className="border-b border-[#e5e3de] pb-3.5 text-[22px] font-medium leading-[1.35] text-[#27251e]">
              {draftTitle || article.title}
            </h1>
            <div className="pt-5">
              <MarkdownPreview
                markdown={draftMarkdown}
                citations={article.citations}
                activeRefIndex={activeRefIndex}
                onCitationClick={onCitationClick}
                seamless
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
