import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ArgumentSlot,
  TemplateCategory,
  TemplatePayload,
  TemplateStatus,
} from '@/shared/types';
import { CATEGORY_OPTIONS, createEmptyArgumentSlot } from './utils';

interface TemplateFormFieldsProps {
  value: TemplatePayload;
  onChange: (next: TemplatePayload) => void;
  showStatusField?: boolean;
  showCalibrationHint?: boolean;
}

const INPUT_CLASS =
  'w-full rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3 py-2 text-[14px] text-[#27251e] placeholder:text-[#92918b] focus:border-[#016a71] focus:outline-none';

const COMPACT_INPUT_CLASS =
  'w-full rounded-[12px] border border-[#d1d1cd] bg-[#fdfbfa] px-3 py-1.5 text-[14px] text-[#27251e] placeholder:text-[#92918b] focus:border-[#016a71] focus:outline-none';

export function TemplateFormFields({
  value,
  onChange,
  showStatusField = true,
  showCalibrationHint = false,
}: TemplateFormFieldsProps) {
  const [newForbiddenWord, setNewForbiddenWord] = useState('');

  const updateField = <K extends keyof TemplatePayload>(key: K, nextVal: TemplatePayload[K]) => {
    onChange({ ...value, [key]: nextVal });
  };

  const updateTitleFormula = (index: number, nextText: string) => {
    const next = [...value.title_formulas];
    next[index] = nextText;
    updateField('title_formulas', next);
  };

  const addTitleFormula = () => {
    if (value.title_formulas.length >= 4) return;
    updateField('title_formulas', [...value.title_formulas, '']);
  };

  const removeTitleFormula = (index: number) => {
    if (value.title_formulas.length <= 1) return;
    updateField(
      'title_formulas',
      value.title_formulas.filter((_, idx) => idx !== index),
    );
  };

  const updateArgumentSlot = (index: number, patch: Partial<ArgumentSlot>) => {
    const next = value.argument_slots.map((slot, idx) =>
      idx === index ? { ...slot, ...patch } : slot,
    );
    updateField('argument_slots', next);
  };

  const addArgumentSlot = () => {
    if (value.argument_slots.length >= 4) return;
    updateField('argument_slots', [
      ...value.argument_slots,
      createEmptyArgumentSlot(value.argument_slots.length),
    ]);
  };

  const removeArgumentSlot = (index: number) => {
    if (value.argument_slots.length <= 2) return;
    updateField(
      'argument_slots',
      value.argument_slots.filter((_, idx) => idx !== index),
    );
  };

  const handleAddForbiddenWord = () => {
    const tokens = newForbiddenWord
      .split(/[,，、\s]+/)
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    if (tokens.length === 0) return;
    const merged = Array.from(new Set([...value.forbidden_words, ...tokens]));
    updateField('forbidden_words', merged);
    setNewForbiddenWord('');
  };

  const removeForbiddenWord = (word: string) => {
    updateField(
      'forbidden_words',
      value.forbidden_words.filter((item) => item !== word),
    );
  };

  return (
    <div className="space-y-5">
      {showCalibrationHint && (
        <div className="rounded-[16px] border border-[#d1d1cd] bg-[#f4f1ea] p-4">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#72706b]" />
            <div className="space-y-1 text-[13px] leading-[1.5] text-[#27251e]">
              <p className="font-medium">人工校准（骨皮分离）检查清单</p>
              <p className="text-[#72706b]">
                保留从标杆爆文抽离出的
                <span className="font-medium text-[#27251e]">公共结构骨架（骨）</span>
                ，删掉原博主的口癖与具体案例痕迹，换上本 IP 的
                <span className="font-medium text-[#27251e]">语气风格、禁用词与案例偏好（皮）</span>
                。保存后默认进入「草稿待验证」，完成试写预览后再切换启用。
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 1. 基础信息 */}
      <section className="rounded-[16px] border border-[#e5e3de] bg-[#fdfbfa] p-4 shadow-subtle">
        <div className="mb-3 flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-[#72706b]" />
          <h4 className="text-[14px] font-medium text-[#27251e]">1. 基础定位信息</h4>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#27251e]">
              模板名称 <span className="text-[#9a3412]">*</span>
            </label>
            <input
              type="text"
              value={value.name}
              onChange={(e) => updateField('name', e.target.value)}
              placeholder="例如：快讯速评 · 三段式反转结构"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#27251e]">
              所属核心骨架分类 <span className="text-[#9a3412]">*</span>
            </label>
            <select
              value={value.category}
              onChange={(e) => updateField('category', e.target.value as TemplateCategory)}
              className={INPUT_CLASS}
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.numberedLabel}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#27251e]">
              适用 IP <span className="text-[#9a3412]">*</span>
            </label>
            <input
              type="text"
              value={value.target_ip}
              onChange={(e) => updateField('target_ip', e.target.value)}
              placeholder="例如：AI 提效实战派"
              className={INPUT_CLASS}
            />
          </div>

          {showStatusField ? (
            <div>
              <label className="mb-1.5 block text-[12px] font-medium text-[#27251e]">
                当前状态
              </label>
              <select
                value={value.status}
                onChange={(e) => updateField('status', e.target.value as TemplateStatus)}
                className={INPUT_CLASS}
              >
                <option value="draft_pending">草稿待验证（推荐新建先试写）</option>
                <option value="active">启用（将在写作工作台可选）</option>
                <option value="disabled">停用（不在工作台展示）</option>
              </select>
            </div>
          ) : (
            <div className="flex flex-col justify-end">
              <div className="rounded-[12px] border border-[#e5e3de] bg-[#f4f1ea] px-3 py-2 text-[12px] text-[#72706b]">
                保存后状态自动设为{' '}
                <span className="font-medium text-[#27251e]">草稿待验证</span>
                ，下一步即可选历史话题试写验证。
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. 结构骨架 */}
      <section className="space-y-5 rounded-[16px] border border-[#e5e3de] bg-[#fdfbfa] p-4 shadow-subtle">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#72706b]" />
            <h4 className="text-[14px] font-medium text-[#27251e]">2. 结构骨架（骨 · 抽自标杆）</h4>
          </div>
          <span className="text-[12px] text-[#92918b]">模板负责结构 · 素材负责事实</span>
        </div>

        {/* 标题公式 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-[12px] font-medium text-[#27251e]">
              标题公式（建议 2–3 条，用 {'{变量}'} 标记可替换槽位）
            </label>
            <button
              type="button"
              onClick={addTitleFormula}
              disabled={value.title_formulas.length >= 4}
              className="inline-flex items-center gap-1 rounded-[6px] border border-[#d1d1cd] px-2 py-1 text-[12px] text-[#72706b] transition-colors hover:bg-[#f2efe9] hover:text-[#27251e] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              添加公式
            </button>
          </div>
          <div className="space-y-2">
            {value.title_formulas.map((formula, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f2efe9] text-[12px] font-medium text-[#72706b]">
                  {idx + 1}
                </span>
                <input
                  type="text"
                  value={formula}
                  onChange={(e) => updateTitleFormula(idx, e.target.value)}
                  placeholder="例如：别再只看{表层热词}，{事件}真正改变的是这 3 件事"
                  className={`flex-1 ${COMPACT_INPUT_CLASS}`}
                />
                {value.title_formulas.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeTitleFormula(idx)}
                    aria-label="删除标题公式"
                    className="rounded-[6px] p-1.5 text-[#92918b] hover:bg-[#f7f0eb] hover:text-[#9a3412]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* 开头钩子 */}
        <div className="space-y-3 rounded-[12px] border border-[#e5e3de] bg-[#faf8f5] p-3.5">
          <div className="text-[12px] font-medium text-[#27251e]">
            开头钩子（类型 + 写法指令 + 字数建议）
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-1 block text-[12px] text-[#72706b]">钩子类型</label>
              <input
                type="text"
                value={value.opening_hook.hook_type}
                onChange={(e) =>
                  updateField('opening_hook', {
                    ...value.opening_hook,
                    hook_type: e.target.value,
                  })
                }
                placeholder="例如：反常识结论先行 / 真实痛点提问 / 场景反差切入"
                className={COMPACT_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] text-[#72706b]">字数建议（字）</label>
              <input
                type="number"
                min={20}
                max={800}
                step={10}
                value={value.opening_hook.suggested_words}
                onChange={(e) =>
                  updateField('opening_hook', {
                    ...value.opening_hook,
                    suggested_words: Number(e.target.value) || 0,
                  })
                }
                className={COMPACT_INPUT_CLASS}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[12px] text-[#72706b]">写法指令</label>
            <textarea
              rows={2}
              value={value.opening_hook.writing_instruction}
              onChange={(e) =>
                updateField('opening_hook', {
                  ...value.opening_hook,
                  writing_instruction: e.target.value,
                })
              }
              placeholder="明确说明前 3 句怎么破题、先给事实还是先给结论、避免哪些套话"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        {/* 论点位 */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-[12px] font-medium text-[#27251e]">
              正文论点位（2–4 个，定义各段推进逻辑与写法指令）
            </label>
            <button
              type="button"
              onClick={addArgumentSlot}
              disabled={value.argument_slots.length >= 4}
              className="inline-flex items-center gap-1 rounded-[6px] border border-[#d1d1cd] px-2 py-1 text-[12px] text-[#72706b] transition-colors hover:bg-[#f2efe9] hover:text-[#27251e] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              添加论点位（{value.argument_slots.length}/4）
            </button>
          </div>

          <div className="space-y-3">
            {value.argument_slots.map((slot, idx) => (
              <div
                key={idx}
                className="space-y-2.5 rounded-[12px] border border-[#e5e3de] bg-[#faf8f5] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-1 items-center gap-2">
                    <span className="inline-flex h-6 shrink-0 items-center rounded-full border border-[#d1d1cd] bg-[#f2efe9] px-2.5 text-[11px] font-medium text-[#27251e]">
                      段落 {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={slot.slot_name}
                      onChange={(e) => updateArgumentSlot(idx, { slot_name: e.target.value })}
                      placeholder="论点位标题，如：还原关键事实（去噪）"
                      className={`flex-1 font-medium ${COMPACT_INPUT_CLASS}`}
                    />
                  </div>
                  {value.argument_slots.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removeArgumentSlot(idx)}
                      aria-label="删除论点位"
                      className="rounded-[6px] p-1.5 text-[#92918b] hover:bg-[#f7f0eb] hover:text-[#9a3412]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[12px] text-[#72706b]">推进逻辑</label>
                    <input
                      type="text"
                      value={slot.progression_logic}
                      onChange={(e) =>
                        updateArgumentSlot(idx, { progression_logic: e.target.value })
                      }
                      placeholder="本段承上启下的逻辑目的"
                      className={COMPACT_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] text-[#72706b]">写法指令</label>
                    <input
                      type="text"
                      value={slot.writing_guidance}
                      onChange={(e) =>
                        updateArgumentSlot(idx, { writing_guidance: e.target.value })
                      }
                      placeholder="具体写法要求、结构或素材引用方式"
                      className={COMPACT_INPUT_CLASS}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 案例位与结尾动作 */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#27251e]">
              案例位 / 可引用素材位规则
            </label>
            <textarea
              rows={3}
              value={value.case_citation_rules}
              onChange={(e) => updateField('case_citation_rules', e.target.value)}
              placeholder="规定如何嵌入原始素材编号 [1]、何时保留留白、严禁编造规则"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#27251e]">结尾动作</label>
            <textarea
              rows={3}
              value={value.ending_action}
              onChange={(e) => updateField('ending_action', e.target.value)}
              placeholder="例如：一句金句收束 + 给出评论区互动提问或实操自查清单"
              className={INPUT_CLASS}
            />
          </div>
        </div>
      </section>

      {/* 3. 风格约束 */}
      <section className="space-y-4 rounded-[16px] border border-[#e5e3de] bg-[#fdfbfa] p-4 shadow-subtle">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#72706b]" />
            <h4 className="text-[14px] font-medium text-[#27251e]">
              3. 风格约束（皮 · 绑定本 IP）
            </h4>
          </div>
          <span className="text-[12px] text-[#92918b]">剥离原博主口癖，保持一致的个人表达</span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#27251e]">
              语气风格 <span className="text-[#9a3412]">*</span>
            </label>
            <textarea
              rows={2}
              value={value.tone_style}
              onChange={(e) => updateField('tone_style', e.target.value)}
              placeholder="例如：克制、清晰、一线实操复盘口吻；多短句与小标题，不贩卖焦虑"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[12px] font-medium text-[#27251e]">案例偏好</label>
            <textarea
              rows={2}
              value={value.case_preferences}
              onChange={(e) => updateField('case_preferences', e.target.value)}
              placeholder="例如：优先官方发布数据、真实工作流耗时对比、带边界条件的团队落地案例"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        {/* 禁用词标签 */}
        <div className="space-y-2">
          <label className="block text-[12px] font-medium text-[#27251e]">
            禁用词列表（成稿与试写时严格规避的夸张词 / 原博主口癖）
          </label>
          <div className="flex flex-wrap gap-1.5">
            {value.forbidden_words.map((word) => (
              <span
                key={word}
                className="inline-flex items-center gap-1 rounded-full border border-[#dec7ba] bg-[#f7f0eb] px-2.5 py-0.5 text-[12px] text-[#9a3412]"
              >
                {word}
                <button
                  type="button"
                  onClick={() => removeForbiddenWord(word)}
                  aria-label={`移除禁用词 ${word}`}
                  className="rounded-full p-0.5 hover:bg-[#dec7ba]/40"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            {value.forbidden_words.length === 0 && (
              <span className="text-[12px] text-[#92918b]">暂无禁用词，建议添加常见夸张词汇</span>
            )}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newForbiddenWord}
              onChange={(e) => setNewForbiddenWord(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddForbiddenWord();
                }
              }}
              placeholder="输入禁用词后按回车或点击添加（支持逗号分隔批量添加）"
              className={`flex-1 ${COMPACT_INPUT_CLASS}`}
            />
            <button
              type="button"
              onClick={handleAddForbiddenWord}
              className="inline-flex items-center gap-1 rounded-[6px] border border-[#d1d1cd] bg-transparent px-3 py-1.5 text-[12px] text-[#72706b] transition-colors hover:bg-[#f2efe9] hover:text-[#27251e]"
            >
              <Plus className="h-3.5 w-3.5" />
              添加
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
