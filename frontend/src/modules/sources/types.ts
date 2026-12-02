import type {
  FetchResult,
  ManualMaterialResult,
  Source,
  SourceType,
} from '@/shared/types';

export type SourceSortBy = 'id' | 'weight' | 'last_fetched_at';

export type FetchMode = 'live' | 'mixed' | 'fallback';

export type DedupReason = 'url' | 'title_similarity';

export interface EnrichedSource extends Source {
  material_count?: number;
  next_fetch_at?: string | null;
  is_due?: boolean;
}

export interface DedupDetailItem {
  title: string;
  url: string;
  reason: DedupReason;
  similarity: number | null;
  matched_title: string;
}

export interface EnhancedFetchResult extends FetchResult {
  url_dedup_count?: number;
  title_dedup_count?: number;
  fetch_mode?: FetchMode;
  dedup_details?: DedupDetailItem[];
  due_count?: number;
  sources_processed?: number;
  error_message?: string | null;
}

export interface FeedSampleItem {
  title: string;
  url: string;
  summary: string;
  published_at: string | null;
}

export interface TestFeedResult {
  reachable: boolean;
  feed_title: string;
  feed_format: 'rss' | 'atom' | 'unknown';
  item_count: number;
  sample_items: FeedSampleItem[];
  error: string | null;
}

export interface SchedulerStatus {
  enabled: boolean;
  tick_seconds: number;
  due_sources_count: number;
  last_run_at: string | null;
  last_run_summary: string | Record<string, unknown> | null;
}

export interface ParseUrlResult {
  success: boolean;
  url: string;
  title: string;
  summary: string;
  content: string;
  source_name: string;
  suggested_tags: string[];
  error: string | null;
}

export interface EnhancedManualMaterialResult extends ManualMaterialResult {
  deduplicated?: boolean;
  dedup_reason?: DedupReason | null;
  dedup_similarity?: number | null;
  matched_title?: string | null;
}

export interface MaterialToTopicResult {
  topic_id: number;
  material_id: number;
  title: string;
}

export interface ListSourcesParams {
  sourceType?: SourceType | 'all';
  isActive?: boolean | 'all';
  q?: string;
  sortBy?: SourceSortBy;
}

export interface ListMaterialsParams {
  sourceId?: number | null;
  q?: string;
  tag?: string;
  hours?: number | null;
  onlyManual?: boolean;
}

export interface RecommendedFeedPreset {
  name: string;
  url: string;
  tags: string[];
  ip_topic: string;
  weight: number;
  fetch_interval_minutes: number;
  description: string;
}
