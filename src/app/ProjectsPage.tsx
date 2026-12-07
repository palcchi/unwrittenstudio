import { useNavigate } from 'react-router-dom';
import { HomeScreen } from '../features/home/HomeScreen';
import { useProjects } from '../features/projects/ProjectStore';
import { sanitizeProjects } from '../storage/persistence';
import { createId, createLayer, type DesignLayer } from '../domain/design/document';
import { createProject, ensureComposition, syncProject, type Project } from '../domain/project/project';

async function createAtlasReference(): Promise<Project> {
  const source = `${import.meta.env.BASE_URL}portfolio/atlas-figma.png`;
  const response = await fetch(source);
  if (!response.ok) throw new Error('Atlas artwork was not found');
  const blob = await response.blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Failed to load reference image'));
    reader.onerror = () => reject(new Error('Failed to load reference image'));
    reader.readAsDataURL(blob);
  });
  const project = createProject('Atlas — Terra device concept');
  const pageId = project.design.pages[0].id;
  const frame: DesignLayer = { ...createLayer('frame', 1, null), id: createId('frame'), name: 'Atlas — Product exploration', pageId, parentId: null, x: 60, y: 60, width: 1080, height: 947, fill: '#C5C5C5', clip: true };
  const artwork: DesignLayer = { ...createLayer('image', 1, frame.id), id: createId('layer'), name: 'Figma reference · raster image', pageId, parentId: frame.id, x: 0, y: 0, width: 1080, height: 947, fill: '#C5C5C5', image: { src: dataUrl, fit: 'contain', positionX: 50, positionY: 50, naturalWidth: 1080, naturalHeight: 947 } };
  return ensureComposition({ ...project, design: { ...project.design, layers: [frame, artwork] } }, frame.id);
}


