import type {
  Article,
  Material,
  Source,
  Template,
  TopicBriefing,
} from '@/shared/types';

const TODAY = new Date().toISOString().slice(0, 10);

export const MOCK_SOURCES: Source[] = [
  {
    id: 1,
    name: 'OpenAI Official Blog',
    source_type: 'rss',
    url: 'https://openai.com/news/rss.xml',
    fetch_interval_minutes: 180,
    tags: ['大模型', '模型发布', 'Agent'],
    ip_topic: 'AI 提效实战派',
    weight: 10,
    is_active: true,
    last_fetched_at: `${TODAY}T08:15:00Z`,
    created_at: '2026-04-01T09:00:00Z',
    updated_at: `${TODAY}T08:15:00Z`,
  },
  {
    id: 2,
    name: 'Anthropic Research & News',
    source_type: 'rss',
    url: 'https://www.anthropic.com/news/rss.xml',
    fetch_interval_minutes: 240,
    tags: ['Agent', 'MCP', '编程助手'],
    ip_topic: 'AI 提效实战派',
    weight: 9,
    is_active: true,
    last_fetched_at: `${TODAY}T08:12:00Z`,
    created_at: '2026-04-01T09:10:00Z',
    updated_at: `${TODAY}T08:12:00Z`,
  },
  {
    id: 3,
    name: '少数派 · AI 效率工作流',
    source_type: 'rss',
    url: 'https://sspai.com/feed',
    fetch_interval_minutes: 360,
    tags: ['效率工具', '实测', '工作流'],
    ip_topic: 'AI 提效实战派',
    weight: 8,
    is_active: true,
    last_fetched_at: `${TODAY}T07:50:00Z`,
    created_at: '2026-04-02T10:00:00Z',
    updated_at: `${TODAY}T07:50:00Z`,
  },
  {
    id: 4,
    name: 'Hacker News · AI Frontpage',
    source_type: 'rss',
    url: 'https://hnrss.org/newest?q=LLM+OR+Agent',
    fetch_interval_minutes: 360,
    tags: ['开源', '工程实战', '开发者'],
    ip_topic: 'AI 提效实战派',
    weight: 7,
    is_active: true,
    last_fetched_at: `${TODAY}T07:30:00Z`,
    created_at: '2026-04-03T11:30:00Z',
    updated_at: `${TODAY}T07:30:00Z`,
  },
  {
    id: 5,
    name: '行业群聊 & 播客手动摘录通道',
    source_type: 'manual',
    url: '',
    fetch_interval_minutes: 1440,
    tags: ['一手观察', '手动录入', '选题插队'],
    ip_topic: 'AI 提效实战派',
    weight: 8,
    is_active: true,
    last_fetched_at: null,
    created_at: '2026-04-05T14:00:00Z',
    updated_at: '2026-04-05T14:00:00Z',
  },
  {
    id: 6,
    name: 'AIHOT · 数字生命卡兹克 AI 精选',
    source_type: 'rss',
    url: 'https://aihot.news/feed/full.xml',
    fetch_interval_minutes: 180,
    tags: ['AI', '大模型', '快讯', '产品', '精选'],
    ip_topic: 'AI 提效实战派',
    weight: 9,
    is_active: true,
    last_fetched_at: `${TODAY}T08:00:00Z`,
    created_at: '2026-04-06T09:00:00Z',
    updated_at: `${TODAY}T08:00:00Z`,
  },
];

