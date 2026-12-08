import { useNavigate } from 'react-router-dom';
import { HomeScreen } from '../features/home/HomeScreen';
import { useProjects } from '../features/projects/ProjectStore';
import { sanitizeProjects } from '../storage/persistence';
import { createId } from '../domain/design/document';
import { createProject, type Project } from '../domain/project/project';
import { createSampleProject, type SampleKind } from '../features/home/sampleProjects';

export function ProjectsPage() {
  const navigate=useNavigate();
  const { projects,setProjects }=useProjects();
  const open=(id:string)=>navigate(`/project/${encodeURIComponent(id)}/design`);
  const create=()=>{
    const project=createProject();
    setProjects(previous=>[project,...previous]);open(project.id);
  };
  const useSample=(kind:SampleKind)=>{
    const name={brand:'Forma — Brand Identity',components:'Sora — UI Components',motion:'Kinetic — Motion Study'}[kind];
    const existing=projects.find(p=>p.name===name);
    if(existing){open(existing.id);return;}
    const sample=createSampleProject(kind);
    setProjects(previous=>[sample,...previous]);open(sample.id);
  };
  const importProjects=(incoming:unknown):number=>{
    const clean=sanitizeProjects(incoming);
    if(!clean.length)return 0;
    setProjects(ps=>{
      const taken=new Set(ps.map(p=>p.id));
      return [...clean.map(p=>taken.has(p.id)?{...p,id:createId('project')}:p),...ps];
    });
    return clean.length;
  };
  return <HomeScreen projects={projects} onOpen={open} onCreate={create} onSample={useSample}
    onDuplicate={id=>{const src=projects.find(p=>p.id===id);if(!src)return;
      const copy:Project={...JSON.parse(JSON.stringify(src)),id:createId('project'),name:src.name+' copy',updatedAt:Date.now()};
      setProjects(ps=>[copy,...ps]);}}
    onDelete={id=>setProjects(ps=>ps.filter(p=>p.id!==id))}
    onRename={(id,name)=>setProjects(ps=>ps.map(p=>p.id===id?{...p,name,updatedAt:Date.now()}:p))}
    onStar={id=>setProjects(ps=>ps.map(p=>p.id===id?{...p,starred:!p.starred}:p))}
    onImport={importProjects}/>;
}
