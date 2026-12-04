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
      title="合并两条今日选题"
      description="将两条高度相关的选题合并为一条主选题，双方关联原始素材自动去重汇总，被并入选题自动归档为「已忽略」。"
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
            确认合并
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
            <div className="space-y-1.5 rounded-[16px] border border-[#016a71]/40 bg-[#fdfbfa] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="teal">保留为主选题</Badge>
                <span className="text-[12px] text-[#92918b]">
                  原来源 {targetTopic.source_count} 篇
                </span>
              </div>
              <p className="text-[14px] font-medium text-[#27251e]">{targetTopic.title}</p>
              <p className="text-[12px] text-[#72706b] line-clamp-2">
                {targetTopic.one_line_summary}
              </p>
            </div>

            <div className="space-y-1.5 rounded-[16px] border border-[#e5e3de] bg-[#f4f1ea] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="slate">并入后自动忽略</Badge>
                <span className="text-[12px] text-[#92918b]">
                  移入来源 {sourceTopic.source_count} 篇
                </span>
              </div>
              <p className="text-[14px] font-medium text-[#27251e]">{sourceTopic.title}</p>
              <p className="text-[12px] text-[#72706b] line-clamp-2">
                {sourceTopic.one_line_summary}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-[12px] border border-[#e5e3de] bg-[#fdfbfa] px-3.5 py-2 text-[12px] text-[#72706b]">
            <span>
              合并后预计聚合{' '}
              <span className="font-medium text-[#27251e]">
                {Math.max(uniqueMaterialCount, targetTopic.source_count)}
              </span>{' '}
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
            <label className="mb-1.5 block text-[12px] font-medium text-[#27251e]">
              合并后的话题名称 <span className="text-[#9a3412]">*</span>
            </label>
            <input
              type="text"
              value={mergedTitle}
              onChange={(e) => setMergedTitle(e.target.value)}
              className="w-full rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3 py-2 text-[14px] text-[#27251e] focus:border-[#016a71] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#27251e]">
              合并后的一句话摘要
            </label>
            <textarea
              rows={3}
              value={mergedSummary}
              onChange={(e) => setMergedSummary(e.target.value)}
              className="w-full rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3 py-2 text-[14px] leading-[1.5] text-[#27251e] focus:border-[#016a71] focus:outline-none"
            />
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