export const MOCK_MATERIALS: Material[] = [
  {
    id: 101,
    source_id: 2,
    title: 'MCP 协议生态突破 3000 个连接器，企业内部工作流自动化门槛大幅下降',
    url: 'https://www.anthropic.com/news/mcp-ecosystem-3000-connectors',
    summary:
      '社区维护的 MCP Server 数量在半年内突破 3000 个，覆盖飞书、Notion、PostgreSQL、GitHub 与浏览器自动化，使个人与小团队无需写胶水代码即可拼装 Agent 工作流。',
    content:
      'Model Context Protocol（MCP）发布半年后，官方与社区目录中可用连接器已超过 3000 个。与早期的 Function Calling 定制开发不同，标准化的 Tool/Resource 协议让同一个桌面端或 IDE 代理可以直接读写多维表格、检索本地文档、执行 SQL 与触发工单。多家中小团队反馈，原本需要 2 周开发的内部机器人，如今通过组合现成 MCP Server 仅需 1 天即可跑通。不过安全与权限边界仍是最大痛点：过度授权的本地文件系统和数据库写入能力导致多起误删事故，因此“只读优先 + 关键动作二次确认”正在成为一线落地的默认规范。',
    source_name: 'Anthropic Research & News',
    tags: ['MCP', 'Agent', '工作流'],
    published_at: `${TODAY}T06:20:00Z`,
    fetched_at: `${TODAY}T08:12:00Z`,
    is_manual: false,
  },
  {
    id: 102,
    source_id: 4,
    title: '一线开发者复盘：为什么我放弃了全自动 Multi-Agent，回归“人机半自动流水线”',
    url: 'https://news.ycombinator.com/item?id=43910211',
    summary:
      'HN 热帖引发 600+ 评论：作者在真实生产环境中测试多智能体全自动闭环两周后，发现错误级联放大与调试黑盒导致返工时间超过手工编写，最终改为 3 个带人工检查点的轻量环节。',
    content:
      '这位独立开发者在长文中贴出了两周的 Token 账单与返工日志。他最初设计了 5 个串联 Agent，期望从需求文档全自动交付上线代码与发布推文。实际运行 47 次任务后，端到端无需返工的成功率仅为 19%。核心问题在于上游一个微小幻觉会被下游 Agent 当作确定事实不断放大，最后产出一份看似专业实则事实错误的结果。改为“AI 负责收集与初稿 + 人工在关键卡点 10 分钟审核 + AI 执行格式化导出”后，整体耗时反而下降了 58%，内容准确率提升至 95% 以上。',
    source_name: 'Hacker News · AI Frontpage',
    tags: ['Agent', '工程实战', '观点'],
    published_at: `${TODAY}T05:10:00Z`,
    fetched_at: `${TODAY}T07:30:00Z`,
    is_manual: false,
  },
  {
    id: 103,
    source_id: 1,
    title: '推理模型 API 价格再降 60%，长上下文缓存让批量内容整理成本逼近零',
    url: 'https://openai.com/news/reasoning-api-price-drop',
    summary:
      '新一轮推理模型定价下调并开放 Prompt Caching 自动命中，百万 Token 重复前缀计费降低 75%，对每日 RSS 聚类、结构化摘要等高频批处理场景极为友好。',
    content:
      '最新公告显示，新一代轻量推理模型输入成本下调 60%，配合自动上下文缓存机制，固定系统提示词与模板约束部分可享受 75% 折扣。按一个日更 1 篇的图文内容团队测算：每天抓取 80 条资讯、聚类生成 5 条选题简报、再按固定骨架生成 2 版初稿，全月 API 费用已降至不到 30 元人民币。这意味着中台搭建的瓶颈已经彻底从“模型贵不贵”转移到“模板资产够不够稳、事实约束严不严”。',
    source_name: 'OpenAI Official Blog',
    tags: ['大模型', '成本', '工作流'],
    published_at: `${TODAY}T04:00:00Z`,
    fetched_at: `${TODAY}T08:15:00Z`,
    is_manual: false,
  },
  {
    id: 104,
    source_id: 3,
    title: '实测 4 款本地知识库 + 语音闪念工具：从碎片灵感到公众号成稿谁最快？',
    url: 'https://sspai.com/post/98412',
    summary:
      '横向对比 Obsidian + Copilot、Notion AI、Flomo 联动与自建轻量 SQLite 中台，给出从收集素材到微信排版的真实分钟级耗时拆解。',
    content:
      '测评团队选取了同一组 6 篇行业资料，在 4 套工具流中分别完成“选题提炼 -> 拟定大纲 -> 写完 1800 字图文 -> 排版进公众号后台”的全流程。结果显示：通用笔记软件虽然收藏方便，但在“强制引用原文防编造”和“一键复刻历史爆款结构”两步上几乎全靠人肉复制粘贴，平均耗时 115 分钟；而将“信息源去重 + 模板骨架固定 + 左右对照溯源编辑”整合后的专用工作台，平均可在 28 分钟内改到可发状态，提效集中在减少上下文切换与核对事实的时间。',
    source_name: '少数派 · AI 效率工作流',
    tags: ['效率工具', '实测', '工作流'],
    published_at: `${TODAY}T02:30:00Z`,
    fetched_at: `${TODAY}T07:50:00Z`,
    is_manual: false,
  },
  {
    id: 105,
    source_id: 4,
    title: '开源项目 LocalRAG-Lite 发布 v2.0：单文件 SQLite 实现毫秒级标题指纹去重',
    url: 'https://github.com/localrag-lite/releases/v2.0',
    summary:
      '面向个人创作者的轻量素材引擎放弃重型向量库，仅靠 SQLite + URL 哈希 + 标题相似度即可解决 90% 的热点重复抓取问题。',
    content:
      'LocalRAG-Lite v2.0 维护者在发布说明中指出，日均抓取量在 500 条以内的个人或小团队内容中台完全不需要部署 Elasticsearch 或独立向量数据库。通过规范化 URL 哈希拦截完全重复链接，再对近 72 小时标题做字符指纹与相似度比对（阈值 0.85），即可过滤绝大多数媒体通稿转发，且全库备份只需拷贝一个 .db 文件。',
    source_name: 'Hacker News · AI Frontpage',
    tags: ['开源', '效率工具', '工程实战'],
    published_at: `${TODAY}T01:45:00Z`,
    fetched_at: `${TODAY}T07:30:00Z`,
    is_manual: false,
  },
  {
    id: 106,
    source_id: 5,
    title: '某垂直科技号主编分享：公众号打开率回暖的 3 个共性——真案例、短段落、反共识开头',
    url: 'https://mp.weixin.qq.com/s/demo-editor-sharing-2026',
    summary:
      '手动摘录自内容运营闭门会：算法推荐比重上升后，纯搬运快讯点击率腰斩，但“具体数字开头 + 2个真实踩坑细节 + 明确行动清单”的实战拆解文章分享率翻倍。',
    content:
      '闭门会上多位日更公众号主编达成一致：2026 年读者对“AI 味空洞总结”已形成强烈免疫，像“总而言之”“不难发现”“赋能千行百业”这类套话会直接拉低完读率。相反，具备三点特征的图文表现显著更好：第一，前 150 字直接抛一个带数字的反常识结论或真实翻车现场；第二，每个论点都附带可查证的一手来源或亲测截图数据；第三，结尾不喊口号，只给一个读者 5 分钟内就能照抄的检查清单或行动建议。',
    source_name: '行业群聊 & 播客手动摘录通道',
    tags: ['一手观察', '爆款方法论', '手动录入'],
    published_at: `${TODAY}T03:00:00Z`,
    fetched_at: `${TODAY}T08:00:00Z`,
    is_manual: true,
  },
  {
    id: 107,
    source_id: 3,
    title: '深度评测 Claude Code 与 Cursor Agent 模式：写 5 模块全栈原型的真实分工边界',
    url: 'https://sspai.com/post/98455',
    summary:
      '在同一份产品需求文档下实测两款 AI 编程代理，总结“清晰目录边界 + 契约先行”如何让并行协作几乎零冲突。',
    content:
      '实测发现，AI 编程工具最大的效率损耗并不在于单文件代码生成速度，而在于多人/多任务并发修改共享配置文件引起的合并冲突。一旦提前锁定数据库 Schema 与 API 契约、把核心壳子与独立业务模块拆成互不重叠的目录，无论是 5 人团队还是多 Agent 协作，交付速度都能稳定提升 3 倍以上。',
    source_name: '少数派 · AI 效率工作流',
    tags: ['编程助手', '实测', 'Agent'],
    published_at: `${TODAY}T01:10:00Z`,
    fetched_at: `${TODAY}T07:50:00Z`,
    is_manual: false,
  },
  {
    id: 108,
    source_id: 1,
    title: '行业观察：AI 内容泛滥时代，“事实可溯源”正在成为个人 IP 最稀缺的信任护城河',
    url: 'https://openai.com/news/provenance-in-ai-publishing',
    summary:
      '多份媒体信任度调研显示，标注明确信息来源与核查依据的深度图文，读者收藏率比无出处 AI 汇总高出 2.4 倍。',
    content:
      '随着自动生成资讯充斥信息流，读者的注意力筛选机制发生了本质变化——从“看谁发得快”转向“看谁说得准、敢给出处”。创作者在成稿环节保留原始出处编号并逐条核对关键数字，虽然多花 5 分钟，却能建立长期账号口碑，避免因一次AI胡编数据透支整个 IP 信用。',
    source_name: 'OpenAI Official Blog',
    tags: ['大模型', 'IP运营', '观点'],
    published_at: `${TODAY}T00:40:00Z`,
    fetched_at: `${TODAY}T08:15:00Z`,
    is_manual: false,
  },
];

