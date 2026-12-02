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
              variant="success"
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

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs">
            <Badge variant="indigo">{getNumberedCategoryLabel(template.category)}</Badge>
            <Badge
              variant={
                template.status === 'active'
                  ? 'emerald'
                  : template.status === 'draft_pending'
                    ? 'amber'
                    : 'slate'
              }
              dot
            >
              当前状态：{TEMPLATE_STATUS_LABELS[template.status]}
            </Badge>
            <span className="text-slate-600">
              论点位：<strong className="text-slate-900">{template.argument_slots.length}</strong> 段
            </span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-600">
              开头钩子：<strong className="text-slate-900">{template.opening_hook.hook_type}</strong>
            </span>
          </div>

          {/* 话题选择与触发试写 */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                选择 1 条历史 / 今日话题进行试写
              </label>
              <select
                value={selectedTopicId}
                onChange={(e) => setSelectedTopicId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-emerald-900">
                  <Sparkles className="h-4 w-4 text-emerald-600" />
                  模板对齐与风格自检说明
                </div>
                <p className="text-xs leading-relaxed text-emerald-900/90">
                  {preview.alignment_note}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <div>
                  <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    试写备选标题
                  </span>
                  <h4 className="mt-1 text-base font-semibold text-slate-900">
                    {preview.preview_title}
                  </h4>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <ListChecks className="h-4 w-4 text-indigo-600" />
                    结构大纲预览
                  </div>
                  <ol className="space-y-1.5 text-sm text-slate-700">
                    {preview.preview_outline.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700">
                          {idx + 1}
                        </span>
                        <span className="leading-relaxed">{item}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="border-t border-slate-100 pt-4">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <FileText className="h-4 w-4 text-indigo-600" />
                    开头钩子试写片段
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-4 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">
                    {preview.preview_opening}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-6 py-10 text-center">
              <FlaskConical className="mb-2.5 h-8 w-8 text-slate-400" />
              <p className="text-sm font-medium text-slate-700">尚未运行试写预览</p>
              <p className="mt-1 max-w-md text-xs text-slate-500">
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
