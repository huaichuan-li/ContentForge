# ContentForge（图文线中台）

> **GitHub 仓库**：`https://github.com/huaichuan-li/ContentForge.git`

面向公众号与深度图文创作者的端到端图文生产中台（基于《[图文线中台-流程与功能.pdf](./图文线中台-流程与功能.pdf)》设计）。

系统聚焦 **「稳定日更产稿 + 爆款结构资产沉淀 + 事实溯源防幻觉 + 轻量周度复盘」**，采用前后端分离与 **5 人垂直模块化架构**，内置高质量中文 `mock` 模式与 OpenAI-compatible 统一 LLM 抽象层，克隆即可一键本地运行。

---

## 核心业务全景流程

整条图文线由 **「模板提炼流（沉淀结构资产）+ 日更主干流（稳定产稿）+ 人工插队旁路 + 成稿微循环」** 组成完整闭环：

```text
【一、模板提炼流（冷启动 & 持续沉淀）】
  粘贴 1–3 篇同类型标杆爆文（不做自动爬公众号）
    → AI 反向拆解（多篇求同、去内容化抽骨架，附拆解依据）
    → 人工校准 + 填入本 IP 语气/禁用词（骨皮分离）
    → 选历史话题试写验证 → 保存启用进「模板库」（提供 4 类固定骨架）

【二、日更生产主干流】
  1. 订阅源抓取（定时/手动）→ URL + 标题相似双重去重 → 原始素材池
  2. AI 聚类 + 规则打分（热度 / 时效 / IP 相关度）→ 输出「今日可写清单」3–5 条
  3. 人工筛选（选定 / 标星 / 忽略 / 合并微调）
  4. 选话题 + 选启用模板（+ 可选一句个人观点）  ◄── 【旁路：手动贴链接或正文直接插队新建选题】
  5. 一键生成初稿（3 版标题 + 大纲 + 带 [1][2] 溯源标注正文 + 引用清单）
       └── 【微循环：换模板 / 补观点指令重新生成】
  6. 人工精修（20–30 分钟，左右对照原文核验）→ 一键复制到公众号 / 导出 Markdown
  7. 外部发布 → 标「已发」+ 回填发布链接 + 效果自评与一句复盘
  8. 周度轻量复盘（对齐 W8 ≥ 5 篇，不做复杂看板）→ 停用差模板 / 将自身爆文送回【模板提炼流】
```

> **核心硬约束**：**模板负责结构，素材负责事实，严禁纯编**；正文引用编号 `[1]`、`[2]` 可点击直达左侧原始素材与原文链接核验事实。

---

## 五大核心模块地图（5 人垂直分工）

| 序号 | 模块代号 | 模块名称 | 业务层级与核心定位 | 前端路由 | 后端 API 前缀 |
| :---: | --- | --- | --- | --- | --- |
| 1 | `sources` | 信息源管理 | **采集层**：管理 RSS/手动订阅源、双重去重入原始素材池、非 RSS 手动补料（可直达写稿） | `/sources` | `/api/v1/sources` |
| 2 | `topics` | 今日可写清单 | **整理层（默认首屏 `/` → `/topics`）**：24–48h 素材 AI 聚类、透明规则打分、插队旁路、合并微调 | `/topics` | `/api/v1/topics` |
| 3 | `templates` | 模板库 | **结构资产层**：4 类核心骨架（快讯速评 / 深度拆解 / 工具实测 / 观点对垒）+「从爆款图文提炼」4 步闭环 | `/templates` | `/api/v1/templates` |
| 4 | `studio` | 成稿工作台 | **成稿层（最核心体验区）**：仅用启用模板生成初稿、左右对照点击溯源、微循环重生成、一键复制公众号/导出 MD | `/studio` | `/api/v1/studio` |
| 5 | `articles` | 稿件与复盘列表 | **闭环层（流程 7–8 步）**：状态追踪、发布链接回填、按模板轻量周复盘（停用差模板 / 爆文反哺提炼） | `/articles` | `/api/v1/articles` |