export const MOCK_TEMPLATES: Template[] = [
  {
    id: 1,
    name: 'AI 热点 3 分钟快评骨架',
    category: 'quick_comment',
    target_ip: 'AI 提效实战派',
    status: 'active',
    title_formulas: [
      '【事件对象】刚发布的【关键动作】，为什么会直接改写【受众场景】？',
      '别只看热闹：【核心数字】背后，【热点事件】真正值钱的 3 个变化',
      '【热点对象】突然降价/更新：普通人今天就能用上的 2 个实战红利',
    ],
    opening_hook: {
      hook_type: '反常识数字 / 结论先行',
      writing_instruction:
        '前 120 字内必须给出 1 个来自原始素材的硬核数字或直接影响，先亮明判断再交代事件背景，禁止寒暄铺垫。',
      suggested_words: 130,
    },
    argument_slots: [
      {
        slot_name: '发生了什么（30 秒极速还原）',
        progression_logic: '事实锚定 -> 去除公关辞令',
        writing_guidance: '用 3 条短句提炼一手素材中的核心变化，每条必须附带 [n] 引用出处。',
      },
      {
        slot_name: '真正被低估的底层变化',
        progression_logic: '表象 -> 成本/门槛/工作流拐点',
        writing_guidance: '对比更新前后的真实投入产出，指出对个人或小团队最实在的影响。',
      },
      {
        slot_name: '今天就能落地的 2 个动作',
        progression_logic: '判断 -> 可执行清单',
        writing_guidance: '给出具体到工具或配置项的行动建议，拒绝空泛宏观预测。',
      },
    ],
    case_citation_rules:
      '每个核心事实与数字必须标注 [1][2] 对应原始素材，严禁编造未出现的性能数据或价格。',
    ending_action: '用一句犀利小结收尾，并引导读者在评论区回复具体使用场景领取配置清单。',
    tone_style: '克制、利落、像一线实战同行在茶水间快速同步干货；多用短句与清晰分段。',
    forbidden_words: ['颠覆时代', '震惊全网', '赋能千行百业', '总而言之', '不难发现'],
    case_preferences: '优先引用具体费用测算、耗时前后对比、中小团队真实踩坑细节。',
    extraction_rationale:
      '拆解自近 30 天高打开率行业快评：读者的耐心窗口仅 15 秒，结论前置 + 3 段极简递进能显著拉高完读率。',
    source_article_id: null,
    created_at: '2026-04-01T10:00:00Z',
    updated_at: '2026-04-10T09:00:00Z',
  },
  {
    id: 2,
    name: '爆款案例深度拆解骨架',
    category: 'deep_dive',
    target_ip: 'AI 提效实战派',
    status: 'active',
    title_formulas: [
      '拆解【核心现象】：为什么【90% 的做法】会失败，而这套【方法】效率翻倍？',
      '从【痛点耗时】压缩到【目标耗时】：我是如何重构【工作流名称】的？',
      '实测复盘：【案例对象】跑通闭环的 3 个关键设计，个个都能直接抄作业',
    ],
    opening_hook: {
      hook_type: '真实痛点场景 + 前后反差',
      writing_instruction:
        '先描绘读者每天都会遇到的真实卡点（如耗时过长/返工严重），紧接着抛出拆解对象的量化反差结果。',
      suggested_words: 160,
    },
    argument_slots: [
      {
        slot_name: '误区诊断：为什么常规做法跑不通',
        progression_logic: '直觉方案 -> 暴露隐性瓶颈',
        writing_guidance: '结合一手复盘案例，点破大家常踩的结构性坑点，引发共鸣。',
      },
      {
        slot_name: '核心机制拆解（骨皮分离）',
        progression_logic: '拆分 3 个关键模块 -> 逐一说明取舍逻辑',
        writing_guidance: '重点讲清“为什么这样设计”以及“刻意不做什么”，穿插素材事实 [n]。',
      },
      {
        slot_name: '复用边界与防踩坑清单',
        progression_logic: '适用条件 -> 风险红线',
        writing_guidance: '诚实说明该方法在什么场景下会失效，提升专业可信度。',
      },
      {
        slot_name: '30 分钟最小启动路径',
        progression_logic: '理论 -> 立即上手步骤',
        writing_guidance: '列出 1-2-3 步最小可行改造方案，让读者看完立刻能试。',
      },
    ],
    case_citation_rules:
      '正文至少引用 2 个独立素材交叉验证，所有耗时、成功率、成本数字必须来自左栏素材原句。',
    ending_action: '总结一句方法论金句，邀请读者收藏并在周末按清单实操。',
    tone_style: '冷静、有条理、重因果推导；用工程师式的克制口吻讲透业务本质。',
    forbidden_words: ['弯道超车', '降维打击', '一夜暴富', '神器', '史诗级'],
    case_preferences: '偏爱带真实复盘日志、失败率统计、架构取舍对比的深度案例。',
    extraction_rationale:
      '深度长文的核心是“先破误区，再给可迁移骨架”。4 段式结构兼顾信息密度与阅读节奏。',
    source_article_id: 201,
    created_at: '2026-04-02T10:00:00Z',
    updated_at: '2026-04-12T15:20:00Z',
  },
  {
    id: 3,
    name: 'AI 工具实战评测骨架',
    category: 'tool_review',
    target_ip: 'AI 提效实战派',
    status: 'active',
    title_formulas: [
      '硬核横评【N】款【工具品类】：别被宣传图骗了，真实工作流只有这 1 套能打',
      '实测【工具名】一周：耗时从【X】降到【Y】，但它这 2 个硬伤劝退不少人',
      '【场景】提效工具怎么选？基于同一组任务的分钟级实测报告',
    ],
    opening_hook: {
      hook_type: '统一测试基准 + 直接给结论',
      writing_instruction:
        '开篇 150 字说明测试任务、样本与评判维度，直接亮出“适合谁、不适合谁”的首屏结论，拒绝吊胃口。',
      suggested_words: 150,
    },
    argument_slots: [
      {
        slot_name: '测试基准与真实场景设定',
        progression_logic: '界定任务 -> 杜绝纸上谈兵',
        writing_guidance: '清晰交代测试材料、步骤边界和评价指标（耗时/准确率/切换成本）。',
      },
      {
        slot_name: '核心环节横向表现拆解',
        progression_logic: '分环节对比 -> 锁定最大提效杠杆',
        writing_guidance: '引用实测数据 [n]，重点讲差距真正拉开在哪一个环节。',
      },
      {
        slot_name: '坦诚吐槽：明显短板与隐形成本',
        progression_logic: '亮点之外 -> 暴露真实门槛',
        writing_guidance: '至少指出 2 个真实限制（学习成本、安全边界或维护负担）。',
      },
    ],
    case_citation_rules:
      '评测耗时与表现对比必须严格取自素材实测记录，禁止自行补充未测试过的工具结论。',
    ending_action: '给出一张文字版“按角色选型建议”，引导读者按自身高频痛点对号入座。',
    tone_style: '客观、坦诚、敢说缺点；像替朋友把关采购的资深效率玩家。',
    forbidden_words: ['吊打', '最强', '彻底替代', '闭眼冲', '天花板'],
    case_preferences: '优先采用分钟级耗时对比、同题实测、真实成本明细。',
    extraction_rationale:
      '工具类文章读者最反感软广，“先定基准 + 敢讲缺点 + 按人选型”最容易赢得收藏与转发。',
    source_article_id: null,
    created_at: '2026-04-03T10:00:00Z',
    updated_at: '2026-04-11T11:00:00Z',
  },
  {
    id: 4,
    name: '行业争议观点对垒骨架',
    category: 'opinion_clash',
    target_ip: 'AI 提效实战派',
    status: 'active',
    title_formulas: [
      '全网都在吹【主流观点】，但我实测后认为【反方判断】才是真相',
      '【A 路线】vs【B 路线】：为什么 80% 的小团队选错了方向？',
      '泼一盆冷水：关于【争议话题】，大多数人忽略了最致命的前提',
    ],
    opening_hook: {
      hook_type: '冲突设问 / 鲜明立场对撞',
      writing_instruction:
        '把当下最热的主流共识与一线真实反例摆在同一段，制造认知张力，明确亮出作者立场。',
      suggested_words: 140,
    },
    argument_slots: [
      {
        slot_name: '正方共识为什么听起来很有道理',
        progression_logic: '先替对方把话说透 -> 避免稻草人谬误',
        writing_guidance: '客观还原主流观点的合理前提，让支持者也能读下去。',
      },
      {
        slot_name: '一线现实为何给出相反答案',
        progression_logic: '引入真实反例 [n] -> 拆穿隐藏假设',
        writing_guidance: '用具体返工率、信任损耗或运维事故说明为什么理想很丰满。',
      },
      {
        slot_name: '我的折中判断与行动原则',
        progression_logic: '非黑即白 -> 给出可落地的判断框架',
        writing_guidance: '提出更具操作性的“人机分工边界”，落回实用价值。',
      },
    ],
    case_citation_rules:
      '正反双方论据均需有真实素材支撑 [n]，观点可以犀利但事实不能夸张失真。',
    ending_action: '抛出一个具体二选一问题，邀请读者在评论区站队分享真实经验。',
    tone_style: '有锋芒但不情绪化，讲究证据与逻辑自洽，拒绝标题党式互喷。',
    forbidden_words: ['智商税', '割韭菜', '彻底凉了', '笑死', '必须淘汰'],
    case_preferences: '偏爱工程师实战复盘、行业主编一手调研、带真实样本量的争议讨论。',
    extraction_rationale:
      '观点对垒最容易引发评论区互动，关键在于“先给对方公允还原，再用硬数据反转”。',
    source_article_id: null,
    created_at: '2026-04-04T10:00:00Z',
    updated_at: '2026-04-14T16:40:00Z',
  },
  {
    id: 5,
    name: '从爆文提炼 · 反共识工作流复盘骨架',
    category: 'deep_dive',
    target_ip: 'AI 提效实战派',
    status: 'draft_pending',
    title_formulas: [
      '我砍掉了【复杂方案】，改用【极简 3 步法】后，【核心指标】反升【X%】',
      '做了【N】次失败实验后发现：【领域】提效的关键根本不是堆工具',
    ],
    opening_hook: {
      hook_type: '自曝翻车数字 + 反转收获',
      writing_instruction:
        '以第一人称交代一次真实投入但效果惨淡的尝试（附具体次数/成功率），迅速转折到精简后的收益。',
      suggested_words: 150,
    },
    argument_slots: [
      {
        slot_name: '过度工程化的翻车现场',
        progression_logic: '展示原方案复杂度 -> 摆出真实失败数据',
        writing_guidance: '避免泛泛而谈，聚焦 1 个最具代表性的级联错误过程。',
      },
      {
        slot_name: '做减法后的 3 个关键卡点',
        progression_logic: '删繁就简 -> 保留高杠杆人工检查点',
        writing_guidance: '讲清哪几步交给 AI、哪几步必须人工拍板，形成可复制 SOP。',
      },
      {
        slot_name: '一周试跑后的真实体感变化',
        progression_logic: '耗时变化 -> 质量稳定性验证',
        writing_guidance: '给出一组可核验的前后对比指标与注意事项。',
      },
    ],
    case_citation_rules:
      '必须保留原始复盘中的关键样本数与比例数据 [n]，不得凭空拔高提效百分比。',
    ending_action: '附一份 3 项自查表，帮读者判断自己的工作流是否过度复杂。',
    tone_style: '真诚、克制、重一手复盘质感，像给同行看真实实验记录。',
    forbidden_words: ['革命性', '颠覆', '躺赚', '完美解决'],
    case_preferences: '优先采纳带具体任务次数、返工记录和前后耗时对比的实操样本。',
    extraction_rationale:
      'AI 反向拆解自历史高赞爆文 #201：高分享率核心源于“先自曝 19% 成功率翻车，再给极简减法方案”的强真实感骨架，已自动去内容化抽离具体业务词。',
    source_article_id: 201,
    created_at: `${TODAY}T07:00:00Z`,
    updated_at: `${TODAY}T07:00:00Z`,
  },
];

