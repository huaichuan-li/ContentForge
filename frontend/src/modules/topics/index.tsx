import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  FileEdit,
  GitMerge,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  Button,
  Card,
  EmptyState,
  NoticeBanner,
  PillChip,
  SectionLabel,
} from '@/shared/components/ui';
import { getCached, invalidateCache, setCached } from '@/shared/cache';
import type {
  Article,
  ManualTopicPayload,
  Template,
  TopicBriefing,
  TopicScreeningStrategy,
  TopicStrategyState,
} from '@/shared/types';
import {
  createManualTopic,
  DEFAULT_TOPIC_SCREENING_STRATEGY,
  fetchLatestDraft,
  getTopicStrategy,
  listActiveTemplates,
  listTopics,
  mergeTopics,
  submitHeroInput,
  syncDueAndCluster,
  updateTopic,
  updateTopicStrategy,
  type HeroSubmitMode,
  type TopicMergePayload,
  type TopicUpdatePayload,
} from './api';
import { ManualTopicModal } from './ManualTopicModal';
import { MergeTopicsModal } from './MergeTopicsModal';
import { TopicCard } from './TopicCard';
import type { StrategySavingMode } from './TopicStrategyDrawer';
import {
  formatChineseToday,
  getDeskFilterOptions,
  getPresetDisplayLabel,
  isWritableStatus,
  matchesDeskFilter,
  resolveTopicRecommendation,
  sortTopicsByLens,
  TOPIC_RECOMMENDATION_LENSES,
  type TopicDeskFilter,
  type TopicRecommendationSort,
} from './utils';

const TopicStrategyDrawer = lazy(() =>
  import('./TopicStrategyDrawer').then((mod) => ({
    default: mod.TopicStrategyDrawer,
  })),
);

const TOPICS_PAGE_CACHE_KEY = 'topics:page';

interface TopicsPageCache {
  topics: TopicBriefing[];
  activeTemplates: Template[];
  latestDraft: Article | null;
  strategyState: TopicStrategyState | null;
  isMockMode: boolean;
}

interface FeedbackState {
  variant: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  message: string;
  linkToSources?: boolean;
}

