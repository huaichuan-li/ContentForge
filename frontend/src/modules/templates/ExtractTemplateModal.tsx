import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileText,
  FlaskConical,
  ListChecks,
  Play,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Badge, Button, Modal, NoticeBanner } from '@/shared/components/ui';
import type {
  Article,
  Template,
  TemplateCategory,
  TemplateExtractResult,
  TemplatePayload,
  TopicBriefing,
  TrialPreviewResult,
} from '@/shared/types';
import {
  createTemplate,
  extractTemplateFromSamples,
  runTemplateTrialPreview,
  updateTemplateStatus,
} from './api';
import { TemplateFormFields } from './TemplateFormFields';
import {
  CATEGORY_OPTIONS,
  createEmptyTemplatePayload,
  extractResultToPayload,
  getNumberedCategoryLabel,
  sanitizeTemplatePayload,
  validateTemplatePayload,
} from './utils';

type WizardStep = 1 | 2 | 3 | 4;

interface ExtractTemplateModalProps {
  open: boolean;
  topics: TopicBriefing[];
  prefillArticle: Article | null;
  onClose: () => void;
  onTemplateCreated: (template: Template) => void;
  onTemplateActivated: (template: Template) => void;
}

const STEP_LABELS: Array<{ step: WizardStep; title: string; subtitle: string }> = [
  { step: 1, title: '投喂标杆爆文', subtitle: '1–3 篇同类型样文' },
  { step: 2, title: 'AI 反向拆解', subtitle: '去内容化抽骨架' },
  { step: 3, title: '人工校准', subtitle: '骨皮分离 · 绑本 IP' },
  { step: 4, title: '试写验证上线', subtitle: '确认不跑偏后启用' },
];

