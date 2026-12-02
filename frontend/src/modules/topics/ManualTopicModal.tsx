import { useEffect, useRef, useState } from 'react';
import { ArrowRight, PlusCircle, Zap } from 'lucide-react';
import { Button, Modal, NoticeBanner } from '@/shared/components/ui';
import type { ManualTopicPayload, Template } from '@/shared/types';
import { TEMPLATE_CATEGORY_LABELS } from '@/shared/types';

interface ManualTopicModalProps {
  open: boolean;
  activeTemplates: Template[];
  submittingMode: 'stay' | 'studio' | null;
  onClose: () => void;
  onSubmit: (payload: ManualTopicPayload, goStudio: boolean) => Promise<void>;
}

export function ManualTopicModal({
  open,
  activeTemplates,
  submittingMode,
  onClose,
  onSubmit,
}: ManualTopicModalProps) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [content, setContent] = useState('');
  const [oneLineSummary, setOneLineSummary] = useState('');
  const [whyWorthWriting, setWhyWorthWriting] = useState('');
  const [recommendedTemplateId, setRecommendedTemplateId] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const hasInitializedTemplateRef = useRef(false);

  useEffect(() => {
    if (!open) {
      hasInitializedTemplateRef.current = false;
      return;
    }
    hasInitializedTemplateRef.current = false;
    setTitle('');
    setUrl('');
    setContent('');
    setOneLineSummary('');
    setWhyWorthWriting('');
    setRecommendedTemplateId('');
    setErrorMsg(null);
  }, [open]);

  useEffect(() => {
    if (open && !hasInitializedTemplateRef.current && activeTemplates.length > 0) {
      setRecommendedTemplateId(String(activeTemplates[0].id));
      hasInitializedTemplateRef.current = true;
    }
  }, [open, activeTemplates]);

  const handleSubmit = async (goStudio: boolean) => {
    setErrorMsg(null);
    if (!title.trim()) {
      setErrorMsg('请填写选题名称');
      return;
    }
    if (!url.trim() && !content.trim()) {
      setErrorMsg('请至少粘贴原文链接或热点正文素材中的一项，确保写作有据可查');
      return;
    }

    const fallbackContent =
      content.trim() ||
      `突发热点链接：${url.trim()}。请结合原文一手信息核验关键事实后生成初稿。`;

    const payload: ManualTopicPayload = {
      title: title.trim(),
      url: url.trim(),
      content: fallbackContent,
      one_line_summary: oneLineSummary.trim() || undefined,
      why_worth_writing: whyWorthWriting.trim() || undefined,
      recommended_template_id: recommendedTemplateId ? Number(recommendedTemplateId) : null,
    };

    try {
      await onSubmit(payload, goStudio);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '新建手动选题失败，请重试');
    }
  };

  const isBusy = submittingMode !== null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="手动新建选题（插队旁路）"
      description="面对突发热点或临时灵感，跳过 RSS 采集与定时聚类，直接粘贴链接或素材建题并进入成稿工作台。"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isBusy}>
            取消
          </Button>
          <Button
            variant="secondary"
            icon={<PlusCircle className="h-4 w-4" />}
            loading={submittingMode === 'stay'}
            disabled={isBusy}
            onClick={() => void handleSubmit(false)}
          >
            仅加入今日清单
          </Button>
          <Button
            variant="primary"
            icon={<ArrowRight className="h-4 w-4" />}
            loading={submittingMode === 'studio'}
            disabled={isBusy}
            onClick={() => void handleSubmit(true)}
          >
            创建并直接去写稿
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <NoticeBanner variant="info" title="插队旁路说明">
          系统会自动为该选题创建 1 条关联原始素材，并将其状态标记为「已选定」，确保进入成稿工作台时依然满足「素材溯源」硬约束。
        </NoticeBanner>

        {errorMsg ? (
          <NoticeBanner variant="error" onDismiss={() => setErrorMsg(null)}>
            {errorMsg}
          </NoticeBanner>
        ) : null}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            选题名称 / 热点事件标题 <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例如：某大模型刚开源全新推理架构，实测成本直降 70%"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              原文链接 URL（推荐填写）
            </label>
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              预选写作模板（可选）
            </label>
            <select
              value={recommendedTemplateId}
              onChange={(e) => {
                hasInitializedTemplateRef.current = true;
                setRecommendedTemplateId(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="">暂不指定，进入工作台再选</option>
              {activeTemplates.map((tpl) => (
                <option key={tpl.id} value={String(tpl.id)}>
                  [{TEMPLATE_CATEGORY_LABELS[tpl.category]}] {tpl.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-700">
            <span>原始素材正文 / 关键事实摘录</span>
            <span className="inline-flex items-center gap-1 font-normal text-slate-400">
              <Zap className="h-3 w-3 text-amber-500" />
              {content.trim().length} 字
            </span>
          </label>
          <textarea
            rows={5}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="粘贴新闻原文、官方公告要点、群聊核心结论或自己的一手实测记录..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              一句话摘要（可选）
            </label>
            <input
              type="text"
              value={oneLineSummary}
              onChange={(e) => setOneLineSummary(e.target.value)}
              placeholder="留空将自动从正文提炼"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              为什么值得写（可选）
            </label>
            <input
              type="text"
              value={whyWorthWriting}
              onChange={(e) => setWhyWorthWriting(e.target.value)}
              placeholder="例如：切中本 IP 核心受众痛点，适合做快讯速评"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}
