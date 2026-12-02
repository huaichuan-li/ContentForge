import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  GitMerge,
  PlusCircle,
  Sparkles,
  X,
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
  ManualTopicPayload,
  Template,
  TopicBriefing,
  TopicStatus,
} from '@/shared/types';
import {
  clusterTodayTopics,
  createManualTopic,
  listActiveTemplates,
  listTopics,
  mergeTopics,
  updateTopic,
  type TopicMergePayload,
  type TopicUpdatePayload,
} from './api';
import { ManualTopicModal } from './ManualTopicModal';
import { MergeTopicsModal } from './MergeTopicsModal';
import { TopicCard } from './TopicCard';
import { getStatusFilterOptions } from './utils';

interface FeedbackState {
  variant: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  message: string;
}

export function TopicsPage() {
  const navigate = useNavigate();

  const [topics, setTopics] = useState<TopicBriefing[]>([]);
  const [activeTemplates, setActiveTemplates] = useState<Template[]>([]);
  const [statusFilter, setStatusFilter] = useState<TopicStatus | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [isMockMode, setIsMockMode] = useState(false);

  const [clustering, setClustering] = useState(false);
  const [busyTopicId, setBusyTopicId] = useState<number | null>(null);

  const [selectedForMerge, setSelectedForMerge] = useState<number[]>([]);
  const [mergeModalOpen, setMergeModalOpen] = useState(false);
  const [merging, setMerging] = useState(false);

  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualSubmittingMode, setManualSubmittingMode] = useState<'stay' | 'studio' | null>(null);

  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [topicsRes, templatesRes] = await Promise.all([
        listTopics(),
        listActiveTemplates(),
      ]);
      setTopics(topicsRes.data);
      setActiveTemplates(templatesRes.data);
      if (topicsRes.fromMock || templatesRes.fromMock) {
        setIsMockMode(true);
      }
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: '加载今日可写清单失败',
        message: err instanceof Error ? err.message : '请检查后端服务状态',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const statusCounts = useMemo(() => {
    const counts: Record<TopicStatus | 'all', number> = {
      all: topics.length,
      pending: 0,
      starred: 0,
      selected: 0,
      drafted: 0,
      ignored: 0,
    };
    for (const item of topics) {
      counts[item.status] += 1;
    }
    return counts;
  }, [topics]);

  const filteredTopics = useMemo(() => {
    const list =
      statusFilter === 'all'
        ? topics
        : topics.filter((item) => item.status === statusFilter);
    return [...list].sort((a, b) => {
      if (a.status === 'ignored' && b.status !== 'ignored') return 1;
      if (b.status === 'ignored' && a.status !== 'ignored') return -1;
      return b.heat_score - a.heat_score || b.id - a.id;
    });
  }, [topics, statusFilter]);

  const selectedTopicPair = useMemo<[TopicBriefing, TopicBriefing] | null>(() => {
    if (selectedForMerge.length !== 2) return null;
    const first = topics.find((t) => t.id === selectedForMerge[0]);
    const second = topics.find((t) => t.id === selectedForMerge[1]);
    if (!first || !second) return null;
    return [first, second];
  }, [selectedForMerge, topics]);

  const handleClusterToday = async () => {
    setClustering(true);
    try {
      const res = await clusterTodayTopics();
      if (res.fromMock) setIsMockMode(true);
      await loadAll();
      setStatusFilter('all');
      setFeedback({
        variant: 'success',
        title: 'AI 聚类与规则打分完成',
        message: `基于近 24–48 小时原始素材新生成 ${res.data.length} 条选题简报，已按热度、时效与 IP 相关度排序。`,
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        title: 'AI 聚类生成失败',
        message: err instanceof Error ? err.message : '聚类过程出现异常，请稍后重试',
      });
    } finally {
      setClustering(false);
    }
  };

  const handleQuickUpdate = async (topicId: number, patch: TopicUpdatePayload) => {
    setBusyTopicId(topicId);
    try {
      const res = await updateTopic(topicId, patch);
      if (res.fromMock) setIsMockMode(true);
      setTopics((prev) => prev.map((item) => (item.id === topicId ? res.data : item)));
      if (patch.status === 'ignored') {
        setSelectedForMerge((prev) => prev.filter((id) => id !== topicId));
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

  const handleToggleMergeSelect = (topicId: number) => {
    setSelectedForMerge((prev) => {
      if (prev.includes(topicId)) {
        return prev.filter((id) => id !== topicId);
      }
      if (prev.length >= 2) {
        return prev;
      }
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
      await loadAll();
      setFeedback({
        variant: 'success',
        title: '简报合并成功',
        message: `已将两条简报合并为「${res.data.title}」，关联原始素材已自动去重汇总。`,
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
      setManualModalOpen(false);
      setTopics((prev) => [res.data, ...prev]);

      if (goStudio) {
        navigate(`/studio?topicId=${res.data.id}`);
        return;
      }

      setStatusFilter('all');
      setFeedback({
        variant: 'success',
        title: '插队选题已创建',
        message: `「${res.data.title}」已置顶至今日可写清单，随时可点击「去写稿」进入工作台。`,
      });
    } finally {
      setManualSubmittingMode(null);
    }
  };

  const handleGoStudio = (topicId: number) => {
    navigate(`/studio?topicId=${topicId}`);
  };

  const todayDisplay = new Date().toISOString().slice(0, 10);
  const filterOptions = getStatusFilterOptions();

  return (
    <div className="space-y-5">
      <PageHeader
        step="02 · 整理层（每日首屏）"
        title="今日可写清单"
        description="每天打开中台的第一屏，解决“今天写什么”。对近 24–48 小时入库素材执行 AI 聚类与规则打分，筛选 3–5 条高价值简报直达写稿。"
        badge={
          <Badge variant="indigo">
            <CalendarDays className="h-3 w-3" />
            {todayDisplay}
          </Badge>
        }
        actions={
          <>
            <Button
              variant="outline"
              icon={<PlusCircle className="h-4 w-4" />}
              onClick={() => setManualModalOpen(true)}
            >
              手动新建选题（插队旁路）
            </Button>
            <Button
              variant="primary"
              icon={<Sparkles className="h-4 w-4" />}
              loading={clustering}
              onClick={() => void handleClusterToday()}
            >
              AI 聚类生成今日清单
            </Button>
          </>
        }
      />

      {isMockMode ? (
        <NoticeBanner variant="info" title="当前处于本地演示数据模式">
          已加载内置今日简报与关联原始素材，完整支持 AI 聚类、标星/忽略、inline 微调、两两合并以及插队新建选题直达工作台。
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

      {/* 状态筛选条 + 合并模式动作区 */}
      <Card padding="sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {filterOptions.map((opt) => {
              const active = statusFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                      active ? 'bg-indigo-500 text-white' : 'bg-white text-slate-500'
                    }`}
                  >
                    {statusCounts[opt.value]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 合并模式指示器 */}
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 lg:border-t-0 lg:pt-0">
            <span className="text-xs text-slate-500">
              {selectedForMerge.length === 0
                ? '勾选任意 2 条简报即可合并'
                : `已勾选 ${selectedForMerge.length} / 2 条待合并`}
            </span>
            {selectedForMerge.length > 0 ? (
              <Button
                size="xs"
                variant="ghost"
                icon={<X className="h-3.5 w-3.5" />}
                onClick={() => setSelectedForMerge([])}
              >
                清空勾选
              </Button>
            ) : null}
            <Button
              size="sm"
              variant={selectedForMerge.length === 2 ? 'primary' : 'outline'}
              icon={<GitMerge className="h-3.5 w-3.5" />}
              disabled={selectedForMerge.length !== 2}
              onClick={() => setMergeModalOpen(true)}
            >
              合并所选简报 ({selectedForMerge.length}/2)
            </Button>
          </div>
        </div>
      </Card>

      {/* 简报卡片列表 */}
      {loading ? (
        <Card padding="lg">
          <div className="py-12 text-center text-sm text-slate-500">正在加载今日可写清单...</div>
        </Card>
      ) : filteredTopics.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-5 w-5" />}
          title={
            statusFilter === 'all' ? '今天还没有生成的选题简报' : '当前状态筛选下暂无简报'
          }
          description={
            statusFilter === 'all'
              ? '点击「AI 聚类生成今日清单」从近 48 小时素材中提炼 3–5 条高分简报，或通过「手动新建选题」快速插队突发热点。'
              : '可以切换回「全部简报」查看其他状态的选题。'
          }
          action={
            statusFilter === 'all' ? (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  variant="primary"
                  icon={<Sparkles className="h-4 w-4" />}
                  loading={clustering}
                  onClick={() => void handleClusterToday()}
                >
                  AI 聚类生成今日清单
                </Button>
                <Button
                  variant="outline"
                  icon={<PlusCircle className="h-4 w-4" />}
                  onClick={() => setManualModalOpen(true)}
                >
                  手动新建选题
                </Button>
              </div>
            ) : (
              <Button variant="outline" onClick={() => setStatusFilter('all')}>
                查看全部简报
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredTopics.map((topic, index) => {
            const isSelected = selectedForMerge.includes(topic.id);
            const mergeDisabled =
              (!isSelected && selectedForMerge.length >= 2) || topic.status === 'ignored';
            return (
              <TopicCard
                key={topic.id}
                topic={topic}
                rankIndex={index}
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
    </div>
  );
}
