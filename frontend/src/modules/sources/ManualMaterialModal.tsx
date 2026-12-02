import { useEffect, useState } from 'react';
import { ArrowRight, Database } from 'lucide-react';
import { Button, Modal, NoticeBanner } from '@/shared/components/ui';
import type { ManualMaterialPayload } from '@/shared/types';
import { parseTagsInput } from './utils';

interface ManualMaterialModalProps {
  open: boolean;
  submittingMode: 'pool' | 'studio' | null;
  onClose: () => void;
  onSubmit: (payload: ManualMaterialPayload) => Promise<void>;
}

export function ManualMaterialModal({
  open,
  submittingMode,
  onClose,
  onSubmit,
}: ManualMaterialModalProps) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [content, setContent] = useState('');
  const [sourceName, setSourceName] = useState('手动录入 · 网页/邮件摘录');
  const [tagsRaw, setTagsRaw] = useState('手动录入, 热点补充');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setUrl('');
    setContent('');
    setSourceName('手动录入 · 网页/邮件摘录');
    setTagsRaw('手动录入, 热点补充');
    setErrorMsg(null);
  }, [open]);

  const submitWithMode = async (createTopicDirectly: boolean) => {
    setErrorMsg(null);
    if (!title.trim()) {
      setErrorMsg('请填写素材标题');
      return;
    }
    if (!url.trim() && !content.trim()) {
      setErrorMsg('请至少粘贴原文链接或正文内容中的一项，确保后续写作有事实依据');
      return;
    }

    const trimmedContent =
      content.trim() ||
      `来自链接 ${url.trim()} 的手动补料素材。请在成稿工作台核验原文关键事实与数据后撰写。`;

    const payload: ManualMaterialPayload = {
      title: title.trim(),
      url: url.trim(),
      content: trimmedContent,
      summary: trimmedContent.slice(0, 120),
      tags: parseTagsInput(tagsRaw),
      source_name: sourceName.trim() || '手动录入',
      create_topic_directly: createTopicDirectly,
    };

    try {
      await onSubmit(payload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '录入素材失败，请稍后重试');
    }
  };

  const isBusy = submittingMode !== null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="手动录入素材（非 RSS 渠道兜底入口）"
      description="面向邮件订阅、公众号、社群截图转写或临时发现的网页文章，支持仅沉淀至原始素材池，或直接建题跳转成稿工作台。"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={isBusy}>
            取消
          </Button>
          <Button
            variant="secondary"
            icon={<Database className="h-4 w-4" />}
            loading={submittingMode === 'pool'}
            disabled={isBusy}
            onClick={() => void submitWithMode(false)}
          >
            仅入素材库
          </Button>
          <Button
            variant="primary"
            icon={<ArrowRight className="h-4 w-4" />}
            loading={submittingMode === 'studio'}
            disabled={isBusy}
            onClick={() => void submitWithMode(true)}
          >
            入库并直接去写稿
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {errorMsg ? (
          <NoticeBanner variant="error" onDismiss={() => setErrorMsg(null)}>
            {errorMsg}
          </NoticeBanner>
        ) : null}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            素材标题 <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例如：某 AI 工具新版实测反馈 / 行业报告核心数据摘要"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              原文链接 URL（可选，用于去重与溯源）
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
            <label className="mb-1.5 block text-xs font-medium text-slate-700">来源备注</label>
            <input
              type="text"
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
              placeholder="例如：Newsletter / 行业群摘录 / 播客纪要"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-700">
            <span>正文内容 / 核心事实摘录</span>
            <span className="font-normal text-slate-400">{content.trim().length} 字</span>
          </label>
          <textarea
            rows={6}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="直接粘贴文章正文、核心数据、原话摘录或个人一手实测记录。成稿阶段 AI 将严格基于这里的内容生成并标注溯源引用。"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-700">
            标签（逗号或空格分隔）
          </label>
          <input
            type="text"
            value={tagsRaw}
            onChange={(e) => setTagsRaw(e.target.value)}
            placeholder="例如：突发热点, 实测, MCP"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>
    </Modal>
  );
}
