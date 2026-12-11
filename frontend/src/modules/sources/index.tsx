import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getCached, invalidateCache, setCached } from '@/shared/cache';
import {
  Activity,
  AlertCircle,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Clock,
  Database,
  FileCode2,
  FilePlus2,
  Filter,
  Globe,
  History,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Rss,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  NoticeBanner,
  PageHeader,
  PillChip,
} from '@/shared/components/ui';
import type {
  ManualMaterialPayload,
  Material,
  SourcePayload,
  SourceType,
} from '@/shared/types';
import {
  convertMaterialToTopic,
  createManualMaterial,
  createSource,
  deleteMaterial,
  deleteSource,
  enrichMaterialContent,
  fetchAllSources,
  fetchDueSources,
  fetchSourceNow,
  getHealthSummary,
  getMaterialDetail,
  getSchedulerStatus,
  listMaterials,
  listSources,
  toggleScheduler,
  toggleSource,
  updateMaterial,
  updateSource,
} from './api';
import { EditMaterialModal } from './EditMaterialModal';
import { FetchSummaryCard, type FetchSummaryState } from './FetchSummaryCard';
import { ManualMaterialModal } from './ManualMaterialModal';
import { MaterialPoolTab } from './MaterialPoolTab';
import { OpmlModal } from './OpmlModal';
import { SchedulerBar } from './SchedulerBar';
import { SourceFormModal } from './SourceFormModal';
import type {
  EnrichedSource,
  MaterialUpdatePayload,
  OpmlImportResult,
  SchedulerStatus,
  SourceHealthSummary,
  SourceSortBy,
} from './types';
import {
  formatDateTime,
  formatDedupReason,
  formatDurationMs,
  formatFetchModeLabel,
  formatInterval,
  formatShortDateTime,
} from './utils';

type ActiveTab = 'sources' | 'materials';

interface FeedbackState {
  variant: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  message: string;
  actionMaterial?: Material;
}

const SOURCES_BASE_CACHE_KEY = 'sources:base';
const SOURCES_MATERIALS_CACHE_KEY = 'sources:materials';

interface SourcesBaseCache {
  allSources: EnrichedSource[];
  sources: EnrichedSource[];
  schedulerStatus: SchedulerStatus | null;
  healthSummary: SourceHealthSummary | null;
  isMockMode: boolean;
}

interface SourcesMaterialsCache {
  materials: Material[];
  knownTags: string[];
  isMockMode: boolean;
}

