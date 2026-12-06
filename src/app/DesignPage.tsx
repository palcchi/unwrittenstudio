import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { DesignWorkspace } from '../features/design/DesignWorkspace';
import { useProjects } from '../features/projects/ProjectStore';
import { ensureComposition, syncProject } from '../domain/project/project';

export function DesignPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const { projects, setProjects, durable } = useProjects();
  const project = projects.find(p => p.id === id);
  if (!project) return <Navigate to="/" replace />;

  return (
    <DesignWorkspace
      key={project.id}
      initialFrame={search.get('frame') || undefined}
      initialPage={search.get('page') || undefined}
      onPageChange={pageId => setSearch(previous => {
        const next = new URLSearchParams(previous);
        next.set('page', pageId);
        next.delete('frame');
        return next;
      }, { replace: true })}
      durable={durable}
      doc={project.design}
      projectName={project.name}
      onChange={design => setProjects(previous => previous.map(p => p.id === id
        ? { ...p, design, updatedAt: Date.now() }
        : p))}
      onBack={() => navigate('/', { replace: true })}
      onMotion={frameId => {
        setProjects(previous => previous.map(p => p.id === id
          ? syncProject(ensureComposition(p, frameId))
          : p));
        const next = new URLSearchParams({ frame: frameId });
        const pageId = project.design.layers.find(layer => layer.id === frameId)?.pageId;
        if (pageId) next.set('page', pageId);
        navigate({
          pathname: `/project/${encodeURIComponent(project.id)}/motion`,
          search: `?${next}`,
        }, { replace: true });
      }}
    />
  );
}