export const MOCK_TOPICS: TopicBriefing[] = [
  {
    id: 1,
    title: 'Multi-Agent 祛魅：为什么越来越多实战派退回“人机半自动流水线”？',
    one_line_summary:
      'HN 热帖实测全自动 5-Agent 链路成功率仅 19%，叠加行业对“事实可溯源”的强需求，带人工检查点的半自动工作流成为新主流。',
    why_worth_writing:
      '完美契合「AI 提效实战派」反焦虑、重落地的调性，既有硬核返工数据，又有极强观点讨论度。',
    source_count: 2,
    heat_score: 94,
    timeliness_score: 91,
    relevance_score: 96,
    recommended_template_id: 4,
    recommended_template_name: '行业争议观点对垒骨架',
    status: 'starred',
    is_manual: false,
    merged_from_ids: [],
    briefing_date: TODAY,
    materials: [MOCK_MATERIALS[1], MOCK_MATERIALS[7]],
    created_at: `${TODAY}T08:30:00Z`,
    updated_at: `${TODAY}T08:30:00Z`,
  },
  {
    id: 2,
    title: 'MCP 连接器破 3000 + 推理 API 再降 60%：小团队搭建 AI 中台的成本拐点已至',
    one_line_summary:
      'MCP 生态解决“连得上”，推理缓存降价 75% 解决“用得起”，日更图文团队全月模型成本压到 30 元以内，竞争焦点转向模板与权限边界。',
    why_worth_writing:
      '两条重磅更新叠加出现明确成本拐点，读者最关心“今天就能用上什么红利”和“如何避开权限误删坑”。',
    source_count: 2,
    heat_score: 90,
    timeliness_score: 95,
    relevance_score: 92,
    recommended_template_id: 1,
    recommended_template_name: 'AI 热点 3 分钟快评骨架',
    status: 'pending',
    is_manual: false,
    merged_from_ids: [],
    briefing_date: TODAY,
    materials: [MOCK_MATERIALS[0], MOCK_MATERIALS[2]],
    created_at: `${TODAY}T08:31:00Z`,
    updated_at: `${TODAY}T08:31:00Z`,
  },
  {
    id: 3,
    title: '从 115 分钟压缩到 28 分钟：4 套个人内容工作流实测与极简架构拆解',
    one_line_summary:
      '少数派实测对比通用笔记软件与专用图文工作台，结合 LocalRAG-Lite 弃用向量库回归 SQLite 去重的趋势，揭示“少切换、强溯源”才是提效核心。',
    why_worth_writing:
      '强实测数据 + 清晰分钟级耗时对比，极易引发创作者群体收藏转发，适合用工具评测或深度拆解骨架成稿。',
    source_count: 2,
    heat_score: 85,
    timeliness_score: 84,
    relevance_score: 95,
    recommended_template_id: 3,
    recommended_template_name: 'AI 工具实战评测骨架',
    status: 'drafted',
    is_manual: false,
    merged_from_ids: [],
    briefing_date: TODAY,
    materials: [MOCK_MATERIALS[3], MOCK_MATERIALS[4]],
    created_at: `${TODAY}T08:32:00Z`,
    updated_at: `${TODAY}T09:05:00Z`,
  },
  {
    id: 4,
    title: '公众号打开率回暖背后的 3 个硬共性：去 AI 味、强溯源与可执行清单',
    one_line_summary:
      '结合一线主编闭门分享与多 Agent 协作实测，拆解为什么 2026 年内容账号必须把“模板骨架”与“一手事实”硬隔离。',
    why_worth_writing:
      '直接回应内容创作者最焦虑的“AI 味掉粉”问题，来自手动摘录的一手观察稀缺度高。',
    source_count: 2,
    heat_score: 81,
    timeliness_score: 86,
    relevance_score: 89,
    recommended_template_id: 2,
    recommended_template_name: '爆款案例深度拆解骨架',
    status: 'selected',
    is_manual: true,
    merged_from_ids: [],
    briefing_date: TODAY,
    materials: [MOCK_MATERIALS[5], MOCK_MATERIALS[6]],
    created_at: `${TODAY}T08:40:00Z`,
    updated_at: `${TODAY}T08:40:00Z`,
  },
];

