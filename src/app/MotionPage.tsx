import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { MotionWorkspace } from '../features/motion/MotionWorkspace';
import { useProjects, useProjectEditor } from '../features/projects/ProjectStore';

export function MotionPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const { projects, durable } = useProjects();
  const editor = useProjectEditor(id);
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
      history={editor.history}
      onFrameChange={next => setSearch(frameParams(next), { replace: true })}
      onChange={editor.change}
      onBack={() => { editor.history.end(); navigate('/', { replace: true }); }}
      onDesign={frameId => {
        editor.history.end();
        const next = frameParams(frameId ?? frame);
        navigate({
          pathname: `/project/${encodeURIComponent(project.id)}/design`,
          search: next.size ? `?${next}` : '',
        }, { replace: true });
      }}
    />
  );
}
