import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { DesignWorkspace } from '../features/design/DesignWorkspace';
import { useProjects, useProjectEditor } from '../features/projects/ProjectStore';
import { ensureComposition } from '../domain/project/project';
import { motionHierarchyError } from '../domain/motion/hierarchy';
import { normalizeDesignEdit } from '../domain/commands/projectHistory';

export function DesignPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParams();
  const { projects, durable } = useProjects();
  const editor = useProjectEditor(id);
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
      projectSnapshot={project}
      history={editor.history}
      checkHierarchy={next => motionHierarchyError(project, normalizeDesignEdit(project.design, next))}
      onChange={(design, phase) => editor.change(current => ({ ...current, design }), phase)}
      onBack={() => { editor.history.end(); navigate('/', { replace: true }); }}
      onMotion={frameId => {
        editor.history.end();
        editor.change(current => ensureComposition(current, frameId), 'system');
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
