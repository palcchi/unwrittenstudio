import { useMemo, useState } from 'react';
import { Icon, type IconName } from '../../theme/icons';
import { BrandMark } from '../../theme/BrandMark';
import type { Project } from '../../domain/project/project';
import { framesOf, type DesignLayer } from '../../domain/design/document';
import { projectsToJson } from '../../domain/export/svg';
import { deliverFile, pickProjectJson } from '../export/files';
import './home.css';

type Props = { projects: Project[]; onOpen: (id: string) => void; onCreate: () => void; onDemo?: () => void; onFigmaDemo?: () => Promise<void>; onDuplicate: (id: string) => void; onDelete: (id: string) => void; onRename: (id: string, name: string) => void; onStar: (id: string) => void; onImport: (incoming: unknown) => number };
type Nav = 'recents' | 'all' | 'starred';
const atlasArtwork = `${import.meta.env.BASE_URL}portfolio/atlas-figma.png`;
const figmaSource = 'https://www.figma.com/design/wk9kOcwTPmuqGD1WT8W6J5/-1-Project?node-id=0-1';
type Sort = 'edited' | 'name';
type Display = 'grid' | 'list';
const relative = (time: number) => {
  const days = Math.floor(Math.max(0, Date.now() - time) / 86400000);
  if (!days) return 'Edited today';
  if (days === 1) return 'Edited yesterday';
  if (days < 7) return `Edited ${days} days ago`;
  return 'Edited ' + new Date(time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};
const navItems: { key: Nav; title: string; icon: IconName }[] = [
  { key: 'recents', title: 'Recents', icon: 'clock' },
  { key: 'all', title: 'All projects', icon: 'layers' },
  { key: 'starred', title: 'Starred', icon: 'star' },
];
function Illustration({ project }: { project: Project }) {
  const frame = framesOf(project.design)[0];
  if (!frame) return <div className="uw-empty-art"><span>+</span><small>Empty canvas</small></div>;
  const child = project.design.layers.filter(l => l.parentId === frame.id && l.visible).slice(0, 28);
  const sx = Math.max(1, frame.width), sy = Math.max(1, frame.height);
  const layerStyle = (l: DesignLayer): React.CSSProperties => ({
    position: 'absolute', left: `${l.x / sx * 100}%`, top: `${l.y / sy * 100}%`,
    width: `${Math.max(.3, l.width / sx * 100)}%`, height: `${Math.max(.3, l.height / sy * 100)}%`,
    background: l.type === 'text' ? 'transparent' : l.image ? `url("${l.image.src}") center / cover` : l.fill,
    opacity: l.opacity, borderRadius: l.type === 'ellipse' ? '50%' : l.cornerRadius ? `${Math.min(20, l.cornerRadius / sx * 100)}%` : undefined,
    transform: l.rotation ? `rotate(${l.rotation}deg)` : undefined, overflow: 'hidden',
  });
  return <div className="uw-preview-stage"><div className="uw-preview-frame" style={{ aspectRatio: `${sx} / ${sy}`, background: frame.fill }}>
    {child.map(layer => <div key={layer.id} style={layerStyle(layer)}>
      {layer.type === 'text' ? <span style={{ color: layer.fill, fontWeight: layer.fontWeight ?? 600, fontSize: 'clamp(5px, 1.05vw, 13px)', lineHeight: 1.08, whiteSpace: 'pre-line', display: 'block', textAlign: layer.textAlign ?? 'left' }}>{layer.text}</span> : layer.label ? <span className="uw-thumb-label">{layer.label}</span> : null}
    </div>)}
  </div></div>;
}
export function HomeScreen({ projects, onOpen, onCreate, onDemo, onFigmaDemo, onDuplicate, onDelete, onRename, onStar, onImport }: Props) {
  const [nav, setNav] = useState<Nav>('recents');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('edited');
  const [display, setDisplay] = useState<Display>('grid');
  const [menu, setMenu] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const ps = projects.filter(p => (nav !== 'starred' || p.starred) && p.name.toLowerCase().includes(q));
    ps.sort((a,b) => sort === 'name' ? a.name.localeCompare(b.name) : b.updatedAt - a.updatedAt);
    return nav === 'recents' ? ps.slice(0, 12) : ps;
  }, [projects, nav, query, sort]);
  const rename = (p: Project) => { onRename(p.id, draft.trim() || p.name); setRenaming(null); };
  const importProjects = async () => {
    try {
      const data = await pickProjectJson();
      if (data === null) return;
      const json = JSON.parse(data);
      const count = onImport(Array.isArray(json) ? json : json?.projects);
      setMessage(count ? `${count} project${count === 1 ? '' : 's'} imported` : 'No usable projects found in the file.');
    } catch { setMessage('Unable to import this file.'); }
  };
  const openFigmaSample = async () => {
    try { await onFigmaDemo?.(); }
    catch { setMessage('Could not load the Atlas reference artwork.'); }
  };
  const backup = async () => {
    try { setMessage(await deliverFile('unwritten-projects.json', projectsToJson(projects), 'application/json')); }
    catch { setMessage('Unable to create backup.'); }
  };
  return <div className="uw-home">
    <aside className="uw-home-aside">
      <div className="uw-brand"><div className="uw-brand-mark"><BrandMark size={28} inverse /></div><div className="uw-brand-words">unwritten <span>studio</span></div></div>
      <div className="uw-aside-caption">WORKSPACE</div>
      <nav className="uw-side-nav" aria-label="Project navigation">{navItems.map(item =>
        <button key={item.key} type="button" className={nav === item.key ? 'uw-nav-link active' : 'uw-nav-link'} onClick={() => setNav(item.key)} aria-current={nav === item.key ? 'page' : undefined}><Icon name={item.icon} size={17} color={nav === item.key ? "#242428" : "#85858d"} />{item.title}<span className="uw-nav-count">{item.key === 'starred' ? projects.filter(p => p.starred).length : projects.length}</span></button>
      )}</nav>
      <div className="uw-aside-bottom"><div className="uw-aside-note"><span className="uw-status-dot" /> Saved on this device</div><div className="uw-aside-foot">Design and motion, together.</div></div>
    </aside>
    <main className="uw-home-main">
      <header className="uw-home-top"><div className="uw-mobile-brand"><BrandMark size={23} /> unwritten <span>studio</span></div><div className="uw-top-location">Workspace <span>/</span> {navItems.find(x => x.key === nav)?.title}</div><div className="uw-top-actions"><button className="uw-quiet-action" onClick={importProjects} aria-label="Import Project"><Icon name="plus" size={16} /> <span>Import</span></button><button className="uw-quiet-action" onClick={backup} aria-label="Export all projects as JSON"><Icon name="export" size={16} /> <span>Backup</span></button><button className="uw-primary-action" onClick={onCreate} aria-label="New project"><Icon name="plus" size={16} color="#fff" /> New project</button></div></header>
      <div className="uw-home-scroll"><div className="uw-home-content">
        <div className="uw-hero"><div><div className="uw-kicker"><span className="uw-kicker-line" /> YOUR CREATIVE SPACE</div><h1>{nav === 'starred' ? 'Your favorites.' : nav === 'all' ? 'All your work.' : 'Make something remarkable.'}</h1><p>One place to design, animate, and bring your ideas to life.</p><div className="uw-hero-actions"><button onClick={onCreate} className="uw-hero-primary">New design <Icon name="plus" size={15} color="#fff" /></button>{onDemo && <button onClick={onDemo} className="uw-hero-secondary">Explore sample project <Icon name="chevR" size={15} /></button>}</div></div></div>
        <section className="uw-figma-feature" aria-label="Featured Figma project">
          <div className="uw-feature-image"><img src={atlasArtwork} alt="Atlas Terra device concept, showing front, rear and side views from the linked Figma design" loading="eager" /></div>
          <div className="uw-feature-content"><span className="uw-feature-kicker">FEATURED DESIGN REFERENCE</span><h2>Atlas <span>/ Terra</span></h2><p>Industrial product exploration · Front, back and side views.</p><div className="uw-feature-actions"><button onClick={openFigmaSample} className="uw-feature-primary">Open in editor <Icon name="external" size={15} color="#fff" /></button><a href={figmaSource} target="_blank" rel="noreferrer">View Figma source <Icon name="external" size={13} /></a></div><span className="uw-feature-footnote">Imported as an image reference, not editable Figma vector layers.</span></div>
        </section>
        <section className="uw-project-section"><div className="uw-project-heading"><div><div className="uw-eyebrow">YOUR LIBRARY</div><h2>{nav === 'recents' ? 'Recent projects' : nav === 'starred' ? 'Starred projects' : 'All projects'} <span>{visible.length}</span></h2></div><div className="uw-project-controls"><label className="uw-search"><Icon name="search" size={17} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search projects" aria-label="Search projects" /></label><button className="uw-sort" aria-label="Sort projects" onClick={() => setSort(sort === 'edited' ? 'name' : 'edited')}>{sort === 'edited' ? 'Last edited' : 'Name'} <Icon name="chevD" size={13} /></button><div className="uw-view-toggle"><button aria-label="Grid view" aria-pressed={display === 'grid'} onClick={() => setDisplay('grid')}><Icon name="grid" size={16} /></button><button aria-label="List view" aria-pressed={display === 'list'} onClick={() => setDisplay('list')}><Icon name="list" size={16} /></button></div></div></div>
        <div className="uw-mobile-tabs">{navItems.map(x => <button key={x.key} className={nav === x.key ? 'active' : ''} onClick={() => setNav(x.key)}>{x.title}</button>)}</div>
        {!visible.length ? <div className="uw-empty"><div className="uw-empty-symbol"><Icon name="frame" size={26} color="#94949c" /></div><h3>{query ? 'No matching projects' : nav === 'starred' ? 'Your favorites live here.' : 'A blank canvas is a beginning.'}</h3><p>{query ? 'Try another search.' : nav === 'starred' ? 'Star a project from its options menu.' : 'Create your first project, or open the sample to explore the editor.'}</p>{!query && nav !== 'starred' && <button className="uw-primary-action" onClick={onCreate}><Icon name="plus" size={15} color="#fff" /> New project</button>}</div> : <div className={display === 'grid' ? 'uw-project-grid' : 'uw-project-list'}>
          {visible.map(p => <article key={p.id} className="uw-project-card"><button className="uw-card-preview" onClick={() => onOpen(p.id)} aria-label={`Open ${p.name}`}><Illustration project={p} /><span className="uw-card-open">Open project</span></button><div className="uw-card-details"><div className="uw-card-heading">{renaming === p.id ? <input className="uw-card-rename" autoFocus value={draft} onChange={e => setDraft(e.target.value)} onBlur={() => rename(p)} onKeyDown={e => { if (e.key === 'Enter') rename(p); if (e.key === 'Escape') setRenaming(null); }} /> : <button onClick={() => onOpen(p.id)} className="uw-card-title">{p.name}</button>}<button className="uw-card-more" aria-label={`Project options for ${p.name}`} aria-expanded={menu === p.id} onClick={() => setMenu(menu === p.id ? null : p.id)}><Icon name="dots" size={18} /></button></div><div className="uw-card-meta"><span>{framesOf(p.design).length} frames · {p.compositions.length} motion</span><span>{relative(p.updatedAt)}</span></div></div>{menu === p.id && <div className="uw-card-menu"><button onClick={() => { onOpen(p.id); setMenu(null); }}>Open</button><button onClick={() => { onStar(p.id); setMenu(null); }}>{p.starred ? 'Remove star' : 'Star project'}</button><button onClick={() => { setDraft(p.name); setRenaming(p.id); setMenu(null); }}>Rename</button><button onClick={() => { onDuplicate(p.id); setMenu(null); }}>Duplicate</button><button className="danger" onClick={() => { setDeleteId(p.id); setMenu(null); }}>Delete…</button></div>}</article>)}
        </div>}
        </section><footer className="uw-home-footer"><span>UNWRITTEN STUDIO</span><span>Made for the space between design and motion.</span></footer>
      </div></div>
    </main>
    {message && <div className="uw-home-toast" role="alert">{message}<button onClick={() => setMessage('')} aria-label="Dismiss message">×</button></div>}
    {deleteId && <div className="uw-modal-overlay" role="presentation"><div className="uw-delete-modal" role="dialog" aria-modal="true" aria-labelledby="uw-delete-title"><div className="uw-delete-icon">!</div><h3 id="uw-delete-title">Delete this project?</h3><p>This permanently removes its design frames and motion keyframes from this device. This cannot be undone.</p><div><button onClick={() => setDeleteId(null)}>Cancel</button><button className="uw-danger-button" aria-label={`Confirm delete ${projects.find(p => p.id === deleteId)?.name}`} onClick={() => { onDelete(deleteId); setDeleteId(null); }}>Delete project</button></div></div></div>}
  </div>;
}