export function TopicsPage() {
  const navigate = useNavigate();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const cachedInit = getCached<TopicsPageCache>(TOPICS_PAGE_CACHE_KEY);

  const [topics, setTopics] = useState<TopicBriefing[]>(() => cachedInit?.topics ?? []);
  const [activeTemplates, setActiveTemplates] = useState<Template[]>(
    () => cachedInit?.activeTemplates ?? [],
  );
  const [latestDraft, setLatestDraft] = useState<Article | null>(
    () => cachedInit?.latestDraft ?? null,
  );
  const [deskFilter, setDeskFilter] = useState<TopicDeskFilter>('writable');
  const [sortLens, setSortLens] = useState<TopicRecommendationSort>('balanced');
  const [loading, setLoading] = useState(() => !cachedInit);
  const [isMockMode, setIsMockMode] = useState(() => cachedInit?.isMockMode ?? false);

  // Hero quick-start input state
  const [heroText, setHeroText] = useState('');
  const [heroMode, setHeroMode] = useState<HeroSubmitMode>('studio');
  const [heroTemplateId, setHeroTemplateId] = useState<string>('');
  const [submittingHero, setSubmittingHero] = useState(false);

  // Actions state
  const [syncingCluster, setSyncingCluster] = useState(false);
  const [busyTopicId, setBusyTopicId] = useState<number | null>(null);

  // Merge mode state (hidden by default so cards stay airy)
  const [mergeMode, setMergeMode] = useState(false);
  const [selectedForMerge, setSelectedForMerge] = useState<number[]>([]);
  const [mergeModalOpen, setMergeModalOpen] = useState(false);
  const [merging, setMerging] = useState(false);

  // Optional full manual modal
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualSubmittingMode, setManualSubmittingMode] = useState<'stay' | 'studio' | null>(null);

  // Scientific strategy & funnel drawer state
  const [strategyState, setStrategyState] = useState<TopicStrategyState | null>(
    () => cachedInit?.strategyState ?? null,
  );
  const [strategyDrawerOpen, setStrategyDrawerOpen] = useState(false);
  const [strategySavingMode, setStrategySavingMode] = useState<StrategySavingMode>(null);

  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const loadAll = useCallback(async (opts?: { background?: boolean }) => {
    const showLoading = !opts?.background && !getCached<TopicsPageCache>(TOPICS_PAGE_CACHE_KEY);
    if (showLoading) {
      setLoading(true);
    }
    try {
      const [topicsRes, templatesRes, draftRes, strategyRes] = await Promise.all([
        listTopics({ sortBy: 'balanced' }),
        listActiveTemplates(),
        fetchLatestDraft(),
        getTopicStrategy(),
      ]);
      const mockMode = topicsRes.fromMock || templatesRes.fromMock || strategyRes.fromMock;
      setTopics(topicsRes.data);
      setActiveTemplates(templatesRes.data);
      setLatestDraft(draftRes.data);
      setStrategyState(strategyRes.data);
      setIsMockMode(mockMode);
      setCached<TopicsPageCache>(TOPICS_PAGE_CACHE_KEY, {
        topics: topicsRes.data,
        activeTemplates: templatesRes.data,
        latestDraft: draftRes.data,
        strategyState: strategyRes.data,
        isMockMode: mockMode,
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '读取今日选题失败',
        message: err instanceof Error ? err.message : '请确认本地服务正常运行',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll({ background: Boolean(getCached<TopicsPageCache>(TOPICS_PAGE_CACHE_KEY)) });
  }, [loadAll]);

  // Auto-grow Hero textarea smoothly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [heroText]);

  const filterCounts = useMemo(() => {
    const counts: Record<TopicDeskFilter, number> = {
      writable: 0,
      starred: 0,
      drafted: 0,
      ignored: 0,
      all: topics.length,
    };
    for (const item of topics) {
      if (isWritableStatus(item.status)) counts.writable += 1;
      if (item.status === 'starred') counts.starred += 1;
      if (item.status === 'drafted') counts.drafted += 1;
      if (item.status === 'ignored') counts.ignored += 1;
    }
    return counts;
  }, [topics]);

  const filteredTopics = useMemo(() => {
    const matched = topics.filter((item) => matchesDeskFilter(item, deskFilter));
    const active = matched.filter((item) => item.status !== 'ignored');
    const ignored = matched.filter((item) => item.status === 'ignored');
    return [...sortTopicsByLens(active, sortLens), ...sortTopicsByLens(ignored, sortLens)];
  }, [topics, deskFilter, sortLens]);

  const topRecommendedId = useMemo(() => {
    const writableCandidates = sortTopicsByLens(
      topics.filter((item) => isWritableStatus(item.status)),
      sortLens,
    );
    return writableCandidates[0]?.id ?? null;
  }, [topics, sortLens]);

  const activeLensMeta = useMemo(
    () =>
      TOPIC_RECOMMENDATION_LENSES.find((lens) => lens.value === sortLens) ??
      TOPIC_RECOMMENDATION_LENSES[0],
    [sortLens],
  );

  const topSpotlightTopic = useMemo(() => {
    if (!topRecommendedId) return null;
    return topics.find((t) => t.id === topRecommendedId) ?? null;
  }, [topics, topRecommendedId]);

  const selectedTopicPair = useMemo<[TopicBriefing, TopicBriefing] | null>(() => {
    if (selectedForMerge.length !== 2) return null;
    const first = topics.find((t) => t.id === selectedForMerge[0]);
    const second = topics.find((t) => t.id === selectedForMerge[1]);
    if (!first || !second) return null;
    return [first, second];
  }, [selectedForMerge, topics]);

  const handleHeroSubmit = async () => {
    const trimmed = heroText.trim();
    if (!trimmed || submittingHero) return;

    setSubmittingHero(true);
    setFeedback(null);
    try {
      const res = await submitHeroInput({
        text: trimmed,
        mode: heroMode,
        recommendedTemplateId: heroTemplateId ? Number(heroTemplateId) : null,
      });
      if (res.fromMock) setIsMockMode(true);
      invalidateCache('topics:');
      invalidateCache('sources:');
      invalidateCache('studio:');
      setHeroText('');

      if (res.mode === 'studio' && res.createdTopicId !== null) {
        navigate(`/studio?topicId=${res.createdTopicId}`);
        return;
      }

      setFeedback({
        variant: 'success',
        title: res.wasUrl ? '网页链接已存入素材库' : '灵感已存入素材库',
        message: `已保存「${res.title}」，随时可在订阅与素材中查看或参与聚类。`,
        linkToSources: true,
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '快捷提交失败',
        message: err instanceof Error ? err.message : '请稍后重试，或点击「详细录入」补充内容',
      });
    } finally {
      setSubmittingHero(false);
    }
  };

  const handleHeroKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void handleHeroSubmit();
    }
  };

  const handleSyncAndCluster = async () => {
    setSyncingCluster(true);
    try {
      const res = await syncDueAndCluster();
      if (res.fromMock) setIsMockMode(true);
      invalidateCache('topics:');
      invalidateCache('sources:');
      invalidateCache('studio:');
      await loadAll({ background: true });
      setDeskFilter('writable');
      const syncHint =
        res.fetchedInserted > 0 ? `先同步了 ${res.fetchedInserted} 条新素材，` : '';
      setFeedback({
        variant: 'success',
        title: '今日选题已更新',
        message: `${syncHint}为你整理出 ${res.topics.length} 条新选题建议，按热度与相关度排好序。`,
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '同步更新失败',
        message: err instanceof Error ? err.message : '更新选题过程中出现异常，请稍后重试',
      });
    } finally {
      setSyncingCluster(false);
    }
  };

  const handleQuickUpdate = async (topicId: number, patch: TopicUpdatePayload) => {
    setBusyTopicId(topicId);
    try {
      const res = await updateTopic(topicId, patch);
      if (res.fromMock) setIsMockMode(true);
      invalidateCache('topics:');
      invalidateCache('studio:');
      setTopics((prev) => prev.map((item) => (item.id === topicId ? res.data : item)));
      if (patch.status === 'ignored') {
        setSelectedForMerge((prev) => prev.filter((id) => id !== topicId));
      }
      if (patch.status === 'starred' || patch.status === 'ignored') {
        void getTopicStrategy()
          .then((strategyRes) => setStrategyState(strategyRes.data))
          .catch(() => {
            // Non-blocking background refresh of implicit feedback profile.
          });
      }
    } catch (err) {
      setFeedback({
        variant: 'error',
        message: err instanceof Error ? err.message : '更新选题失败',
      });
    } finally {
      setBusyTopicId(null);
    }
  };

  const handleToggleMergeMode = () => {
    setMergeMode((prev) => {
      if (prev) {
        setSelectedForMerge([]);
      }
      return !prev;
    });
  };

  const handleToggleMergeSelect = (topicId: number) => {
    setSelectedForMerge((prev) => {
      if (prev.includes(topicId)) {
        return prev.filter((id) => id !== topicId);
      }
      if (prev.length >= 2) return prev;
      return [...prev, topicId];
    });
  };

  const handleConfirmMerge = async (payload: TopicMergePayload) => {
    setMerging(true);
    try {
      const res = await mergeTopics(payload);
      if (res.fromMock) setIsMockMode(true);
      setMergeModalOpen(false);
      setSelectedForMerge([]);
      setMergeMode(false);
      invalidateCache('topics:');
      invalidateCache('studio:');
      await loadAll({ background: true });
      setFeedback({
        variant: 'success',
        title: '选题已合并',
        message: `已合并为「${res.data.title}」，双方原始素材已自动去重汇总。`,
      });
    } finally {
      setMerging(false);
    }
  };

  const handleCreateManualTopic = async (payload: ManualTopicPayload, goStudio: boolean) => {
    setManualSubmittingMode(goStudio ? 'studio' : 'stay');
    try {
      const res = await createManualTopic(payload);
      if (res.fromMock) setIsMockMode(true);
      invalidateCache('topics:');
      invalidateCache('studio:');
      setManualModalOpen(false);
      setTopics((prev) => [res.data, ...prev]);

      if (goStudio) {
        navigate(`/studio?topicId=${res.data.id}`);
        return;
      }

      setDeskFilter('writable');
      setFeedback({
        variant: 'success',
        title: '新选题已加入清单',
        message: `「${res.data.title}」已置顶至今日可写列表。`,
      });
    } finally {
      setManualSubmittingMode(null);
    }
  };

  const handleGoStudio = (topicId: number) => {
    navigate(`/studio?topicId=${topicId}`);
  };

  const handleSaveStrategy = async (
    patch: Partial<TopicScreeningStrategy>,
    rerun: boolean,
  ) => {
    setStrategySavingMode(rerun ? 'save_and_rerun' : 'save');
    try {
      const saved = await updateTopicStrategy(patch);
      if (saved.fromMock) setIsMockMode(true);
      setStrategyState(saved.data);
      const presetLabel = getPresetDisplayLabel(
        saved.data.strategy.preset,
        saved.data.presets,
      );

      invalidateCache('topics:');
      invalidateCache('studio:');
      if (rerun) {
        const res = await syncDueAndCluster();
        if (res.fromMock) setIsMockMode(true);
        await loadAll({ background: true });
        setDeskFilter('writable');
        setStrategyDrawerOpen(false);
        const syncHint =
          res.fetchedInserted > 0 ? `先同步了 ${res.fetchedInserted} 条新素材，` : '';
        setFeedback({
          variant: 'success',
          title: '筛选策略已生效并完成重筛',
          message: `已按「${presetLabel}」策略执行筛选，${syncHint}为你更新了 ${res.topics.length} 条精选选题。`,
        });
        return;
      }

      await loadAll({ background: true });
      setStrategyDrawerOpen(false);
      setFeedback({
        variant: 'success',
        title: '选题筛选策略已保存',
        message: `当前策略为「${presetLabel}」（回溯 ${saved.data.strategy.window_hours} 小时 · 每日最多 ${saved.data.strategy.max_daily_topics} 条），评分已按新权重刷新。`,
      });
    } finally {
      setStrategySavingMode(null);
    }
  };

  const handleResetBalancedStrategy = async () => {
    setStrategySavingMode('reset');
    try {
      const saved = await updateTopicStrategy({
        ...DEFAULT_TOPIC_SCREENING_STRATEGY,
        focus_keywords: [...DEFAULT_TOPIC_SCREENING_STRATEGY.focus_keywords],
        mute_keywords: [...DEFAULT_TOPIC_SCREENING_STRATEGY.mute_keywords],
        weights: { ...DEFAULT_TOPIC_SCREENING_STRATEGY.weights },
      });
      if (saved.fromMock) setIsMockMode(true);
      setStrategyState(saved.data);
      await loadAll();
      setFeedback({
        variant: 'success',
        title: '已恢复均衡日更默认策略',
        message: '六维权重与筛选阈值已重置为「均衡日更」默认配置。',
      });
    } finally {
      setStrategySavingMode(null);
    }
  };

  const filterOptions = getDeskFilterOptions();
  const activePresetLabel = getPresetDisplayLabel(
    strategyState?.strategy.preset,
    strategyState?.presets,
  );
  const lastRun = strategyState?.last_run ?? null;

  return (
    <div className="space-y-8">
      {/* 顶部安静的书桌问候与 Hero 快捷输入区 */}
      <section className="mx-auto max-w-[760px] space-y-5 pt-2">
        <div className="space-y-1.5 text-center">
          <h1 className="text-[22px] font-medium leading-[1.35] text-[#27251e]">
            今天写点什么？
          </h1>
          <p className="text-[14px] font-normal leading-[1.5] text-[#72706b]">
            {formatChineseToday()} · 已为你整理今日精选选题，点选一张即可进入写作台，或在下方随手贴入灵感与链接。
          </p>
        </div>

        {/* Hero 快捷输入盒（Perplexity 风格中心焦点） */}
        <div className="cf-hero-glow rounded-[12px] border border-[#d1d1cd] bg-[#faf8f5] p-4 shadow-subtle transition-all">
          <textarea
            ref={textareaRef}
            rows={2}
            value={heroText}
            disabled={submittingHero}
            onChange={(e) => setHeroText(e.target.value)}
            onKeyDown={handleHeroKeyDown}
            placeholder="粘贴网页链接、突发热点，或直接写下一句今天想聊的想法…"
            className="w-full resize-none bg-transparent text-[16px] font-normal leading-[1.5] text-[#27251e] placeholder:text-[#72706b] focus:outline-none disabled:opacity-60"
          />

          <div className="mt-3 flex flex-col gap-3 border-t border-[#e5e3de] pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <PillChip
                active={heroMode === 'studio'}
                onClick={() => setHeroMode('studio')}
                className="px-3 py-1 text-[12px]"
              >
                直接建题去写稿
              </PillChip>
              <PillChip
                active={heroMode === 'pool'}
                onClick={() => setHeroMode('pool')}
                className="px-3 py-1 text-[12px]"
              >
                仅存素材库
              </PillChip>

              {heroMode === 'studio' ? (
                <select
                  aria-label="选择写作模板"
                  value={heroTemplateId}
                  onChange={(e) => setHeroTemplateId(e.target.value)}
                  className="max-w-[180px] truncate rounded-[6px] border border-[#d1d1cd] bg-transparent px-2 py-1 text-[12px] text-[#72706b] focus:border-[#016a71] focus:text-[#27251e] focus:outline-none"
                >
                  <option value="">AI 自动推荐模板</option>
                  {activeTemplates.map((tpl) => (
                    <option key={tpl.id} value={String(tpl.id)}>
                      {tpl.name}
                    </option>
                  ))}
                </select>
              ) : null}

              <button
                type="button"
                onClick={() => setManualModalOpen(true)}
                className="text-[12px] text-[#92918b] underline-offset-2 transition-colors hover:text-[#27251e] hover:underline"
              >
                详细录入
              </button>
            </div>

            <div className="flex items-center justify-end gap-3">
              <span className="hidden text-[11px] text-[#92918b] sm:inline">
                Enter 提交 · Shift+Enter 换行
              </span>
              <Button
                size="sm"
                variant="primary"
                loading={submittingHero}
                disabled={!heroText.trim()}
                onClick={() => void handleHeroSubmit()}
              >
                <span>{heroMode === 'studio' ? '开始写稿' : '存入素材'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>

        {/* 未完成草稿续写轻提示 */}
        {latestDraft ? (
          <div className="flex justify-center">
            <Link
              to={`/studio?articleId=${latestDraft.id}`}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-[13px] text-[#72706b] transition-colors hover:bg-[#f2efe9] hover:text-[#27251e]"
            >
              <FileEdit className="h-3.5 w-3.5 shrink-0 text-[#92918b]" />
              <span className="truncate">继续上次草稿：《{latestDraft.title}》</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </Link>
          </div>
        ) : null}
      </section>

      {/* 克制的状态反馈提示 */}
      {feedback ? (
        <NoticeBanner
          variant={feedback.variant}
          title={feedback.title}
          onDismiss={() => setFeedback(null)}
          action={
            feedback.linkToSources ? (
              <Link
                to="/sources"
                className="inline-flex items-center gap-1 rounded-[6px] border border-[#d1d1cd] px-2.5 py-1 text-[12px] text-[#27251e] hover:bg-[#f2efe9]"
              >
                前往素材池
                <ArrowRight className="h-3 w-3" />
              </Link>
            ) : undefined
          }
        >
          {feedback.message}
        </NoticeBanner>
      ) : null}

      {isMockMode && !feedback ? (
        <p className="text-center text-[12px] text-[#92918b]">
          当前正在使用内置示例数据预览，连接本地服务后将自动同步真实订阅源与草稿。
        </p>
      ) : null}

      {/* 今日推荐选题区：筛选条 + 2 列柔纸建议卡片 */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 border-b border-[#e5e3de] pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <SectionLabel className="mr-1">今日可写选题</SectionLabel>
            {filterOptions.map((opt) => (
              <PillChip
                key={opt.value}
                active={deskFilter === opt.value}
                count={filterCounts[opt.value]}
                onClick={() => setDeskFilter(opt.value)}
                className="px-3 py-1 text-[13px]"
              >
                {opt.label}
              </PillChip>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={strategyDrawerOpen ? 'secondary' : 'outline'}
              icon={<SlidersHorizontal className="h-3.5 w-3.5" />}
              onClick={() => setStrategyDrawerOpen(true)}
            >
              <span>策略与漏斗</span>
              <span className="rounded-full border border-[#e5e3de] bg-[#f4f1ea] px-1.5 py-0.5 text-[11px] leading-none text-[#27251e]">
                {activePresetLabel}
              </span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              loading={syncingCluster}
              onClick={() => void handleSyncAndCluster()}
            >
              同步并更新选题
            </Button>

            <Button
              size="sm"
              variant={mergeMode ? 'secondary' : 'outline'}
              icon={<GitMerge className="h-3.5 w-3.5" />}
              onClick={handleToggleMergeMode}
            >
              {mergeMode ? '退出合并' : '合并选题'}
            </Button>
          </div>
        </div>

        {/* 多维度推荐视角切换条 + 精简漏斗摘要 */}
        <div className="space-y-2 rounded-[12px] border border-[#e5e3de] bg-[#f4f1ea]/75 px-3.5 py-2.5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[12px] font-normal text-[#72706b]">
                推荐视角
              </span>
              {TOPIC_RECOMMENDATION_LENSES.map((lens) => (
                <PillChip
                  key={lens.value}
                  active={sortLens === lens.value}
                  onClick={() => setSortLens(lens.value)}
                  className="px-2.5 py-1 text-[12px]"
                >
                  {lens.label}
                </PillChip>
              ))}
            </div>

            <span className="text-[11px] font-normal text-[#92918b]">
              {topSpotlightTopic
                ? `当前首推 ${resolveTopicRecommendation(topSpotlightTopic).compositeScore} 分 · ${activeLensMeta.hint}`
                : activeLensMeta.hint}
            </span>
          </div>

          {lastRun ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5e3de]/80 pt-2 text-[11px] tabular-nums text-[#72706b]">
              <span>
                最近漏斗（{getPresetDisplayLabel(lastRun.preset, strategyState?.presets)}）：扫描{' '}
                <span className="font-medium text-[#27251e]">{lastRun.scanned}</span> 条 → 窗口内{' '}
                <span className="font-medium text-[#27251e]">{lastRun.in_window}</span> → 入围精筛{' '}
                <span className="font-medium text-[#27251e]">{lastRun.kept_for_clustering}</span> → 预聚{' '}
                <span className="font-medium text-[#27251e]">{lastRun.pregroups_count}</span> 组 → 精选出题{' '}
                <span className="font-medium text-[#27251e]">{lastRun.created_topics}</span> 条
              </span>
              <button
                type="button"
                onClick={() => setStrategyDrawerOpen(true)}
                className="text-[11px] text-[#72706b] underline-offset-2 transition-colors hover:text-[#27251e] hover:underline"
              >
                查看明细与调参
              </button>
            </div>
          ) : null}
        </div>

        {/* 合并模式浮动提示条（仅开启合并模式时出现） */}
        {mergeMode ? (
          <Card padding="sm" className="border-[#d1d1cd] bg-[#f4f1ea]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#72706b]">
              <span>
                已勾选 <span className="font-medium text-[#27251e]">{selectedForMerge.length}</span>{' '}
                / 2 条选题，选满两条即可合并双方原始素材。
              </span>
              <div className="flex items-center gap-2">
                {selectedForMerge.length > 0 ? (
                  <Button
                    size="xs"
                    variant="ghost"
                    icon={<X className="h-3.5 w-3.5" />}
                    onClick={() => setSelectedForMerge([])}
                  >
                    清空选择
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="primary"
                  icon={<GitMerge className="h-3.5 w-3.5" />}
                  disabled={selectedForMerge.length !== 2}
                  onClick={() => setMergeModalOpen(true)}
                >
                  合并所选 ({selectedForMerge.length}/2)
                </Button>
              </div>
            </div>
          </Card>
        ) : null}

        {/* 2 列 Soft Paper 建议卡片网格 */}
        {loading ? (
          <Card padding="lg">
            <div className="py-12 text-center text-[14px] text-[#72706b]">
              正在整理今日选题…
            </div>
          </Card>
        ) : filteredTopics.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="h-5 w-5" />}
            title={deskFilter === 'writable' ? '今日还没有待写选题' : '当前分类下暂无选题'}
            description={
              deskFilter === 'writable'
                ? '你可以点击「同步并更新选题」从最新素材中生成建议，或直接在上方输入框粘贴链接与灵感开写。'
                : '可以切回「今日可写」或「全部」查看其他选题。'
            }
            action={
              deskFilter === 'writable' ? (
                <Button
                  variant="primary"
                  icon={<RefreshCw className="h-4 w-4" />}
                  loading={syncingCluster}
                  onClick={() => void handleSyncAndCluster()}
                >
                  同步并更新选题
                </Button>
              ) : (
                <Button variant="outline" onClick={() => setDeskFilter('all')}>
                  查看全部选题
                </Button>
              )
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredTopics.map((topic) => {
              const isSelected = selectedForMerge.includes(topic.id);
              const mergeDisabled =
                (!isSelected && selectedForMerge.length >= 2) || topic.status === 'ignored';
              return (
                <TopicCard
                  key={topic.id}
                  topic={topic}
                  isTopRecommended={topic.id === topRecommendedId}
                  mergeMode={mergeMode}
                  mergeSelected={isSelected}
                  mergeDisabled={mergeDisabled}
                  busy={busyTopicId === topic.id}
                  onToggleMergeSelect={handleToggleMergeSelect}
                  onQuickUpdate={handleQuickUpdate}
                  onGoStudio={handleGoStudio}
                />
              );
            })}
          </div>
        )}
      </section>

      <ManualTopicModal
        open={manualModalOpen}
        activeTemplates={activeTemplates}
        submittingMode={manualSubmittingMode}
        onClose={() => setManualModalOpen(false)}
        onSubmit={handleCreateManualTopic}
      />

      <MergeTopicsModal
        open={mergeModalOpen}
        selectedTopics={selectedTopicPair}
        submitting={merging}
        onClose={() => setMergeModalOpen(false)}
        onConfirm={handleConfirmMerge}
      />

      {strategyDrawerOpen ? (
        <Suspense fallback={null}>
          <TopicStrategyDrawer
            open={strategyDrawerOpen}
            strategyState={strategyState}
            loading={loading}
            savingMode={strategySavingMode}
            onClose={() => setStrategyDrawerOpen(false)}
            onSave={handleSaveStrategy}
            onResetBalanced={handleResetBalancedStrategy}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
