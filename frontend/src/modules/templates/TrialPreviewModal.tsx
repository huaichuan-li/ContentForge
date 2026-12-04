import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  FlaskConical,
  ListChecks,
  Play,
  Sparkles,
} from 'lucide-react';
import { Badge, Button, Modal, NoticeBanner } from '@/shared/components/ui';
import type { Template, TopicBriefing, TrialPreviewResult } from '@/shared/types';
import { TEMPLATE_STATUS_LABELS } from '@/shared/types';
import { runTemplateTrialPreview } from './api';
import { getNumberedCategoryLabel } from './utils';

interface TrialPreviewModalProps {
  open: boolean;
  template: Template | null;
  topics: TopicBriefing[];
  onClose: () => void;
  onActivateTemplate: (template: Template) => Promise<void>;
}

export function TrialPreviewModal({
  open,
  template,
  topics,
  onClose,
  onActivateTemplate,
}: TrialPreviewModalProps) {
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [running, setRunning] = useState(false);
  const [activating, setActivating] = useState(false);
  const [preview, setPreview] = useState<TrialPreviewResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPreview(null);
    setErrorMsg(null);
    setSelectedTopicId('');
  }, [open, template]);

  useEffect(() => {
    if (open && !selectedTopicId && topics.length > 0) {
      setSelectedTopicId(String(topics[0].id));
    }
  }, [open, selectedTopicId, topics]);

  const handleRunTrial = async () => {
    if (!template) return;
    const topicIdNum = Number(selectedTopicId);
    if (!topicIdNum || Number.isNaN(topicIdNum)) {
      setErrorMsg('请先选择 1 条历史话题用于试写验证');
      return;
    }

    setRunning(true);
    setErrorMsg(null);
    try {
      const res = await runTemplateTrialPreview(template.id, topicIdNum);
      setPreview(res.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '生成试写预览失败，请稍后重试');
    } finally {
      setRunning(false);
    }
  };

  const handleActivate = async () => {
    if (!template) return;
    setActivating(true);
    setErrorMsg(null);
    try {
      await onActivateTemplate(template);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '切换模板启用状态失败');
    } finally {
      setActivating(false);
    }
  };

  const canActivate = template !== null && template.status !== 'active';

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={template ? `试写验证 · ${template.name}` : '模板试写验证'}
      description="任选 1 条历史或今日话题试生成标题、大纲与开头片段，确认不跑偏且符合本 IP 语气后再上线启用。"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={running || activating}>
            关闭
          </Button>
          {canActivate ? (
            <Button
              variant="primary"
              icon={<CheckCircle2 className="h-4 w-4" />}
              loading={activating}
              disabled={running}
              onClick={() => void handleActivate()}
            >
              确认不跑偏，切换为启用
            </Button>
          ) : null}
        </>
      }
    >
      {template ? (
        <div className="space-y-5">
          {errorMsg ? (
            <NoticeBanner variant="error" onDismiss={() => setErrorMsg(null)}>
              {errorMsg}
            </NoticeBanner>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-[#e5e3de] bg-[#f4f1ea] px-4 py-3 text-[12px]">
            <Badge variant="slate">{getNumberedCategoryLabel(template.category)}</Badge>
            <Badge variant={template.status === 'active' ? 'teal' : 'slate'}>
              当前状态：{TEMPLATE_STATUS_LABELS[template.status]}
            </Badge>
            <span className="text-[#72706b]">
              论点位：<span className="font-medium text-[#27251e]">{template.argument_slots.length}</span> 段
            </span>
            <span className="text-[#92918b]">·</span>
            <span className="text-[#72706b]">
              开头钩子：<span className="font-medium text-[#27251e]">{template.opening_hook.hook_type}</span>
            </span>
          </div>

          {/* 话题选择与触发试写 */}
          <div className="flex flex-col gap-3 rounded-[16px] border border-[#e5e3de] bg-[#fdfbfa] p-4 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="mb-1.5 block text-[12px] font-medium text-[#27251e]">
                选择 1 条历史 / 今日话题进行试写
              </label>
              <select
                value={selectedTopicId}
                onChange={(e) => setSelectedTopicId(e.target.value)}
                className="w-full rounded-[12px] border border-[#d1d1cd] bg-[#faf8f5] px-3 py-2 text-[14px] text-[#27251e] focus:border-[#016a71] focus:outline-none"
              >
                {topics.length === 0 ? (
                  <option value="">暂无可选话题</option>
                ) : (
                  topics.map((topic) => (
                    <option key={topic.id} value={String(topic.id)}>
                      [{topic.briefing_date}] {topic.title}
                    </option>
                  ))
                )}
              </select>
            </div>
            <Button
              variant="primary"
              icon={<Play className="h-4 w-4" />}
              loading={running}
              disabled={topics.length === 0}
              onClick={() => void handleRunTrial()}
            >
              生成试写预览
            </Button>
          </div>

          {/* 试写输出预览区 */}
          {preview ? (
            <div className="space-y-4">
              <div className="rounded-[12px] border border-[#d1d1cd] bg-[#f4f1ea] p-4">
                <div className="mb-1 flex items-center gap-2 text-[12px] font-medium text-[#27251e]">
                  <Sparkles className="h-4 w-4 text-[#72706b]" />
                  模板对齐与风格自检说明
                </div>
                <p className="text-[12px] leading-[1.55] text-[#72706b]">
                  {preview.alignment_note}
                </p>
              </div>

              <div className="space-y-4 rounded-[16px] border border-[#e5e3de] bg-[#fdfbfa] p-5 shadow-subtle">
                <div>
                  <span className="text-[11px] text-[#92918b]">试写备选标题</span>
                  <h4 className="mt-1 text-[16px] font-medium text-[#27251e]">
                    {preview.preview_title}
                  </h4>
                </div>

                <div className="border-t border-[#e5e3de] pt-4">
                  <div className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-[#27251e]">
                    <ListChecks className="h-4 w-4 text-[#72706b]" />
                    结构大纲预览
                  </div>
                  <ol className="space-y-1.5 text-[14px] text-[#27251e]">
                    {preview.preview_outline.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f2efe9] text-[11px] font-medium text-[#72706b]">
                          {idx + 1}
                        </span>
                        <span className="leading-[1.5]">{item}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="border-t border-[#e5e3de] pt-4">
                  <div className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-[#27251e]">
                    <FileText className="h-4 w-4 text-[#72706b]" />
                    开头钩子试写片段
                  </div>
                  <div className="whitespace-pre-wrap rounded-[12px] border border-[#e5e3de] bg-[#faf8f5] p-4 text-[14px] leading-[1.6] text-[#27251e]">
                    {preview.preview_opening}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-[16px] border border-dashed border-[#d1d1cd] bg-[#fdfbfa] px-6 py-10 text-center">
              <FlaskConical className="mb-2.5 h-7 w-7 text-[#92918b]" />
              <p className="text-[14px] font-medium text-[#27251e]">尚未运行试写预览</p>
              <p className="mt-1 max-w-md text-[12px] text-[#72706b]">
                选择上方任意一条话题后点击「生成试写预览」，系统会按本模板的结构骨架和本 IP
                风格约束输出标题、大纲与开头样段，帮助你把控成稿质量。
              </p>
            </div>
          )}
        </div>
      ) : null}
    </Modal>
  );
}
