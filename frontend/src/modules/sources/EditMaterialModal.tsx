import { useEffect, useState, type FormEvent } from 'react';
import { Globe, Save, Sparkles } from 'lucide-react';
import { Button, Modal, NoticeBanner } from '@/shared/components/ui';
import type { Material } from '@/shared/types';
import { parseWebpageUrl } from './api';
import type { MaterialUpdatePayload } from './types';
import { formatTagsInput, parseTagsInput } from './utils';

interface EditMaterialModalProps {
  open: boolean;
  material: Material | null;
  loadingContent?: boolean;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (materialId: number, payload: MaterialUpdatePayload) => Promise<void>;
}

const INPUT_CLASS =
  'w-full rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3 py-2 text-[14px] text-[#27251e] placeholder:text-[#92918b] focus:border-[#016a71] focus:outline-none';

export function EditMaterialModal({
  open,
  material,
  loadingContent = false,
  submitting,
  onClose,
  onSubmit,
}: EditMaterialModalProps) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');

  const [parsingUrl, setParsingUrl] = useState(false);
  const [parseNotice, setParseNotice] = useState<{
    variant: 'success' | 'warning';
    message: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !material) return;
    setTitle(material.title);
    setUrl(material.url);
    setSourceName(material.source_name);
    setTagsRaw(formatTagsInput(material.tags));
    setSummary(material.summary);
    setContent(material.content);
    setParsingUrl(false);
    setParseNotice(null);
    setErrorMsg(null);
  }, [open, material]);

  const handleReparseUrl = async () => {
    setErrorMsg(null);
    setParseNotice(null);
    const trimmed = url.trim();
    if (!trimmed) {
      setErrorMsg('请先填写有效的原文链接再执行解析');
      return;
    }

    setParsingUrl(true);
    try {
      const res = await parseWebpageUrl(trimmed);
      const parsed = res.data;
      if (parsed.success) {
        if (parsed.title) setTitle(parsed.title);
        if (parsed.summary) setSummary(parsed.summary);
        if (parsed.content) setContent(parsed.content);
        if (parsed.source_name) setSourceName(parsed.source_name);
        if (parsed.suggested_tags.length > 0) {
          const merged = Array.from(new Set([...parseTagsInput(tagsRaw), ...parsed.suggested_tags]));
          setTagsRaw(formatTagsInput(merged));
        }
        setParseNotice({
          variant: 'success',
          message: `已重新解析链接并回填正文（${parsed.content.length} 字），请核对后保存修改。`,
        });
      } else {
        setParseNotice({
          variant: 'warning',
          message:
            parsed.error ||
            '目标站点当前限制自动提取，你可以直接手动补充正文与摘要后保存。',
        });
      }
    } catch (err) {
      setParseNotice({
        variant: 'warning',
        message:
          err instanceof Error
            ? `重新解析失败：${err.message}，可直接手动补全正文。`
            : '重新解析失败，可直接手动补全正文。',
      });
    } finally {
      setParsingUrl(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!material) return;
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg('素材标题不能为空');
      return;
    }

    const payload: MaterialUpdatePayload = {
      title: title.trim(),
      url: url.trim(),
      source_name: sourceName.trim() || '手动录入',
      tags: parseTagsInput(tagsRaw),
      summary: summary.trim(),
      content: content.trim(),
    };

    try {
      await onSubmit(material.id, payload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '保存素材修改失败，请稍后重试');
    }
  };

  const formId = 'cf-edit-material-form';

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title="编辑补料 · 完善原始素材"
      description="修正 RSS 摘要截断、补充一手实测正文、校正来源与标签；保存后同步重算 URL 与标题去重指纹。"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting || parsingUrl}>
            取消
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            icon={<Save className="h-4 w-4" />}
            loading={submitting}
            disabled={parsingUrl}
          >
            保存补料修改
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {errorMsg ? (
          <NoticeBanner variant="error" onDismiss={() => setErrorMsg(null)}>
            {errorMsg}
          </NoticeBanner>
        ) : null}

        {/* 原文链接 + 重新解析链接填充 */}
        <div className="space-y-2.5 rounded-[16px] border border-[#e5e3de] bg-[#f4f1ea] p-3.5">
          <label className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#27251e]">
            <Globe className="h-3.5 w-3.5 text-[#72706b]" />
            原文链接 URL（支持一键重新解析正文）
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className={`flex-1 ${INPUT_CLASS}`}
            />
            <Button
              variant="outline"
              icon={<Sparkles className="h-4 w-4" />}
              loading={parsingUrl}
              disabled={!url.trim() || submitting}
              onClick={() => void handleReparseUrl()}
            >
              重新解析链接填充
            </Button>
          </div>
          {parseNotice ? (
            <NoticeBanner variant={parseNotice.variant} onDismiss={() => setParseNotice(null)}>
              {parseNotice.message}
            </NoticeBanner>
          ) : null}
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[#27251e]">
            素材标题 <span className="text-[#9a3412]">*</span>
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#27251e]">来源名称</label>
            <input
              type="text"
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#27251e]">
              标签（逗号或空格分隔）
            </label>
            <input
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[12px] font-medium text-[#27251e]">摘要</label>
          <textarea
            rows={2}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="简明概括素材要点，供聚类与列表预览使用"
            className={`${INPUT_CLASS} leading-[1.5]`}
          />
        </div>

        <div>
          <label className="mb-1.5 flex items-center justify-between text-[12px] font-medium text-[#27251e]">
            <span>{loadingContent ? '正在加载完整正文…' : '完整正文 / 核心事实摘录'}</span>
            <span className="font-normal text-[#92918b]">{content.trim().length} 字</span>
          </label>
          <textarea
            rows={8}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="补充完整事实、数据与关键引述，确保后续写作工作台可精准引用溯源..."
            className={`${INPUT_CLASS} leading-[1.55]`}
          />
        </div>
      </form>
    </Modal>
  );
}
