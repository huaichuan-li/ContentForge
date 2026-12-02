import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpDown,
  CheckCircle2,
  Clock,
  Database,
  FilePlus2,
  Filter,
  Globe,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Rss,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  NoticeBanner,
  PageHeader,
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
  fetchAllSources,
  fetchDueSources,
  fetchSourceNow,
  getSchedulerStatus,
  listMaterials,
  listSources,
  toggleScheduler,
  toggleSource,
  updateSource,
} from './api';
import { FetchSummaryCard, type FetchSummaryState } from './FetchSummaryCard';
import { ManualMaterialModal } from './ManualMaterialModal';
import { MaterialPoolTab } from './MaterialPoolTab';
import { SchedulerBar } from './SchedulerBar';
import { SourceFormModal } from './SourceFormModal';
import type {
  EnrichedSource,
  SchedulerStatus,
  SourceSortBy,
} from './types';
import {
  formatDateTime,
  formatDedupReason,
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

export function SourcesPage() {
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<ActiveTab>('sources');

  // Tab 1: 订阅源列表 + 筛选排序
  const [allSources, setAllSources] = useState<EnrichedSource[]>([]);
  const [sources, setSources] = useState<EnrichedSource[]>([]);
  const [loadingSources, setLoadingSources] = useState(true);
  const [sourceSearch, setSourceSearch] = useState('');
  const [sourceTypeFilter, setSourceTypeFilter] = useState<SourceType | 'all'>('all');
  const [sourceActiveFilter, setSourceActiveFilter] = useState<'all' | 'active' | 'inactive'>(
    'all',
  );
  const [sourceSortBy, setSourceSortBy] = useState<SourceSortBy>('id');

  // Tab 2: 原始素材池 + 多维筛选
  const [materials, setMaterials] = useState<Material[]>([]);
  const [knownTags, setKnownTags] = useState<string[]>([]);
  const [loadingMaterials, setLoadingMaterials] = useState(false);
  const [materialSearch, setMaterialSearch] = useState('');
  const [materialSourceFilterId, setMaterialSourceFilterId] = useState<string>('all');
  const [materialTagFilter, setMaterialTagFilter] = useState<string>('');
  const [materialHoursFilter, setMaterialHoursFilter] = useState<number | null>(null);

  // 调度器状态
  const [schedulerStatus, setSchedulerStatus] = useState<SchedulerStatus | null>(null);
  const [loadingScheduler, setLoadingScheduler] = useState(true);
  const [togglingScheduler, setTogglingScheduler] = useState(false);

  // 动作 loading 状态
  const [isMockMode, setIsMockMode] = useState(false);
  const [fetchingAll, setFetchingAll] = useState(false);
  const [fetchingDue, setFetchingDue] = useState(false);
  const [fetchingSourceId, setFetchingSourceId] = useState<number | null>(null);
  const [togglingSourceId, setTogglingSourceId] = useState<number | null>(null);
  const [deletingSourceId, setDeletingSourceId] = useState<number | null>(null);
  const [deletingMaterialId, setDeletingMaterialId] = useState<number | null>(null);
  const [convertingMaterialId, setConvertingMaterialId] = useState<number | null>(null);

  // 弹窗状态
  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [editingSource, setEditingSource] = useState<EnrichedSource | null>(null);
  const [savingSource, setSavingSource] = useState(false);

  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualSubmittingMode, setManualSubmittingMode] = useState<'pool' | 'studio' | null>(null);

  // 反馈与抓取明细汇总
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [fetchSummary, setFetchSummary] = useState<FetchSummaryState | null>(null);

  const loadAllSourcesSummary = useCallback(async () => {
    try {
      const res = await listSources();
      setAllSources(res.data);
      if (res.fromMock) setIsMockMode(true);
    } catch {
      // Filtered query handles user-facing error reporting.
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
        message: err instanceof Error ? err.message : '请检查后端服务状态',
      });
    } finally {
      setLoadingSources(false);
    }
  }, [sourceTypeFilter, sourceActiveFilter, sourceSearch, sourceSortBy]);

  const loadScheduler = useCallback(async () => {
    setLoadingScheduler(true);
    try {
      const res = await getSchedulerStatus();
      setSchedulerStatus(res.data);
      if (res.fromMock) setIsMockMode(true);
    } catch {
      // Non-blocking: scheduler bar stays interactive with safe defaults.
    } finally {
      setLoadingScheduler(false);
    }
  }, []);

  const parsedMaterialSourceId = useMemo(() => {
    if (materialSourceFilterId === 'all' || materialSourceFilterId === 'manual') return null;
    const numeric = Number(materialSourceFilterId);
    return Number.isNaN(numeric) ? null : numeric;
  }, [materialSourceFilterId]);

  const loadMaterials = useCallback(async () => {
    setLoadingMaterials(true);
    try {
      const res = await listMaterials({
        sourceId: parsedMaterialSourceId,
        q: materialSearch,
        tag: materialTagFilter || undefined,
        hours: materialHoursFilter,
        onlyManual: materialSourceFilterId === 'manual',
      });
      setMaterials(res.data);
      if (res.fromMock) setIsMockMode(true);

      // 收集已见过的标签，供顶部快筛 chip 展示
      setKnownTags((prev) => {
        const next = new Set(prev);
        for (const item of res.data) {
          for (const tag of item.tags) {
            if (tag.trim()) next.add(tag.trim());
          }
        }
        return Array.from(next);
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '加载原始素材池失败',
        message: err instanceof Error ? err.message : '请检查后端服务状态',
      });
    } finally {
      setLoadingMaterials(false);
    }
  }, [
    parsedMaterialSourceId,
    materialSearch,
    materialTagFilter,
    materialHoursFilter,
    materialSourceFilterId,
  ]);

  useEffect(() => {
    void loadAllSourcesSummary();
    void loadScheduler();
  }, [loadAllSourcesSummary, loadScheduler]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadFilteredSources();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadFilteredSources]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadMaterials();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadMaterials]);

  const refreshAllData = useCallback(async () => {
    await Promise.all([
      loadAllSourcesSummary(),
      loadFilteredSources(),
      loadMaterials(),
      loadScheduler(),
    ]);
  }, [loadAllSourcesSummary, loadFilteredSources, loadMaterials, loadScheduler]);

  const stats = useMemo(() => {
    const base = allSources.length > 0 ? allSources : sources;
    const activeCount = base.filter((item) => item.is_active).length;
    const rssCount = base.filter((item) => item.source_type === 'rss').length;
    const dueCount = base.filter((item) => item.is_due).length;
    return {
      totalSources: base.length,
      activeCount,
      rssCount,
      dueCount,
      totalMaterials: materials.length,
    };
  }, [allSources, sources, materials]);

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
          ? '已开启定时自动采集调度器，系统将按轮询周期自动抓取到期 RSS 源。'
          : '已暂停定时自动采集调度器，你仍可随时点击「全部立即抓取」或「仅抓到期源」。',
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '切换定时采集调度器失败',
        message: err instanceof Error ? err.message : '请检查后端服务状态',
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
      await Promise.all([loadAllSourcesSummary(), loadFilteredSources(), loadScheduler()]);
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
      await Promise.all([loadAllSourcesSummary(), loadFilteredSources(), loadScheduler()]);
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
      await Promise.all([loadAllSourcesSummary(), loadFilteredSources(), loadScheduler()]);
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
        title: `已完成「${source.name}」立即抓取`,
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

  const handleDeleteMaterial = async (material: Material) => {
    const confirmed = window.confirm(`确认从原始素材池删除「${material.title}」吗？此操作不可撤销。`);
    if (!confirmed) return;

    setDeletingMaterialId(material.id);
    try {
      const res = await deleteMaterial(material.id);
      if (res.fromMock) setIsMockMode(true);
      setMaterials((prev) => prev.filter((item) => item.id !== material.id));
      setFeedback({
        variant: 'info',
        message: `已从原始素材池移除「${material.title}」`,
      });
      await Promise.all([loadAllSourcesSummary(), loadFilteredSources()]);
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
        message: err instanceof Error ? err.message : '无法为该素材创建选题并进入工作台',
      });
    } finally {
      setConvertingMaterialId(null);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        step="01 · 采集层"
        title="信息源管理"
        description="管理 RSS 自动订阅源、定时采集调度与非 RSS 手动补料通道；系统执行 URL 归一去重 + 标题相似去重，沉淀可溯源的一手原始素材池。"
        badge={
          <Badge variant="indigo" dot>
            {stats.activeCount} / {stats.totalSources} 启用中
          </Badge>
        }
        actions={
          <>
            <Button
              variant="outline"
              icon={<FilePlus2 className="h-4 w-4" />}
              onClick={() => setManualModalOpen(true)}
            >
              手动录入素材
            </Button>
            <Button
              variant="secondary"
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
        <NoticeBanner variant="info" title="当前处于本地演示数据模式">
          未检测到在线 FastAPI 后端，界面已自动切换为内置示例数据，支持完整体验定时调度、RSS 连通测试、透明去重明细、网页解析填充与素材一键转写稿。
        </NoticeBanner>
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

      {/* 顶部 Tab 切换 + 轻量采集统计 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveTab('sources')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === 'sources'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Rss className="h-4 w-4" />
            订阅源列表
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                activeTab === 'sources'
                  ? 'bg-indigo-500/70 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {stats.totalSources}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('materials')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === 'materials'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Database className="h-4 w-4" />
            原始素材池（已去重）
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                activeTab === 'materials'
                  ? 'bg-indigo-500/70 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {stats.totalMaterials}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            RSS 源 <strong className="text-slate-800">{stats.rssCount}</strong> 个
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5">
            <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
            去重策略：追踪参数归一 URL Hash + 标题相似度 ≥ 85%
          </span>
        </div>
      </div>

      {/* Tab 1: 订阅源列表 */}
      {activeTab === 'sources' ? (
        <div className="space-y-4">
          {/* 搜索 + 类型/状态筛选 + 排序栏 */}
          <Card padding="sm">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={sourceSearch}
                  onChange={(e) => setSourceSearch(e.target.value)}
                  placeholder="搜索订阅源名称、标签、所属 IP 或 URL..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Filter className="h-4 w-4 shrink-0 text-slate-400" />

                <select
                  aria-label="按类型筛选订阅源"
                  value={sourceTypeFilter}
                  onChange={(e) => setSourceTypeFilter(e.target.value as SourceType | 'all')}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="all">全部状态</option>
                  <option value="active">仅看启用</option>
                  <option value="inactive">仅看停用</option>
                </select>

                <div className="inline-flex items-center gap-1.5">
                  <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <select
                    aria-label="订阅源排序方式"
                    value={sourceSortBy}
                    onChange={(e) => setSourceSortBy(e.target.value as SourceSortBy)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
              <div className="py-10 text-center text-sm text-slate-500">正在加载订阅源配置...</div>
            </Card>
          ) : sources.length === 0 ? (
            <EmptyState
              icon={<Rss className="h-5 w-5" />}
              title={hasSourceFilters ? '当前筛选条件下暂无订阅源' : '还没有配置任何信息源'}
              description={
                hasSourceFilters
                  ? '请尝试清空关键词或放宽类型与状态筛选条件。'
                  : '先添加 3–5 个高质量行业 RSS 订阅源（弹窗内置一键推荐模板），或通过「手动录入素材」快速补充一手资讯。'
              }
              action={
                hasSourceFilters ? (
                  <Button variant="outline" onClick={handleResetSourceFilters}>
                    清空筛选条件
                  </Button>
                ) : (
                  <Button icon={<Plus className="h-4 w-4" />} onClick={handleOpenCreateSource}>
                    新增首个订阅源
                  </Button>
                )
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {sources.map((source) => {
                const isFetching = fetchingSourceId === source.id;
                const isToggling = togglingSourceId === source.id;
                const isDeleting = deletingSourceId === source.id;
                const materialCount = source.material_count ?? 0;

                return (
                  <Card
                    key={source.id}
                    padding="md"
                    highlighted={Boolean(source.is_due)}
                    className={!source.is_active ? 'bg-slate-50/70 opacity-85' : undefined}
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-slate-900">{source.name}</h3>
                          <Badge variant={source.source_type === 'rss' ? 'indigo' : 'amber'}>
                            {source.source_type === 'rss' ? 'RSS 优先' : '手动录入'}
                          </Badge>
                          <Badge variant={source.is_active ? 'emerald' : 'slate'} dot>
                            {source.is_active ? '已启用' : '已停用'}
                          </Badge>
                          {source.is_due ? (
                            <Badge variant="amber" dot>
                              已到期待抓
                            </Badge>
                          ) : null}
                          <Badge variant="sky">所属 IP：{source.ip_topic}</Badge>
                          <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                            权重 {source.weight}/10
                          </span>
                          <button
                            type="button"
                            onClick={() => handleJumpToSourceMaterials(source.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50/70 px-2 py-0.5 text-xs font-medium text-indigo-700 transition-colors hover:bg-indigo-100"
                            title="点击跳转到原始素材池并按该源筛选"
                          >
                            <Database className="h-3 w-3" />
                            已入库 {materialCount} 篇
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
                          <span className="inline-flex max-w-full items-center gap-1.5">
                            <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            {source.url ? (
                              <a
                                href={source.url}
                                target="_blank"
                                rel="noreferrer"
                                className="truncate text-indigo-600 hover:underline"
                                title={source.url}
                              >
                                {source.url}
                              </a>
                            ) : (
                              <span className="text-slate-400">
                                无固定 RSS 链接（手动补料通道）
                              </span>
                            )}
                          </span>

                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            抓取频率：
                            <strong className="font-medium text-slate-800">
                              {source.source_type === 'manual'
                                ? '按需手动'
                                : formatInterval(source.fetch_interval_minutes)}
                            </strong>
                          </span>

                          <span className="inline-flex items-center gap-1.5">
                            最近抓取：
                            <strong className="font-medium text-slate-800">
                              {formatDateTime(source.last_fetched_at)}
                            </strong>
                          </span>

                          {source.source_type === 'rss' && source.is_active ? (
                            <span className="inline-flex items-center gap-1.5">
                              下次定时抓取：
                              <strong
                                className={
                                  source.is_due
                                    ? 'font-semibold text-amber-700'
                                    : 'font-medium text-slate-800'
                                }
                              >
                                {source.is_due
                                  ? '已到期（等待抓取）'
                                  : formatShortDateTime(source.next_fetch_at, '按调度计划')}
                              </strong>
                            </span>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {source.tags.length > 0 ? (
                            source.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-600"
                              >
                                #{tag}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-slate-400">暂无标签</span>
                          )}
                        </div>
                      </div>

                      {/* 右侧操作与启停开关 */}
                      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-slate-100 pt-3 lg:border-t-0 lg:pt-0">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={source.is_active}
                          disabled={isToggling}
                          onClick={() => void handleToggleSource(source)}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          title="切换启用/停用状态"
                        >
                          <span
                            className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                              source.is_active ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                          >
                            <span
                              className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                                source.is_active ? 'translate-x-3.5' : 'translate-x-0.5'
                              }`}
                            />
                          </span>
                          {source.is_active ? '启用' : '停用'}
                        </button>

                        {source.source_type === 'rss' ? (
                          <Button
                            size="sm"
                            variant={source.is_due ? 'primary' : 'secondary'}
                            icon={<RefreshCw className="h-3.5 w-3.5" />}
                            loading={isFetching}
                            disabled={!source.is_active || fetchingAll || fetchingDue}
                            onClick={() => void handleFetchSingle(source)}
                          >
                            立即抓取
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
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
                          icon={<Trash2 className="h-3.5 w-3.5 text-rose-500" />}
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
          searchQuery={materialSearch}
          sourceFilterId={materialSourceFilterId}
          selectedTag={materialTagFilter}
          selectedHours={materialHoursFilter}
          deletingMaterialId={deletingMaterialId}
          convertingMaterialId={convertingMaterialId}
          onSearchQueryChange={setMaterialSearch}
          onSourceFilterChange={setMaterialSourceFilterId}
          onTagChange={setMaterialTagFilter}
          onHoursChange={setMaterialHoursFilter}
          onResetFilters={handleResetMaterialFilters}
          onOpenManualModal={() => setManualModalOpen(true)}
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
    </div>
  );
}
