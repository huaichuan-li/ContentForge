import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  ArrowRight,
  Compass,
  FileCheck2,
  Layers,
  LayoutTemplate,
  Menu,
  PenTool,
  RefreshCw,
  Rss,
  X,
} from 'lucide-react';
import { checkBackendHealth } from '@/shared/api';

interface PipelineNavItem {
  step: string;
  label: string;
  sublabel: string;
  to: string;
  icon: typeof Rss;
}

const PIPELINE_NAV_ITEMS: PipelineNavItem[] = [
  {
    step: '01',
    label: '信息源管理',
    sublabel: '采集层',
    to: '/sources',
    icon: Rss,
  },
  {
    step: '02',
    label: '今日可写清单',
    sublabel: '整理层 · 默认首屏',
    to: '/topics',
    icon: Compass,
  },
  {
    step: '03',
    label: '模板库',
    sublabel: '结构资产 · 提炼流',
    to: '/templates',
    icon: LayoutTemplate,
  },
  {
    step: '04',
    label: '成稿工作台',
    sublabel: '成稿层 · 核心区',
    to: '/studio',
    icon: PenTool,
  },
  {
    step: '05',
    label: '稿件与复盘',
    sublabel: '闭环层 · 周复盘',
    to: '/articles',
    icon: FileCheck2,
  },
];

interface HealthState {
  checking: boolean;
  online: boolean;
  llmMode?: string;
}

export interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [health, setHealth] = useState<HealthState>({
    checking: true,
    online: false,
  });

  const refreshHealth = useCallback(async () => {
    setHealth((prev) => ({ ...prev, checking: true }));
    const result = await checkBackendHealth();
    setHealth({
      checking: false,
      online: result.online,
      llmMode: result.llmMode,
    });
  }, []);

  useEffect(() => {
    let active = true;
    void checkBackendHealth().then((result) => {
      if (!active) return;
      setHealth({
        checking: false,
        online: result.online,
        llmMode: result.llmMode,
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const llmBadgeText =
    health.llmMode === 'mock'
      ? 'Mock LLM'
      : health.llmMode
        ? 'Live LLM'
        : 'Mock/Live LLM';

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4">
        <Link
          to="/topics"
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center gap-3 focus:outline-none"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-200">
            <Layers className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-slate-900">
              ContentForge
            </div>
            <div className="text-[11px] font-medium text-slate-500">
              图文线生产中台
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="关闭导航菜单"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 5-Stage Pipeline Nav */}
      <nav
        aria-label="内容生产流水线导航"
        className="flex-1 overflow-y-auto px-3 py-4"
      >
        <div className="mb-2.5 flex items-center justify-between px-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            生产流水线
          </span>
          <span className="text-[11px] font-medium text-slate-400">1 → 5</span>
        </div>

        <ul className="relative space-y-1">
          {PIPELINE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    [
                      'group flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition-all',
                      isActive
                        ? 'bg-indigo-50/90 text-indigo-700 ring-1 ring-inset ring-indigo-200/80'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900',
                    ].join(' ')
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={[
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold tabular-nums transition-colors',
                          isActive
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'bg-slate-100 text-slate-500 group-hover:bg-slate-200/70 group-hover:text-slate-700',
                        ].join(' ')}
                      >
                        {item.step}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={[
                              'truncate text-sm font-medium',
                              isActive ? 'text-indigo-950' : 'text-slate-800',
                            ].join(' ')}
                          >
                            {item.label}
                          </span>
                        </div>
                        <div
                          className={[
                            'truncate text-[11px]',
                            isActive ? 'text-indigo-600/90' : 'text-slate-400',
                          ].join(' ')}
                        >
                          {item.sublabel}
                        </div>
                      </div>
                      <Icon
                        className={[
                          'h-4 w-4 shrink-0 transition-colors',
                          isActive
                            ? 'text-indigo-600'
                            : 'text-slate-300 group-hover:text-slate-500',
                        ].join(' ')}
                      />
                    </>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Footer Status & Workflow Hint */}
      <div className="space-y-2.5 border-t border-slate-200/80 p-3.5">
        <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={[
                  'h-2 w-2 shrink-0 rounded-full',
                  health.checking
                    ? 'animate-pulse bg-slate-400'
                    : health.online
                      ? 'bg-emerald-500'
                      : 'bg-amber-500',
                ].join(' ')}
              />
              <span className="truncate text-xs font-medium text-slate-800">
                {health.checking
                  ? '检测后端状态...'
                  : health.online
                    ? `在线 · ${llmBadgeText}`
                    : '离线演示模式'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void refreshHealth()}
              disabled={health.checking}
              title="刷新后端连接状态"
              aria-label="刷新后端连接状态"
              className="rounded-md p-1 text-slate-400 transition-colors hover:bg-white hover:text-slate-600 disabled:opacity-50"
            >
              <RefreshCw
                className={['h-3.5 w-3.5', health.checking ? 'animate-spin' : ''].join(
                  ' '
                )}
              />
            </button>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-slate-500">
            {health.online
              ? 'FastAPI 服务已连接（localhost:8000）'
              : '未检测到本地后端，已自动启用演示数据'}
          </p>
        </div>

        <Link
          to="/studio"
          onClick={() => setMobileMenuOpen(false)}
          className="group flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/60 px-3 py-2 text-xs transition-colors hover:border-indigo-200 hover:bg-indigo-50"
        >
          <div className="min-w-0">
            <div className="font-medium text-indigo-900">编辑铁律 · 闭环提效</div>
            <div className="truncate text-[11px] text-indigo-600/90">
              模板管结构，素材管事实
            </div>
          </div>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-indigo-500 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Fixed Sidebar (240px) */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-60 lg:flex-col lg:border-r lg:border-slate-200">
        {sidebarContent}
      </aside>

      {/* Mobile Top Bar */}
      <div className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:hidden">
        <Link to="/topics" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Layers className="h-4 w-4" />
          </div>
          <span className="text-sm font-bold text-slate-900">
            ContentForge · 图文线中台
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="打开导航菜单"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-64 border-r border-slate-200 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main Content Canvas */}
      <main className="min-h-screen lg:pl-60">
        <div className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
          {children}
        </div>
      </main>
    </div>
  );
}
