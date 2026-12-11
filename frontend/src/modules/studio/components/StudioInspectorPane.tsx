import { useState } from 'react';
import {
  BookOpen,
  ImagePlus,
  ListTree,
  MessageSquarePlus,
  MessageSquareText,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Badge, Button, PillChip, SectionLabel } from '@/shared/components/ui';
import {
  TEMPLATE_CATEGORY_LABELS,
  type Article,
  type DraftEditorialPlan,
  type DraftQualityReport,
  type StudioGeneratedImage,
  type StudioImageConfig,
  type Template,
} from '@/shared/types';
import type { GenerateImagePayload } from '../api';
import { DraftQualityCard } from './DraftQualityCard';
import { StudioAnnotationsPanel, type StudioAnnotationsPanelProps } from './StudioAnnotationsPanel';
import { StudioImagePanel } from './StudioImagePanel';

export type StudioInspectorTab = 'assistant' | 'annotations' | 'images';

interface StudioInspectorPaneProps {
  article: Article | null;
  qualityReport?: DraftQualityReport | null;
  editorialPlan?: DraftEditorialPlan | null;
  activeTemplates: Template[];
  selectedTemplate: Template | null;
  draftTitle: string;
  draftOutline: string[];
  personalViewpoint: string;
  isRegenerating: boolean;
  actionsDisabled: boolean;
  activeTab: StudioInspectorTab;
  annotationPanel: StudioAnnotationsPanelProps;
  openAnnotationCount: number;
  imageConfig: StudioImageConfig | null;
  articleImages: StudioGeneratedImage[];
  isGeneratingImage: boolean;
  onTabChange: (tab: StudioInspectorTab) => void;
  onTitleChange: (next: string) => void;
  onOutlineChange: (next: string[]) => void;
  onPersonalViewpointChange: (next: string) => void;
  onRegenerateWithTemplate: (templateId: number) => void;
  onRegenerateWithInstruction: (instruction: string) => void;
  onGenerateImage: (payload: GenerateImagePayload) => Promise<void>;
  onInsertImageMarkdown: (
    markdownSnippet: string,
    placement: 'top' | 'cursor' | 'end',
  ) => void;
  onGoToTemplates: () => void;
}

