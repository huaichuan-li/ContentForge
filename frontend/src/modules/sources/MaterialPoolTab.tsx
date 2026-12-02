import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Database,
  ExternalLink,
  FilePlus2,
  Filter,
  RotateCcw,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
} from '@/shared/components/ui';
import type { Material } from '@/shared/types';
import type { EnrichedSource } from './types';
import {
  extractDomain,
  formatDateTime,
  TIME_WINDOW_OPTIONS,
} from './utils';

interface MaterialPoolTabProps {
  materials: Material[];
  allSources: EnrichedSource[];
  availableTags: string[];
  loading: boolean;
  searchQuery: string;
  sourceFilterId: string;
  selectedTag: string;
  selectedHours: number | null;
  deletingMaterialId: number | null;
  convertingMaterialId: number | null;
  onSearchQueryChange: (q: string) => void;
  onSourceFilterChange: (sourceId: string) => void;
  onTagChange: (tag: string) => void;
  onHoursChange: (hours: number | null) => void;
  onResetFilters: () => void;
  onOpenManualModal: () => void;
  onDeleteMaterial: (material: Material) => void;
  onConvertToTopic: (material: Material) => void;
}

export function MaterialPoolTab({
  materials,
  allSources,
  availableTags,
  loading,
  searchQuery,
  sourceFilterId,
  selectedTag,
  selectedHours,
  deletingMaterialId,
  convertingMaterialId,
  onSearchQueryChange,
  onSourceFilterChange,
  onTagChange,
  onHoursChange,
  onResetFilters,
  onOpenManualModal,
  onDeleteMaterial,
  onConvertToTopic,
}: MaterialPoolTabProps) {
  const [expandedMaterialId, setExpandedMaterialId] = useState<number | null>(null);

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      sourceFilterId !== 'all' ||
      selectedTag.trim() ||
      selectedHours !== null,
  );

  const displayTags = useMemo(() => {
    const merged = new Set<string>(availableTags);
    if (selectedTag.trim()) {
      merged.add(selectedTag.trim());
    }
    return Array.from(merged).slice(0, 14);
  }, [availableTags, selectedTag]);

  return (
    <div className="space-y-4">
      <Card padding="sm">
        <div className="space-y-3">
          {/* 第一行：搜索框 + 来源筛选 + 重置 */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="搜索素材标题、摘要、正文关键词或标签..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Filter className="h-4 w-4 shrink-0 text-slate-400" />
              <select
                aria-label="按来源筛选素材"
                value={sourceFilterId}
                onChange={(e) => onSourceFilterChange(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="all">全部来源</option>
                <option value="manual">仅看手动录入</option>
                {allSources.map((src) => (
                  <option key={src.id} value={String(src.id)}>
                    {src.name}
                    {typeof src.material_count === 'number' ? ` (${src.material_count})` : ''}
                  </option>
                ))}
              </select>

              {hasActiveFilters ? (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<RotateCcw className="h-3.5 w-3.5" />}
                  onClick={onResetFilters}
                >
                  清空筛选
                </Button>
              ) : null}
            </div>
          </div>

          {/* 第二行：时间窗口快速筛选 Pills */}
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              入库时间：
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {TIME_WINDOW_OPTIONS.map((opt) => {
                const active = selectedHours === opt.hours;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    title={opt.hint}
                    onClick={() => onHoursChange(opt.hours)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 第三行：可点击标签 Chips */}
          {displayTags.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                <Tag className="h-3.5 w-3.5 text-slate-400" />
                标签快筛：
              </span>
              <button
                type="button"
                onClick={() => onTagChange('')}
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${
                  selectedTag === ''
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                全部标签
              </button>
              {displayTags.map((tag) => {
                const active = selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onTagChange(active ? '' : tag)}
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-700'
                    }`}
                  >
                    #{tag}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      </Card>

      {/* 素材卡片列表 */}
      {loading ? (
        <Card padding="lg">
          <div className="py-10 text-center text-sm text-slate-500">正在加载原始素材池...</div>
        </Card>
      ) : materials.length === 0 ? (
        <EmptyState
          icon={<Database className="h-5 w-5" />}
          title="当前筛选条件下暂无原始素材"
          description="可以放宽时间窗口或标签筛选、触发 RSS 抓取，或使用「手动录入素材」直接粘贴网页链接与正文。"
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              {hasActiveFilters ? (
                <Button variant="outline" onClick={onResetFilters}>
                  重置全部筛选
                </Button>
              ) : null}
              <Button
                variant="primary"
                icon={<FilePlus2 className="h-4 w-4" />}
                onClick={onOpenManualModal}
              >
                手动录入素材
              </Button>
            </div>
          }
        />
      ) : (
        <div className="space-y-3">
          {materials.map((item) => {
            const isExpanded = expandedMaterialId === item.id;
            const isConverting = convertingMaterialId === item.id;
            const isDeleting = deletingMaterialId === item.id;

            return (
              <Card key={item.id} padding="md">
                <div className="space-y-2.5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={item.is_manual ? 'amber' : 'indigo'}>
                          {item.source_name || (item.is_manual ? '手动录入' : 'RSS 订阅')}
                        </Badge>
                        <Badge variant="emerald" dot>
                          已去重入库
                        </Badge>
                        {item.url ? (
                          <span className="text-xs text-slate-400">
                            {extractDomain(item.url)}
                          </span>
                        ) : null}
                      </div>
                      <h3 className="text-base font-semibold leading-snug text-slate-900">
                        {item.title}
                      </h3>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {item.url ? (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                        >
                          原文链接
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : null}

                      <Button
                        size="sm"
                        variant="primary"
                        icon={<ArrowRight className="h-3.5 w-3.5" />}
                        loading={isConverting}
                        disabled={isDeleting}
                        onClick={() => onConvertToTopic(item)}
                      >
                        直接去写稿
                      </Button>

                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Trash2 className="h-3.5 w-3.5 text-rose-500" />}
                        loading={isDeleting}
                        disabled={isConverting}
                        onClick={() => onDeleteMaterial(item)}
                        aria-label={`删除素材 ${item.title}`}
                      >
                        删除
                      </Button>
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed text-slate-600">
                    {item.summary || item.content.slice(0, 160)}
                  </p>

                  {isExpanded ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3.5 text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
                      {item.content}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                      <span>发布时间：{formatDateTime(item.published_at, '时间未知')}</span>
                      <span>入库时间：{formatDateTime(item.fetched_at, '时间未知')}</span>
                      <div className="flex flex-wrap items-center gap-1">
                        {item.tags.map((tag) => {
                          const active = selectedTag === tag;
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => onTagChange(active ? '' : tag)}
                              className={`rounded px-1.5 py-0.5 text-[11px] transition-colors ${
                                active
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-slate-100 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700'
                              }`}
                            >
                              #{tag}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {item.content && item.content.length > (item.summary?.length ?? 0) ? (
                      <button
                        type="button"
                        onClick={() => setExpandedMaterialId(isExpanded ? null : item.id)}
                        className="font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        {isExpanded ? '收起正文摘录' : '展开原文摘录'}
                      </button>
                    ) : null}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
