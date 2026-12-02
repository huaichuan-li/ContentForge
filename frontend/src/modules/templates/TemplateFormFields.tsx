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
    <div className="space-y-6">
      {showCalibrationHint && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
            <div className="space-y-1 text-sm text-indigo-950">
              <p className="font-semibold">人工校准（骨皮分离）检查清单</p>
              <p className="leading-relaxed text-indigo-800">
                保留从标杆爆文抽离出的<strong>公共结构骨架（骨）</strong>，删掉原博主的口癖与具体案例痕迹，换上本
                IP 的<strong>语气风格、禁用词与案例偏好（皮）</strong>。保存后默认进入
                「草稿待验证」，完成试写预览后再切换启用。
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 基础信息 */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-indigo-600" />
          <h4 className="text-sm font-semibold text-slate-900">1. 基础定位信息</h4>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              模板名称 <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={value.name}
              onChange={(e) => updateField('name', e.target.value)}
              placeholder="例如：快讯速评 · 三段式反转结构"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              所属核心骨架分类 <span className="text-rose-500">*</span>
            </label>
            <select
              value={value.category}
              onChange={(e) => updateField('category', e.target.value as TemplateCategory)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.numberedLabel}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              适用 IP（MVP 先填 1 个） <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={value.target_ip}
              onChange={(e) => updateField('target_ip', e.target.value)}
              placeholder="例如：AI 实战生产力观察"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {showStatusField ? (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">当前状态</label>
              <select
                value={value.status}
                onChange={(e) => updateField('status', e.target.value as TemplateStatus)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="draft_pending">草稿待验证（推荐新建先试写）</option>
                <option value="active">启用（将在成稿工作台可选）</option>
                <option value="disabled">停用（不在工作台展示）</option>
              </select>
            </div>
          ) : (
            <div className="flex flex-col justify-end">
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                保存后状态自动设为 <strong>草稿待验证</strong>，下一步即可选历史话题试写验证。
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 结构骨架（抽自标杆） */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-indigo-600" />
            <h4 className="text-sm font-semibold text-slate-900">2. 结构骨架（骨 · 抽自标杆）</h4>
          </div>
          <span className="text-xs text-slate-500">模板负责结构，素材负责事实</span>
        </div>

        {/* 标题公式 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-slate-700">
              标题公式（建议 2–3 条，用 {'{变量}'} 标记可替换槽位）
            </label>
            <button
              type="button"
              onClick={addTitleFormula}
              disabled={value.title_formulas.length >= 4}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              添加公式
            </button>
          </div>
          <div className="space-y-2">
            {value.title_formulas.map((formula, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                  {idx + 1}
                </span>
                <input
                  type="text"
                  value={formula}
                  onChange={(e) => updateTitleFormula(idx, e.target.value)}
                  placeholder="例如：别再只看{表层热词}，{事件}真正改变的是这 3 件事"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                {value.title_formulas.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeTitleFormula(idx)}
                    aria-label="删除标题公式"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* 开头钩子 */}
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
          <div className="text-xs font-semibold text-slate-800">
            开头钩子（类型 + 写法指令 + 字数建议）
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs text-slate-600">钩子类型</label>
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
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-600">字数建议（字）</label>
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
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-600">写法指令</label>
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
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {/* 论点位（2–4 个） */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-slate-700">
              正文论点位（2–4 个，定义各段推进逻辑与写法指令）
            </label>
            <button
              type="button"
              onClick={addArgumentSlot}
              disabled={value.argument_slots.length >= 4}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              添加论点位（{value.argument_slots.length}/4）
            </button>
          </div>

          <div className="space-y-3">
            {value.argument_slots.map((slot, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-1 items-center gap-2">
                    <span className="inline-flex h-6 items-center rounded-md bg-indigo-100 px-2 text-xs font-semibold text-indigo-700">
                      段落 {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={slot.slot_name}
                      onChange={(e) => updateArgumentSlot(idx, { slot_name: e.target.value })}
                      placeholder="论点位标题，如：还原关键事实（去噪）"
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                  {value.argument_slots.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removeArgumentSlot(idx)}
                      aria-label="删除论点位"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">推进逻辑</label>
                    <input
                      type="text"
                      value={slot.progression_logic}
                      onChange={(e) =>
                        updateArgumentSlot(idx, { progression_logic: e.target.value })
                      }
                      placeholder="本段承上启下的逻辑目的"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-600">写法指令</label>
                    <input
                      type="text"
                      value={slot.writing_guidance}
                      onChange={(e) =>
                        updateArgumentSlot(idx, { writing_guidance: e.target.value })
                      }
                      placeholder="具体写法要求、结构或素材引用方式"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              案例位 / 可引用素材位规则
            </label>
            <textarea
              rows={3}
              value={value.case_citation_rules}
              onChange={(e) => updateField('case_citation_rules', e.target.value)}
              placeholder="规定如何嵌入原始素材编号 [1]、何时保留留白、严禁编造规则"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">结尾动作</label>
            <textarea
              rows={3}
              value={value.ending_action}
              onChange={(e) => updateField('ending_action', e.target.value)}
              placeholder="例如：一句金句收束 + 给出评论区互动提问或实操自查清单"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>
      </section>

      {/* 风格约束（绑定本 IP） */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <h4 className="text-sm font-semibold text-slate-900">
              3. 风格约束（皮 · 绑定本 IP）
            </h4>
          </div>
          <span className="text-xs text-slate-500">剥离原博主口癖，确保像“我们自己写的”</span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              语气风格 <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={2}
              value={value.tone_style}
              onChange={(e) => updateField('tone_style', e.target.value)}
              placeholder="例如：克制、清晰、一线实操复盘口吻；多短句与小标题，不贩卖焦虑"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">案例偏好</label>
            <textarea
              rows={2}
              value={value.case_preferences}
              onChange={(e) => updateField('case_preferences', e.target.value)}
              placeholder="例如：优先官方发布数据、真实工作流耗时对比、带边界条件的团队落地案例"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {/* 禁用词标签 */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-700">
            禁用词列表（成稿与试写时严格规避的营销词/原博主口癖）
          </label>
          <div className="flex flex-wrap gap-1.5">
            {value.forbidden_words.map((word) => (
              <span
                key={word}
                className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700"
              >
                {word}
                <button
                  type="button"
                  onClick={() => removeForbiddenWord(word)}
                  aria-label={`移除禁用词 ${word}`}
                  className="rounded-full p-0.5 hover:bg-rose-200/70"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            {value.forbidden_words.length === 0 && (
              <span className="text-xs text-slate-400">暂无禁用词，建议添加常见夸张词汇</span>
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
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <button
              type="button"
              onClick={handleAddForbiddenWord}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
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
