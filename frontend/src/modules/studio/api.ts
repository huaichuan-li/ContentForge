import { apiRequestWithFallback } from '@/shared/api';
import {
  MOCK_ARTICLES,
  MOCK_MATERIALS,
  MOCK_TEMPLATES,
  MOCK_TOPICS,
} from '@/shared/mockData';
import type {
  Article,
  ArticleStatus,
  CitationItem,
  Material,
  StudioContext,
  StudioGeneratedImage,
  StudioImageConfig,
  Template,
  TopicBriefing,
  WeChatExportResult,
} from '@/shared/types';
import { convertMarkdownToWechatHtml } from './wechatExport';

export interface GenerateImagePayload {
  article_id?: number | null;
  prompt: string;
  style: string;
  aspect_ratio: string;
  usage: string;
  alt_text: string;
}

const DEFAULT_IMAGE_CONFIG: StudioImageConfig = {
  mode: 'placeholder',
  configured: false,
  model: '',
  supported_ratios: [
    { value: '2.35:1', label: '2.35:1 公众号封面' },
    { value: '16:9', label: '16:9 横版插图' },
    { value: '4:3', label: '4:3 卡片配图' },
    { value: '1:1', label: '1:1 方形配图' },
  ],
  supported_styles: [
    { value: 'editorial_minimal', label: '编辑极简' },
    { value: 'tech_diagram', label: '信息概念图' },
    { value: 'warm_illustration', label: '暖调插画' },
    { value: 'photo_clean', label: '质感摄影' },
  ],
};

function buildOfflinePlaceholderSvg(
  prompt: string,
  ratio: string,
  styleLabel: string,
): { url: string; width: number; height: number } {
  const dims: Record<string, { w: number; h: number }> = {
    '2.35:1': { w: 1200, h: 510 },
    '16:9': { w: 1280, h: 720 },
    '4:3': { w: 1024, h: 768 },
    '1:1': { w: 1024, h: 1024 },
  };
  const { w, h } = dims[ratio] ?? { w: 1280, h: 720 };
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const title = esc(prompt.trim().slice(0, 34) || 'AI 配图概念预览');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#f4f1ea"/><rect x="24" y="24" width="${w - 48}" height="${h - 48}" rx="18" fill="#fdfbfa" stroke="#d1d1cd" stroke-width="2"/><text x="60" y="72" fill="#016a71" font-family="system-ui,sans-serif" font-size="18" font-weight="500">AI 生图占位预览 · 接入生图 API 后自动出图</text><text x="${w / 2}" y="${h / 2}" text-anchor="middle" fill="#27251e" font-family="system-ui,sans-serif" font-size="28" font-weight="500">${title}</text><text x="60" y="${h - 52}" fill="#92918b" font-family="system-ui,sans-serif" font-size="18">${esc(ratio)} · ${esc(styleLabel)}</text></svg>`;
  const bytes = new TextEncoder().encode(svg);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return { url: `data:image/svg+xml;base64,${btoa(binary)}`, width: w, height: h };
}

export interface GenerateDraftPayload {
  topic_id: number;
  material_ids: number[];
  template_id: number;
  personal_viewpoint: string;
}

export interface RegenerateArticlePayload {
  template_id?: number;
  personal_viewpoint?: string;
  instruction?: string;
  material_ids?: number[];
}

export interface SaveArticlePayload {
  title: string;
  outline: string[];
  content_markdown: string;
  status: ArticleStatus;
  personal_viewpoint: string;
}