export function ExtractTemplateModal({
  open,
  topics,
  prefillArticle,
  onClose,
  onTemplateCreated,
  onTemplateActivated,
}: ExtractTemplateModalProps) {
  const [step, setStep] = useState<WizardStep>(1);

  // Step 1 state
  const [category, setCategory] = useState<TemplateCategory>('deep_dive');
  const [samples, setSamples] = useState<string[]>(['', '']);
  const [highlightNote, setHighlightNote] = useState('');

  // Step 2 state
  const [extracting, setExtracting] = useState(false);
  const [extractResult, setExtractResult] = useState<TemplateExtractResult | null>(null);

  // Step 3 state
  const [calibratedForm, setCalibratedForm] = useState<TemplatePayload>(() =>
    createEmptyTemplatePayload('deep_dive'),
  );
  const [savingDraft, setSavingDraft] = useState(false);

  // Step 4 state
  const [savedTemplate, setSavedTemplate] = useState<Template | null>(null);
  const [trialTopicId, setTrialTopicId] = useState<string>('');
  const [runningTrial, setRunningTrial] = useState(false);
  const [trialPreview, setTrialPreview] = useState<TrialPreviewResult | null>(null);
  const [activating, setActivating] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setErrorMsg(null);
    setExtractResult(null);
    setSavedTemplate(null);
    setTrialPreview(null);
    setTrialTopicId('');

    if (prefillArticle) {
      const preCategory: TemplateCategory = prefillArticle.template_category ?? 'deep_dive';
      setCategory(preCategory);
      const articleFullText = [
        prefillArticle.title ? `# ${prefillArticle.title}` : '',
        prefillArticle.content_markdown,
      ]
        .filter(Boolean)
        .join('\n\n');
      setSamples([articleFullText]);
      setHighlightNote(
        (prefillArticle.review_note
          ? `来自已发高赞稿件复盘：${prefillArticle.review_note}`
          : '自身已发高赞文章回流沉淀，重点保留开头抓手与分段节奏。'
        ).slice(0, 500),
      );
      setCalibratedForm(createEmptyTemplatePayload(preCategory));
    } else {
      setCategory('deep_dive');
      setSamples(['']);
      setHighlightNote('');
      setCalibratedForm(createEmptyTemplatePayload('deep_dive'));
    }
  }, [open, prefillArticle]);

  useEffect(() => {
    if (open && !trialTopicId && topics.length > 0) {
      setTrialTopicId(String(topics[0].id));
    }
  }, [open, trialTopicId, topics]);

  const updateSample = (index: number, value: string) => {
    setSamples((prev) => prev.map((item, idx) => (idx === index ? value : item)));
  };

  const addSample = () => {
    if (samples.length >= 3) return;
    setSamples((prev) => [...prev, '']);
  };

  const removeSample = (index: number) => {
    if (samples.length <= 1) return;
    setSamples((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleRunExtract = async () => {
    setErrorMsg(null);
    const cleanedSamples = samples.map((s) => s.trim()).filter((s) => s.length > 0);
    if (cleanedSamples.length === 0) {
      setErrorMsg('请至少粘贴 1 篇同类型标杆爆文正文（推荐 2–3 篇合并投喂，求同存异）');
      return;
    }

    setExtracting(true);
    try {
      const res = await extractTemplateFromSamples({
        category,
        sample_articles: cleanedSamples,
        highlight_note: highlightNote.trim().slice(0, 500) || undefined,
        source_article_id: prefillArticle?.id ?? null,
      });
      setExtractResult(res.data);
      setCalibratedForm(extractResultToPayload(res.data, prefillArticle?.id ?? null));
      setStep(2);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI 反向拆解失败，请重试');
    } finally {
      setExtracting(false);
    }
  };

  const handleSaveAsDraft = async () => {
    setErrorMsg(null);
    const validationErr = validateTemplatePayload(calibratedForm);
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }

    setSavingDraft(true);
    try {
      const payload = sanitizeTemplatePayload({
        ...calibratedForm,
        status: 'draft_pending',
        source_article_id: prefillArticle?.id ?? calibratedForm.source_article_id,
      });
      const res = await createTemplate(payload);
      setSavedTemplate(res.data);
      onTemplateCreated(res.data);
      setStep(4);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '保存模板草稿失败，请重试');
    } finally {
      setSavingDraft(false);
    }
  };

  const handleRunStep4Trial = async () => {
    if (!savedTemplate) return;
    const topicIdNum = Number(trialTopicId);
    if (!topicIdNum || Number.isNaN(topicIdNum)) {
      setErrorMsg('请先选择 1 条历史话题进行试写验证');
      return;
    }

    setRunningTrial(true);
    setErrorMsg(null);
    try {
      const res = await runTemplateTrialPreview(savedTemplate.id, topicIdNum);
      setTrialPreview(res.data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '试写生成失败，请稍后重试');
    } finally {
      setRunningTrial(false);
    }
  };

  const handleActivateSaved = async () => {
    if (!savedTemplate) return;
    setActivating(true);
    setErrorMsg(null);
    try {
      const res = await updateTemplateStatus(savedTemplate.id, 'active');
      setSavedTemplate(res.data);
      onTemplateActivated(res.data);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '切换启用状态失败');
    } finally {
      setActivating(false);
    }
  };

  const renderFooter = () => {
    if (step === 1) {
      return (
        <>
          <Button variant="outline" onClick={onClose} disabled={extracting}>
            取消
          </Button>
          <Button
            variant="primary"
            icon={<Sparkles className="h-4 w-4" />}
            loading={extracting}
            onClick={() => void handleRunExtract()}
          >
            开始 AI 反向拆解
          </Button>
        </>
      );
    }

    if (step === 2) {
      return (
        <>
          <Button
            variant="outline"
            icon={<ArrowLeft className="h-4 w-4" />}
            onClick={() => setStep(1)}
            disabled={extracting}
          >
            返回修改样文
          </Button>
          <Button
            variant="secondary"
            icon={<RotateCcw className="h-4 w-4" />}
            loading={extracting}
            onClick={() => void handleRunExtract()}
          >
            重新拆解
          </Button>
          <Button
            variant="primary"
            icon={<ArrowRight className="h-4 w-4" />}
            disabled={extracting}
            onClick={() => setStep(3)}
          >
            进入人工校准（骨皮分离）
          </Button>
        </>
      );
    }

    if (step === 3) {
      return (
        <>
          <Button
            variant="outline"
            icon={<ArrowLeft className="h-4 w-4" />}
            onClick={() => setStep(2)}
            disabled={savingDraft}
          >
            返回查看拆解依据
          </Button>
          <Button
            variant="primary"
            icon={<Save className="h-4 w-4" />}
            loading={savingDraft}
            onClick={() => void handleSaveAsDraft()}
          >
            保存为「草稿待验证」并进入试写
          </Button>
        </>
      );
    }

    return (
      <>
        <Button variant="outline" onClick={onClose} disabled={activating}>
          暂保草稿，稍后启用
        </Button>
        <Button
          variant="success"
          icon={<CheckCircle2 className="h-4 w-4" />}
          loading={activating}
          disabled={runningTrial || !savedTemplate}
          onClick={() => void handleActivateSaved()}
        >
          确认不跑偏，切换为启用
        </Button>
      </>
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="2xl"
      title="从爆款图文提炼模板（模板提炼流）"
      description="把头部博主爆文或自身高赞好文“去内容化”抽离为可复用结构骨架，完成骨皮分离与试写验证后沉淀进模板库。"
      footer={renderFooter()}
    >
      <div className="space-y-5">
        {/* 4 步进度导航条 */}
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {STEP_LABELS.map((item) => {
            const isCurrent = step === item.step;
            const isCompleted = step > item.step;
            return (
              <li
                key={item.step}
                className={`rounded-xl border px-3 py-2.5 transition-colors ${
                  isCurrent
                    ? 'border-indigo-500 bg-indigo-50/80'
                    : isCompleted
                      ? 'border-emerald-200 bg-emerald-50/60'
                      : 'border-slate-200 bg-slate-50/60'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      isCurrent
                        ? 'bg-indigo-600 text-white'
                        : isCompleted
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {isCompleted ? '✓' : item.step}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      isCurrent
                        ? 'text-indigo-900'
                        : isCompleted
                          ? 'text-emerald-900'
                          : 'text-slate-600'
                    }`}
                  >
                    {item.title}
                  </span>
                </div>
                <p className="mt-1 pl-7 text-[11px] text-slate-500">{item.subtitle}</p>
              </li>
            );
          })}
        </ol>

        {errorMsg ? (
          <NoticeBanner variant="error" onDismiss={() => setErrorMsg(null)}>
            {errorMsg}
          </NoticeBanner>
        ) : null}

        {/* STEP 1: 输入标杆爆文 */}
        {step === 1 ? (
          <div className="space-y-5">
            {prefillArticle ? (
              <NoticeBanner variant="success" title="已承接自「稿件与复盘」的高赞爆文回流">
                已自动预填已发稿件《<strong>{prefillArticle.title}</strong>
                》作为样文 #1。你还可以补充 1–2 篇同结构高赞文合并投喂，让 AI 求同存异抽取更稳健的结构骨架。
              </NoticeBanner>
            ) : (
              <NoticeBanner variant="info" title="提炼建议：多篇求同、去内容化">
                推荐粘贴 2–3 篇同类型标杆爆文（不做自动爬公众号，手动复制粘贴最稳妥）。AI
                将自动剥离原文中的具体事件、人名与产品，只保留可复用的标题公式、开头钩子与段落推进逻辑。
              </NoticeBanner>
            )}

            {/* 选择目标分类 */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-800">
                第一步：选定目标骨架分类
              </label>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {CATEGORY_OPTIONS.map((opt) => {
                  const selected = category === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setCategory(opt.value)}
                      className={`rounded-xl border p-3 text-left transition-all ${
                        selected
                          ? 'border-indigo-500 bg-indigo-50/80 ring-2 ring-indigo-100'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="text-sm font-semibold text-slate-900">
                        {opt.numberedLabel}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">{opt.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 粘贴 1–3 篇同类型标杆爆文 */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-800">
                  第二步：粘贴 1–3 篇同类型标杆爆文正文（已添加 {samples.length} / 3 篇）
                </label>
                {samples.length < 3 ? (
                  <Button
                    size="xs"
                    variant="secondary"
                    icon={<Plus className="h-3.5 w-3.5" />}
                    onClick={addSample}
                  >
                    + 添加第 {samples.length + 1} 篇样文
                  </Button>
                ) : null}
              </div>

              <div className="space-y-3">
                {samples.map((text, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Badge variant="indigo">样文 #{idx + 1}</Badge>
                        <span className="text-xs text-slate-500">
                          {text.trim().length} 字
                        </span>
                      </div>
                      {samples.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => removeSample(idx)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          移除
                        </button>
                      ) : null}
                    </div>
                    <textarea
                      rows={idx === 0 ? 7 : 5}
                      value={text}
                      onChange={(e) => updateSample(idx, e.target.value)}
                      placeholder={`直接粘贴第 ${idx + 1} 篇标杆爆文的标题与完整正文...`}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* 可选亮点备注 */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-800">
                第三步：一句话“亮点备注”（可选）
              </label>
              <input
                type="text"
                maxLength={500}
                value={highlightNote}
                onChange={(e) => setHighlightNote(e.target.value)}
                placeholder="例如：这篇前 3 句反常识抓手特别强、中段用了“表象 vs 实质”对比清单，希望重点保留"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>
        ) : null}

        {/* STEP 2: AI 反向拆解结果展示 */}
        {step === 2 && extractResult ? (
          <div className="space-y-4">
            {/* 显眼的 AI 拆解依据卡片 */}
            <div className="rounded-xl border-2 border-indigo-300 bg-gradient-to-br from-indigo-50 via-white to-sky-50/70 p-4 shadow-sm">
              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-600" />
                <h4 className="text-sm font-semibold text-indigo-950">AI 拆解依据（便于人工核对）</h4>
                <Badge variant="indigo">{getNumberedCategoryLabel(extractResult.category)}</Badge>
              </div>
              <p className="text-sm leading-relaxed text-indigo-950/90">
                {extractResult.extraction_rationale}
              </p>
            </div>

            {/* 抽取的结构骨架总览 */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <span className="text-xs text-slate-400">建议模板名称</span>
                  <h4 className="text-base font-semibold text-slate-900">
                    {extractResult.suggested_name}
                  </h4>
                </div>
                <Badge variant="emerald">已完成去内容化抽离</Badge>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-700">
                  标题公式（{extractResult.title_formulas.length} 条）
                </p>
                <ul className="space-y-1.5 text-sm text-slate-800">
                  {extractResult.title_formulas.map((formula, idx) => (
                    <li
                      key={idx}
                      className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800"
                    >
                      {idx + 1}. {formula}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-800">开头钩子</span>
                  <Badge variant="sky">{extractResult.opening_hook.hook_type}</Badge>
                  <Badge variant="slate">
                    建议约 {extractResult.opening_hook.suggested_words} 字
                  </Badge>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  {extractResult.opening_hook.writing_instruction}
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">
                  抽离出的正文论点位（{extractResult.argument_slots.length} 段推进逻辑）
                </p>
                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {extractResult.argument_slots.map((slot, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200 bg-white p-3 space-y-1"
                    >
                      <div className="text-xs font-semibold text-indigo-700">{slot.slot_name}</div>
                      <p className="text-xs text-slate-700">
                        <strong className="font-medium text-slate-900">推进逻辑：</strong>
                        {slot.progression_logic}
                      </p>
                      <p className="text-xs text-slate-500">
                        <strong className="font-medium text-slate-700">写法指令：</strong>
                        {slot.writing_guidance}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 text-xs md:grid-cols-2">
                <div>
                  <span className="font-semibold text-slate-700">案例位 / 引用规则：</span>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    {extractResult.case_citation_rules}
                  </p>
                </div>
                <div>
                  <span className="font-semibold text-slate-700">结尾动作：</span>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    {extractResult.ending_action}
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {/* STEP 3: 人工校准（骨皮分离） */}
        {step === 3 ? (
          <div className="space-y-4">
            {extractResult?.extraction_rationale ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
                <span className="font-semibold text-indigo-700">AI 拆解依据参考：</span>
                {extractResult.extraction_rationale}
              </div>
            ) : null}

            <TemplateFormFields
              value={calibratedForm}
              onChange={setCalibratedForm}
              showStatusField={false}
              showCalibrationHint
            />
          </div>
        ) : null}

        {/* STEP 4: 试写验证与上线 */}
        {step === 4 && savedTemplate ? (
          <div className="space-y-4">
            <NoticeBanner variant="success" title="模板已保存为「草稿待验证」">
              模板「<strong>{savedTemplate.name}</strong>
              」已入库，目前处于草稿态（暂不会出现在成稿工作台下拉列表中）。请选 1
              条历史话题试写预览，确认不跑偏后再一键「切换为启用」。
            </NoticeBanner>

            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  选择 1 条历史 / 今日话题试生成预览
                </label>
                <select
                  value={trialTopicId}
                  onChange={(e) => setTrialTopicId(e.target.value)}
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
                loading={runningTrial}
                disabled={topics.length === 0}
                onClick={() => void handleRunStep4Trial()}
              >
                开始试写预览
              </Button>
            </div>

            {trialPreview ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs leading-relaxed text-emerald-900">
                  <strong className="font-semibold">对齐检查结论：</strong>
                  {trialPreview.alignment_note}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                  <div>
                    <span className="text-xs text-slate-400">试写标题</span>
                    <h4 className="mt-1 text-base font-semibold text-slate-900">
                      {trialPreview.preview_title}
                    </h4>
                  </div>

                  <div className="border-t border-slate-100 pt-3">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <ListChecks className="h-4 w-4 text-indigo-600" />
                      试写结构大纲
                    </div>
                    <ol className="space-y-1.5 text-sm text-slate-700">
                      {trialPreview.preview_outline.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700">
                            {idx + 1}
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="border-t border-slate-100 pt-3">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <FileText className="h-4 w-4 text-indigo-600" />
                      试写开头预览
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">
                      {trialPreview.preview_opening}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-9 text-center">
                <FlaskConical className="mb-2 h-7 w-7 text-slate-400" />
                <p className="text-sm font-medium text-slate-700">
                  点击上方「开始试写预览」验证模板效果
                </p>
                <p className="mt-1 max-w-md text-xs text-slate-500">
                  验证生成的标题公式、段落大纲与开头钩子是否贴合本 IP
                  风格，确认无误后点击右下角「切换为启用」立即上线。
                </p>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