export function SourcesPage() {
  const navigate = useNavigate();
  const cachedBase = getCached<SourcesBaseCache>(SOURCES_BASE_CACHE_KEY);
  const cachedMaterials = getCached<SourcesMaterialsCache>(SOURCES_MATERIALS_CACHE_KEY);

  const [activeTab, setActiveTab] = useState<ActiveTab>('sources');

  // Tab 1: 订阅源列表 + 筛选排序
  const [allSources, setAllSources] = useState<EnrichedSource[]>(
    () => cachedBase?.allSources ?? [],
  );
  const [sources, setSources] = useState<EnrichedSource[]>(() => cachedBase?.sources ?? []);
  const [loadingSources, setLoadingSources] = useState(() => !cachedBase);
  const [sourceSearch, setSourceSearch] = useState('');
  const [sourceTypeFilter, setSourceTypeFilter] = useState<SourceType | 'all'>('all');
  const [sourceActiveFilter, setSourceActiveFilter] = useState<'all' | 'active' | 'inactive'>(
    'all',
  );
  const [sourceSortBy, setSourceSortBy] = useState<SourceSortBy>('id');

  // 健康概览 & 最近抓取日志
  const [healthSummary, setHealthSummary] = useState<SourceHealthSummary | null>(
    () => cachedBase?.healthSummary ?? null,
  );
  const [logsExpanded, setLogsExpanded] = useState(false);

  // Tab 2: 原始素材池 + 多维筛选
  const [materials, setMaterials] = useState<Material[]>(() => cachedMaterials?.materials ?? []);
  const [knownTags, setKnownTags] = useState<string[]>(() => cachedMaterials?.knownTags ?? []);
  const [loadingMaterials, setLoadingMaterials] = useState(false);
  const [materialSearch, setMaterialSearch] = useState('');
  const [materialSourceFilterId, setMaterialSourceFilterId] = useState<string>('all');
  const [materialTagFilter, setMaterialTagFilter] = useState<string>('');
  const [materialHoursFilter, setMaterialHoursFilter] = useState<number | null>(null);

  // 调度器状态
  const [schedulerStatus, setSchedulerStatus] = useState<SchedulerStatus | null>(
    () => cachedBase?.schedulerStatus ?? null,
  );
  const [loadingScheduler, setLoadingScheduler] = useState(() => !cachedBase);
  const [togglingScheduler, setTogglingScheduler] = useState(false);

  // 动作 loading 状态
  const [isMockMode, setIsMockMode] = useState(
    () => cachedBase?.isMockMode || cachedMaterials?.isMockMode || false,
  );
  const [loadingMaterialId, setLoadingMaterialId] = useState<number | null>(null);
  const [editingMaterialLoading, setEditingMaterialLoading] = useState(false);
  const [fetchingAll, setFetchingAll] = useState(false);
  const [fetchingDue, setFetchingDue] = useState(false);
  const [fetchingSourceId, setFetchingSourceId] = useState<number | null>(null);
  const [togglingSourceId, setTogglingSourceId] = useState<number | null>(null);
  const [deletingSourceId, setDeletingSourceId] = useState<number | null>(null);
  const [deletingMaterialId, setDeletingMaterialId] = useState<number | null>(null);
  const [convertingMaterialId, setConvertingMaterialId] = useState<number | null>(null);
  const [enrichingMaterialId, setEnrichingMaterialId] = useState<number | null>(null);

  // 弹窗状态
  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [editingSource, setEditingSource] = useState<EnrichedSource | null>(null);
  const [savingSource, setSavingSource] = useState(false);

  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualSubmittingMode, setManualSubmittingMode] = useState<'pool' | 'studio' | null>(null);

  const [opmlModalOpen, setOpmlModalOpen] = useState(false);

  const [editingMaterial, setEditingMaterial] = useState<Material | null>(null);
  const [savingMaterial, setSavingMaterial] = useState(false);

  // 反馈与抓取明细汇总
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [fetchSummary, setFetchSummary] = useState<FetchSummaryState | null>(null);
  const sourceFilterKeyRef = useRef('all|all||id');
  const materialFilterKeyRef = useRef('all|||null');
  const materialsLoadedOnceRef = useRef(false);

  const loadBaseData = useCallback(async (opts?: { background?: boolean }) => {
    const hasCache = Boolean(getCached<SourcesBaseCache>(SOURCES_BASE_CACHE_KEY));
    if (!opts?.background && !hasCache) {
      setLoadingSources(true);
      setLoadingScheduler(true);
    }
    try {
      const [sourcesRes, schedRes, healthRes] = await Promise.all([
        listSources(),
        getSchedulerStatus(),
        getHealthSummary(),
      ]);
      const mockMode = sourcesRes.fromMock || schedRes.fromMock || healthRes.fromMock;
      setAllSources(sourcesRes.data);
      if (sourceFilterKeyRef.current === 'all|all||id') {
        setSources(sourcesRes.data);
      }
      setSchedulerStatus(schedRes.data);
      setHealthSummary(healthRes.data);
      if (mockMode) setIsMockMode(true);

      setCached<SourcesBaseCache>(SOURCES_BASE_CACHE_KEY, {
        allSources: sourcesRes.data,
        sources: sourcesRes.data,
        schedulerStatus: schedRes.data,
        healthSummary: healthRes.data,
        isMockMode: mockMode,
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '加载订阅源失败',
        message: err instanceof Error ? err.message : '请检查本地服务状态',
      });
    } finally {
      setLoadingSources(false);
      setLoadingScheduler(false);
    }
  }, []);

  const loadFilteredSources = useCallback(async () => {
    setLoadingSources(true);
    try {
      const isActiveParam: boolean | 'all' =
        sourceActiveFilter === 'all' ? 'all' : sourceActiveFilter === 'active';
      const res = await listSources({
        sourceType: sourceTypeFilter,
        isActive: isActiveParam,
        q: sourceSearch,
        sortBy: sourceSortBy,
      });
      setSources(res.data);
      if (res.fromMock) setIsMockMode(true);
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '加载订阅源失败',
        message: err instanceof Error ? err.message : '请检查本地服务状态',
      });
    } finally {
      setLoadingSources(false);
    }
  }, [sourceTypeFilter, sourceActiveFilter, sourceSearch, sourceSortBy]);

  const loadHealthSummary = useCallback(async () => {
    try {
      const res = await getHealthSummary();
      setHealthSummary(res.data);
      if (res.fromMock) setIsMockMode(true);
    } catch {
      // Non-blocking health telemetry.
    }
  }, []);

  const parsedMaterialSourceId = useMemo(() => {
    if (materialSourceFilterId === 'all' || materialSourceFilterId === 'manual') return null;
    const numeric = Number(materialSourceFilterId);
    return Number.isNaN(numeric) ? null : numeric;
  }, [materialSourceFilterId]);

  const loadMaterials = useCallback(
    async (opts?: { background?: boolean }) => {
      const filterKey = `${materialSourceFilterId}|${materialSearch}|${materialTagFilter}|${String(materialHoursFilter)}`;
      const isDefault = filterKey === 'all|||null';
      const hasCache = isDefault && Boolean(getCached<SourcesMaterialsCache>(SOURCES_MATERIALS_CACHE_KEY));
      if (!opts?.background && !hasCache) {
        setLoadingMaterials(true);
      }
      try {
        const res = await listMaterials({
          sourceId: parsedMaterialSourceId,
          q: materialSearch,
          tag: materialTagFilter || undefined,
          hours: materialHoursFilter,
          onlyManual: materialSourceFilterId === 'manual',
          includeContent: false,
        });
        setMaterials(res.data);
        if (res.fromMock) setIsMockMode(true);

        const nextTagsSet = new Set<string>(knownTags);
        for (const item of res.data) {
          for (const tag of item.tags) {
            if (tag.trim()) nextTagsSet.add(tag.trim());
          }
        }
        const nextTags = Array.from(nextTagsSet);
        setKnownTags(nextTags);

        if (isDefault) {
          setCached<SourcesMaterialsCache>(SOURCES_MATERIALS_CACHE_KEY, {
            materials: res.data,
            knownTags: nextTags,
            isMockMode: res.fromMock,
          });
        }
      } catch (err) {
        setFeedback({
          variant: 'error',
          title: '加载原始素材池失败',
          message: err instanceof Error ? err.message : '请检查本地服务状态',
        });
      } finally {
        setLoadingMaterials(false);
      }
    },
    [
      parsedMaterialSourceId,
      materialSearch,
      materialTagFilter,
      materialHoursFilter,
      materialSourceFilterId,
      knownTags,
    ],
  );

  useEffect(() => {
    void loadBaseData({ background: Boolean(getCached<SourcesBaseCache>(SOURCES_BASE_CACHE_KEY)) });
  }, [loadBaseData]);

  useEffect(() => {
    const nextKey = `${sourceTypeFilter}|${sourceActiveFilter}|${sourceSearch}|${sourceSortBy}`;
    if (nextKey === sourceFilterKeyRef.current) {
      return;
    }
    sourceFilterKeyRef.current = nextKey;
    const timer = window.setTimeout(() => {
      void loadFilteredSources();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [sourceTypeFilter, sourceActiveFilter, sourceSearch, sourceSortBy, loadFilteredSources]);

  useEffect(() => {
    if (activeTab !== 'materials') {
      return;
    }
    const nextKey = `${materialSourceFilterId}|${materialSearch}|${materialTagFilter}|${String(materialHoursFilter)}`;
    const isDefault = nextKey === 'all|||null';
    if (!materialsLoadedOnceRef.current && isDefault) {
      materialsLoadedOnceRef.current = true;
      materialFilterKeyRef.current = nextKey;
      void loadMaterials({
        background: Boolean(getCached<SourcesMaterialsCache>(SOURCES_MATERIALS_CACHE_KEY)),
      });
      return;
    }
    materialsLoadedOnceRef.current = true;
    materialFilterKeyRef.current = nextKey;
    const timer = window.setTimeout(() => {
      void loadMaterials();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [
    activeTab,
    materialSourceFilterId,
    materialSearch,
    materialTagFilter,
    materialHoursFilter,
    loadMaterials,
  ]);

  const refreshAllData = useCallback(async () => {
    invalidateCache('sources:');
    invalidateCache('topics:');
    invalidateCache('studio:');
    await Promise.all([
      loadBaseData({ background: true }),
      ...(sourceFilterKeyRef.current !== 'all|all||id' ? [loadFilteredSources()] : []),
      ...(activeTab === 'materials' || materialsLoadedOnceRef.current
        ? [loadMaterials({ background: true })]
        : []),
    ]);
  }, [loadBaseData, loadFilteredSources, loadMaterials, activeTab]);

  const ensureMaterialFullContent = useCallback(async (material: Material): Promise<Material> => {
    if (material.content && material.content.length > 0) {
      return material;
    }
    if ((material.content_length ?? 0) === 0) {
      return material;
    }
    setLoadingMaterialId(material.id);
    try {
      const res = await getMaterialDetail(material.id);
      if (res.fromMock) setIsMockMode(true);
      setMaterials((prev) =>
        prev.map((item) => (item.id === material.id ? res.data : item)),
      );
      return res.data;
    } finally {
      setLoadingMaterialId((prev) => (prev === material.id ? null : prev));
    }
  }, []);

  const handleOpenEditMaterial = useCallback(
    async (material: Material) => {
      setEditingMaterial(material);
      if (!material.content && (material.content_length ?? 0) > 0) {
        setEditingMaterialLoading(true);
        try {
          const full = await ensureMaterialFullContent(material);
          setEditingMaterial((curr) => (curr && curr.id === material.id ? full : curr));
        } finally {
          setEditingMaterialLoading(false);
        }
      }
    },
    [ensureMaterialFullContent],
  );

  const stats = useMemo(() => {
    const base = allSources.length > 0 ? allSources : sources;
    const activeCount = base.filter((item) => item.is_active).length;
    const rssSources = base.filter((item) => item.source_type === 'rss');

    const fallbackHealthy = rssSources.filter(
      (s) => s.health && s.health.last_status !== 'failed',
    ).length;
    const fallbackFailing = rssSources.filter(
      (s) => s.health && s.health.last_status === 'failed',
    ).length;
    const fallbackUntested = Math.max(rssSources.length - fallbackHealthy - fallbackFailing, 0);

    const totalMaterialsCount =
      materials.length > 0 && !materialSearch.trim() && materialSourceFilterId === 'all' && !materialTagFilter && materialHoursFilter === null
        ? materials.length
        : (healthSummary?.total_materials ?? materials.length);

    return {
      totalSources: base.length,
      activeCount,
      rssCount: rssSources.length,
      totalMaterials: totalMaterialsCount,
      healthyCount: healthSummary?.healthy_count ?? fallbackHealthy,
      failingCount: healthSummary?.failing_count ?? fallbackFailing,
      untestedCount: healthSummary?.untested_count ?? fallbackUntested,
    };
  }, [
    allSources,
    sources,
    materials.length,
    materialSearch,
    materialSourceFilterId,
    materialTagFilter,
    materialHoursFilter,
    healthSummary,
  ]);

  const hasSourceFilters = Boolean(
    sourceSearch.trim() ||
      sourceTypeFilter !== 'all' ||
      sourceActiveFilter !== 'all' ||
      sourceSortBy !== 'id',
  );

  const handleResetSourceFilters = () => {
    setSourceSearch('');
    setSourceTypeFilter('all');
    setSourceActiveFilter('all');
    setSourceSortBy('id');
  };

  const handleResetMaterialFilters = () => {
    setMaterialSearch('');
    setMaterialSourceFilterId('all');
    setMaterialTagFilter('');
    setMaterialHoursFilter(null);
  };

  const handleJumpToSourceMaterials = (sourceId: number) => {
    setMaterialSourceFilterId(String(sourceId));
    setMaterialSearch('');
    setMaterialTagFilter('');
    setMaterialHoursFilter(null);
    setActiveTab('materials');
  };

  const handleToggleSchedulerEnabled = async (nextEnabled: boolean) => {
    setTogglingScheduler(true);
    try {
      const res = await toggleScheduler({
        enabled: nextEnabled,
        tick_seconds: schedulerStatus?.tick_seconds ?? 300,
      });
      if (res.fromMock) setIsMockMode(true);
      setSchedulerStatus(res.data);
      setFeedback({
        variant: 'info',
        message: nextEnabled
          ? '已开启定时自动采集调度（配置持久化，重启不丢失），系统将按轮询周期自动抓取到期 RSS 源。'
          : '已暂停定时自动采集调度，你仍可随时点击「全部立即抓取」或「仅抓到期源」。',
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '切换定时采集调度失败',
        message: err instanceof Error ? err.message : '请检查本地服务状态',
      });
    } finally {
      setTogglingScheduler(false);
    }
  };

  const handleChangeSchedulerTick = async (tickSeconds: number) => {
    setTogglingScheduler(true);
    try {
      const res = await toggleScheduler({
        enabled: schedulerStatus?.enabled ?? false,
        tick_seconds: tickSeconds,
      });
      if (res.fromMock) setIsMockMode(true);
      setSchedulerStatus(res.data);
      setFeedback({
        variant: 'info',
        message: `定时调度轮询间隔已调整为每 ${Math.round(tickSeconds / 60)} 分钟检查一次到期源。`,
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '调整调度频率失败',
        message: err instanceof Error ? err.message : '请稍后重试',
      });
    } finally {
      setTogglingScheduler(false);
    }
  };

  const handleFetchDue = async () => {
    setFetchingDue(true);
    try {
      const res = await fetchDueSources();
      if (res.fromMock) setIsMockMode(true);
      setFetchSummary({
        title: '到期 RSS 订阅源抓取完成',
        result: res.data,
      });
      setFeedback(null);
      await refreshAllData();
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '到期源抓取失败',
        message: err instanceof Error ? err.message : '到期抓取过程中发生异常',
      });
    } finally {
      setFetchingDue(false);
    }
  };

  const handleOpenCreateSource = () => {
    setEditingSource(null);
    setSourceModalOpen(true);
  };

  const handleOpenEditSource = (source: EnrichedSource) => {
    setEditingSource(source);
    setSourceModalOpen(true);
  };

  const handleSaveSource = async (payload: SourcePayload) => {
    setSavingSource(true);
    try {
      if (editingSource) {
        const res = await updateSource(editingSource.id, payload);
        if (res.fromMock) setIsMockMode(true);
        setFeedback({
          variant: 'success',
          message: `已更新订阅源「${res.data.name}」`,
        });
      } else {
        const res = await createSource(payload);
        if (res.fromMock) setIsMockMode(true);
        setFeedback({
          variant: 'success',
          message: `已新增订阅源「${res.data.name}」`,
        });
      }
      setSourceModalOpen(false);
      await refreshAllData();
    } finally {
      setSavingSource(false);
    }
  };

  const handleDeleteSource = async (source: EnrichedSource) => {
    const confirmed = window.confirm(`确认删除订阅源「${source.name}」吗？已入库素材不会被删除。`);
    if (!confirmed) return;

    setDeletingSourceId(source.id);
    try {
      const res = await deleteSource(source.id);
      if (res.fromMock) setIsMockMode(true);
      setFeedback({
        variant: 'info',
        message: `已删除订阅源「${source.name}」`,
      });
      await refreshAllData();
    } catch (err) {
      setFeedback({
        variant: 'error',
        message: err instanceof Error ? err.message : '删除订阅源失败',
      });
    } finally {
      setDeletingSourceId(null);
    }
  };

  const handleToggleSource = async (source: EnrichedSource) => {
    setTogglingSourceId(source.id);
    try {
      const res = await toggleSource(source.id);
      if (res.fromMock) setIsMockMode(true);
      setFeedback({
        variant: 'info',
        message: `订阅源「${source.name}」已切换为${res.data.is_active ? '启用' : '停用'}`,
      });
      await refreshAllData();
    } catch (err) {
      setFeedback({
        variant: 'error',
        message: err instanceof Error ? err.message : '切换启停状态失败',
      });
    } finally {
      setTogglingSourceId(null);
    }
  };

  const handleFetchSingle = async (source: EnrichedSource) => {
    setFetchingSourceId(source.id);
    try {
      const res = await fetchSourceNow(source.id);
      if (res.fromMock) setIsMockMode(true);
      setFetchSummary({
        title: `「${source.name}」单源抓取结果`,
        result: res.data,
      });
      setFeedback(null);
      await refreshAllData();
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: `抓取「${source.name}」失败`,
        message: err instanceof Error ? err.message : '请检查订阅源链接或网络连通性',
      });
    } finally {
      setFetchingSourceId(null);
    }
  };

  const handleFetchAll = async () => {
    setFetchingAll(true);
    try {
      const res = await fetchAllSources();
      if (res.fromMock) setIsMockMode(true);
      setFetchSummary({
        title: '全部启用订阅源抓取完成',
        result: res.data,
      });
      setFeedback(null);
      await refreshAllData();
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '批量抓取失败',
        message: err instanceof Error ? err.message : '批量抓取过程中发生异常',
      });
    } finally {
      setFetchingAll(false);
    }
  };

  const handleOpmlImported = (result: OpmlImportResult) => {
    void refreshAllData();
    if (result.imported_count > 0) {
      setFeedback({
        variant: 'success',
        title: 'OPML 批量导入成功',
        message: `共解析 ${result.total_found} 个订阅源，成功新增 ${result.imported_count} 个，重复跳过 ${result.skipped_count} 个。`,
      });
    }
  };

  const handleManualMaterialSubmit = async (payload: ManualMaterialPayload) => {
    setManualSubmittingMode(payload.create_topic_directly ? 'studio' : 'pool');
    try {
      const res = await createManualMaterial(payload);
      if (res.fromMock) setIsMockMode(true);
      setManualModalOpen(false);
      await refreshAllData();

      if (payload.create_topic_directly && res.data.created_topic_id) {
        navigate(`/studio?topicId=${res.data.created_topic_id}`);
        return;
      }

      setActiveTab('materials');

      if (res.data.deduplicated) {
        const reasonText = formatDedupReason(res.data.dedup_reason, res.data.dedup_similarity);
        const matchedTitle = res.data.matched_title || res.data.material.title;
        setFeedback({
          variant: 'warning',
          title: '未重复入库 · 去重规则已命中既有素材',
          message: `命中原因：${reasonText}，与素材池中已有条目「${matchedTitle}」重复，系统已自动复用原记录。`,
          actionMaterial: res.data.material,
        });
      } else {
        setFeedback({
          variant: 'success',
          title: '手动素材已入库',
          message: `「${res.data.material.title}」已完成 URL 归一化与标题相似度去重检查，沉淀至原始素材池。`,
        });
      }
    } finally {
      setManualSubmittingMode(null);
    }
  };

  const handleSaveMaterialEdit = async (materialId: number, payload: MaterialUpdatePayload) => {
    setSavingMaterial(true);
    try {
      const res = await updateMaterial(materialId, payload);
      if (res.fromMock) setIsMockMode(true);
      invalidateCache('sources:');
      invalidateCache('studio:');
      invalidateCache('topics:');
      setMaterials((prev) => prev.map((item) => (item.id === materialId ? res.data : item)));
      setEditingMaterial(null);
      setFeedback({
        variant: 'success',
        title: '素材补料已保存',
        message: `已更新「${res.data.title}」的正文与元数据（正文共 ${res.data.content.length} 字）。`,
      });
      await loadMaterials({ background: true });
    } finally {
      setSavingMaterial(false);
    }
  };

  const handleEnrichMaterial = async (material: Material) => {
    setEnrichingMaterialId(material.id);
    try {
      const res = await enrichMaterialContent(material.id);
      if (res.fromMock) setIsMockMode(true);
      invalidateCache('sources:');
      invalidateCache('studio:');
      invalidateCache('topics:');
      setMaterials((prev) =>
        prev.map((item) => (item.id === material.id ? res.data.material : item)),
      );
      if (res.data.enriched) {
        setFeedback({
          variant: 'success',
          title: `原文全文已补全（+${res.data.added_chars} 字）`,
          message: `已为「${res.data.material.title}」补齐原文正文内容（当前共 ${res.data.material.content.length} 字），展开即可核验。`,
        });
      } else if (res.data.error) {
        setFeedback({
          variant: 'warning',
          title: '抓取原文全文未成功',
          message: `${res.data.error}。可点击「编辑补料」手动粘贴补充正文。`,
        });
      } else {
        setFeedback({
          variant: 'info',
          message: `「${res.data.material.title}」当前正文内容已足够完整，无需额外补全。`,
        });
      }
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '抓取原文全文失败',
        message: err instanceof Error ? err.message : '请稍后重试或点击「编辑补料」手动粘贴正文',
      });
    } finally {
      setEnrichingMaterialId(null);
    }
  };

  const handleDeleteMaterial = async (material: Material) => {
    const confirmed = window.confirm(
      `确认从原始素材池删除「${material.title}」吗？此操作不可撤销。`,
    );
    if (!confirmed) return;

    setDeletingMaterialId(material.id);
    try {
      const res = await deleteMaterial(material.id);
      if (res.fromMock) setIsMockMode(true);
      invalidateCache('sources:');
      invalidateCache('topics:');
      invalidateCache('studio:');
      setMaterials((prev) => prev.filter((item) => item.id !== material.id));
      setFeedback({
        variant: 'info',
        message: `已从原始素材池移除「${material.title}」`,
      });
      await loadBaseData({ background: true });
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '删除素材失败',
        message: err instanceof Error ? err.message : '请稍后重试',
      });
    } finally {
      setDeletingMaterialId(null);
    }
  };

  const handleConvertMaterialToTopic = async (material: Material) => {
    setConvertingMaterialId(material.id);
    try {
      const res = await convertMaterialToTopic(material.id);
      if (res.fromMock) setIsMockMode(true);
      navigate(`/studio?topicId=${res.data.topic_id}`);
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '转写稿件失败',
        message: err instanceof Error ? err.message : '无法为该素材创建选题并进入写作台',
      });
    } finally {
      setConvertingMaterialId(null);
    }
  };

  const recentRuns = healthSummary?.recent_runs ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="订阅与素材"
        description="管理常用 RSS 订阅与原始素材池，系统自动去重并保留原文溯源"
        badge={
          <Badge variant="slate">
            {stats.activeCount} / {stats.totalSources} 启用中
          </Badge>
        }
        actions={
          <>
            <Button
              variant="outline"
              icon={<FileCode2 className="h-4 w-4" />}
              onClick={() => setOpmlModalOpen(true)}
            >
              OPML 导入/导出
            </Button>
            <Button
              variant="outline"
              icon={<FilePlus2 className="h-4 w-4" />}
              onClick={() => setManualModalOpen(true)}
            >
              手动录入素材
            </Button>
            <Button
              variant="outline"
              icon={<RefreshCw className="h-4 w-4" />}
              loading={fetchingAll}
              disabled={fetchingDue}
              onClick={() => void handleFetchAll()}
            >
              全部立即抓取
            </Button>
            <Button
              variant="primary"
              icon={<Plus className="h-4 w-4" />}
              onClick={handleOpenCreateSource}
            >
              新增订阅源
            </Button>
          </>
        }
      />

      {isMockMode ? (
        <p className="text-[12px] text-[#92918b]">
          当前正在使用内置示例数据预览，连接本地服务后可实时拉取真实 RSS 与网页全文。
        </p>
      ) : null}

      {/* 定时自动采集调度控制条 */}
      <SchedulerBar
        status={schedulerStatus}
        loading={loadingScheduler}
        toggling={togglingScheduler}
        fetchingDue={fetchingDue}
        onToggleEnabled={(nextEnabled) => void handleToggleSchedulerEnabled(nextEnabled)}
        onChangeTickSeconds={(seconds) => void handleChangeSchedulerTick(seconds)}
        onFetchDue={() => void handleFetchDue()}
      />

      {/* 透明抓取与去重明细汇总卡 */}
      {fetchSummary ? (
        <FetchSummaryCard summary={fetchSummary} onDismiss={() => setFetchSummary(null)} />
      ) : null}

      {feedback ? (
        <NoticeBanner
          variant={feedback.variant}
          title={feedback.title}
          onDismiss={() => setFeedback(null)}
          action={
            feedback.actionMaterial ? (
              <Button
                size="xs"
                variant="primary"
                loading={convertingMaterialId === feedback.actionMaterial.id}
                onClick={() => {
                  if (feedback.actionMaterial) {
                    void handleConvertMaterialToTopic(feedback.actionMaterial);
                  }
                }}
              >
                用已有素材直接写稿
              </Button>
            ) : undefined
          }
        >
          {feedback.message}
        </NoticeBanner>
      ) : null}

      {/* 顶部 PillChip Tab 切换 + RSS 健康概览 + 最近抓取日志 */}
      <div className="flex flex-col gap-3 border-b border-[#e5e3de] pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <PillChip
            active={activeTab === 'sources'}
            icon={<Rss className="h-3.5 w-3.5" />}
            count={stats.totalSources}
            onClick={() => setActiveTab('sources')}
          >
            订阅源列表
          </PillChip>
          <PillChip
            active={activeTab === 'materials'}
            icon={<Database className="h-3.5 w-3.5" />}
            count={stats.totalMaterials}
            onClick={() => setActiveTab('materials')}
          >
            原始素材池（已去重）
          </PillChip>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <div
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 ${
              stats.failingCount > 0
                ? 'border-[#dec7ba] bg-[#f7f0eb] text-[#9a3412]'
                : 'border-[#d1d1cd] bg-[#fdfbfa] text-[#72706b]'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>
              RSS 健康：<span className="font-medium text-[#27251e]">健康 {stats.healthyCount}</span>
              {' / '}
              <span
                className={
                  stats.failingCount > 0
                    ? 'font-medium text-[#9a3412]'
                    : 'font-medium text-[#27251e]'
                }
              >
                异常 {stats.failingCount}
              </span>
              {' / '}
              <span>未测 {stats.untestedCount}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setLogsExpanded((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-[6px] border px-3 py-1 text-[12px] transition-colors ${
              logsExpanded
                ? 'border-[#016a71] bg-[#016a71] text-[#faf8f5]'
                : 'border-[#d1d1cd] bg-transparent text-[#72706b] hover:bg-[#f2efe9] hover:text-[#27251e]'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>最近抓取日志 ({recentRuns.length})</span>
            {logsExpanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* 可展开的「最近抓取日志」 */}
      {logsExpanded ? (
        <Card
          title="最近抓取运行日志"
          description="持久化记录最近 30 次单源 / 批量 / 定时抓取结果、耗时与异常原因。"
          padding="none"
          actions={
            <Button
              size="xs"
              variant="ghost"
              icon={<RefreshCw className="h-3 w-3" />}
              onClick={() => void loadHealthSummary()}
            >
              刷新日志
            </Button>
          }
        >
          {recentRuns.length === 0 ? (
            <div className="px-5 py-6 text-center text-[12px] text-[#92918b]">
              暂无抓取运行记录，点击「立即抓取」或「全部立即抓取」后将自动留档。
            </div>
          ) : (
            <div className="max-h-72 overflow-auto">
              <table className="min-w-full divide-y divide-[#e5e3de] text-[12px]">
                <thead className="sticky top-0 bg-[#f4f1ea] text-[#72706b]">
                  <tr>
                    <th className="px-4 py-2 text-left font-medium">时间</th>
                    <th className="px-4 py-2 text-left font-medium">对象</th>
                    <th className="px-4 py-2 text-left font-medium">抓取状态</th>
                    <th className="px-4 py-2 text-right font-medium">扫描 / 新增 / 去重</th>
                    <th className="px-4 py-2 text-right font-medium">耗时</th>
                    <th className="px-4 py-2 text-left font-medium">异常说明</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e3de]">
                  {recentRuns.map((run, idx) => {
                    const modeInfo = formatFetchModeLabel(
                      run.fetch_mode,
                      run.fetch_mode === 'failed' || Boolean(run.error_message),
                    );
                    return (
                      <tr
                        key={`${run.timestamp}-${run.source_id ?? 'batch'}-${idx}`}
                        className={run.fetch_mode === 'failed' ? 'bg-[#f7f0eb]/60' : undefined}
                      >
                        <td className="whitespace-nowrap px-4 py-2 tabular-nums text-[#92918b]">
                          {formatShortDateTime(run.timestamp)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2 font-medium text-[#27251e]">
                          {run.source_name}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2">
                          <Badge variant={modeInfo.variant}>{modeInfo.label}</Badge>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums text-[#72706b]">
                          {run.fetched_count} /{' '}
                          <span className="font-medium text-[#27251e]">{run.inserted_count}</span> /{' '}
                          {run.deduplicated_count}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums text-[#92918b]">
                          {formatDurationMs(run.duration_ms) || '--'}
                        </td>
                        <td className="px-4 py-2 text-[#72706b]">
                          {run.error_message ? (
                            <span className="text-[#9a3412]">{run.error_message}</span>
                          ) : (
                            <span className="text-[#92918b]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}

      {/* Tab 1: 订阅源列表 */}
      {activeTab === 'sources' ? (
        <div className="space-y-4">
          {/* 搜索 + 类型/状态筛选 + 排序栏 */}
          <Card padding="sm">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#92918b]" />
                <input
                  type="text"
                  value={sourceSearch}
                  onChange={(e) => setSourceSearch(e.target.value)}
                  placeholder="搜索订阅源名称、标签、所属 IP 或 URL…"
                  className="w-full rounded-[12px] border border-[#d1d1cd] bg-[#faf8f5] py-2 pl-9 pr-3 text-[14px] text-[#27251e] placeholder:text-[#92918b] focus:border-[#016a71] focus:bg-[#fdfbfa] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Filter className="h-4 w-4 shrink-0 text-[#92918b]" />

                <select
                  aria-label="按类型筛选订阅源"
                  value={sourceTypeFilter}
                  onChange={(e) => setSourceTypeFilter(e.target.value as SourceType | 'all')}
                  className="rounded-[12px] border border-[#d1d1cd] bg-[#faf8f5] px-2.5 py-2 text-[12px] text-[#27251e] focus:border-[#016a71] focus:outline-none"
                >
                  <option value="all">全部类型</option>
                  <option value="rss">RSS 优先</option>
                  <option value="manual">手动录入</option>
                </select>

                <select
                  aria-label="按启停状态筛选订阅源"
                  value={sourceActiveFilter}
                  onChange={(e) =>
                    setSourceActiveFilter(e.target.value as 'all' | 'active' | 'inactive')
                  }
                  className="rounded-[12px] border border-[#d1d1cd] bg-[#faf8f5] px-2.5 py-2 text-[12px] text-[#27251e] focus:border-[#016a71] focus:outline-none"
                >
                  <option value="all">全部状态</option>
                  <option value="active">仅看启用</option>
                  <option value="inactive">仅看停用</option>
                </select>

                <div className="inline-flex items-center gap-1.5">
                  <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-[#92918b]" />
                  <select
                    aria-label="订阅源排序方式"
                    value={sourceSortBy}
                    onChange={(e) => setSourceSortBy(e.target.value as SourceSortBy)}
                    className="rounded-[12px] border border-[#d1d1cd] bg-[#faf8f5] px-2.5 py-2 text-[12px] text-[#27251e] focus:border-[#016a71] focus:outline-none"
                  >
                    <option value="id">默认排序（最新创建）</option>
                    <option value="weight">权重从高到低</option>
                    <option value="last_fetched_at">最近抓取优先</option>
                  </select>
                </div>

                {hasSourceFilters ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<RotateCcw className="h-3.5 w-3.5" />}
                    onClick={handleResetSourceFilters}
                  >
                    重置
                  </Button>
                ) : null}
              </div>
            </div>
          </Card>

          {loadingSources ? (
            <Card padding="lg">
              <div className="py-10 text-center text-[14px] text-[#72706b]">正在加载订阅源配置…</div>
            </Card>
          ) : sources.length === 0 ? (
            <EmptyState
              icon={<Rss className="h-5 w-5" />}
              title={hasSourceFilters ? '当前筛选条件下暂无订阅源' : '还没有配置任何订阅源'}
              description={
                hasSourceFilters
                  ? '请尝试清空关键词或放宽类型与状态筛选条件。'
                  : '先添加 3–5 个高质量行业 RSS 订阅源（支持一键推荐模板或 OPML 批量导入），或通过「手动录入素材」补充一手资讯。'
              }
              action={
                hasSourceFilters ? (
                  <Button variant="outline" onClick={handleResetSourceFilters}>
                    清空筛选条件
                  </Button>
                ) : (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button icon={<Plus className="h-4 w-4" />} onClick={handleOpenCreateSource}>
                      新增首个订阅源
                    </Button>
                    <Button
                      variant="outline"
                      icon={<FileCode2 className="h-4 w-4" />}
                      onClick={() => setOpmlModalOpen(true)}
                    >
                      OPML 批量导入
                    </Button>
                  </div>
                )
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-3.5">
              {sources.map((source) => {
                const isFetching = fetchingSourceId === source.id;
                const isToggling = togglingSourceId === source.id;
                const isDeleting = deletingSourceId === source.id;
                const materialCount = source.material_count ?? 0;
                const health = source.health;
                const isHealthFailed = health?.last_status === 'failed';
                const healthDuration = formatDurationMs(health?.last_duration_ms);

                return (
                  <Card
                    key={source.id}
                    padding="sm"
                    className={
                      isHealthFailed
                        ? 'border-[#dec7ba] bg-[#fdfbfa]'
                        : !source.is_active
                          ? 'opacity-70'
                          : undefined
                    }
                  >
                    <div className="flex flex-col gap-3.5 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[16px] font-medium text-[#27251e]">{source.name}</h3>
                          <Badge variant="slate">
                            {source.source_type === 'rss' ? 'RSS 优先' : '手动录入'}
                          </Badge>
                          {!source.is_active ? <Badge variant="slate">已停用</Badge> : null}
                          {source.is_due ? <Badge variant="teal">已到期待抓</Badge> : null}

                          {/* 单源健康状态徽章 */}
                          {source.source_type === 'rss' && health ? (
                            health.last_status === 'failed' ? (
                              <Badge variant="rose">
                                最近抓取失败（连续 {Math.max(1, health.consecutive_failures)} 次）
                              </Badge>
                            ) : health.last_status === 'not_modified' ? (
                              <Badge variant="slate">
                                304 缓存健康{healthDuration ? ` · ${healthDuration}` : ''}
                              </Badge>
                            ) : health.last_status === 'fallback' ? (
                              <Badge variant="slate">Mock 演示源</Badge>
                            ) : (
                              <Badge variant="slate">
                                抓取健康{healthDuration ? ` · ${healthDuration}` : ''}
                              </Badge>
                            )
                          ) : null}

                          <span className="text-[12px] text-[#92918b]">
                            IP：{source.ip_topic} · 权重 {source.weight}/10
                          </span>

                          <button
                            type="button"
                            onClick={() => handleJumpToSourceMaterials(source.id)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#d1d1cd] bg-[#f4f1ea] px-2.5 py-0.5 text-[11px] text-[#27251e] transition-colors hover:border-[#016a71] hover:text-[#016a71]"
                            title="点击跳转到原始素材池并按该源筛选"
                          >
                            <Database className="h-3 w-3" />
                            已入库 {materialCount} 篇
                          </button>
                        </div>

                        {/* 失败原因行内直出（克制锈红） */}
                        {isHealthFailed && health?.last_error ? (
                          <div className="flex items-start gap-2 rounded-[12px] border border-[#dec7ba] bg-[#f7f0eb] px-3 py-2 text-[12px] text-[#9a3412]">
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <span className="font-medium">最近错误：</span>
                              <span>{health.last_error}</span>
                              {health.last_checked_at ? (
                                <span className="ml-2 text-[11px] opacity-80">
                                  ({formatShortDateTime(health.last_checked_at)})
                                </span>
                              ) : null}
                            </div>
                          </div>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-[#72706b]">
                          <span className="inline-flex max-w-full items-center gap-1.5">
                            <Globe className="h-3.5 w-3.5 shrink-0 text-[#92918b]" />
                            {source.url ? (
                              <a
                                href={source.url}
                                target="_blank"
                                rel="noreferrer"
                                className="truncate text-[#72706b] hover:text-[#27251e] hover:underline"
                                title={source.url}
                              >
                                {source.url}
                              </a>
                            ) : (
                              <span className="text-[#92918b]">
                                无固定 RSS 链接（手动补料通道）
                              </span>
                            )}
                          </span>

                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-[#92918b]" />
                            频率：
                            <span className="text-[#27251e]">
                              {source.source_type === 'manual'
                                ? '按需手动'
                                : formatInterval(source.fetch_interval_minutes)}
                            </span>
                          </span>

                          <span>
                            最近抓取：
                            <span className="text-[#27251e]">
                              {formatDateTime(source.last_fetched_at)}
                            </span>
                          </span>

                          {source.source_type === 'rss' && source.is_active ? (
                            <span>
                              下次定时：
                              <span
                                className={
                                  source.is_due
                                    ? 'font-medium text-[#27251e]'
                                    : 'text-[#27251e]'
                                }
                              >
                                {source.is_due
                                  ? '已到期'
                                  : formatShortDateTime(source.next_fetch_at, '按计划')}
                              </span>
                            </span>
                          ) : null}
                        </div>

                        {source.tags.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {source.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full border border-[#e5e3de] bg-[#faf8f5] px-2 py-0.5 text-[11px] text-[#72706b]"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>

                      {/* 右侧操作与启停开关 */}
                      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-[#e5e3de] pt-3 lg:border-t-0 lg:pt-0">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={source.is_active}
                          disabled={isToggling}
                          onClick={() => void handleToggleSource(source)}
                          className="inline-flex items-center gap-2 rounded-[6px] border border-[#d1d1cd] bg-transparent px-2.5 py-1.5 text-[12px] text-[#72706b] transition-colors hover:bg-[#f2efe9] hover:text-[#27251e] disabled:opacity-50"
                          title="切换启用/停用状态"
                        >
                          <span
                            className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                              source.is_active ? 'bg-[#016a71]' : 'bg-[#d1d1cd]'
                            }`}
                          >
                            <span
                              className={`inline-block h-3 w-3 transform rounded-full bg-[#faf8f5] transition-transform ${
                                source.is_active ? 'translate-x-3.5' : 'translate-x-0.5'
                              }`}
                            />
                          </span>
                          <span>{source.is_active ? '启用' : '停用'}</span>
                        </button>

                        {source.source_type === 'rss' ? (
                          <Button
                            size="sm"
                            variant={source.is_due || isHealthFailed ? 'primary' : 'outline'}
                            icon={<RefreshCw className="h-3.5 w-3.5" />}
                            loading={isFetching}
                            disabled={!source.is_active || fetchingAll || fetchingDue}
                            onClick={() => void handleFetchSingle(source)}
                          >
                            {isHealthFailed ? '重试抓取' : '立即抓取'}
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            icon={<FilePlus2 className="h-3.5 w-3.5" />}
                            onClick={() => setManualModalOpen(true)}
                          >
                            手动补料
                          </Button>
                        )}

                        <Button
                          size="sm"
                          variant="outline"
                          icon={<Pencil className="h-3.5 w-3.5" />}
                          onClick={() => handleOpenEditSource(source)}
                        >
                          编辑
                        </Button>

                        <Button
                          size="sm"
                          variant="ghost"
                          icon={<Trash2 className="h-3.5 w-3.5 text-[#9a3412]" />}
                          loading={isDeleting}
                          onClick={() => void handleDeleteSource(source)}
                          aria-label={`删除 ${source.name}`}
                        >
                          删除
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Tab 2: 原始素材池（已去重） */
        <MaterialPoolTab
          materials={materials}
          allSources={allSources.length > 0 ? allSources : sources}
          availableTags={knownTags}
          loading={loadingMaterials}
          loadingMaterialId={loadingMaterialId}
          searchQuery={materialSearch}
          sourceFilterId={materialSourceFilterId}
          selectedTag={materialTagFilter}
          selectedHours={materialHoursFilter}
          deletingMaterialId={deletingMaterialId}
          convertingMaterialId={convertingMaterialId}
          enrichingMaterialId={enrichingMaterialId}
          onSearchQueryChange={setMaterialSearch}
          onSourceFilterChange={setMaterialSourceFilterId}
          onTagChange={setMaterialTagFilter}
          onHoursChange={setMaterialHoursFilter}
          onResetFilters={handleResetMaterialFilters}
          onOpenManualModal={() => setManualModalOpen(true)}
          onExpandMaterial={(material) => void ensureMaterialFullContent(material)}
          onEditMaterial={(material) => void handleOpenEditMaterial(material)}
          onEnrichMaterial={(material) => void handleEnrichMaterial(material)}
          onDeleteMaterial={(material) => void handleDeleteMaterial(material)}
          onConvertToTopic={(material) => void handleConvertMaterialToTopic(material)}
        />
      )}

      <SourceFormModal
        open={sourceModalOpen}
        initialSource={editingSource}
        submitting={savingSource}
        onClose={() => setSourceModalOpen(false)}
        onSubmit={handleSaveSource}
      />

      <ManualMaterialModal
        open={manualModalOpen}
        submittingMode={manualSubmittingMode}
        onClose={() => setManualModalOpen(false)}
        onSubmit={handleManualMaterialSubmit}
      />

      <OpmlModal
        open={opmlModalOpen}
        rssCount={stats.rssCount}
        onClose={() => setOpmlModalOpen(false)}
        onImported={handleOpmlImported}
      />

      <EditMaterialModal
        open={editingMaterial !== null}
        material={editingMaterial}
        loadingContent={editingMaterialLoading}
        submitting={savingMaterial}
        onClose={() => setEditingMaterial(null)}
        onSubmit={handleSaveMaterialEdit}
      />
    </div>
  );
}