export function StudioInspectorPane({
  article,
  qualityReport,
  editorialPlan,
  activeTemplates,
  selectedTemplate,
  draftTitle,
  draftOutline,
  personalViewpoint,
  isRegenerating,
  actionsDisabled,
  activeTab,
  annotationPanel,
  openAnnotationCount,
  imageConfig,
  articleImages,
  isGeneratingImage,
  onTabChange,
  onTitleChange,
  onOutlineChange,
  onPersonalViewpointChange,
  onRegenerateWithTemplate,
  onRegenerateWithInstruction,
  onGenerateImage,
  onInsertImageMarkdown,
  onGoToTemplates,
}: StudioInspectorPaneProps) {
  const [altTemplateId, setAltTemplateId] = useState<string>('');
  const [microInstruction, setMicroInstruction] = useState<string>('');

  const currentTemplateId = article?.template_id ?? selectedTemplate?.id ?? null;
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
  };

  const handleConfirmInstruction = () => {
    if (!microInstruction.trim()) return;
    onRegenerateWithInstruction(microInstruction.trim());
    setMicroInstruction('');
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
    <div className="flex h-full min-h-0 flex-col bg-[#faf8f5]">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e5e3de] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1">
          <PillChip
            active={activeTab === 'assistant'}
            onClick={() => onTabChange('assistant')}
            icon={<Sparkles className="h-3 w-3" />}
            className="px-2 py-1 text-[12px]"
          >
            助手与结构
          </PillChip>
          <PillChip
            active={activeTab === 'annotations'}
            onClick={() => onTabChange('annotations')}
            icon={<MessageSquareText className="h-3 w-3" />}
            count={openAnnotationCount}
            className="px-2 py-1 text-[12px]"
          >
            标注修改
          </PillChip>
          <PillChip
            active={activeTab === 'images'}
            onClick={() => onTabChange('images')}
            icon={<ImagePlus className="h-3 w-3" />}
            count={articleImages.length}
            className="px-2 py-1 text-[12px]"
          >
            AI 配图
          </PillChip>
        </div>

        {article ? (
          <Badge variant="default">v{article.generation_count}</Badge>
        ) : (
          <span className="text-[11px] font-normal text-[#92918b]">待生成</span>
        )}
      </div>

      {/* Scrollable Inspector Body */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-3.5">
        {activeTab === 'images' ? (
          <StudioImagePanel
            articleId={article?.id ?? null}
            draftTitle={draftTitle}
            draftOutline={draftOutline}
            imageConfig={imageConfig}
            images={articleImages}
            generating={isGeneratingImage}
            onGenerateImage={onGenerateImage}
            onInsertMarkdown={onInsertImageMarkdown}
          />
        ) : activeTab === 'annotations' ? (
          <StudioAnnotationsPanel {...annotationPanel} />
        ) : !article ? (
          <div className="space-y-4">
            <div className="rounded-[12px] border border-[#e5e3de] bg-[#fdfbfa] p-3.5 text-[12px] font-normal leading-[1.6] text-[#72706b]">
              在左侧选好话题、结构模板与事实素材并生成初稿后，这里将提供：
              <ul className="mt-2 list-disc space-y-1 pl-4 text-[#72706b]">
                <li>成稿 6 维质检与一键精修</li>
                <li>3 版备选标题一键切换</li>
                <li>文章大纲实时增删调整</li>
                <li>补充观点微调 & 换模板重写</li>
              </ul>
            </div>

            {selectedTemplate && (
              <div className="space-y-3 rounded-[12px] border border-[#e5e3de] bg-[#fdfbfa] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <BookOpen className="h-3.5 w-3.5 text-[#72706b]" />
                    <span className="text-[12px] font-medium text-[#27251e]">
                      当前骨架约束
                    </span>
                  </div>
                  <Badge variant="default">
                    {TEMPLATE_CATEGORY_LABELS[selectedTemplate.category]}
                  </Badge>
                </div>

                <div>
                  <p className="text-[12px] font-medium text-[#27251e]">
                    {selectedTemplate.name}
                  </p>
                  <p className="mt-1 text-[12px] leading-[1.5] text-[#72706b]">
                    开头：{selectedTemplate.opening_hook.hook_type}（约{' '}
                    {selectedTemplate.opening_hook.suggested_words} 字）
                  </p>
                </div>

                <ol className="list-decimal space-y-1 pl-4 text-[12px] font-normal text-[#72706b]">
                  {selectedTemplate.argument_slots.map((slot, idx) => (
                    <li key={idx}>{slot.slot_name}</li>
                  ))}
                </ol>

                {selectedTemplate.forbidden_words.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 pt-1">
                    <span className="text-[11px] text-[#92918b]">禁用词：</span>
                    {selectedTemplate.forbidden_words.map((word) => (
                      <span
                        key={word}
                        className="rounded-full border border-[#d1d1cd] bg-[#f2efe9] px-2 py-0.5 text-[11px] text-[#72706b]"
                      >
                        {word}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onGoToTemplates}
              className="text-[12px] font-normal text-[#72706b] underline decoration-[#d1d1cd] underline-offset-4 transition-colors hover:text-[#016a71] hover:decoration-[#016a71]"
            >
              前往「写作模板」管理或启用骨架 →
            </button>
          </div>
        ) : (
          <>
            {/* 0. Editorial Quality Diagnostics & 1-Click Polish */}
            <DraftQualityCard
              qualityReport={qualityReport ?? article.quality_report}
              editorialPlan={editorialPlan ?? article.editorial_plan}
              actionsDisabled={actionsDisabled}
              isRegenerating={isRegenerating}
              onQuickPolish={onRegenerateWithInstruction}
            />

            {/* 1. AI Micro-Loop Rewrite */}
            <section className="space-y-3 rounded-[12px] border border-[#e5e3de] bg-[#fdfbfa] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <MessageSquarePlus className="h-3.5 w-3.5 text-[#72706b]" />
                  <h3 className="text-[13px] font-medium text-[#27251e]">
                    AI 改写与换骨架
                  </h3>
                </div>
                <span className="text-[11px] font-normal text-[#92918b]">
                  微循环
                </span>
              </div>

              <div className="space-y-2">
                <textarea
                  value={microInstruction}
                  onChange={(e) => setMicroInstruction(e.target.value)}
                  rows={3}
                  readOnly={actionsDisabled}
                  placeholder="输入微调指令，如：开头更犀利一点，补充两条可落地检查清单..."
                  aria-label="AI 改写指令"
                  className="w-full resize-none rounded-[10px] border border-[#d1d1cd] bg-[#faf8f5]/70 px-3 py-2 text-[13px] font-normal leading-[1.5] text-[#27251e] placeholder:text-[#92918b] transition-colors focus:border-[#016a71]/60 focus:bg-[#fdfbfa] focus:outline-none focus:ring-2 focus:ring-[#016a71]/15"
                />
                <Button
                  variant="primary"
                  size="sm"
                  loading={isRegenerating}
                  disabled={actionsDisabled || !microInstruction.trim()}
                  onClick={handleConfirmInstruction}
                  className="w-full"
                >
                  按指令重写
                </Button>
              </div>

              <div className="space-y-1.5 border-t border-[#e5e3de] pt-3">
                <SectionLabel>个人核心观点（随文章保存）</SectionLabel>
                <input
                  type="text"
                  value={personalViewpoint}
                  readOnly={actionsDisabled}
                  onChange={(e) => onPersonalViewpointChange(e.target.value)}
                  placeholder="补充一句你的独立判断..."
                  className="w-full rounded-[10px] border border-[#d1d1cd] bg-[#faf8f5]/70 px-3 py-1.5 text-[12px] font-normal text-[#27251e] placeholder:text-[#92918b] transition-colors focus:border-[#016a71]/60 focus:bg-[#fdfbfa] focus:outline-none focus:ring-2 focus:ring-[#016a71]/15"
                />
              </div>

              {activeTemplates.length > 0 && (
                <div className="space-y-2 border-t border-[#e5e3de] pt-3">
                  <SectionLabel>换个结构模板重写</SectionLabel>
                  <select
                    value={resolvedAltTemplateId}
                    onChange={(e) => setAltTemplateId(e.target.value)}
                    disabled={actionsDisabled}
                    aria-label="选择重写模板"
                    className="w-full rounded-[10px] border border-[#d1d1cd] bg-[#faf8f5]/70 px-2.5 py-1.5 text-[12px] font-normal text-[#27251e] transition-colors focus:border-[#016a71]/60 focus:outline-none focus:ring-2 focus:ring-[#016a71]/15"
                  >
                    {activeTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        【{TEMPLATE_CATEGORY_LABELS[tpl.category]}】{tpl.name}
                        {tpl.id === currentTemplateId ? '（当前）' : ''}
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="outline"
                    size="sm"
                    loading={isRegenerating}
                    disabled={actionsDisabled}
                    icon={<RefreshCw className="h-3.5 w-3.5" />}
                    onClick={handleConfirmSwitchTemplate}
                    className="w-full"
                  >
                    换模板重写
                  </Button>
                </div>
              )}
            </section>

            {/* 2. 3 Title Options */}
            {article.title_options.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <SectionLabel>备选标题（点击采用）</SectionLabel>
                  <span className="text-[11px] font-normal text-[#92918b]">
                    {article.title_options.length} 版
                  </span>
                </div>

                <div className="space-y-1.5">
                  {article.title_options.slice(0, 3).map((option, idx) => {
                    const isActive = draftTitle.trim() === option.trim();
                    return (
                      <button
                        key={`${idx}-${option}`}
                        type="button"
                        disabled={actionsDisabled}
                        onClick={() => onTitleChange(option)}
                        className={`flex w-full items-start gap-2 rounded-[12px] border px-3 py-2 text-left text-[13px] font-normal leading-[1.45] transition-colors ${
                          isActive
                            ? 'border-[#016a71] bg-[#f4f1ea] text-[#27251e]'
                            : 'border-[#e5e3de] bg-[#fdfbfa] text-[#72706b] hover:border-[#d1d1cd] hover:bg-[#f2efe9] hover:text-[#27251e]'
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-medium ${
                            isActive
                              ? 'bg-[#016a71] text-[#faf8f5]'
                              : 'border border-[#d1d1cd] bg-[#faf8f5] text-[#72706b]'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="flex-1">{option}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 3. Editable Outline */}
            <section className="space-y-2 rounded-[12px] border border-[#e5e3de] bg-[#fdfbfa] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <ListTree className="h-3.5 w-3.5 text-[#72706b]" />
                  <h3 className="text-[13px] font-medium text-[#27251e]">
                    文章大纲
                  </h3>
                </div>
                <span className="text-[11px] font-normal text-[#92918b]">
                  {draftOutline.length} 段
                </span>
              </div>

              <div className="space-y-2">
                {draftOutline.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <span className="w-4 shrink-0 text-right font-mono text-[11px] font-normal text-[#92918b]">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={item}
                      readOnly={actionsDisabled}
                      onChange={(e) =>
                        handleOutlineItemChange(idx, e.target.value)
                      }
                      aria-label={`大纲第 ${idx + 1} 段`}
                      className="min-w-0 flex-1 rounded-[8px] border border-[#d1d1cd] bg-[#faf8f5]/70 px-2.5 py-1 text-[12px] font-normal text-[#27251e] transition-colors focus:border-[#016a71]/60 focus:bg-[#fdfbfa] focus:outline-none focus:ring-2 focus:ring-[#016a71]/15"
                    />
                    <button
                      type="button"
                      disabled={actionsDisabled}
                      onClick={() => handleRemoveOutlineItem(idx)}
                      aria-label="删除该大纲条目"
                      className="rounded-[6px] p-1 text-[#92918b] transition-colors hover:bg-[#f7f0eb] hover:text-[#9a3412]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}

                <button
                  type="button"
                  disabled={actionsDisabled}
                  onClick={handleAddOutlineItem}
                  className="inline-flex items-center gap-1 rounded-[6px] px-1.5 py-1 text-[12px] font-normal text-[#72706b] transition-colors hover:bg-[#f2efe9] hover:text-[#27251e]"
                >
                  <Plus className="h-3 w-3" />
                  补充大纲节点
                </button>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