function buildFallbackStudioContext(params: {
  topicId?: number | null;
  articleId?: number | null;
}): StudioContext {
  const activeTemplates = MOCK_TEMPLATES.filter((t) => t.status === 'active');

  let article: Article | null = null;
  if (params.articleId != null) {
    article = MOCK_ARTICLES.find((a) => a.id === params.articleId) ?? null;
  }

  let topic: TopicBriefing | null = null;
  if (params.topicId != null) {
    topic = MOCK_TOPICS.find((t) => t.id === params.topicId) ?? null;
  } else if (article?.topic_id != null) {
    const articleTopicId = article.topic_id;
    topic = MOCK_TOPICS.find((t) => t.id === articleTopicId) ?? null;
  } else {
    topic =
      MOCK_TOPICS.find((t) => t.status !== 'ignored') ?? MOCK_TOPICS[0] ?? null;
  }

  if (!article && topic) {
    const resolvedTopicId = topic.id;
    article = MOCK_ARTICLES.find((a) => a.topic_id === resolvedTopicId) ?? null;
  }

  const linkedMaterials: Material[] = topic?.materials ?? [];
  const seenIds = new Set<number>();
  const availableMaterials: Material[] = [];
  for (const m of [...linkedMaterials, ...MOCK_MATERIALS]) {
    if (!seenIds.has(m.id)) {
      seenIds.add(m.id);
      availableMaterials.push(m);
    }
  }

  const citedIds = (article?.citations ?? [])
    .map((c) => c.material_id)
    .filter((id): id is number => typeof id === 'number');

  const selectedMaterialIds =
    citedIds.length > 0
      ? citedIds
      : linkedMaterials.length > 0
        ? linkedMaterials.map((m) => m.id)
        : availableMaterials.slice(0, 2).map((m) => m.id);

  const recommendedTemplateId =
    article?.template_id ??
    topic?.recommended_template_id ??
    activeTemplates[0]?.id ??
    null;

  return {
    topic,
    available_materials: availableMaterials,
    selected_material_ids: selectedMaterialIds,
    active_templates: activeTemplates,
    recommended_template_id: recommendedTemplateId,
    article,
  };
}

