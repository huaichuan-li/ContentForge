import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  CheckCircle2,
  Download,
  FileCode2,
  Upload,
} from 'lucide-react';
import { Badge, Button, Modal, NoticeBanner } from '@/shared/components/ui';
import { exportOpmlSources, importOpmlSources } from './api';
import type { OpmlImportResult } from './types';
import { downloadTextFile } from './utils';

interface OpmlModalProps {
  open: boolean;
  rssCount: number;
  onClose: () => void;
  onImported: (result: OpmlImportResult) => void;
}

const INTERVAL_OPTIONS = [
  { value: 60, label: '每 1 小时' },
  { value: 180, label: '每 3 小时' },
  { value: 240, label: '每 4 小时' },
  { value: 360, label: '每 6 小时（推荐）' },
  { value: 720, label: '每 12 小时' },
  { value: 1440, label: '每日 1 次' },
];

const SAMPLE_OPML = `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head><title>AI 精选订阅源示例</title></head>
  <body>
    <outline text="AI工程" title="AI工程">
      <outline type="rss" text="阮一峰的网络日志" title="阮一峰的网络日志" xmlUrl="https://www.ruanyifeng.com/blog/atom.xml" />
      <outline type="rss" text="Hugging Face Blog" title="Hugging Face Blog" xmlUrl="https://huggingface.co/blog/feed.xml" />
    </outline>
  </body>
</opml>`;

const INPUT_CLASS =
  'w-full rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3 py-1.5 text-[14px] text-[#27251e] focus:border-[#016a71] focus:outline-none';

