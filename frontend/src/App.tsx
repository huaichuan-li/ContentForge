import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/shared/layout/AppShell';
import { SourcesPage } from '@/modules/sources';
import { TopicsPage } from '@/modules/topics';
import { TemplatesPage } from '@/modules/templates';
import { StudioPage } from '@/modules/studio';
import { ArticlesPage } from '@/modules/articles';

export function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<Navigate to="/topics" replace />} />
          <Route path="/sources" element={<SourcesPage />} />
          <Route path="/topics" element={<TopicsPage />} />
          <Route path="/templates" element={<TemplatesPage />} />
          <Route path="/studio" element={<StudioPage />} />
          <Route path="/articles" element={<ArticlesPage />} />
          <Route path="*" element={<Navigate to="/topics" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}

export default App;
