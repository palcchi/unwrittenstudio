import { useNavigate } from 'react-router-dom';
import { HomeScreen } from '../features/home/HomeScreen';
import { useProjects } from '../features/projects/ProjectStore';
import { sanitizeProjects } from '../storage/persistence';
import { createId } from '../domain/design/document';
import { createProject, type Project } from '../domain/project/project';

export function ProjectsPage() {
  const navigate = useNavigate();
  const { projects, setProjects } = useProjects();
  const open = (id: string) => navigate(`/project/${encodeURIComponent(id)}/design`);
  const create = () => {
    const project = createProject();
    setProjects(previous => [project, ...previous]);
    open(project.id);
  };
  const importProjects = (incoming: unknown): number => {
    const clean = sanitizeProjects(incoming);
    if (!clean.length) return 0;
    setProjects((ps) => {
      const taken = new Set(ps.map((p) => p.id));
      const merged = clean.map((p) => (taken.has(p.id) ? { ...p, id: createId('project') } : p));
      return [...merged, ...ps];
    });
    return clean.length;
  };
  return (<HomeScreen projects={projects} onOpen={open} onCreate={create}
    onDuplicate={(id) => { const src = projects.find((p) => p.id === id); if (!src) return; const copy: Project = { ...JSON.parse(JSON.stringify(src)), id: createId('project'), name: src.name + ' copy', updatedAt: Date.now() }; setProjects((ps) => [copy, ...ps]); }}
    onDelete={(id) => setProjects((ps) => ps.filter((p) => p.id !== id))}
    onRename={(id, name) => setProjects((ps) => ps.map((p) => (p.id === id ? { ...p, name, updatedAt: Date.now() } : p)))}
    onStar={id => setProjects(ps => ps.map(p => p.id === id ? { ...p, starred: !p.starred } : p))}
    onImport={importProjects} />);
}