function buildFallbackDraftArticle(
  topic: TopicBriefing | null,
  materials: Material[],
  template: Template | null,
  personalViewpoint: string,
  options?: {
    existingArticle?: Article | null;
    instruction?: string;
  },
): Article {
  const nowIso = new Date().toISOString();
  const topicTitle = topic?.title ?? '今日热点选题';
  const usedMaterials = materials.length > 0 ? materials : MOCK_MATERIALS.slice(0, 2);

  const citations: CitationItem[] = usedMaterials.map((mat, idx) => ({
    ref_index: idx + 1,
    material_id: mat.id,
    title: mat.title,
    url: mat.url,
    source_name: mat.source_name,
    snippet: (mat.summary || mat.content).slice(0, 120),
  }));

  const tplName = template?.name ?? '标准结构模板';
  const formulas = template?.title_formulas ?? [
    `深度拆解：${topicTitle}，普通团队真正该关注的 3 个信号`,
    `${topicTitle}刷屏背后：别只看热闹，看懂这层逻辑才不掉队`,
    `实测与复盘：${topicTitle}如何直接落地到你的日常工作流？`,
  ];

  const titleOptions = [
    formulas[0]?.includes('【')
      ? `${topicTitle}：${formulas[0].replace(/【[^】]+】/g, '核心观察')}`
      : `${topicTitle}：看懂这 3 个落地关键点，比盲目跟风省 80% 试错成本`,
    `深度拆解｜${topicTitle}，为什么 90% 的团队都在这里踩了坑？`,
    personalViewpoint.trim()
      ? `${topicTitle}：${personalViewpoint.trim().slice(0, 22)}`
      : `实操指南：关于「${topicTitle}」，今天就能复用的 3 步动作`,
  ];

  const slots = template?.argument_slots ?? [
    {
      slot_name: '事实锚定与现象还原',
      progression_logic: '先交代核心事件与数据，拒绝空泛议论',
      writing_guidance: '引用一手来源并标注编号',
    },
    {
      slot_name: '底层机制拆解',
      progression_logic: '拆清变化发生的真实原因与边界条件',
      writing_guidance: '对比传统方案与新方案差异',
    },
    {
      slot_name: '团队落地动作清单',
      progression_logic: '给出可执行、低门槛的下一步操作',
      writing_guidance: '控制篇幅，给明确动作项',
    },
  ];

  const outline = [
    `开头钩子（${template?.opening_hook.hook_type ?? '痛点/反差引入'}）`,
    ...slots.map((s, idx) => `论点 ${idx + 1}：${s.slot_name}`),
    `结尾动作：${template?.ending_action || '引导评论交流与收藏转发'}`,
  ];

  const ref1 = citations[0] ? `[1]` : '';
  const ref2 = citations[1] ? `[2]` : ref1;
  const mat1 = usedMaterials[0];
  const mat2 = usedMaterials[1] ?? usedMaterials[0];

  const viewpointBlock = personalViewpoint.trim()
    ? `> **核心观点切入**：${personalViewpoint.trim()}\n\n`
    : '';

  const instructionBlock = options?.instruction?.trim()
    ? `> **微循环调优补充**：本版已按指令「${options.instruction.trim()}」重点强化论证节奏与案例锚定。\n\n`
    : '';

  const slotSections = slots
    .map((slot, index) => {
      const targetMat = usedMaterials[index % usedMaterials.length];
      const refTag = `[${(index % usedMaterials.length) + 1}]`;
      return [
        `## ${index + 1}. ${slot.slot_name}`,
        '',
        `结合最新一线素材来看，${targetMat.title} 给出了非常具体的事实切口：${targetMat.summary || targetMat.content.slice(0, 140)} ${refTag}。`,
        '',
        `按照「${slot.progression_logic}」的推进逻辑，我们拆开来看三个可验证的细节：`,
        `- **事实依据**：来源于 ${targetMat.source_name} 的一手披露，明确指向当前阶段的核心瓶颈 ${refTag}；`,
        `- **实操判断**：${slot.writing_guidance}，避免停留在泛泛而谈的概念层；`,
        `- **可执行动作**：先用最小样本跑通闭环，再决定是否全量推广。`,
      ].join('\n');
    })
    .join('\n\n');

  const contentMarkdown = [
    viewpointBlock + instructionBlock + `最近围绕「${topicTitle}」的讨论非常密集。先看一组来自一手信源的事实：${mat1.summary || mat1.content.slice(0, 110)} ${ref1}。与此同时，${mat2.source_name} 也给出了另一侧的印证 ${ref2}。`,
    '',
    `很多人的第一反应是焦虑或直接照搬，但真正拉开差距的，不是消息知道得多快，而是能不能在 30 分钟内把事实变成自己的动作清单。今天按「${tplName}」骨架，只讲有据可查的事实与落地方法。`,
    '',
    slotSections,
    '',
    '## 写在最后',
    '',
    `${template?.ending_action || '如果这篇拆解帮你想清了下一步动作，欢迎点赞收藏，也欢迎在评论区聊聊你团队目前卡在哪个环节。'}`,
  ].join('\n');

  const prev = options?.existingArticle ?? null;

  return {
    id: prev?.id ?? Date.now(),
    topic_id: topic?.id ?? prev?.topic_id ?? null,
    template_id: template?.id ?? prev?.template_id ?? null,
    topic_title: topic?.title ?? prev?.topic_title ?? null,
    template_name: template?.name ?? prev?.template_name ?? null,
    template_category: template?.category ?? prev?.template_category ?? null,
    title: titleOptions[0],
    title_options: titleOptions,
    outline,
    content_markdown: contentMarkdown,
    citations,
    personal_viewpoint: personalViewpoint,
    status: prev?.status ?? 'draft',
    publish_url: prev?.publish_url ?? '',
    self_rating: prev?.self_rating ?? null,
    review_note: prev?.review_note ?? '',
    generation_count: prev ? prev.generation_count + 1 : 1,
    created_at: prev?.created_at ?? nowIso,
    updated_at: nowIso,
  };
}

export async function fetchStudioContext(params: {
  topicId?: number | null;
  articleId?: number | null;
}): Promise<{ data: StudioContext; fromMock: boolean }> {
  const search = new URLSearchParams();
  if (params.topicId != null) {
    search.set('topic_id', String(params.topicId));
  }
  if (params.articleId != null) {
    search.set('article_id', String(params.articleId));
  }
  const qs = search.toString();
  const path = qs ? `/studio/context?${qs}` : '/studio/context';
  return apiRequestWithFallback<StudioContext>(path, () =>
    buildFallbackStudioContext(params),
  );
}

export async function fetchTopicsForStudio(): Promise<{
  data: TopicBriefing[];
  fromMock: boolean;
}> {
  return apiRequestWithFallback<TopicBriefing[]>('/topics', () => MOCK_TOPICS);
}

