import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Database,
  ExternalLink,
  FilePlus2,
  FileText,
  Filter,
  Pencil,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PillChip,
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
  loadingMaterialId?: number | null;
  searchQuery: string;
  sourceFilterId: string;
  selectedTag: string;
  selectedHours: number | null;
  deletingMaterialId: number | null;
  convertingMaterialId: number | null;
  enrichingMaterialId: number | null;
  onSearchQueryChange: (q: string) => void;
  onSourceFilterChange: (sourceId: string) => void;
  onTagChange: (tag: string) => void;
  onHoursChange: (hours: number | null) => void;
  onResetFilters: () => void;
  onOpenManualModal: () => void;
  onExpandMaterial?: (material: Material) => void;
  onEditMaterial: (material: Material) => void;
  onEnrichMaterial: (material: Material) => void;
  onDeleteMaterial: (material: Material) => void;
  onConvertToTopic: (material: Material) => void;
}

export function MaterialPoolTab({
  materials,
  allSources,
  availableTags,
  loading,
  loadingMaterialId = null,
  searchQuery,
  sourceFilterId,
  selectedTag,
  selectedHours,
  deletingMaterialId,
  convertingMaterialId,
  enrichingMaterialId,
  onSearchQueryChange,
  onSourceFilterChange,
  onTagChange,
  onHoursChange,
  onResetFilters,
  onOpenManualModal,
  onExpandMaterial,
  onEditMaterial,
  onEnrichMaterial,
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
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#92918b]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="搜索素材标题、摘要、正文关键词或标签…"
                className="w-full rounded-[12px] border border-[#d1d1cd] bg-[#faf8f5] py-2 pl-9 pr-3 text-[14px] text-[#27251e] placeholder:text-[#92918b] focus:border-[#016a71] focus:bg-[#fdfbfa] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Filter className="h-4 w-4 shrink-0 text-[#92918b]" />
              <select
                aria-label="按来源筛选素材"
                value={sourceFilterId}
                onChange={(e) => onSourceFilterChange(e.target.value)}
                className="rounded-[12px] border border-[#d1d1cd] bg-[#faf8f5] px-3 py-2 text-[13px] text-[#27251e] focus:border-[#016a71] focus:outline-none"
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

          {/* 第二行：时间窗口快速筛选 PillChip */}
          <div className="flex flex-wrap items-center gap-2 border-t border-[#e5e3de] pt-2.5">
            <span className="inline-flex items-center gap-1 text-[12px] text-[#72706b]">
              <Clock className="h-3.5 w-3.5 text-[#92918b]" />
              入库时间：
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {TIME_WINDOW_OPTIONS.map((opt) => (
                <PillChip
                  key={opt.label}
                  active={selectedHours === opt.hours}
                  onClick={() => onHoursChange(opt.hours)}
                  className="px-2.5 py-1 text-[12px]"
                >
                  {opt.label}
                </PillChip>
              ))}
            </div>
          </div>

          {/* 第三行：可点击标签 PillChip */}
          {displayTags.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-[#e5e3de] pt-2.5">
              <span className="inline-flex items-center gap-1 text-[12px] text-[#72706b]">
                <Tag className="h-3.5 w-3.5 text-[#92918b]" />
                标签快筛：
              </span>
              <PillChip
                active={selectedTag === ''}
                onClick={() => onTagChange('')}
                className="px-2.5 py-0.5 text-[12px]"
              >
                全部标签
              </PillChip>
              {displayTags.map((tag) => {
                const active = selectedTag === tag;
                return (
                  <PillChip
                    key={tag}
                    active={active}
                    onClick={() => onTagChange(active ? '' : tag)}
                    className="px-2.5 py-0.5 text-[12px]"
                  >
                    #{tag}
                  </PillChip>
                );
              })}
            </div>
          ) : null}
        </div>
      </Card>

      {/* 素材卡片列表 */}
      {loading ? (
        <Card padding="lg">
          <div className="py-10 text-center text-[14px] text-[#72706b]">正在加载原始素材池…</div>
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
            const isEnriching = enrichingMaterialId === item.id;
            const isFetchingDetail = loadingMaterialId === item.id;
            const contentChars = item.content_length ?? item.content.length;
            const rowBusy = isConverting || isDeleting || isEnriching;

            return (
              <Card key={item.id} padding="sm">
                <div className="space-y-2.5">
                  <div className="flex flex-col gap-2.5 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="slate">
                          {item.source_name || (item.is_manual ? '手动录入' : 'RSS 订阅')}
                        </Badge>
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#e5e3de] bg-[#faf8f5] px-2 py-0.5 text-[11px] tabular-nums text-[#72706b]">
                          <FileText className="h-3 w-3 text-[#92918b]" />
                          正文 {contentChars} 字
                        </span>
                        {item.url ? (
                          <span className="text-[12px] text-[#92918b]">
                            {extractDomain(item.url)}
                          </span>
                        ) : null}
                      </div>
                      <h3 className="text-[16px] font-medium leading-[1.4] text-[#27251e]">
                        {item.title}
                      </h3>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {item.url ? (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-[6px] border border-[#d1d1cd] bg-transparent px-2.5 py-1.5 text-[12px] text-[#72706b] transition-colors hover:bg-[#f2efe9] hover:text-[#27251e]"
                        >
                          原文
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : null}

                      {item.url ? (
                        <Button
                          size="sm"
                          variant="outline"
                          icon={<Sparkles className="h-3.5 w-3.5" />}
                          loading={isEnriching}
                          disabled={rowBusy && !isEnriching}
                          onClick={() => onEnrichMaterial(item)}
                        >
                          抓取原文全文
                        </Button>
                      ) : null}

                      <Button
                        size="sm"
                        variant="outline"
                        icon={<Pencil className="h-3.5 w-3.5" />}
                        disabled={rowBusy}
                        onClick={() => onEditMaterial(item)}
                      >
                        编辑补料
                      </Button>

                      <Button
                        size="sm"
                        variant="primary"
                        icon={<ArrowRight className="h-3.5 w-3.5" />}
                        loading={isConverting}
                        disabled={rowBusy && !isConverting}
                        onClick={() => onConvertToTopic(item)}
                      >
                        直接去写稿
                      </Button>

                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Trash2 className="h-3.5 w-3.5 text-[#9a3412]" />}
                        loading={isDeleting}
                        disabled={rowBusy && !isDeleting}
                        onClick={() => onDeleteMaterial(item)}
                        aria-label={`删除素材 ${item.title}`}
                      >
                        删除
                      </Button>
                    </div>
                  </div>

                  <p className="text-[14px] leading-[1.55] text-[#72706b]">
                    {item.summary || item.content.slice(0, 160)}
                  </p>

                  {isExpanded ? (
                    <div className="whitespace-pre-wrap rounded-[12px] border border-[#e5e3de] bg-[#faf8f5] p-3.5 text-[13px] leading-[1.6] text-[#27251e]">
                      {item.content || (isFetchingDetail ? '正在加载原文正文…' : item.summary)}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5e3de] pt-2.5 text-[12px] text-[#92918b]">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                      <span>发布：{formatDateTime(item.published_at, '时间未知')}</span>
                      <span>入库：{formatDateTime(item.fetched_at, '时间未知')}</span>
                      <div className="flex flex-wrap items-center gap-1">
                        {item.tags.map((tag) => {
                          const active = selectedTag === tag;
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => onTagChange(active ? '' : tag)}
                              className={`rounded-full px-2 py-0.5 text-[11px] transition-colors ${
                                active
                                  ? 'bg-[#016a71] text-[#faf8f5]'
                                  : 'border border-[#e5e3de] bg-[#faf8f5] text-[#72706b] hover:border-[#d1d1cd] hover:text-[#27251e]'
                              }`}
                            >
                              #{tag}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {contentChars > (item.summary?.length ?? 0) ? (
                      <button
                        type="button"
                        onClick={() => {
                          const nextExpanded = !isExpanded;
                          setExpandedMaterialId(nextExpanded ? item.id : null);
                          if (nextExpanded && !item.content && onExpandMaterial) {
                            onExpandMaterial(item);
                          }
                        }}
                        className="text-[12px] font-medium text-[#27251e] hover:text-[#016a71]"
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
