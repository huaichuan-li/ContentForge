export const loadSourcesPage = () => import('@/modules/sources');
export const loadTopicsPage = () => import('@/modules/topics');
export const loadTemplatesPage = () => import('@/modules/templates');
export const loadStudioPage = () => import('@/modules/studio');
export const loadArticlesPage = () => import('@/modules/articles');

const PRELOADED_PATHS = new Set<string>();

export function preloadRoute(pathname: string): void {
  const normalized = pathname.split('?')[0];
  if (PRELOADED_PATHS.has(normalized)) {
    return;
  }
  PRELOADED_PATHS.add(normalized);

  if (normalized.startsWith('/sources')) {
    void loadSourcesPage();
  } else if (normalized.startsWith('/templates')) {
    void loadTemplatesPage();
  } else if (normalized.startsWith('/studio')) {
    void loadStudioPage();
  } else if (normalized.startsWith('/articles')) {
    void loadArticlesPage();
  } else {
    void loadTopicsPage();
  }
}