---

## 技术栈

- **前端（`frontend/`，默认端口 `3000`，支持 `VITE_PORT` 覆盖）**：React 19 + Vite 6 + TypeScript（Strict）+ Tailwind CSS v3 + React Router v7 + Lucide Icons
- **后端（`backend/`，端口 `8000`）**：Python 3.11+ + FastAPI + SQLAlchemy 2.0 + SQLite + `uv` 依赖管理 + `httpx` + Pytest + Ruff
- **AI 抽象层**：`backend/app/core/llm.py` 统一封装 `MockLLMClient`（默认零成本运行）与 `OpenAICompatibleLLMClient`（兼容 OpenAI / DeepSeek / 通义千问 / 豆包等，失败自动降级）

---

## 目录结构

```text
ContentForge/
├── .env.example                    # 环境变量模板（复制到 .env 使用）
├── .gitignore                      # Git 忽略规则（venv / node_modules / *.db / .env）
├── README.md                       # 项目总览与本地快速启动指南
├── CONTRIBUTING.md                 # GitHub 5 人协作规范、分支模型与防冲突边界规则
├── 图文线中台-流程与功能.pdf          # 产品业务流程与模块设计原稿
├── docs/
│   ├── architecture.md             # 架构蓝图：6 张表 Schema、全量 REST API、Deep Links、LLM 抽象
│   └── module-ownership.md         # 5 人模块责任矩阵、共享只读依赖与 MVP 验收清单
├── .github/
│   ├── CODEOWNERS                  # 5 模块 + 共享核心层自动审阅路由
│   ├── PULL_REQUEST_TEMPLATE.md    # PR 模板（模块勾选、契约影响检查、自测清单）
│   ├── ISSUE_TEMPLATE/             # 模块功能需求与缺陷反馈模板
│   └── workflows/ci.yml            # GitHub Actions CI（Backend uv/ruff/pytest + Frontend tsc/build）
├── backend/                        # FastAPI 后端（uv 管理）
│   ├── pyproject.toml
│   ├── app/
│   │   ├── main.py                 # 应用入口、Lifespan 初始化、5 模块路由挂载
│   │   ├── core/                   # 【共享核心】config / database / models / responses / llm / seed
│   │   └── modules/                # 【5 人垂直自治】每人只改自己模块目录
│   │       ├── sources/            # 模块 1：schemas.py / service.py / router.py
│   │       ├── topics/             # 模块 2：schemas.py / service.py / router.py
│   │       ├── templates/          # 模块 3：schemas.py / service.py / router.py
│   │       ├── studio/             # 模块 4：schemas.py / service.py / router.py
│   │       └── articles/           # 模块 5：schemas.py / service.py / router.py
│   └── tests/                      # 后端 API 契约与端到端闭环测试
└── frontend/                       # React + Vite + TS 前端
    ├── package.json
    ├── vite.config.ts              # 默认端口 3000（支持 VITE_PORT 覆盖），代理 /api -> http://localhost:8000
    └── src/
        ├── App.tsx                 # 路由配置（/ -> /topics）
        ├── shared/                 # 【共享底座】types.ts / api.ts / mockData.ts / components / layout
        └── modules/                # 【5 人垂直自治】每人只改自己模块目录
            ├── sources/            # 模块 1：SourcesPage + api.ts
            ├── topics/             # 模块 2：TopicsPage + api.ts
            ├── templates/          # 模块 3：TemplatesPage + api.ts
            ├── studio/             # 模块 4：StudioPage + api.ts
            └── articles/           # 模块 5：ArticlesPage + api.ts
```

---

## 本地开发快速启动

### 前置依赖

