import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useProjects } from '../../../features/projects/ProjectStore';
import { DesignWorkspace } from '../../../features/design/DesignWorkspace';
import { ensureComposition, syncProject } from '../../../domain/project/project';

export default function Design() {
  const { id, frame, page } = useLocalSearchParams<{ id: string; frame?: string; page?: string }>();
  const { projects, setProjects, durable } = useProjects();
  const project = projects.find(p => p.id === id);
  if (!project) return <Redirect href="/" />;
  return <DesignWorkspace key={id} initialFrame={frame} initialPage={page} onPageChange={pageId => router.setParams({ page: pageId, frame: '' })} durable={durable} doc={project.design} projectName={project.name}
    onChange={design => setProjects(ps => ps.map(p => p.id === id ? { ...p, design, updatedAt: Date.now() } : p))}
    onBack={() => router.dismissTo('/')} onMotion={frameId => {
      setProjects(ps => ps.map(p => p.id === id ? syncProject(ensureComposition(p, frameId)) : p));
      router.replace({ pathname: '/project/[id]/motion', params: { id, frame: frameId } });
    }} />;
}
