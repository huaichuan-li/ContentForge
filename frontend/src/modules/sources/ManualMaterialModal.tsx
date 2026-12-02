import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Database,
  Globe,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { Button, Modal, NoticeBanner } from '@/shared/components/ui';
import type { ManualMaterialPayload } from '@/shared/types';
import { parseWebpageUrl } from './api';
import {
  extractFirstNonEmptyLine,
  formatTagsInput,
  parseTagsInput,
} from './utils';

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
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [summary, setSummary] = useState('');
  const [sourceName, setSourceName] = useState('手动录入 · 网页/邮件摘录');
  const [tagsRaw, setTagsRaw] = useState('手动录入, 热点补充');

  const [parsingUrl, setParsingUrl] = useState(false);
  const [parseNotice, setParseNotice] = useState<{
    variant: 'success' | 'warning';
    message: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setUrl('');
    setTitle('');
    setContent('');
    setSummary('');
    setSourceName('手动录入 · 网页/邮件摘录');
    setTagsRaw('手动录入, 热点补充');
    setParsingUrl(false);
    setParseNotice(null);
    setErrorMsg(null);
  }, [open]);

  const handleParseUrl = async () => {
    setErrorMsg(null);
    setParseNotice(null);
    const trimmed = url.trim();
    if (!trimmed) {
      setErrorMsg('请先粘贴需要解析的网页链接');
      return;
    }

    setParsingUrl(true);
    try {
      const res = await parseWebpageUrl(trimmed);
      const parsed = res.data;
      if (parsed.success) {
        if (parsed.title) setTitle(parsed.title);
        if (parsed.content) setContent(parsed.content);
        if (parsed.summary) setSummary(parsed.summary);
        if (parsed.source_name) setSourceName(parsed.source_name);
        if (parsed.suggested_tags.length > 0) {
          setTagsRaw(formatTagsInput(parsed.suggested_tags));
        }
        setParseNotice({
          variant: 'success',
          message: `已自动解析网页标题、正文（${parsed.content.length} 字）与来源「${
            parsed.source_name || '网页'
          }」，请核对后提交入库。`,
        });
      } else {
        setParseNotice({
          variant: 'warning',
          message:
            parsed.error ||
            '目标站点可能开启了防抓取或需要登录，无法自动提取正文。请直接复制网页正文粘贴到下方文本框。',
        });
      }
    } catch (err) {
      setParseNotice({
        variant: 'warning',
        message:
          err instanceof Error
            ? `网页解析失败：${err.message}。你可以直接粘贴正文内容完成录入。`
            : '网页解析失败，你可以直接粘贴正文内容完成录入。',
      });
    } finally {
      setParsingUrl(false);
    }
  };

  const firstContentLine = extractFirstNonEmptyLine(content);
  const showFirstLineHelper = !title.trim() && firstContentLine.length > 0;

  const submitWithMode = async (createTopicDirectly: boolean) => {
    setErrorMsg(null);
    if (!url.trim() && !content.trim()) {
      setErrorMsg('请至少粘贴原文链接或正文内容中的一项，确保后续写作有事实依据');
      return;
    }
    if (!title.trim() && !url.trim()) {
      setErrorMsg('未提供网页链接时，请填写素材标题（或点击「用首行作为标题」快速填充）');
      return;
    }

    const trimmedContent = content.trim();
    const effectiveSummary =
      summary.trim() || (trimmedContent ? trimmedContent.slice(0, 120) : '');

    const payload: ManualMaterialPayload = {
      title: title.trim(),
      url: url.trim(),
      content: trimmedContent,
      summary: effectiveSummary,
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

  const isBusy = submittingMode !== null || parsingUrl;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="手动录入素材（非 RSS 渠道兜底入口）"
      description="面向邮件订阅、公众号、社群截图转写或临时发现的网页文章；支持先粘贴链接自动解析，再选择仅入素材池或直接去写稿。"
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

        {/* 顶部：网页链接 + 解析网页自动填充 */}
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-950">
              <Globe className="h-3.5 w-3.5 text-indigo-600" />
              原文网页链接 URL（支持一键自动解析，同时用于 URL 归一去重）
            </label>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/article..."
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <Button
              variant="secondary"
              icon={<Sparkles className="h-4 w-4" />}
              loading={parsingUrl}
              disabled={!url.trim() || submittingMode !== null}
              onClick={() => void handleParseUrl()}
            >
              解析网页自动填充
            </Button>
          </div>

          {parseNotice ? (
            <NoticeBanner
              variant={parseNotice.variant}
              onDismiss={() => setParseNotice(null)}
            >
              {parseNotice.message}
            </NoticeBanner>
          ) : null}
        </div>

        {/* 标题 + 首行作为标题快捷按钮 */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label className="block text-xs font-medium text-slate-700">
              素材标题 <span className="text-rose-500">*</span>
            </label>
            {showFirstLineHelper ? (
              <button
                type="button"
                onClick={() => setTitle(firstContentLine)}
                className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
              >
                <Wand2 className="h-3 w-3" />
                用首行作为标题
              </button>
            ) : null}
          </div>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="例如：某 AI 工具新版实测反馈 / 行业报告核心数据摘要"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        {/* 正文内容 */}
        <div>
          <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-700">
            <span>正文内容 / 核心事实摘录（若仅填链接将由后端尝试补抓）</span>
            <span className="font-normal text-slate-400">{content.trim().length} 字</span>
          </label>
          <textarea
            rows={6}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="直接粘贴文章正文、核心数据、原话摘录或个人一手实测记录。若标题留空且正文含多行，上方会出现「用首行作为标题」快捷按钮。"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
      </div>
    </Modal>
  );
}