- **Python**：3.11+ 与 [`uv`](https://docs.astral.sh/uv/)（用于管理后端虚拟环境与依赖）
- **Node.js**：20 LTS+ 与 `npm`（用于前端开发与构建）

### 1. 克隆仓库并准备环境变量

```bash
git clone https://github.com/huaichuan-li/ContentForge.git
cd ContentForge
```

在仓库根目录复制环境变量模板（默认即为开箱即用的 `LLM_MODE=mock` + `AUTO_SEED=true`）：

```bash
# macOS / Linux
cp .env.example .env
```

```powershell
# Windows PowerShell
Copy-Item .env.example .env
```

### 2. 启动后端（`uv` · 端口 `8000`）

```bash
cd backend
uv sync
uv run uvicorn app.main:app --reload --port 8000
```

首次启动会自动初始化 SQLite 数据库 `backend/data/contentforge.db` 并写入全套中文演示种子数据（5 个模板、5 个订阅源、8 条原始素材、4 条今日简报、5 篇不同状态的稿件：1 草稿、1 待审、1 可发、2 已发含好/差自评）。

- Swagger 交互文档：`http://localhost:8000/docs`
- 健康检查：`http://localhost:8000/api/v1/health`
- 运行代码检查与自动化测试：

```bash
cd backend
uv run ruff check .
uv run pytest
```

### 3. 启动前端（`npm` · 默认端口 `3000`）

新开一个终端窗口：

```bash
cd frontend
npm install
npm run dev
```

浏览器访问 `http://localhost:3000`（自动进入默认首屏 `/topics` 今日可写清单）。

> **端口说明**：为避开 Windows Hyper-V/WSL 偶发保留 `5173` 端口导致的 `EACCES` 冲突，前端默认监听 `3000` 端口；如需改回 `5173`（或自定义端口），启动前设置环境变量 `VITE_PORT=5173` 即可（如 `VITE_PORT=5173 npm run dev` 或 PowerShell `$env:VITE_PORT=5173; npm run dev`），后端默认 CORS 已同时放行 `3000` 与 `5173`。

- 类型检查与生产构建：

```bash
cd frontend
npx tsc --noEmit
npm run build
```

> **提示**：前端内置 `apiRequestWithFallback` 容错机制。即便后端未启动，左侧栏底部会提示「离线演示模式」并自动回退至内置 Mock 数据，方便前端独立调样式与交互。

---

## Mock 模式 vs 真实 LLM 切换

所有 AI 能力（素材聚类、爆款模板反向拆解、初稿生成、模板试写验证）统一经由 `backend/app/core/llm.py` 调度，只需修改根目录 `.env` 并重启后端即可无缝切换：

| 模式 | `.env` 配置 | 适用场景 |
| --- | --- | --- |
| **Mock 模式（默认）** | `LLM_MODE=mock` | 日常功能开发、前后端联调、自动化测试（CI）、无 Key 演示；确定性输出高质量中文结构化结果，严格绑定真实素材引用编号 |
| **真实 LLM 模式** | `LLM_MODE=openai`<br/>`LLM_API_KEY=sk-...`<br/>`LLM_BASE_URL=https://api.openai.com/v1`<br/>`LLM_MODEL=gpt-4o-mini` | 真实内容生产与提示词调优；支持任意 OpenAI-compatible 接口（OpenAI、DeepSeek、通义千问、豆包、硅基流动等） |

> 若 `LLM_MODE=openai` 时未填 Key、网络超时或接口异常，后端会记录 Warning 日志并自动优雅降级至 `MockLLMClient`，避免中断工作台编辑体验。

---

## 团队协作与技术文档导航

- **5 人协作规范与防冲突守则**：[`CONTRIBUTING.md`](./CONTRIBUTING.md)
- **完整系统架构、6 张表 Schema 与 API 契约**：[`docs/architecture.md`](./docs/architecture.md)
- **5 人模块责任矩阵与 MVP 验收清单**：[`docs/module-ownership.md`](./docs/module-ownership.md)
- **GitHub 代码审阅路由**：[`.github/CODEOWNERS`](./.github/CODEOWNERS)
- **环境变量模板**：[`.env.example`](./.env.example)
