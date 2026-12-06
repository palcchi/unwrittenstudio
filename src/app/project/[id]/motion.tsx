import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useProjects } from '../../../features/projects/ProjectStore';
import { MotionWorkspace } from '../../../features/motion/MotionWorkspace';

export default function Motion() {
  const { id, frame } = useLocalSearchParams<{ id: string; frame?: string }>();
  const { projects, setProjects, durable } = useProjects();
  const project = projects.find(p => p.id === id);
  if (!project) return <Redirect href="/" />;
  return <MotionWorkspace key={id} durable={durable} initialFrame={frame} project={project}
    onFrameChange={next => router.setParams({ frame: next })}
    onChange={next => setProjects(ps => ps.map(p => p.id === id ? next : p))}
    onBack={() => router.dismissTo('/')} onDesign={frameId => router.replace({
      pathname: '/project/[id]/design', params: { id, frame: frameId ?? frame ?? '' }
    })} />;
}
