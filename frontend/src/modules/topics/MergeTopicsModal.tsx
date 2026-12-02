import { useEffect, useState } from 'react';
import { ArrowLeftRight, GitMerge } from 'lucide-react';
import { Badge, Button, Modal, NoticeBanner } from '@/shared/components/ui';
import type { TopicBriefing } from '@/shared/types';
import type { TopicMergePayload } from './api';

interface MergeTopicsModalProps {
  open: boolean;
  selectedTopics: [TopicBriefing, TopicBriefing] | null;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (payload: TopicMergePayload) => Promise<void>;
}

export function MergeTopicsModal({
  open,
  selectedTopics,
  submitting,
  onClose,
  onConfirm,
}: MergeTopicsModalProps) {
  const [swapped, setSwapped] = useState(false);
  const [mergedTitle, setMergedTitle] = useState('');
  const [mergedSummary, setMergedSummary] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const targetTopic = selectedTopics ? (swapped ? selectedTopics[1] : selectedTopics[0]) : null;
  const sourceTopic = selectedTopics ? (swapped ? selectedTopics[0] : selectedTopics[1]) : null;

  useEffect(() => {
    if (!open || !selectedTopics) return;
    setSwapped(false);
    setErrorMsg(null);
    const primary = selectedTopics[0];
    const secondary = selectedTopics[1];
    setMergedTitle(primary.title);
    setMergedSummary(`${primary.one_line_summary}（并入关联线索：${secondary.title}）`);
  }, [open, selectedTopics]);

  const handleSwap = () => {
    if (!selectedTopics) return;
    const nextSwapped = !swapped;
    setSwapped(nextSwapped);
    const nextPrimary = nextSwapped ? selectedTopics[1] : selectedTopics[0];
    const nextSecondary = nextSwapped ? selectedTopics[0] : selectedTopics[1];
    setMergedTitle(nextPrimary.title);
    setMergedSummary(`${nextPrimary.one_line_summary}（并入关联线索：${nextSecondary.title}）`);
  };

  const handleConfirm = async () => {
    if (!sourceTopic || !targetTopic) return;
    setErrorMsg(null);
    if (!mergedTitle.trim()) {
      setErrorMsg('合并后的话题名称不能为空');
      return;
    }

    try {
      await onConfirm({
        source_topic_id: sourceTopic.id,
        target_topic_id: targetTopic.id,
        merged_title: mergedTitle.trim(),
        merged_summary: mergedSummary.trim() || undefined,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '合并简报失败，请重试');
    }
  };

  const uniqueMaterialCount =
    sourceTopic && targetTopic
      ? new Set([
          ...targetTopic.materials.map((m) => m.id),
          ...sourceTopic.materials.map((m) => m.id),
        ]).size
      : 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="合并两条今日简报"
      description="将两条高度相关的选题简报合并为一条主简报，双方关联原始素材自动去重聚合，被并入简报自动标记为「已忽略」。"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button
            variant="primary"
            icon={<GitMerge className="h-4 w-4" />}
            loading={submitting}
            onClick={() => void handleConfirm()}
          >
            确认一键合并
          </Button>
        </>
      }
    >
      {sourceTopic && targetTopic ? (
        <div className="space-y-4">
          {errorMsg ? (
            <NoticeBanner variant="error" onDismiss={() => setErrorMsg(null)}>
              {errorMsg}
            </NoticeBanner>
          ) : null}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="indigo">保留为主简报</Badge>
                <span className="text-xs text-slate-500">
                  原来源 {targetTopic.source_count} 篇
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-900">{targetTopic.title}</p>
              <p className="text-xs text-slate-600 line-clamp-2">{targetTopic.one_line_summary}</p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="slate">并入后自动忽略</Badge>
                <span className="text-xs text-slate-500">
                  移入来源 {sourceTopic.source_count} 篇
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-800">{sourceTopic.title}</p>
              <p className="text-xs text-slate-500 line-clamp-2">{sourceTopic.one_line_summary}</p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-600">
            <span>
              合并后预计聚合{' '}
              <strong className="text-indigo-700">
                {Math.max(uniqueMaterialCount, targetTopic.source_count)}
              </strong>{' '}
              条原始溯源素材
            </span>
            <Button
              size="xs"
              variant="ghost"
              icon={<ArrowLeftRight className="h-3.5 w-3.5" />}
              onClick={handleSwap}
            >
              互换主次
            </Button>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              合并后的话题名称 <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={mergedTitle}
              onChange={(e) => setMergedTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              合并后的一句话摘要
            </label>
            <textarea
              rows={3}
              value={mergedSummary}
              onChange={(e) => setMergedSummary(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