export function OpmlModal({
  open,
  rssCount,
  onClose,
  onImported,
}: OpmlModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [opmlXml, setOpmlXml] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [defaultIpTopic, setDefaultIpTopic] = useState('AI 提效实战派');
  const [defaultWeight, setDefaultWeight] = useState(7);
  const [defaultInterval, setDefaultInterval] = useState(360);

  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importResult, setImportResult] = useState<OpmlImportResult | null>(null);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setOpmlXml('');
    setUploadedFileName(null);
    setDefaultIpTopic('AI 提效实战派');
    setDefaultWeight(7);
    setDefaultInterval(360);
    setImportResult(null);
    setExportMessage(null);
    setErrorMsg(null);
  }, [open]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setImportResult(null);
    setUploadedFileName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setOpmlXml(content);
    };
    reader.onerror = () => {
      setErrorMsg('读取本地 OPML 文件失败，请检查文件编码或直接粘贴 XML 文本');
    };
    reader.readAsText(file, 'utf-8');
    event.target.value = '';
  };

  const handleImport = async () => {
    setErrorMsg(null);
    setImportResult(null);
    if (!opmlXml.trim()) {
      setErrorMsg('请先上传 .opml / .xml 文件，或在下方文本框粘贴 OPML 内容');
      return;
    }

    setImporting(true);
    try {
      const res = await importOpmlSources({
        opml_xml: opmlXml.trim(),
        default_ip_topic: defaultIpTopic.trim() || 'AI 提效实战派',
        default_weight: Math.min(10, Math.max(1, defaultWeight)),
        default_interval_minutes: Math.max(15, defaultInterval),
      });
      setImportResult(res.data);
      onImported(res.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'OPML 解析或批量导入失败，请检查 XML 格式');
    } finally {
      setImporting(false);
    }
  };

  const handleExport = async () => {
    setErrorMsg(null);
    setExportMessage(null);
    setExporting(true);
    try {
      const res = await exportOpmlSources();
      downloadTextFile(
        res.data.filename || 'contentforge-sources.opml',
        res.data.opml_xml,
        'text/xml;charset=utf-8',
      );
      setExportMessage(
        `已导出 ${res.data.source_count} 个 RSS 订阅源至 ${res.data.filename || 'contentforge-sources.opml'}。`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '导出 OPML 失败，请稍后重试');
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title="OPML 批量导入 / 导出"
      description="兼容 Feedly、Inoreader、Follow、NetNewsWire 等标准 OPML 1.0/2.0 文件，自动继承目录分组为标签并按 URL 归一去重跳过已存在订阅源。"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={importing || exporting}>
            关闭
          </Button>
          <Button
            variant="primary"
            icon={<Upload className="h-4 w-4" />}
            loading={importing}
            disabled={exporting || !opmlXml.trim()}
            onClick={() => void handleImport()}
          >
            解析并批量导入
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {errorMsg ? (
          <NoticeBanner variant="error" onDismiss={() => setErrorMsg(null)}>
            {errorMsg}
          </NoticeBanner>
        ) : null}

        {/* 导出区块 */}
        <div className="flex flex-col gap-3 rounded-[16px] border border-[#e5e3de] bg-[#f4f1ea] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-[14px] font-medium text-[#27251e]">
              <FileCode2 className="h-4 w-4 text-[#72706b]" />
              <span>导出当前订阅源备份</span>
              <Badge variant="slate">{rssCount} 个 RSS 源</Badge>
            </div>
            <p className="text-[12px] text-[#72706b]">
              将已配置的全部 RSS 订阅源导出为标准 OPML 2.0 文件，方便备份与迁移。
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            icon={<Download className="h-4 w-4" />}
            loading={exporting}
            disabled={importing}
            onClick={() => void handleExport()}
          >
            导出当前订阅源为 OPML
          </Button>
        </div>

        {exportMessage ? (
          <NoticeBanner variant="success" onDismiss={() => setExportMessage(null)}>
            {exportMessage}
          </NoticeBanner>
        ) : null}

        {/* 导入区块 */}
        <div className="space-y-4 rounded-[16px] border border-[#e5e3de] bg-[#fdfbfa] p-4 shadow-subtle">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-[14px] font-medium text-[#27251e]">从 OPML 文件或 XML 批量导入</h4>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".opml,.xml,text/xml,application/xml"
                onChange={handleFileChange}
                className="hidden"
              />
              <Button
                size="xs"
                variant="outline"
                icon={<Upload className="h-3.5 w-3.5" />}
                onClick={() => fileInputRef.current?.click()}
              >
                上传本地 .opml / .xml
              </Button>
              <Button
                size="xs"
                variant="ghost"
                onClick={() => {
                  setOpmlXml(SAMPLE_OPML);
                  setUploadedFileName('示例 OPML');
                  setImportResult(null);
                  setErrorMsg(null);
                }}
              >
                填入示例 OPML
              </Button>
            </div>
          </div>

          {uploadedFileName ? (
            <div className="flex items-center gap-2 text-[12px] text-[#72706b]">
              <Badge variant="slate">已加载：{uploadedFileName}</Badge>
              <span>{opmlXml.length} 字符</span>
            </div>
          ) : null}

          <textarea
            rows={7}
            value={opmlXml}
            onChange={(e) => setOpmlXml(e.target.value)}
            placeholder={'粘贴标准 OPML XML 内容，包含 <outline xmlUrl="https://..." text="..." /> 节点...'}
            className="w-full rounded-[12px] border border-[#d1d1cd] bg-[#faf8f5] px-3 py-2.5 font-mono text-[12px] leading-[1.55] text-[#27251e] placeholder:text-[#92918b] focus:border-[#016a71] focus:bg-[#fdfbfa] focus:outline-none"
          />

          {/* 默认导入配置 */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[#27251e]">
                默认所属 IP / 主题
              </label>
              <input
                type="text"
                value={defaultIpTopic}
                onChange={(e) => setDefaultIpTopic(e.target.value)}
                placeholder="AI 提效实战派"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[#27251e]">
                默认抓取频率
              </label>
              <select
                value={defaultInterval}
                onChange={(e) => setDefaultInterval(Number(e.target.value))}
                className={INPUT_CLASS}
              >
                {INTERVAL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 flex items-center justify-between text-[12px] font-medium text-[#27251e]">
                <span>默认权重（1–10）</span>
                <span className="text-[#27251e]">{defaultWeight}</span>
              </label>
              <input
                type="range"
                min={1}
                max={10}
                value={defaultWeight}
                onChange={(e) => setDefaultWeight(Number(e.target.value))}
                className="mt-2 w-full accent-[#27251e]"
              />
            </div>
          </div>
        </div>

        {/* 导入结果汇总 */}
        {importResult ? (
          <div className="space-y-3 rounded-[16px] border border-[#d1d1cd] bg-[#f4f1ea] p-4">
            <div className="flex flex-wrap items-center gap-2 text-[14px] font-medium text-[#27251e]">
              <CheckCircle2 className="h-4 w-4 text-[#27251e]" />
              <span>OPML 批量导入完成</span>
              <Badge variant="slate">解析发现 {importResult.total_found} 个</Badge>
              <Badge variant="teal">成功新增 {importResult.imported_count} 个</Badge>
              <Badge variant="slate">重复跳过 {importResult.skipped_count} 个</Badge>
            </div>

            {importResult.sources.length > 0 ? (
              <div className="space-y-1">
                <div className="text-[12px] font-medium text-[#27251e]">新增订阅源：</div>
                <div className="flex flex-wrap gap-1.5">
                  {importResult.sources.map((src) => (
                    <span
                      key={src.id}
                      className="rounded-full border border-[#d1d1cd] bg-[#fdfbfa] px-2.5 py-0.5 text-[12px] text-[#27251e]"
                    >
                      {src.name}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {importResult.skipped_urls.length > 0 ? (
              <div className="space-y-1">
                <div className="text-[12px] font-medium text-[#72706b]">
                  已存在或无效协议而自动跳过的 URL：
                </div>
                <ul className="max-h-28 space-y-1 overflow-y-auto rounded-[12px] border border-[#e5e3de] bg-[#fdfbfa] px-3 py-2 text-[11px] text-[#72706b]">
                  {importResult.skipped_urls.map((u, idx) => (
                    <li key={`${u}-${idx}`} className="truncate" title={u}>
                      {u}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