export async function generateStudioDraft(
  payload: GenerateDraftPayload,
  fallbackDeps: {
    topic: TopicBriefing | null;
    materials: Material[];
    template: Template | null;
  },
): Promise<{ data: Article; fromMock: boolean }> {
  return apiRequestWithFallback<Article>(
    '/studio/generate',
    () =>
      buildFallbackDraftArticle(
        fallbackDeps.topic,
        fallbackDeps.materials,
        fallbackDeps.template,
        payload.personal_viewpoint,
      ),
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function regenerateStudioArticle(
  articleId: number,
  payload: RegenerateArticlePayload,
  fallbackDeps: {
    existingArticle: Article;
    topic: TopicBriefing | null;
    materials: Material[];
    template: Template | null;
  },
): Promise<{ data: Article; fromMock: boolean }> {
  return apiRequestWithFallback<Article>(
    `/studio/articles/${articleId}/regenerate`,
    () =>
      buildFallbackDraftArticle(
        fallbackDeps.topic,
        fallbackDeps.materials,
        fallbackDeps.template,
        payload.personal_viewpoint ?? fallbackDeps.existingArticle.personal_viewpoint,
        {
          existingArticle: fallbackDeps.existingArticle,
          instruction: payload.instruction,
        },
      ),
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function saveStudioArticle(
  articleId: number,
  payload: SaveArticlePayload,
  existingArticle: Article,
): Promise<{ data: Article; fromMock: boolean }> {
  return apiRequestWithFallback<Article>(
    `/studio/articles/${articleId}`,
    () => ({
      ...existingArticle,
      title: payload.title,
      outline: payload.outline,
      content_markdown: payload.content_markdown,
      status: payload.status,
      personal_viewpoint: payload.personal_viewpoint,
      updated_at: new Date().toISOString(),
    }),
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  );
}

export async function exportStudioArticleWechat(
  articleId: number,
  localDraft: {
    title: string;
    content_markdown: string;
    citations: CitationItem[];
  },
): Promise<{ data: WeChatExportResult; fromMock: boolean }> {
  return apiRequestWithFallback<WeChatExportResult>(
    `/studio/articles/${articleId}/export-wechat`,
    () =>
      convertMarkdownToWechatHtml(
        localDraft.title,
        localDraft.content_markdown,
        localDraft.citations,
      ),
    {
      method: 'POST',
    },
  );
}

export async function fetchStudioImageConfig(): Promise<{
  data: StudioImageConfig;
  fromMock: boolean;
}> {
  return apiRequestWithFallback<StudioImageConfig>(
    '/studio/image-config',
    () => DEFAULT_IMAGE_CONFIG,
  );
}

export async function fetchStudioArticleImages(articleId: number): Promise<{
  data: StudioGeneratedImage[];
  fromMock: boolean;
}> {
  return apiRequestWithFallback<StudioGeneratedImage[]>(
    `/studio/articles/${articleId}/images`,
    () => [],
  );
}

export async function generateStudioImage(
  payload: GenerateImagePayload,
): Promise<{ data: StudioGeneratedImage; fromMock: boolean }> {
  const styleLabel =
    DEFAULT_IMAGE_CONFIG.supported_styles.find((s) => s.value === payload.style)
      ?.label ?? '编辑极简';
  return apiRequestWithFallback<StudioGeneratedImage>(
    '/studio/generate-image',
    () => {
      const svg = buildOfflinePlaceholderSvg(
        payload.prompt,
        payload.aspect_ratio,
        styleLabel,
      );
      const safeAlt = (payload.alt_text || payload.prompt)
        .trim()
        .slice(0, 60)
        .replace(/[[\]]/g, '');
      return {
        id: `img_mock_${Date.now()}`,
        article_id: payload.article_id ?? null,
        provider: 'placeholder',
        is_placeholder: true,
        image_url: svg.url,
        prompt: payload.prompt.trim(),
        revised_prompt: payload.prompt.trim(),
        style: payload.style,
        aspect_ratio: payload.aspect_ratio,
        usage: payload.usage,
        width: svg.width,
        height: svg.height,
        alt_text: safeAlt || '文章配图',
        markdown_snippet: `![${safeAlt || '文章配图'}](${svg.url})`,
        notice: '当前处于生图 API 预留占位模式；后续配置专门生图接口后即可直接出图。',
        created_at: new Date().toISOString(),
      };
    },
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}
