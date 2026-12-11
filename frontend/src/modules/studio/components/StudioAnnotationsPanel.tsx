import { useEffect, useRef, useState } from 'react';
import { MessageSquareText, Sparkles, Trash2, Undo2, X } from 'lucide-react';
import { Button, NoticeBanner, type NoticeVariant } from '@/shared/components/ui';
import type { AnnotationStatus, ArticleAnnotation } from '@/shared/types';

export interface StudioAnnotationsPanelProps {
  annotations: ArticleAnnotation[];
  activeAnnotationId: string | null;
  applyingAnnotationId: string | null;
  annotationAction: { kind: 'delete' | 'undo'; id: string } | null;
  applyingAll: boolean;
  actionsDisabled: boolean;
  onJumpToAnnotation: (annotation: ArticleAnnotation) => void;
  onApplyAnnotation: (annotation: ArticleAnnotation, comment: string) => void;
  onApplyAll: () => void;
  onDeleteAnnotation: (annotation: ArticleAnnotation) => void;
  onUndoAnnotation: (annotation: ArticleAnnotation) => void;
}

const STATUS_LABELS: Record<AnnotationStatus, string> = {
  open: '待修改',
  applied: '已应用',
  dismissed: '已忽略',
};

function AnnotationCard({
  annotation,
  active,
  applying,
  deleting,
  undoing,
  disabled,
  onJump,
  onApply,
  onDelete,
  onUndo,
}: {
  annotation: ArticleAnnotation;
  active: boolean;
  applying: boolean;
  deleting: boolean;
  undoing: boolean;
  disabled: boolean;
  onJump: () => void;
  onApply: (comment: string) => void;
  onDelete: () => void;
  onUndo: () => void;
}) {
  const [comment, setComment] = useState(annotation.comment);
  const cardRef = useRef<HTMLElement>(null);
  const isOpen = annotation.status === 'open';
  const isApplied = annotation.status === 'applied';

  useEffect(() => {
    if (!active) return;
    const frame = window.requestAnimationFrame(() => cardRef.current?.scrollIntoView({ block: 'nearest' }));
    return () => window.cancelAnimationFrame(frame);
  }, [active]);

  return (
    <article
      ref={cardRef}
      className={`space-y-2.5 rounded-[12px] border bg-[#fdfbfa] p-3 ${
        active ? 'border-[#016a71]' : 'border-[#e5e3de]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`rounded-full border px-2 py-0.5 text-[11px] ${
          isApplied ? 'border-[#016a71]/25 bg-[#016a71]/10 text-[#016a71]' : 'border-[#d1d1cd] bg-[#f4f1ea] text-[#72706b]'
        }`}>
          {STATUS_LABELS[annotation.status]}
        </span>
        <Button
          variant="ghost"
          size="xs"
          loading={deleting}
          disabled={disabled}
          icon={<Trash2 className="h-3.5 w-3.5" />}
          onClick={onDelete}
          aria-label="删除此标注"
        >
          删除
        </Button>
      </div>

      <button
        type="button"
        title="定位正文片段"
        disabled={disabled}
        onClick={onJump}
        className="block w-full rounded-[8px] border-l-2 border-[#d1d1cd] bg-[#f4f1ea] px-2.5 py-2 text-left text-[13px] leading-relaxed text-[#27251e] transition-colors hover:border-[#016a71] hover:bg-[#f2efe9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#016a71]/35"
      >
        <span className="line-clamp-3 whitespace-pre-wrap break-words">{annotation.selected_text}</span>
      </button>

      {isOpen ? (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!disabled && comment.trim()) onApply(comment.trim());
          }}
        >
          <label className="block space-y-1 text-[12px] text-[#72706b]">
            <span>修改建议</span>
            <textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              maxLength={1000}
              rows={2}
              readOnly={disabled}
              className="block w-full resize-y rounded-[8px] border border-[#d1d1cd] bg-[#faf8f5] px-2.5 py-1.5 text-[13px] leading-relaxed text-[#27251e] focus:border-[#016a71] focus:outline-none focus:ring-2 focus:ring-[#016a71]/15"
            />
          </label>
          <Button
            variant="primary"
            size="sm"
            type="submit"
            loading={applying}
            disabled={disabled || !comment.trim()}
            icon={<Sparkles className="h-3.5 w-3.5" />}
            className="w-full"
          >
            AI 按建议修改此段
          </Button>
        </form>
      ) : (
        <p className="whitespace-pre-wrap break-words text-[12px] leading-relaxed text-[#72706b]">
          <span className="font-medium">修改建议：</span>{annotation.comment}
        </p>
      )}

      {isApplied && (
        <>
          <details className="rounded-[8px] border border-[#e5e3de] bg-[#faf8f5] px-2.5 py-1.5">
            <summary className="cursor-pointer text-[12px] font-medium text-[#27251e] focus-visible:outline-[#016a71]">
              查看改写前后
            </summary>
            <div className="space-y-2 pt-2 text-[12px] leading-relaxed">
              <div>
                <p className="mb-0.5 text-[#72706b]">改写前</p>
                <del className="block whitespace-pre-wrap break-words text-[#92918b]">{annotation.selected_text}</del>
              </div>
              <div className="rounded-[6px] border border-[#016a71]/20 bg-[#016a71]/10 p-2">
                <p className="mb-0.5 font-medium text-[#016a71]">改写后</p>
                <p className="whitespace-pre-wrap break-words text-[#27251e]">{annotation.revised_text || '（此段已清空）'}</p>
              </div>
              {annotation.revision_reason && (
                <p className="whitespace-pre-wrap break-words text-[#72706b]">{annotation.revision_reason}</p>
              )}
            </div>
          </details>
          <Button
            variant="outline"
            size="xs"
            loading={undoing}
            disabled={disabled}
            icon={<Undo2 className="h-3.5 w-3.5" />}
            onClick={onUndo}
          >
            撤销此改写
          </Button>
        </>
      )}
    </article>
  );
}

export function StudioAnnotationsPanel({
  annotations,
  activeAnnotationId,
  applyingAnnotationId,
  annotationAction,
  applyingAll,
  actionsDisabled,
  onJumpToAnnotation,
  onApplyAnnotation,
  onApplyAll,
  onDeleteAnnotation,
  onUndoAnnotation,
}: StudioAnnotationsPanelProps) {
  const openAnnotations = annotations.filter((annotation) => annotation.status === 'open');
  const appliedCount = annotations.filter((annotation) => annotation.status === 'applied').length;
  const visibleAnnotations = [...openAnnotations, ...annotations.filter((annotation) => annotation.status !== 'open')];

  return (
    <div className="space-y-3">
      <div className="space-y-2 rounded-[12px] border border-[#e5e3de] bg-[#fdfbfa] p-3">
        <div aria-live="polite" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] tabular-nums text-[#72706b]">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#27251e]">
            <MessageSquareText className="h-3.5 w-3.5 text-[#016a71]" />
            {openAnnotations.length} 条待修改
          </span>
          <span>{appliedCount} 条已应用</span>
        </div>
        {openAnnotations.length > 0 && (
          <Button
            variant="primary"
            size="sm"
            loading={applyingAll}
            disabled={actionsDisabled}
            icon={<Sparkles className="h-3.5 w-3.5" />}
            onClick={onApplyAll}
            className="w-full"
          >
            批量应用全部待修改标注
          </Button>
        )}
      </div>

      {visibleAnnotations.length === 0 ? (
        <p className="rounded-[12px] border border-dashed border-[#d1d1cd] px-3 py-5 text-center text-[13px] leading-relaxed text-[#72706b]">
          选中正文片段，即可添加标注或直接改写。
        </p>
      ) : visibleAnnotations.map((annotation) => (
        <AnnotationCard
          key={`${annotation.id}:${annotation.comment}`}
          annotation={annotation}
          active={activeAnnotationId === annotation.id}
          applying={applyingAnnotationId === annotation.id}
          deleting={annotationAction?.id === annotation.id && annotationAction.kind === 'delete'}
          undoing={annotationAction?.id === annotation.id && annotationAction.kind === 'undo'}
          disabled={actionsDisabled}
          onJump={() => onJumpToAnnotation(annotation)}
          onApply={(comment) => onApplyAnnotation(annotation, comment)}
          onDelete={() => onDeleteAnnotation(annotation)}
          onUndo={() => onUndoAnnotation(annotation)}
        />
      ))}
    </div>
  );
}

export function FocusAnnotationsDrawer({
  open,
  onClose,
  feedback,
  onDismissFeedback,
  panelProps,
}: {
  open: boolean;
  onClose: () => void;
  feedback: { variant: NoticeVariant; message: string } | null;
  onDismissFeedback: () => void;
  panelProps: StudioAnnotationsPanelProps;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) dialog.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="studio-focus-annotations-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-full max-h-none w-[380px] max-w-[92vw] overflow-hidden border-l border-[#d1d1cd] bg-[#faf8f5] p-0 text-[#27251e] backdrop:bg-[#27251e]/25"
    >
      {open && (
        <div className="flex h-full flex-col">
          <div className="flex shrink-0 items-center justify-between border-b border-[#e5e3de] px-4 py-3">
            <h2 id="studio-focus-annotations-title" className="text-[14px] font-medium">标注修改</h2>
            <Button
              variant="ghost"
              size="xs"
              icon={<X className="h-4 w-4" />}
              aria-label="关闭标注抽屉"
              onClick={onClose}
            />
          </div>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5">
            {feedback && (
              <NoticeBanner variant={feedback.variant} onDismiss={onDismissFeedback}>
                {feedback.message}
              </NoticeBanner>
            )}
            <StudioAnnotationsPanel {...panelProps} />
          </div>
        </div>
      )}
    </dialog>
  );
}
