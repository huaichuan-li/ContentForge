import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileSearch,
  Link2,
} from 'lucide-react';
import type { CitationItem, Material } from '@/shared/types';

interface SourceTracePaneProps {
  availableMaterials: Material[];
  linkedMaterialIds: number[];
  selectedMaterialIds: number[];
  citations: CitationItem[];
  activeRefIndex: number | null;
  highlightToken: number;
  onToggleMaterial: (materialId: number) => void;
  onSelectLinkedOnly: () => void;
  onClearActiveRef: () => void;
}

function formatShortTime(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hour = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${month}-${day} ${hour}:${min}`;
}

export function SourceTracePane({
  availableMaterials,
  linkedMaterialIds,
  selectedMaterialIds,
  citations,
  activeRefIndex,
  highlightToken,
  onToggleMaterial,
  onSelectLinkedOnly,
  onClearActiveRef,
}: SourceTracePaneProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'cited'>('all');
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Build lookup: materialId -> citation items referencing it
  const citationByMaterialId = new Map<number, CitationItem[]>();
  const orphanCitations: CitationItem[] = [];
  const availableIdSet = new Set(availableMaterials.map((m) => m.id));

  for (const citation of citations) {
    if (citation.material_id != null && availableIdSet.has(citation.material_id)) {
      const existing = citationByMaterialId.get(citation.material_id) ?? [];
      existing.push(citation);
      citationByMaterialId.set(citation.material_id, existing);
    } else {
      orphanCitations.push(citation);
    }
  }

  // Find which material matches the currently clicked citation [n]
  const activeCitation =
    activeRefIndex != null
      ? citations.find((c) => c.ref_index === activeRefIndex) ?? null
      : null;

  useEffect(() => {
    if (activeRefIndex == null || !activeCitation) return;

    const targetId = activeCitation.material_id;
    if (targetId != null && availableMaterials.some((m) => m.id === targetId)) {
      setExpandedIds((prev) => ({ ...prev, [targetId]: true }));
      const el = cardRefs.current[`mat-${targetId}`];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    const orphanEl = cardRefs.current[`orphan-${activeCitation.ref_index}`];
    if (orphanEl) {
      orphanEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeRefIndex, highlightToken, activeCitation, availableMaterials]);

  const linkedSet = new Set(linkedMaterialIds);
  const selectedSet = new Set(selectedMaterialIds);

  const visibleMaterials =
    filterMode === 'cited'
      ? availableMaterials.filter((m) => citationByMaterialId.has(m.id))
      : availableMaterials;

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white shadow-sm">
      {/* Header */}
      <div className="border-b border-slate-200 px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <FileSearch className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                原始素材溯源面板
              </h2>
              <p className="text-xs text-slate-500">
                勾选参与生成的事实素材 · 点击右侧 [1] 编号自动定位核验
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
            已选 {selectedMaterialIds.length} / {availableMaterials.length}
          </span>
        </div>

        {/* Sub-toolbar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                filterMode === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              全部可用 ({availableMaterials.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('cited')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                filterMode === 'cited'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              正文中已引用 ({citations.length})
            </button>
          </div>

          <div className="flex items-center gap-2">
            {activeRefIndex != null && (
              <button
                type="button"
                onClick={onClearActiveRef}
                className="rounded-md bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
              >
                正在核验 [{activeRefIndex}] ×
              </button>
            )}
            {linkedMaterialIds.length > 0 && (
              <button
                type="button"
                onClick={onSelectLinkedOnly}
                className="text-xs font-medium text-slate-500 underline-offset-2 hover:text-indigo-600 hover:underline"
              >
                仅选当前话题关联素材
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Material cards list */}
      <div className="max-h-[calc(100vh-260px)] flex-1 space-y-3 overflow-y-auto p-4">
        {visibleMaterials.length === 0 && orphanCitations.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
            <p className="text-sm font-medium text-slate-600">
              {filterMode === 'cited'
                ? '当前初稿尚未标注引用素材编号'
                : '暂无可用原始素材'}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {filterMode === 'cited'
                ? '点击「一键生成初稿」后，正文中引用的素材会自动绑定 [1]、[2] 溯源编号'
                : '请先在「信息源管理」抓取或手动录入原始素材'}
            </p>
          </div>
        ) : (
          <>
            {visibleMaterials.map((material) => {
              const isSelected = selectedSet.has(material.id);
              const isLinked = linkedSet.has(material.id);
              const matCitations = citationByMaterialId.get(material.id) ?? [];
              const isHighlighted =
                activeRefIndex != null &&
                matCitations.some((c) => c.ref_index === activeRefIndex);
              const isExpanded = Boolean(expandedIds[material.id]) || isHighlighted;

              return (
                <div
                  key={material.id}
                  ref={(node) => {
                    cardRefs.current[`mat-${material.id}`] = node;
                  }}
                  className={`rounded-xl border p-3.5 transition-all duration-200 ${
                    isHighlighted
                      ? 'border-indigo-500 bg-indigo-50/70 shadow-md ring-2 ring-indigo-300'
                      : isSelected
                        ? 'border-indigo-200 bg-white hover:border-indigo-300'
                        : 'border-slate-200 bg-slate-50/60 opacity-85 hover:border-slate-300 hover:opacity-100'
                  }`}
                >
                  {/* Top row: Checkbox + Citation badges + Source badge */}
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => onToggleMaterial(material.id)}
                      aria-label={isSelected ? '取消勾选该素材' : '勾选该素材作为参考'}
                      aria-pressed={isSelected}
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-300 bg-white text-transparent hover:border-indigo-400'
                      }`}
                    >
                      <Check className="h-3 w-3 stroke-[3]" />
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {matCitations.map((c) => (
                          <span
                            key={c.ref_index}
                            className={`inline-flex items-center rounded px-1.5 py-0.5 font-mono text-[11px] font-bold ${
                              activeRefIndex === c.ref_index
                                ? 'bg-indigo-600 text-white shadow-sm'
                                : 'bg-indigo-100 text-indigo-700'
                            }`}
                          >
                            [{c.ref_index}]
                          </span>
                        ))}

                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {material.source_name || '未知来源'}
                        </span>

                        {isLinked && (
                          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            本话题关联
                          </span>
                        )}

                        {material.is_manual && (
                          <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                            手动补料
                          </span>
                        )}

                        <span className="ml-auto text-[11px] text-slate-400">
                          {formatShortTime(material.published_at || material.fetched_at)}
                        </span>
                      </div>

                      <h3 className="mt-1.5 text-sm font-semibold leading-snug text-slate-900">
                        {material.title}
                      </h3>

                      {/* Highlighted citation snippet if cited */}
                      {matCitations.length > 0 && matCitations[0].snippet && (
                        <div className="mt-2 rounded-lg border border-indigo-100 bg-indigo-50/50 px-2.5 py-1.5 text-xs leading-relaxed text-indigo-950">
                          <span className="font-semibold text-indigo-700">
                            正文引用锚点：
                          </span>
                          {matCitations[0].snippet}
                        </div>
                      )}

                      {/* Summary / Expandable full content */}
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">
                        {isExpanded
                          ? material.content || material.summary
                          : material.summary || material.content.slice(0, 130)}
                      </p>

                      {/* Footer links */}
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                        <div className="flex items-center gap-3">
                          {material.url ? (
                            <a
                              href={material.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800 hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              核验原文链接
                            </a>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                              <Link2 className="h-3.5 w-3.5" />
                              纯文本录入（无外链）
                            </span>
                          )}
                        </div>

                        {material.content && material.content.length > 100 && (
                          <button
                            type="button"
                            onClick={() => toggleExpand(material.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                          >
                            {isExpanded ? (
                              <>
                                收起原文
                                <ChevronUp className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                展开原文核对
                                <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Citations whose material_id wasn't in availableMaterials (e.g. historical article) */}
            {orphanCitations.map((citation) => {
              const isHighlighted = activeRefIndex === citation.ref_index;
              return (
                <div
                  key={`orphan-${citation.ref_index}`}
                  ref={(node) => {
                    cardRefs.current[`orphan-${citation.ref_index}`] = node;
                  }}
                  className={`rounded-xl border p-3.5 transition-all ${
                    isHighlighted
                      ? 'border-indigo-500 bg-indigo-50/70 shadow-md ring-2 ring-indigo-300'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center rounded px-1.5 py-0.5 font-mono text-[11px] font-bold ${
                        isHighlighted
                          ? 'bg-indigo-600 text-white'
                          : 'bg-indigo-100 text-indigo-700'
                      }`}
                    >
                      [{citation.ref_index}]
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {citation.source_name}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                      历史归档来源
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-semibold text-slate-900">
                    {citation.title}
                  </h3>
                  {citation.snippet && (
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {citation.snippet}
                    </p>
                  )}
                  {citation.url && (
                    <a
                      href={citation.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800 hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      核验原文链接
                    </a>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}
