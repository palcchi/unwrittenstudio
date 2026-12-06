import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DesignPage } from './app/DesignPage';
import { MotionPage } from './app/MotionPage';
import { ProjectsPage } from './app/ProjectsPage';
import { ProjectProvider } from './features/projects/ProjectStore';

export default function App() {
  return (
    <ProjectProvider>
      {/* Hash routes keep project URLs reloadable on static GitHub Pages hosting. */}
      <HashRouter>
        <Routes>
          <Route path="/" element={<ProjectsPage />} />
          <Route path="/project/:id/design" element={<DesignPage />} />
          <Route path="/project/:id/motion" element={<MotionPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </ProjectProvider>
  );
}