function createShowcase(): Project {
  let project = createProject('Atelier — Creative portfolio', true);
  const first = project.design.layers.find(layer => layer.id === 'frame-main')!;
  const pageId = first.pageId;
  const mk = (type: DesignLayer['type'], id: string, name: string, parentId: string | null, opts: Partial<DesignLayer>): DesignLayer => ({
    ...createLayer(type, 1, parentId), id, name, pageId, parentId, ...opts,
  });
  const newFrame = mk('frame', createId('frame'), '02 — Product showcase', null, {
    x: 1080, y: 70, width: 900, height: 600, fill: '#F3EEE7', clip: true,
  });
  const initial = project.design.layers.map(layer => {
    switch (layer.id) {
      case 'frame-main': return { ...layer, name: '01 — Brand direction', x: 70, y: 70, width: 900, height: 600, fill: '#22233F', clip: true };
      case 'layer-bg': return { ...layer, type: 'rectangle' as const, x: 0, y: 0, width: 900, height: 600, fill: '#22233F', name: 'Midnight background' };
      case 'layer-headline': return { ...layer, x: 82, y: 170, width: 750, height: 240, text: 'Create with\nintention.', textRuns: undefined, fontFamily: 'Inter', fontSize: 85, fontWeight: '700', textAlign: 'left' as const, fill: '#F8F4EF', renderAtFitScale: false, name: 'Brand headline' };
      case 'layer-caption': return { ...layer, x: 86, y: 475, width: 560, height: 66, text: 'Thoughtful forms. Expressive movement.\nA new place for ideas to unfold.', fontFamily: 'Inter', fontSize: 19, lineHeight: 1.4, textAlign: 'left' as const, fill: '#C4C3D8', renderAtFitScale: false, name: 'Brand description' };
      case 'layer-accent': return { ...layer, x: 82, y: 422, width: 175, height: 2, fill: '#C4BEFF', cornerRadius: 0, label: undefined, name: 'Accent rule', renderAtFitScale: false };
      default: return layer;
    }
  });
  const art = [
    mk('ellipse', createId('layer'), 'Floating circle', first.id, { x: 625, y: 12, width: 240, height: 240, fill: '#8C89CF', opacity: .9 }),
    mk('ellipse', createId('layer'), 'Accent orb', first.id, { x: 738, y: 332, width: 110, height: 110, fill: '#D6C2B8' }),
    mk('text', createId('layer'), 'Brand wordmark', first.id, { x: 85, y: 65, width: 450, height: 36, text: 'ATELIER / 001', fontFamily: 'Inter', fontSize: 19, fontWeight: '600', fill: '#C5C4E1' }),
    newFrame,
    mk('rectangle', createId('layer'), 'Editorial card', newFrame.id, { x: 48, y: 50, width: 400, height: 500, fill: '#D7D0C4', cornerRadius: 18 }),
    mk('ellipse', createId('layer'), 'Product circle', newFrame.id, { x: 107, y: 122, width: 275, height: 275, fill: '#A3A9B1' }),
    mk('ellipse', createId('layer'), 'Product highlight', newFrame.id, { x: 183, y: 168, width: 125, height: 125, fill: '#E7E2DD' }),
    mk('text', createId('layer'), 'Product eyebrow', newFrame.id, { x: 494, y: 102, width: 345, height: 38, text: 'COLLECTION / 2026', fontFamily: 'Inter', fontSize: 17, fontWeight: '600', fill: '#78726D' }),
    mk('text', createId('layer'), 'Product headline', newFrame.id, { x: 490, y: 168, width: 355, height: 180, text: 'Shape the\nunknown.', fontFamily: 'Inter', fontSize: 59, fontWeight: '700', lineHeight: 1.12, fill: '#28272A' }),
    mk('text', createId('layer'), 'Product description', newFrame.id, { x: 493, y: 377, width: 330, height: 95, text: 'Modern objects for curious minds. Explore the forms in between.', fontFamily: 'Inter', fontSize: 18, lineHeight: 1.5, fill: '#656160' }),
    mk('rectangle', createId('layer'), 'Explore button', newFrame.id, { x: 494, y: 490, width: 190, height: 55, fill: '#28272A', cornerRadius: 9, label: 'Explore collection', labelFontSize: 15, labelFontWeight: '600', labelFill: '#FFFFFF' }),
  ];
  project = { ...project, design: { ...project.design, layers: [initial[0], initial[1], ...art.slice(0, 3), ...initial.slice(2), ...art.slice(3)] } };
  project = syncProject(project);
  project = ensureComposition(project, newFrame.id);
  return project;
}

export function ProjectsPage() {
  const navigate = useNavigate();
  const { projects, setProjects } = useProjects();
  const open = (id: string) => navigate(`/project/${encodeURIComponent(id)}/design`);
  const create = () => {
    const project = createProject();
    setProjects(previous => [project, ...previous]);
    open(project.id);
  };
  const createDemo = () => {
    const project = createShowcase();
    setProjects(previous => [project, ...previous]);
    open(project.id);
  };
  const createFigmaDemo = async () => {
    const sample = await createAtlasReference();
    setProjects(previous => [sample, ...previous]);
    open(sample.id);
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
  return (<HomeScreen projects={projects} onOpen={open} onCreate={create} onDemo={createDemo} onFigmaDemo={createFigmaDemo}
    onDuplicate={(id) => { const src = projects.find((p) => p.id === id); if (!src) return; const copy: Project = { ...JSON.parse(JSON.stringify(src)), id: createId('project'), name: src.name + ' copy', updatedAt: Date.now() }; setProjects((ps) => [copy, ...ps]); }}
    onDelete={(id) => setProjects((ps) => ps.filter((p) => p.id !== id))}
    onRename={(id, name) => setProjects((ps) => ps.map((p) => (p.id === id ? { ...p, name, updatedAt: Date.now() } : p)))}
    onStar={id => setProjects(ps => ps.map(p => p.id === id ? { ...p, starred: !p.starred } : p))}
    onImport={importProjects} />);
}