export const MOCK_ARTICLES: Article[] = [
  {
    id: 201,
    topic_id: 3,
    template_id: 2,
    topic_title: MOCK_TOPICS[2].title,
    template_name: '爆款案例深度拆解骨架',
    template_category: 'deep_dive',
    title: '从 115 分钟压缩到 28 分钟：我是如何重构个人公众号图文生产线的？',
    title_options: [
      '从 115 分钟压缩到 28 分钟：我是如何重构个人公众号图文生产线的？',
      '拆解 4 套内容工具流：为什么 90% 的 AI 写作越写越慢，而极简工作台提效 4 倍？',
      '实测复盘：抛弃重型向量库后，这套单文件图文流水线的 3 个关键设计',
    ],
    outline: [
      '开篇：同一组 6 篇素材，为什么通用笔记软件花了 115 分钟？',
      '误区诊断：真正耗时的不是“打字”，而是反复切窗口与核对 AI 编造',
      '核心机制：去重素材池 + 骨皮分离模板 + 左右对照溯源',
      '30 分钟最小启动路径：创作者本周就能照抄的 3 个动作',
    ],
    content_markdown: `很多人以为用上大模型写公众号，效率就能立刻提升 10 倍。但一线实测给出的数字却很泼冷水：面对同一组 6 篇行业资料，用传统笔记软件叠加通用 AI 插件走完“选题—写稿—核对—排版”，平均依然要花掉 **115 分钟** [1]。

问题根本不在模型吐字不够快，而在整个流程缺少“事实约束”与“结构复用”。

## 一、误区诊断：你省下的写字时间，全赔在了返工和切窗口里

用通用聊天框写长文，创作者每天都在重复三件低效劳动：
1. 在十几个网页、RSS 和微信收藏之间来回拷贝，同一条热点通稿看三遍；
2. 每次都要重新写一大段提示词，结果今天写得像新闻联播，明天又满屏 AI 套话；
3. 最致命的是，初稿生成后不敢直接发——因为你根本不知道里面的数字是真实出处，还是模型顺手编的，逐句回查反而比自己写更累。

在近期同题实测中，把“素材去重、固定骨架、左右对照溯源编辑”收拢到同一个工作台后，单篇 1800 字图文从选题到改至可发的平均耗时直接降到了 **28 分钟** [1]。

## 二、核心机制：把“轻工具”做到极致，而不是堆复杂架构

开源项目 LocalRAG-Lite v2.0 给出了一条非常清醒的工程建议：日均抓取量在 500 条以内的个人或小团队内容库，根本不需要部署重型向量数据库 [2]。仅靠单文件 SQLite 配合 URL 哈希和 0.85 阈值的标题相似度比对，就能拦截 90% 以上的重复通稿 [2]。

把这套思路迁移到图文生产中，真正管用的只有三条硬原则：
- **模板只管结构，不塞旧内容**：把标题公式、开头钩子与论点推进固定下来，风格和禁用词单独管控；
- **素材只供事实，严禁纯编**：所有关键数字和案例都在正文标出 \`[1]\` \`[2]\` 溯源编号，点击即可定位左栏原文核验；
- **保留人工 20 分钟精修位**：不追求“全自动一键发布”，让 AI 稳稳交付 75 分初稿，人把精力花在最值钱的个人判断上。

## 三、本周就能照抄的 30 分钟最小启动路径

1. **砍掉冗余收藏源**：只保留 5 个高信噪比 RSS 源 + 1 个手动录入兜底入口，开启自动去重 [2]。
2. **沉淀 3–4 套高频骨架**：从你过去数据最好的 2 篇历史文章里反向拆解结构，试写 1 次不跑偏再启用。
3. **成稿后强制留痕复盘**：每发完一篇，花 30 秒填上发布链接、自评标签和一句复盘，按周淘汰表现差的模板。

写图文不是拼谁的工具链更炫酷，而是拼谁能每周稳定交出 5 篇事实扎实、有自己判断的好稿子。把这套检查清单收藏下来，周末先精简你的第一个写作环节吧。`,
    citations: [
      {
        ref_index: 1,
        material_id: 104,
        title: MOCK_MATERIALS[3].title,
        url: MOCK_MATERIALS[3].url,
        source_name: MOCK_MATERIALS[3].source_name,
        snippet: '通用笔记软件平均耗时 115 分钟，而整合去重、模板骨架与左右溯源编辑的专用工作台平均 28 分钟可改到可发状态。',
      },
      {
        ref_index: 2,
        material_id: 105,
        title: MOCK_MATERIALS[4].title,
        url: MOCK_MATERIALS[4].url,
        source_name: MOCK_MATERIALS[4].source_name,
        snippet: '日均抓取量 500 条以内无需重型向量库，URL 哈希 + 0.85 阈值标题指纹去重即可过滤绝大多数重复通稿。',
      },
    ],
    personal_viewpoint: '少折腾重型 RAG 和全自动 Agent，创作者提效 80% 来自“去重 + 模板骨皮分离 + 一键核验出处”。',
    status: 'published',
    publish_url: 'https://mp.weixin.qq.com/s/contentforge-workflow-28min',
    self_rating: 'good',
    review_note: '完读率 62%、收藏转发比创本月新高，115分钟 vs 28分钟的反差开头非常抓人，建议送回模板库提炼！',
    generation_count: 2,
    created_at: '2026-04-12T09:00:00Z',
    updated_at: '2026-04-12T18:30:00Z',
  },
  {
    id: 202,
    topic_id: 2,
    template_id: 1,
    topic_title: MOCK_TOPICS[1].title,
    template_name: 'AI 热点 3 分钟快评骨架',
    template_category: 'quick_comment',
    title: 'MCP 连接器破 3000 + 推理 API 再降 60%：日更图文团队的月成本已跌破 30 元',
    title_options: [
      'MCP 连接器破 3000 + 推理 API 再降 60%：日更图文团队的月成本已跌破 30 元',
      '别只看热闹：3000 个连接器与 75% 缓存折扣背后，小团队迎来的 3 个实战红利',
      '推理模型再降价：普通创作者今天就能落地的 2 个 AI 中台省钱技巧',
    ],
    outline: [
      '结论先行：月成本不到 30 元，小团队 AI 中台的算力门槛彻底消失',
      '30 秒还原：MCP 生态扩张 + Prompt Caching 降价 75%',
      '被低估的变化：瓶颈从“买不起 API”转移到“权限边界与模板质量”',
      '今天可落地的 2 个实战动作',
    ],
    content_markdown: `如果你还在犹豫自建内容中台的 API 账单会不会爆表，最新两组数据基本可以打消顾虑：新一轮推理模型输入价格下调 **60%**，叠加自动上下文缓存的 **75%** 折扣后，一个日更团队全月批量聚类和写初稿的模型成本已经压到 **30 元人民币以内** [2]。

与此同时，MCP 生态里的社区连接器突破了 **3000 个**，原本需要两周写胶水代码的内部自动化流程，现在一天就能拼出来 [1]。

## 一、发生了什么（30 秒极速还原）
- **连接层标准化**：MCP 已覆盖飞书、Notion、数据库与浏览器自动化，中小团队无需反复手写适配脚本 [1]。
- **推理层白菜价**：固定系统提示词和模板结构能够自动命中前缀缓存，高频批处理边际成本逼近零 [2]。
- **安全边界浮现**：因本地文件和数据库权限给得太宽，社区已出现多起 Agent 误删事故，“只读优先 + 关键写入二次确认”成为新默认规范 [1]。

## 二、真正被低估的拐点
算力便宜之后，大家很快会发现：谁的模型更贵不再是护城河，**谁把业务骨架沉淀得更稳、事实核查做得更严**，谁的内容才不会淹没在同质化 AI 流水线里。

## 三、今天就能落地的 2 个动作
1. 把重复使用的长模板提示词放到请求最前面，最大化吃满 75% 缓存折扣 [2]。
2. 给任何接入工作流的 MCP 工具先开只读权限，发布、删库、对外发送一律保留人工确认卡点 [1]。

评论区聊聊：你现在每个月花在 AI API 上的实际费用是多少？`,
    citations: [
      {
        ref_index: 1,
        material_id: 101,
        title: MOCK_MATERIALS[0].title,
        url: MOCK_MATERIALS[0].url,
        source_name: MOCK_MATERIALS[0].source_name,
        snippet: 'MCP 连接器突破 3000 个，2 周开发缩短至 1 天，同时过度授权导致误删事故频发，只读优先+二次确认成规范。',
      },
      {
        ref_index: 2,
        material_id: 103,
        title: MOCK_MATERIALS[2].title,
        url: MOCK_MATERIALS[2].url,
        source_name: MOCK_MATERIALS[2].source_name,
        snippet: '推理模型输入降价 60%，前缀缓存降价 75%，日更图文团队全月 API 费用不到 30 元。',
      },
    ],
    personal_viewpoint: 'API 降价后，内容中台的真正壁垒不再是算力，而是安全边界和模板资产。',
    status: 'published',
    publish_url: 'https://mp.weixin.qq.com/s/mcp-3000-api-cost-30rmb',
    self_rating: 'good',
    review_note: '快讯响应及时，30元月成本测算非常具体，互动评论 40+，模板 #1 表现稳定。',
    generation_count: 1,
    created_at: '2026-04-13T10:15:00Z',
    updated_at: '2026-04-13T19:00:00Z',
  },
  {
    id: 203,
    topic_id: 1,
    template_id: 4,
    topic_title: MOCK_TOPICS[0].title,
    template_name: '行业争议观点对垒骨架',
    template_category: 'opinion_clash',
    title: '全网都在吹全自动 Multi-Agent，但我看到 19% 成功率后劝你立刻刹车',
    title_options: [
      '全网都在吹全自动 Multi-Agent，但我看到 19% 成功率后劝你立刻刹车',
      '全自动 vs 半自动流水线：为什么 80% 的小团队在 Agent 上选错了方向？',
      '泼一盆冷水：Multi-Agent 落地最大的坑，是忽略了错误级联放大',
    ],
    outline: [
      '冲突开场：47 次真实任务仅 19% 无需返工',
      '正方共识：多智能体分工听起来为什么很诱人',
      '一线现实：上游一个幻觉，下游放大成灾难 + 信任损耗',
      '折中原则：AI 做收集与初稿，人把守 2 个关键检查点',
    ],
    content_markdown: `过去半年，几乎所有 AI 演示视频都在鼓吹“全自动 Multi-Agent 一键跑完全流程”。但最近 HN 上一篇带着真实账单的复盘长文直接撕开了滤镜：作者跑了 **47 次真实任务**，5 个串联 Agent 端到端无需返工的成功率只有 **19%** [1]。

更扎心的是，去掉全自动幻想、改成“人机半自动流水线”后，他的整体交付耗时反而下降了 **58%** [1]。

## 一、全自动方案为什么听起来如此诱人？
把调研、大纲、撰稿、校对、排版拆给 5 个 Agent 接力，从演示视角看极其优雅——仿佛人只要点一下按钮就能坐等收成。

## 二、一线现实为何给出相反答案？
问题出在**错误级联放大**。上游 Agent 只要编造了一个不存在的数据，下游 4 个 Agent 就会把它当成铁打的事实继续推理润色，最终生成一篇“读起来很顺、查起来全错”的危险稿件 [1]。而在内容泛滥的今天，读者对出处的敏感度远超想象：多份调研表明，明确标注可靠出处的文章，收藏率比无来源汇总高出 **2.4 倍** [2]。

## 三、更务实的折中边界
别追求 100% 无人驾驶，先跑通 **80% AI 提效 + 20% 人工把关**：让 AI 负责抓取、聚类与带引用初稿，人只在“拍板选题”和“核验引用并加个人观点”两个卡点介入。

你目前的日常工作里，更倾向全自动 Agent，还是带人工审核的半自动流水线？评论区站队聊聊。`,
    citations: [
      {
        ref_index: 1,
        material_id: 102,
        title: MOCK_MATERIALS[1].title,
        url: MOCK_MATERIALS[1].url,
        source_name: MOCK_MATERIALS[1].source_name,
        snippet: '47 次任务端到端无需返工成功率仅 19%，改为带人工检查点的半自动流水线后耗时反降 58%。',
      },
      {
        ref_index: 2,
        material_id: 108,
        title: MOCK_MATERIALS[7].title,
        url: MOCK_MATERIALS[7].url,
        source_name: MOCK_MATERIALS[7].source_name,
        snippet: '标注明确信息来源与核查依据的深度图文，读者收藏率比无出处 AI 汇总高出 2.4 倍。',
      },
    ],
    personal_viewpoint: '全自动 Agent 在内容生产里最大的敌人不是算力，而是幻觉级联放大。',
    status: 'published',
    publish_url: 'https://mp.weixin.qq.com/s/multi-agent-19-percent-truth',
    self_rating: 'poor',
    review_note: '标题对立情绪偏重导致部分技术读者反感，完读率仅 34%，建议回模板库检查或停用争议对垒模板的激进标题公式。',
    generation_count: 1,
    created_at: '2026-04-14T11:00:00Z',
    updated_at: '2026-04-14T20:10:00Z',
  },
  {
    id: 204,
    topic_id: 4,
    template_id: 2,
    topic_title: MOCK_TOPICS[3].title,
    template_name: '爆款案例深度拆解骨架',
    template_category: 'deep_dive',
    title: '公众号打开率回暖背后的 3 个硬共性：去 AI 味、强溯源与可执行清单',
    title_options: [
      '公众号打开率回暖背后的 3 个硬共性：去 AI 味、强溯源与可执行清单',
      '拆解一线主编闭门共识：为什么“短段落 + 真实出处”让分享率翻倍？',
      '别再用 AI 写空洞总结了：2026 年图文内容建立信任的 3 个关键设计',
    ],
    outline: [
      '开篇：纯搬运快讯点击率腰斩，实战拆解为何分享率翻倍？',
      '误区诊断：读者为什么一秒识别并划走“AI 味长文”？',
      '核心机制：反常识开头 + 事实溯源 + 5 分钟行动清单',
      '团队落地：目录与契约边界如何让协作效率翻 3 倍',
    ],
    content_markdown: `最近在一场内容运营闭门会上，多位日更公众号主编复盘后台数据时发现了一个明显分化：纯搬运式快讯的点击率几乎腰斩，而具备“具体数字开头 + 真实踩坑细节 + 明确行动清单”的实战拆解文章，分享率反而翻了一倍 [1]。

## 一、读者对“AI 味空洞总结”已经彻底免疫
像“总而言之”“不难发现”“赋能千行百业”这类高频套话，会瞬间触发读者的防御心理 [1]。大家划走你的文章，不是因为主题不重要，而是感觉屏幕对面没有一个真实踩过坑的人。

## 二、高分享图文的 3 个共同骨架
1. **前 150 字抛反常识结论或真实翻车现场**，迅速建立阅读理由 [1]；
2. **每个核心判断附带可核查的一手来源或亲测数字**，避免泛泛而谈 [1]；
3. **把协作边界提前定死**：正如多款 AI 编程代理实测所揭示的，一旦提前锁定数据结构和模块边界，无论团队协作还是内容流水线，交付效率都能稳定提升 3 倍以上 [2]。

## 三、本周可执行的自查动作
在点击群发前，用 3 分钟检查文章是否删掉了禁用套话、是否每个数据都有原文出处、以及结尾是否给了一个读者 5 分钟就能照做的具体动作 [1]。`,
    citations: [
      {
        ref_index: 1,
        material_id: 106,
        title: MOCK_MATERIALS[5].title,
        url: MOCK_MATERIALS[5].url,
        source_name: MOCK_MATERIALS[5].source_name,
        snippet: '纯搬运快讯点击率腰斩，具体数字开头+真实踩坑细节+明确行动清单的实战文章分享率翻倍。',
      },
      {
        ref_index: 2,
        material_id: 107,
        title: MOCK_MATERIALS[6].title,
        url: MOCK_MATERIALS[6].url,
        source_name: MOCK_MATERIALS[6].source_name,
        snippet: '提前锁定 Schema 与目录边界，多模块并发协作交付速度稳定提升 3 倍以上。',
      },
    ],
    personal_viewpoint: '去 AI 味的核心不是换更贵的模型，而是强制执行禁用词清单和一手事实引用。',
    status: 'ready',
    publish_url: '',
    self_rating: null,
    review_note: '已完成终审排版，计划明早 08:30 推送。',
    generation_count: 2,
    created_at: `${TODAY}T09:10:00Z`,
    updated_at: `${TODAY}T10:20:00Z`,
  },
  {
    id: 205,
    topic_id: 3,
    template_id: 3,
    topic_title: MOCK_TOPICS[2].title,
    template_name: 'AI 工具实战评测骨架',
    template_category: 'tool_review',
    title: '硬核横评 4 套创作者知识库工作流：只有这套把成稿压进了 30 分钟',
    title_options: [
      '硬核横评 4 套创作者知识库工作流：只有这套把成稿压进了 30 分钟',
      '实测 4 款 AI 笔记与写作组合：从碎片灵感到公众号排版的分钟级账单',
      '个人内容中台怎么选？同一组 6 篇资料的真实耗时横评报告',
    ],
    outline: [
      '测试基准：统一 6 篇资料，跑完选题到公众号排版全链路',
      '横向对比：通用笔记软件为何卡在 115 分钟，专用工作台如何降到 28 分钟',
      '坦诚吐槽：自建中台的 2 个隐性门槛',
      '按创作者频率给出的选型建议',
    ],
    content_markdown: `为了搞清楚到底哪套工具流最适合日更创作者，我们选取了同一组 6 篇行业资料，在 4 套常见组合里分别跑完“选题提炼—大纲—1800 字成稿—公众号排版”全链路，直接看分钟级结果 [1]。

## 一、测试基准与核心结论
- **通用笔记 + AI 插件**（如 Obsidian/Notion 组合）：收藏顺手，但引用核对和排版复制全靠人肉，平均耗时 **115 分钟** [1]。
- **专用图文工作台**：内置去重、固定骨架与左右对照溯源编辑，平均 **28 分钟** 即可改到可发状态 [1]。

## 二、差距真正拉开在哪一步？
很多人以为差距在生成速度，其实在**去重与防幻觉**。LocalRAG-Lite 的实测也印证了这一点：通过 URL 哈希和标题指纹提前过滤 90% 重复通稿，创作者不用在噪声里反复切换注意力 [2]。

## 三、坦诚吐槽：专用工作台的 2 个门槛
1. 需要前期花半天梳理 3–4 套真正贴合自己 IP 的模板骨架；
2. 必须养成发布后回填链接与一句复盘的习惯，否则模板库会逐渐老化。`,
    citations: [
      {
        ref_index: 1,
        material_id: 104,
        title: MOCK_MATERIALS[3].title,
        url: MOCK_MATERIALS[3].url,
        source_name: MOCK_MATERIALS[3].source_name,
        snippet: '同一组 6 篇行业资料实测，通用笔记组合平均耗时 115 分钟，专用工作台平均 28 分钟。',
      },
      {
        ref_index: 2,
        material_id: 105,
        title: MOCK_MATERIALS[4].title,
        url: MOCK_MATERIALS[4].url,
        source_name: MOCK_MATERIALS[4].source_name,
        snippet: '单文件 SQLite 配合 URL 哈希与标题指纹去重，可解决 90% 的热点重复抓取问题。',
      },
    ],
    personal_viewpoint: '工具横评一定要给统一基准和坦诚缺点，才能帮读者做决定。',
    status: 'draft',
    publish_url: '',
    self_rating: null,
    review_note: '',
    generation_count: 1,
    created_at: `${TODAY}T10:30:00Z`,
    updated_at: `${TODAY}T10:30:00Z`,
  },
];
