import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  FilePlus2,
  Filter,
  Globe,
  Pencil,
  Plus,
  RefreshCw,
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
  Source,
  SourcePayload,
} from '@/shared/types';
import {
  createManualMaterial,
  createSource,
  deleteSource,
  fetchAllSources,
  fetchSourceNow,
  listMaterials,
  listSources,
  toggleSource,
  updateSource,
} from './api';
import { ManualMaterialModal } from './ManualMaterialModal';
import { SourceFormModal } from './SourceFormModal';
import { extractDomain, formatDateTime, formatInterval } from './utils';

type ActiveTab = 'sources' | 'materials';

interface FeedbackState {
  variant: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  message: string;
}

export function SourcesPage() {
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<ActiveTab>('sources');
  const [sources, setSources] = useState<Source[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loadingSources, setLoadingSources] = useState(true);
  const [loadingMaterials, setLoadingMaterials] = useState(false);
  const [isMockMode, setIsMockMode] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilterId, setSourceFilterId] = useState<string>('all');
  const [expandedMaterialId, setExpandedMaterialId] = useState<number | null>(null);

  const [fetchingAll, setFetchingAll] = useState(false);
  const [fetchingSourceId, setFetchingSourceId] = useState<number | null>(null);
  const [togglingSourceId, setTogglingSourceId] = useState<number | null>(null);
  const [deletingSourceId, setDeletingSourceId] = useState<number | null>(null);

  const [sourceModalOpen, setSourceModalOpen] = useState(false);
  const [editingSource, setEditingSource] = useState<Source | null>(null);
  const [savingSource, setSavingSource] = useState(false);

  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualSubmittingMode, setManualSubmittingMode] = useState<'pool' | 'studio' | null>(null);

  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const loadSources = useCallback(async () => {
    setLoadingSources(true);
    try {
      const res = await listSources();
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
  }, []);

  const loadMaterials = useCallback(async (sourceId?: number | null, q?: string) => {
    setLoadingMaterials(true);
    try {
      const res = await listMaterials({ sourceId, q });
      setMaterials(res.data);
      if (res.fromMock) setIsMockMode(true);
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '加载原始素材池失败',
        message: err instanceof Error ? err.message : '请检查后端服务状态',
      });
    } finally {
      setLoadingMaterials(false);
    }
  }, []);

  useEffect(() => {
    void loadSources();
    void loadMaterials();
  }, [loadSources, loadMaterials]);

  const parsedSourceFilter = useMemo(() => {
    if (sourceFilterId === 'all' || sourceFilterId === 'manual') return null;
    const numeric = Number(sourceFilterId);
    return Number.isNaN(numeric) ? null : numeric;
  }, [sourceFilterId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadMaterials(parsedSourceFilter, searchQuery);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [parsedSourceFilter, searchQuery, loadMaterials]);

  const displayedMaterials = useMemo(() => {
    if (sourceFilterId === 'manual') {
      return materials.filter((item) => item.is_manual || item.source_id === null);
    }
    return materials;
  }, [materials, sourceFilterId]);

  const stats = useMemo(() => {
    const activeCount = sources.filter((item) => item.is_active).length;
    const rssCount = sources.filter((item) => item.source_type === 'rss').length;
    return {
      totalSources: sources.length,
      activeCount,
      rssCount,
      totalMaterials: materials.length,
    };
  }, [sources, materials]);

  const handleOpenCreateSource = () => {
    setEditingSource(null);
    setSourceModalOpen(true);
  };

  const handleOpenEditSource = (source: Source) => {
    setEditingSource(source);
    setSourceModalOpen(true);
  };

  const handleSaveSource = async (payload: SourcePayload) => {
    setSavingSource(true);
    try {
      if (editingSource) {
        const res = await updateSource(editingSource.id, payload);
        setSources((prev) => prev.map((item) => (item.id === editingSource.id ? res.data : item)));
        if (res.fromMock) setIsMockMode(true);
        setFeedback({
          variant: 'success',
          message: `已更新订阅源「${res.data.name}」`,
        });
      } else {
        const res = await createSource(payload);
        setSources((prev) => [res.data, ...prev]);
        if (res.fromMock) setIsMockMode(true);
        setFeedback({
          variant: 'success',
          message: `已新增订阅源「${res.data.name}」`,
        });
      }
      setSourceModalOpen(false);
    } finally {
      setSavingSource(false);
    }
  };

  const handleDeleteSource = async (source: Source) => {
    const confirmed = window.confirm(`确认删除订阅源「${source.name}」吗？已入库素材不会被删除。`);
    if (!confirmed) return;

    setDeletingSourceId(source.id);
    try {
      const res = await deleteSource(source.id);
      if (res.fromMock) setIsMockMode(true);
      setSources((prev) => prev.filter((item) => item.id !== source.id));
      setFeedback({
        variant: 'info',
        message: `已删除订阅源「${source.name}」`,
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        message: err instanceof Error ? err.message : '删除订阅源失败',
      });
    } finally {
      setDeletingSourceId(null);
    }
  };

  const handleToggleSource = async (source: Source) => {
    setTogglingSourceId(source.id);
    try {
      const res = await toggleSource(source.id);
      if (res.fromMock) setIsMockMode(true);
      setSources((prev) => prev.map((item) => (item.id === source.id ? res.data : item)));
      setFeedback({
        variant: 'info',
        message: `订阅源「${source.name}」已切换为${res.data.is_active ? '启用' : '停用'}`,
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        message: err instanceof Error ? err.message : '切换启停状态失败',
      });
    } finally {
      setTogglingSourceId(null);
    }
  };

  const handleFetchSingle = async (source: Source) => {
    setFetchingSourceId(source.id);
    try {
      const res = await fetchSourceNow(source.id);
      if (res.fromMock) setIsMockMode(true);
      const { fetched_count, inserted_count, deduplicated_count } = res.data;
      setFeedback({
        variant: 'success',
        title: `已完成「${source.name}」立即抓取`,
        message: `共抓取 ${fetched_count} 条，去重入库 ${inserted_count} 条，过滤重复 ${deduplicated_count} 条（URL + 标题相似度去重）。`,
      });
      await Promise.all([loadSources(), loadMaterials(parsedSourceFilter, searchQuery)]);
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
      const { fetched_count, inserted_count, deduplicated_count } = res.data;
      setFeedback({
        variant: 'success',
        title: '全部启用订阅源抓取完成',
        message: `共扫描 ${fetched_count} 条更新，新增入库 ${inserted_count} 条，自动去重 ${deduplicated_count} 条。`,
      });
      await Promise.all([loadSources(), loadMaterials(parsedSourceFilter, searchQuery)]);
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
      await loadMaterials(parsedSourceFilter, searchQuery);

      if (payload.create_topic_directly && res.data.created_topic_id) {
        navigate(`/studio?topicId=${res.data.created_topic_id}`);
        return;
      }

      setActiveTab('materials');
      setFeedback({
        variant: 'success',
        title: '手动素材已入库',
        message: `「${res.data.material.title}」已完成去重检查并沉淀至原始素材池。`,
      });
    } finally {
      setManualSubmittingMode(null);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        step="01 · 采集层"
        title="信息源管理"
        description="管理 RSS 自动订阅源与非 RSS 手动补料通道；系统自动执行 URL 去重 + 标题相似去重，沉淀干净的一手原始素材池。"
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
          未检测到在线 FastAPI 后端，界面已自动切换为内置示例数据，支持完整体验新增、启停、模拟抓取与手动录入流程。
        </NoticeBanner>
      ) : null}

      {feedback ? (
        <NoticeBanner
          variant={feedback.variant}
          title={feedback.title}
          onDismiss={() => setFeedback(null)}
        >
          {feedback.message}
        </NoticeBanner>
      ) : null}

      {/* 顶部轻量统计 + Tab 切换 */}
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
            去重策略：URL Hash + 标题相似度 ≥ 0.85
          </span>
        </div>
      </div>

      {/* Tab 1: 订阅源列表 */}
      {activeTab === 'sources' ? (
        loadingSources ? (
          <Card padding="lg">
            <div className="py-10 text-center text-sm text-slate-500">正在加载订阅源配置...</div>
          </Card>
        ) : sources.length === 0 ? (
          <EmptyState
            icon={<Rss className="h-5 w-5" />}
            title="还没有配置任何信息源"
            description="先添加 3–5 个高质量行业 RSS 订阅源，或通过「手动录入素材」快速补充一手资讯。"
            action={
              <Button icon={<Plus className="h-4 w-4" />} onClick={handleOpenCreateSource}>
                新增首个订阅源
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {sources.map((source) => {
              const isFetching = fetchingSourceId === source.id;
              const isToggling = togglingSourceId === source.id;
              const isDeleting = deletingSourceId === source.id;

              return (
                <Card
                  key={source.id}
                  padding="md"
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
                        <Badge variant="sky">所属 IP：{source.ip_topic}</Badge>
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                          权重 {source.weight}/10
                        </span>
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
                            <span className="text-slate-400">无固定 RSS 链接（手动补料通道）</span>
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
                          variant="secondary"
                          icon={<RefreshCw className="h-3.5 w-3.5" />}
                          loading={isFetching}
                          disabled={!source.is_active || fetchingAll}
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
        )
      ) : (
        /* Tab 2: 原始素材池（已去重） */
        <div className="space-y-4">
          <Card padding="sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索素材标题、摘要、正文关键词或标签..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 shrink-0 text-slate-400" />
                <select
                  value={sourceFilterId}
                  onChange={(e) => setSourceFilterId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="all">全部来源</option>
                  <option value="manual">仅看手动录入</option>
                  {sources.map((src) => (
                    <option key={src.id} value={String(src.id)}>
                      {src.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </Card>

          {loadingMaterials ? (
            <Card padding="lg">
              <div className="py-10 text-center text-sm text-slate-500">正在加载原始素材池...</div>
            </Card>
          ) : displayedMaterials.length === 0 ? (
            <EmptyState
              icon={<Database className="h-5 w-5" />}
              title="当前筛选条件下暂无原始素材"
              description="可以放宽搜索词、点击「全部立即抓取」拉取最新 RSS，或使用「手动录入素材」直接补充。"
              action={
                <Button
                  variant="outline"
                  icon={<FilePlus2 className="h-4 w-4" />}
                  onClick={() => setManualModalOpen(true)}
                >
                  手动录入素材
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {displayedMaterials.map((item) => {
                const isExpanded = expandedMaterialId === item.id;
                return (
                  <Card key={item.id} padding="md">
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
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

                        {item.url ? (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                          >
                            原文链接
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : null}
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
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                          <span>发布时间：{formatDateTime(item.published_at)}</span>
                          <span>入库时间：{formatDateTime(item.fetched_at)}</span>
                          <div className="flex flex-wrap items-center gap-1">
                            {item.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600"
                              >
                                #{tag}
                              </span>
                            ))}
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
