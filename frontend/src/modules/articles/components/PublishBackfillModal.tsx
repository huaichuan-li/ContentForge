import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Link2, MessageSquareText, Minus, ThumbsDown, ThumbsUp } from 'lucide-react';
import { Badge, Button, Modal } from '@/shared/components/ui';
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
  activeClass: string;
  icon: typeof ThumbsUp;
}> = [
  {
    value: 'good',
    label: SELF_RATING_LABELS.good,
    activeClass:
      'border-emerald-500 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-300',
    icon: ThumbsUp,
  },
  {
    value: 'average',
    label: SELF_RATING_LABELS.average,
    activeClass:
      'border-amber-500 bg-amber-50 text-amber-800 ring-1 ring-amber-300',
    icon: Minus,
  },
  {
    value: 'poor',
    label: SELF_RATING_LABELS.poor,
    activeClass:
      'border-rose-500 bg-rose-50 text-rose-800 ring-1 ring-rose-300',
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
      title="标记已发与轻量复盘回填"
      description="留存公众号真实发布证明，并记录一句复盘备注用于周度模板迭代。"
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
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="slate">#{article.id}</Badge>
            {article.template_name && (
              <Badge variant="indigo">{article.template_name}</Badge>
            )}
          </div>
          <p className="mt-2 text-sm font-semibold leading-snug text-slate-900">
            {article.title}
          </p>
        </div>

        {/* Status selector */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-700">
            当前稿件状态
          </label>
          <div className="grid grid-cols-4 gap-2">
            {STATUS_OPTIONS.map((opt) => {
              const isSelected = status === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setStatus(opt);
                    setValidationError('');
                  }}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition-all ${
                    isSelected
                      ? opt === 'published'
                        ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                        : 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {ARTICLE_STATUS_LABELS[opt]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Publish URL */}
        <div className="space-y-1.5">
          <label
            htmlFor="publish-url-input"
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
          >
            <Link2 className="h-3.5 w-3.5 text-indigo-600" />
            公众号正式发布链接
            {status === 'published' && (
              <span className="text-rose-600">* 已发必填</span>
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
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
          <p className="text-[11px] text-slate-400">
            外部完成群发后粘贴永久链接，作为本周已发进度的真实证明。
          </p>
        </div>

        {/* Self rating */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700">
              效果自评标签
            </label>
            {selfRating && (
              <button
                type="button"
                onClick={() => setSelfRating(null)}
                className="text-[11px] text-slate-400 hover:text-slate-600"
              >
                清除自评
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {RATING_OPTIONS.map((item) => {
              const Icon = item.icon;
              const isSelected = selfRating === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setSelfRating(item.value)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-all ${
                    isSelected
                      ? item.activeClass
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-400">
            评为「好」的爆文可在列表或周复盘中一键送回模板库提炼新结构；多次「差」则可去模板库停用该骨架。
          </p>
        </div>

        {/* One-line review note */}
        <div className="space-y-1.5">
          <label
            htmlFor="review-note-input"
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
          >
            <MessageSquareText className="h-3.5 w-3.5 text-indigo-600" />
            一句复盘备注
          </label>
          <textarea
            id="review-note-input"
            rows={3}
            value={reviewNote}
            onChange={(e) => setReviewNote(e.target.value)}
            placeholder="例如：反差数字开头完读率明显拉高，但第三段案例偏长，下次控制在 200 字内..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          />
        </div>

        {validationError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {validationError}
          </div>
        )}
      </form>
    </Modal>
  );
}
