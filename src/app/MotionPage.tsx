import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { MotionWorkspace } from '../features/motion/MotionWorkspace';
import { useProjects } from '../features/projects/ProjectStore';

export function MotionPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const { projects, setProjects, durable } = useProjects();
  const project = projects.find(p => p.id === id);
  if (!project) return <Navigate to="/" replace />;

  const frame = search.get('frame') || undefined;
  const frameParams = (frameId?: string) => {
    const next = new URLSearchParams(search);
    next.delete('frame');
    next.delete('page');
    if (frameId) {
      next.set('frame', frameId);
      const pageId = project.design.layers.find(layer => layer.id === frameId)?.pageId;
      if (pageId) next.set('page', pageId);
    } else if (search.has('page')) {
      next.set('page', search.get('page')!);
    }
    return next;
  };

  return (
    <MotionWorkspace
      key={project.id}
      durable={durable}
      initialFrame={frame}
      initialPage={search.get('page') || undefined}
      project={project}
      onFrameChange={next => setSearch(frameParams(next), { replace: true })}
      onChange={next => setProjects(previous => previous.map(p => p.id === id ? next : p))}
      onBack={() => navigate('/', { replace: true })}
      onDesign={frameId => {
        const next = frameParams(frameId ?? frame);
        navigate({
          pathname: `/project/${encodeURIComponent(project.id)}/design`,
          search: next.size ? `?${next}` : '',
        }, { replace: true });
      }}
    />
  );
}
