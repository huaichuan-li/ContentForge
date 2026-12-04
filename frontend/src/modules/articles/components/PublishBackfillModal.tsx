import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Link2,
  MessageSquareText,
  Minus,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { Badge, Button, Modal, PillChip, SectionLabel } from '@/shared/components/ui';
import {
  ARTICLE_STATUS_LABELS,
  SELF_RATING_LABELS,
  type Article,
  type ArticleStatus,
  type SelfRating,
} from '@/shared/types';
import type { PublishBackfillPayload } from '../api';

interface PublishBackfillModalProps {
  open: boolean;
  article: Article | null;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (
    articleId: number,
    payload: PublishBackfillPayload,
  ) => Promise<void>;
}

const STATUS_OPTIONS: ArticleStatus[] = [
  'draft',
  'in_review',
  'ready',
  'published',
];

const RATING_OPTIONS: Array<{
  value: SelfRating;
  label: string;
  icon: typeof ThumbsUp;
}> = [
  {
    value: 'good',
    label: SELF_RATING_LABELS.good,
    icon: ThumbsUp,
  },
  {
    value: 'average',
    label: SELF_RATING_LABELS.average,
    icon: Minus,
  },
  {
    value: 'poor',
    label: SELF_RATING_LABELS.poor,
    icon: ThumbsDown,
  },
];

export function PublishBackfillModal({
  open,
  article,
  submitting,
  onClose,
  onSubmit,
}: PublishBackfillModalProps) {
  const [status, setStatus] = useState<ArticleStatus>('published');
  const [publishUrl, setPublishUrl] = useState<string>('');
  const [selfRating, setSelfRating] = useState<SelfRating | null>(null);
  const [reviewNote, setReviewNote] = useState<string>('');
  const [validationError, setValidationError] = useState<string>('');

  useEffect(() => {
    if (!article || !open) return;
    // Default to 'published' so marking an article as published is 1-click smooth
    setStatus('published');
    setPublishUrl(article.publish_url || '');
    setSelfRating(article.self_rating);
    setReviewNote(article.review_note || '');
    setValidationError('');
  }, [article, open]);

  if (!article) return null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedUrl = publishUrl.trim();

    if (status === 'published' && !trimmedUrl) {
      setValidationError(
        '状态设为「已发」时，必须回填公众号正式发布链接作为真实发布证明。',
      );
      return;
    }

    if (
      trimmedUrl &&
      !trimmedUrl.startsWith('http://') &&
      !trimmedUrl.startsWith('https://')
    ) {
      setValidationError('发布链接请以 https:// 或 http:// 开头。');
      return;
    }

    setValidationError('');
    await onSubmit(article.id, {
      status,
      publish_url: trimmedUrl,
      self_rating: selfRating,
      review_note: reviewNote.trim(),
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="发布与复盘"
      description="留存公众号正式发布链接，并记录一句轻量复盘备注用于后续模板迭代。"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button
            type="submit"
            form="publish-backfill-form"
            variant="primary"
            size="sm"
            loading={submitting}
            icon={<CheckCircle2 className="h-3.5 w-3.5" />}
          >
            保存发布与复盘
          </Button>
        </>
      }
    >
      <form
        id="publish-backfill-form"
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-5"
      >
        {/* Article context summary */}
        <div className="rounded-[12px] border border-[#e5e3de] bg-[#fdfbfa] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">#{article.id}</Badge>
            {article.template_name && (
              <Badge variant="default">{article.template_name}</Badge>
            )}
          </div>
          <p className="mt-2 text-[15px] font-medium leading-[1.45] text-[#27251e]">
            {article.title}
          </p>
        </div>

        {/* Status selector */}
        <div className="space-y-2">
          <SectionLabel>当前稿件状态</SectionLabel>
          <div className="flex flex-wrap items-center gap-2">
            {STATUS_OPTIONS.map((opt) => (
              <PillChip
                key={opt}
                active={status === opt}
                onClick={() => {
                  setStatus(opt);
                  setValidationError('');
                }}
                className="px-3.5 py-1.5 text-[13px]"
              >
                {ARTICLE_STATUS_LABELS[opt]}
              </PillChip>
            ))}
          </div>
        </div>

        {/* Publish URL */}
        <div className="space-y-1.5">
          <label
            htmlFor="publish-url-input"
            className="flex items-center gap-1.5 text-[12px] font-normal text-[#72706b]"
          >
            <Link2 className="h-3.5 w-3.5 text-[#72706b]" />
            公众号正式发布链接
            {status === 'published' && (
              <span className="text-[#9a3412]">* 已发必填</span>
            )}
          </label>
          <input
            id="publish-url-input"
            type="url"
            value={publishUrl}
            onChange={(e) => {
              setPublishUrl(e.target.value);
              if (validationError) setValidationError('');
            }}
            placeholder="https://mp.weixin.qq.com/s/..."
            className="w-full rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3.5 py-2.5 text-[14px] font-normal text-[#27251e] placeholder:text-[#92918b] transition-colors focus:border-[#016a71]/60 focus:outline-none focus:ring-2 focus:ring-[#016a71]/15"
          />
          <p className="text-[12px] font-normal text-[#92918b]">
            外部完成群发后粘贴永久链接，作为本周已发进度的真实证明。
          </p>
        </div>

        {/* Self rating */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <SectionLabel>效果自评</SectionLabel>
            {selfRating && (
              <button
                type="button"
                onClick={() => setSelfRating(null)}
                className="text-[12px] font-normal text-[#92918b] transition-colors hover:text-[#27251e]"
              >
                清除自评
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {RATING_OPTIONS.map((item) => {
              const Icon = item.icon;
              const isSelected = selfRating === item.value;
              const isPoorSelected = isSelected && item.value === 'poor';
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setSelfRating(item.value)}
                  className={`flex items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-[13px] font-medium transition-colors ${
                    isPoorSelected
                      ? 'border-[#dec7ba] bg-[#f7f0eb] text-[#9a3412]'
                      : isSelected
                        ? 'border-[#016a71] bg-[#016a71] text-[#faf8f5]'
                        : 'border-[#d1d1cd] bg-transparent text-[#27251e] hover:bg-[#f2efe9]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
          <p className="text-[12px] font-normal text-[#92918b]">
            评为「好」的稿件可一键送回模板库提炼结构；多次「差」可在周复盘里去停用该模板。
          </p>
        </div>

        {/* One-line review note */}
        <div className="space-y-1.5">
          <label
            htmlFor="review-note-input"
            className="flex items-center gap-1.5 text-[12px] font-normal text-[#72706b]"
          >
            <MessageSquareText className="h-3.5 w-3.5 text-[#72706b]" />
            一句复盘备注
          </label>
          <textarea
            id="review-note-input"
            rows={3}
            value={reviewNote}
            onChange={(e) => setReviewNote(e.target.value)}
            placeholder="例如：反差数字开头完读率明显拉高，但第三段案例偏长，下次控制在 200 字内..."
            className="w-full rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3.5 py-2.5 text-[14px] font-normal leading-[1.5] text-[#27251e] placeholder:text-[#92918b] transition-colors focus:border-[#016a71]/60 focus:outline-none focus:ring-2 focus:ring-[#016a71]/15"
          />
        </div>

        {validationError && (
          <div className="rounded-[12px] border border-[#dec7ba] bg-[#f7f0eb] px-3.5 py-2.5 text-[13px] font-normal text-[#9a3412]">
            {validationError}
          </div>
        )}
      </form>
    </Modal>
  );
}
