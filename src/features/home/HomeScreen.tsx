import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text, TextInput } from '../../theme/typography';
import type { Project } from '../../domain/project/project';
import { framesOf } from '../../domain/design/document';
import { tokens as t } from '../../theme/tokens';
import { Icon } from '../../theme/icons';
import { projectsToJson } from '../../domain/export/svg';
import { downloadTextFile } from '../export/download';

type Props = { projects: Project[]; onOpen: (id: string) => void; onCreate: () => void; onDuplicate: (id: string) => void; onDelete: (id: string) => void; onRename: (id: string, name: string) => void; onImport: (incoming: unknown) => number };
type Nav = 'recents' | 'starred' | 'drafts' | 'all' | 'shared' | 'community';
type Sort = 'edited' | 'name';
type ViewMode = 'grid' | 'list';

const editedLabel = (ts: number) => {
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (mins < 60) return 'Edited just now';
  const hours = Math.round(mins / 60);
  if (hours < 24) return `Edited ${hours}h ago`;
  if (hours < 48) return 'Edited yesterday';
  const days = Math.round(hours / 24);
  if (days < 7) return `Edited ${days} days ago`;
  return 'Edited ' + new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

const NAV: { key: Nav; label: string; glyph: string }[] = [
  { key: 'recents', label: 'Recents', glyph: '◷' },
  { key: 'starred', label: 'Starred', glyph: '☆' },
  { key: 'drafts', label: 'Drafts', glyph: '▧' },
  { key: 'all', label: 'All projects', glyph: '▤' },
  { key: 'shared', label: 'Shared Projects', glyph: '▥' },
  { key: 'community', label: 'Community', glyph: '♧' },
];

// Figma project previews sit on a neutral gray surround (#E5E5E5 in 4:10);
// the frame artwork itself carries any color, so cards stay grayscale.
const THUMB_TINTS = ['#EFEFEF', '#EFEFEF', '#EFEFEF'] as const;

export function HomeScreen({ projects, onOpen, onCreate, onDuplicate, onDelete, onRename, onImport }: Props) {
  const { width } = useWindowDimensions();
  const narrow = width < 900;
  const [query, setQuery] = useState('');
  const [nav, setNav] = useState<Nav>('recents');
  const [sort, setSort] = useState<Sort>('edited');
  const [view, setView] = useState<ViewMode>('grid');
  const [menuId, setMenuId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = projects.filter((p) => (q ? p.name.toLowerCase().includes(q) : true));
    const sorted = [...base].sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : b.updatedAt - a.updatedAt));
    if (nav === 'recents') return sorted.slice(0, 8);
    return sorted;
  }, [projects, query, sort, nav]);

  const startRename = (p: Project) => { setDraft(p.name); setRenaming(p.id); setMenuId(null); };
  const commitRename = (p: Project) => { onRename(p.id, draft.trim() || p.name); setRenaming(null); };
  const title = nav === 'recents' ? 'Recents' : nav === 'starred' ? 'Starred' : nav === 'drafts' ? 'Drafts' : nav === 'all' ? 'All projects' : nav === 'shared' ? 'Shared Projects' : 'Community';
  const confirmTarget = projects.find((p) => p.id === confirmDeleteId) ?? null;
  const askDelete = (id: string) => { setMenuId(null); setConfirmDeleteId(id); };
  const doImport = () => {
    const doc = (globalThis as any).document;
    if (!doc?.createElement) { setNotice('Import is available in the web preview: choose a project JSON exported from Unwritten Studio.'); return; }
    const input = doc.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      file.text().then((text: string) => {
        try {
          const parsed = JSON.parse(text);
          const list = Array.isArray(parsed) ? parsed : parsed?.projects;
          const n = onImport(list);
          setNotice(n > 0 ? `Imported ${n} project${n === 1 ? '' : 's'}. Existing projects were kept.` : 'No usable projects in that file. Nothing was imported.');
        } catch { setNotice('That file is not valid project JSON. Nothing was imported.'); }
      }).catch(() => setNotice('Could not read that file. Nothing was imported.'));
    };
    input.click();
  };
  const doExportAll = () => {
    const result = downloadTextFile('unwritten-projects.json', projectsToJson(projects), 'application/json');
    setNotice(result === 'downloaded' ? `Exported ${projects.length} project${projects.length === 1 ? '' : 's'} as JSON. Keep the file to re-import later.` : 'File download is not available on this platform yet. Your projects remain saved locally.');
  };

  return (
    <View style={s.root}>
      {!narrow && (
        <View style={s.side}>
          <View>
            <Text style={s.logo}>UNWRITTEN</Text>
            <Text style={s.logoSub}>STUDIO</Text>
          </View>
          <View style={s.searchBox}>
            <Text style={s.searchGlyph}>⌕</Text>
            <TextInput value={query} onChangeText={setQuery} placeholder="Search projects…" placeholderTextColor={t.color.textMuted} style={s.searchInput} />
            <Text style={s.searchKbd}>⌘ K</Text>
          </View>
          <View style={s.navCol}>
            {NAV.map((n) => {
              const on = nav === n.key;
              return (
                <Pressable key={n.key} onPress={() => setNav(n.key)} style={[s.navItem, on && s.navOn]} accessibilityRole="button" accessibilityLabel={n.label}>
                  <Text style={[s.navGlyph, on && s.navGlyphOn]}>{n.glyph}</Text>
                  <Text style={[s.navText, on && s.navTextOn]}>{n.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={s.divider} />
          <View style={s.wsLabelRow}><Text style={s.wsLabel}>Workspace</Text><Text style={s.workspacePlus}>＋</Text></View>
          <View style={s.wsRow}>
            <View style={s.avatar}><Text style={s.avatarText}>U</Text></View>
            <Text style={s.wsName}>Unwritten Studio</Text>
            <Text style={s.wsChevron}>⌄</Text>
          </View>
          {projects.slice(0, 2).map((p) => (
            <Pressable key={p.id} onPress={() => onOpen(p.id)} style={s.wsProj}>
              <Text style={s.wsDash}>▱</Text>
              <Text style={s.wsProjText} numberOfLines={1}>{p.name}</Text>
            </Pressable>
          ))}
          <View style={{ flex: 1 }} />
          <View style={s.divider} />
          <View style={s.profileRow}><View style={s.avatar}><Text style={s.avatarText}>U</Text></View><Text style={s.profileText}>Profile · Local workspace</Text></View>
          <View style={s.helpRow}><Text style={s.helpGlyph}>?</Text><Text style={s.helpText}>Help and resources</Text></View>
        </View>
      )}
      <View style={s.main}>
        <View style={s.header}>
          <Text style={s.headerTitle}>{title}</Text>
          <View style={s.headerActions}>
            {narrow && (
              <View style={s.searchBoxNarrow}>
                <Icon name="search" size={13} color={t.color.textMuted} />
                <TextInput value={query} onChangeText={setQuery} placeholder="Search projects…" placeholderTextColor={t.color.textMuted} style={s.searchInput} />
              </View>
            )}
            <Pressable onPress={doImport} style={s.importBtn} accessibilityRole="button" accessibilityLabel="Import Project">
              <Text style={s.importText}>Import Project</Text>
            </Pressable>
            <Pressable onPress={doExportAll} style={s.importBtn} accessibilityRole="button" accessibilityLabel="Export all projects as JSON">
              <Text style={s.importText}>Export JSON</Text>
            </Pressable>
            <Pressable onPress={onCreate} style={s.newBtn} accessibilityRole="button" accessibilityLabel="New project">
              <Text style={s.newPlus}>＋</Text><Text style={s.newText}>New project</Text>
            </Pressable>
          </View>
        </View>
        <View style={s.headerDivider} />
        {notice && (
          <View style={s.notice} accessibilityRole="alert">
            <Text style={s.noticeText}>{notice}</Text>
            <Pressable onPress={() => setNotice(null)} accessibilityLabel="Dismiss message"><Text style={s.noticeDismiss}>Dismiss</Text></Pressable>
          </View>
        )}
        {confirmTarget && (
          <View style={s.confirm} accessibilityRole="alert">
            <Text style={s.confirmText}>Delete “{confirmTarget.name}”? This removes the local project, its design frames and all motion keyframes. This cannot be undone.</Text>
            <Pressable onPress={() => { onDelete(confirmTarget.id); setConfirmDeleteId(null); }} style={s.confirmDelete} accessibilityRole="button" accessibilityLabel={`Confirm delete ${confirmTarget.name}`}><Text style={s.confirmDeleteText}>Delete project</Text></Pressable>
            <Pressable onPress={() => setConfirmDeleteId(null)} style={s.confirmCancel} accessibilityRole="button" accessibilityLabel="Cancel delete"><Text style={s.confirmCancelText}>Cancel</Text></Pressable>
          </View>
        )}
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          <View style={s.toolbar}>
            <View style={s.mainSearch}>
              <Text style={s.searchGlyph}>⌕</Text>
              <TextInput value={query} onChangeText={setQuery} placeholder="Search projects" placeholderTextColor={t.color.textMuted} style={s.searchInput} accessibilityLabel="Search projects" />
            </View>
            <View style={{ flex: 1 }} />
            <Pressable onPress={() => setNav(nav === 'all' ? 'recents' : 'all')} style={s.drop} accessibilityLabel="Filter projects"><Text style={s.dropText}>All types</Text><Icon name="chevD" size={11} color={t.color.textSecondary} /></Pressable>
            <Pressable onPress={() => setSort(sort === 'edited' ? 'name' : 'edited')} style={s.drop} accessibilityLabel="Sort projects"><Text style={s.dropText}>{sort === 'edited' ? 'Last edited' : 'Name'}</Text><Icon name="chevD" size={11} color={t.color.textSecondary} /></Pressable>
            <View style={s.viewToggle}>
              <Pressable onPress={() => setView('grid')} style={[s.viewBtn, view === 'grid' && s.viewOn]} accessibilityLabel="Grid view"><Icon name="grid" size={13} color={view === 'grid' ? '#FFFFFF' : t.color.text} /></Pressable>
              <Pressable onPress={() => setView('list')} style={[s.viewBtn, view === 'list' && s.viewOn]} accessibilityLabel="List view"><Icon name="list" size={13} color={view === 'list' ? '#FFFFFF' : t.color.text} /></Pressable>
            </View>
          </View>
          <View style={s.sectionRow}>
            <View>
              <Text style={s.sectionTitle}>Recent projects</Text>
              <Text style={s.sectionCount}>{shown.length} project{shown.length === 1 ? '' : 's'} · Saved on this device</Text>
            </View>
          </View>
          {nav === 'starred' && (
            <Text style={s.empty}>No starred projects yet. Star support is planned — your projects are safe under Recents.</Text>
          )}
          {nav === 'shared' && (
            <Text style={s.empty}>No shared projects yet. Sharing is not connected in this local-first build — your projects stay on this device under Recents.</Text>
          )}
          {nav === 'community' && (
            <Text style={s.empty}>Community templates are coming soon. Your local projects stay below.</Text>
          )}
          {nav !== 'starred' && nav !== 'shared' && nav !== 'community' && shown.length === 0 && (
            <Text style={s.empty}>{query ? 'No projects match this search.' : 'No projects yet. Create one to start designing.'}</Text>
          )}
          {nav !== 'starred' && nav !== 'shared' && nav !== 'community' && shown.length > 0 && view === 'grid' && (
            <View style={s.grid}>
              {shown.map((p, i) => (
                <ProjectCard key={p.id} p={p} tint={THUMB_TINTS[i % THUMB_TINTS.length]} menuOpen={menuId === p.id} renaming={renaming === p.id} draft={draft} setDraft={setDraft} onOpen={() => onOpen(p.id)} onMenu={() => setMenuId(menuId === p.id ? null : p.id)} onRenameStart={() => startRename(p)} onRenameCommit={() => commitRename(p)} onDuplicate={() => { onDuplicate(p.id); setMenuId(null); }} onDelete={() => askDelete(p.id)} />
              ))}
            </View>
          )}
          {nav !== 'starred' && nav !== 'shared' && nav !== 'community' && shown.length > 0 && view === 'list' && (
            <View>
              {shown.map((p) => {
                const frames = framesOf(p.design);
                return (
                  <View key={p.id}>
                    <View style={s.row}>
                      <Pressable onPress={() => onOpen(p.id)} style={s.rowMain}>
                        <View style={s.rowThumb}><RowMini p={p} /></View>
                        <View style={{ flex: 1 }}>
                          {renaming === p.id
                            ? <TextInput autoFocus value={draft} onChangeText={setDraft} onBlur={() => commitRename(p)} onSubmitEditing={() => commitRename(p)} style={s.rename} />
                            : <Text style={s.rowName}>{p.name}</Text>}
                          <Text style={s.rowMeta}>{frames.length} frame{frames.length === 1 ? '' : 's'} · {p.compositions.length} comp{p.compositions.length === 1 ? '' : 's'} · {editedLabel(p.updatedAt)}</Text>
                        </View>
                      </Pressable>
                      <Pressable onPress={() => setMenuId(menuId === p.id ? null : p.id)} style={s.rowMenuBtn} accessibilityLabel={`Project options for ${p.name}`}><Icon name="dots" size={14} color={t.color.textSecondary} /></Pressable>
                    </View>
                    {menuId === p.id && <View style={s.menu}>
                      <Pressable onPress={() => { onOpen(p.id); setMenuId(null); }}><Text style={s.menuItem}>Open</Text></Pressable>
                      <Pressable onPress={() => startRename(p)}><Text style={s.menuItem}>Rename</Text></Pressable>
                      <Pressable onPress={() => { onDuplicate(p.id); setMenuId(null); }}><Text style={s.menuItem}>Duplicate</Text></Pressable>
                      <Pressable onPress={() => askDelete(p.id)}><Text style={[s.menuItem, { color: t.color.danger }]}>Delete…</Text></Pressable>
                    </View>}
                  </View>
                );
              })}
            </View>
          )}
          {shown.length > 0 && (
            <View style={s.details}>
              <Text style={s.detailsTitle}>Project details</Text>
              {shown.map((p) => (
                <Pressable key={p.id} onPress={() => onOpen(p.id)} style={s.detailRow}>
                  <Text style={s.detailName} numberOfLines={1}>{p.name}</Text>
                  <Text style={s.detailMeta}>Design · Motion {p.compositions.length} · {editedLabel(p.updatedAt)}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <Text style={s.workflowTitle}>One project. Two connected workspaces.</Text>
          <Text style={s.workflowDesc}>Design graphics, open a motion composition, and keep every layer editable.</Text>
        </ScrollView>
      </View>
    </View>
  );
}

function ProjectCard({ p, tint, menuOpen, renaming, draft, setDraft, onOpen, onMenu, onRenameStart, onRenameCommit, onDuplicate, onDelete }: { p: Project; tint: string; menuOpen: boolean; renaming: boolean; draft: string; setDraft: (v: string) => void; onOpen: () => void; onMenu: () => void; onRenameStart: () => void; onRenameCommit: () => void; onDuplicate: () => void; onDelete: () => void }) {
  const frames = framesOf(p.design);
  const motionCount = p.compositions.length;
  return (
    <View style={s.card}>
      <Pressable onPress={onOpen} style={[s.preview, { backgroundColor: tint }]}>
        <View style={s.thumbCanvas}>{frames.slice(0, 1).map((f) => (
          <View key={f.id} style={[s.thumbInner, { backgroundColor: f.fill }]}>
            {p.design.layers.filter((l) => l.parentId === f.id && l.visible).slice(0, 6).map((l) => (
              <View key={l.id} style={{ position: 'absolute', left: `${(l.x / f.width) * 100}%`, top: `${(l.y / f.height) * 100}%`, width: `${Math.max(6, (l.width / f.width) * 100)}%`, height: `${Math.max(6, (l.height / f.height) * 100)}%`, backgroundColor: l.type === 'text' ? 'transparent' : l.fill, borderRadius: l.type === 'ellipse' ? 99 : 2 }}>
                {l.type === 'text' && <Text numberOfLines={1} style={{ fontSize: 10, fontWeight: '800', color: l.fill }}>{l.text?.split('\n')[0]}</Text>}
              </View>
            ))}
          </View>
        ))}{frames.length === 0 && <Text style={s.muted}>Empty canvas</Text>}</View>
      </Pressable>
      <View style={s.info}>
        <View style={s.infoTop}>
          <View style={{ flex: 1 }}>
            {renaming
              ? <TextInput autoFocus value={draft} onChangeText={setDraft} onBlur={onRenameCommit} onSubmitEditing={onRenameCommit} style={s.rename} />
              : <Text style={s.name} numberOfLines={1}>{p.name}</Text>}
          </View>
          <Pressable onPress={onMenu} style={s.menuBtn} accessibilityLabel={`Project options for ${p.name}`}><Icon name="dots" size={14} color={t.color.textSecondary} /></Pressable>
        </View>
        <Text style={s.cardMeta}>Design · Motion {motionCount} · {editedLabel(p.updatedAt)}</Text>
      </View>
      {menuOpen && (
        <View style={s.menu}>
          <Pressable onPress={onOpen}><Text style={s.menuItem}>Open</Text></Pressable>
          <Pressable onPress={onRenameStart}><Text style={s.menuItem}>Rename</Text></Pressable>
          <Pressable onPress={onDuplicate}><Text style={s.menuItem}>Duplicate</Text></Pressable>
          <Pressable onPress={onDelete}><Text style={[s.menuItem, { color: t.color.danger }]}>Delete…</Text></Pressable>
        </View>
      )}
    </View>
  );
}

function RowMini({ p }: { p: Project }) {
  const frames = framesOf(p.design);
  const f = frames[0];
  if (!f) return <Text style={s.muted}>—</Text>;
  return (
    <View style={[s.rowThumbInner, { backgroundColor: f.fill }]}>
      {p.design.layers.filter((l) => l.parentId === f.id && l.visible).slice(0, 4).map((l) => (
        <View key={l.id} style={{ position: 'absolute', left: `${(l.x / f.width) * 100}%`, top: `${(l.y / f.height) * 100}%`, width: `${Math.max(8, (l.width / f.width) * 100)}%`, height: `${Math.max(10, (l.height / f.height) * 100)}%`, backgroundColor: l.type === 'text' ? 'transparent' : l.fill, borderRadius: l.type === 'ellipse' ? 99 : 2 }} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: t.color.panel, flexDirection: 'row' },
  side: { width: 240, backgroundColor: t.color.sidebar, borderRightWidth: 1, borderColor: t.color.divider, paddingHorizontal: 16, paddingTop: 24, paddingBottom: 16 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mark: { width: 24, height: 24, borderRadius: 4, backgroundColor: t.color.brand },
  brandChevron: { fontSize: 14, lineHeight: 20, color: t.color.textSecondary },
  logo: { fontSize: 16, fontWeight: '600', color: t.color.text, letterSpacing: 0.2 },
  logoSub: { fontSize: 11, fontWeight: '500', color: t.color.textSecondary, marginTop: 4, letterSpacing: 1.2 },
  searchGlyph: { fontSize: 14, lineHeight: 18, color: t.color.textMuted, width: 14 },
  navGlyph: { width: 18, fontSize: 14, lineHeight: 20, textAlign: 'center', color: t.color.textSecondary },
  navGlyphOn: { color: '#FFFFFF' },
  workspacePlus: { fontSize: 16, lineHeight: 20, color: t.color.textSecondary },
  wsChevron: { fontSize: 14, lineHeight: 18, color: t.color.textSecondary },
  helpGlyph: { width: 12, fontSize: 12, color: t.color.textMuted },
  newPlus: { color: '#FFFFFF', fontSize: 14, lineHeight: 16 },
  chipGlyph: { fontSize: 16, lineHeight: 20, color: t.color.text },
  infoGlyph: { color: t.color.text, fontSize: 12, lineHeight: 14 },
  viewGlyph: { fontSize: 17, lineHeight: 24, color: t.color.textMuted },
  viewGlyphOn: { color: t.color.text },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 10, height: 36, marginTop: 16, backgroundColor: t.color.panel },
  searchBoxNarrow: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 10, height: 36, minWidth: 180, flex: 1, backgroundColor: t.color.panel },
  searchInput: { flex: 1, fontSize: 12, color: t.color.text, outlineStyle: 'none' as never },
  searchKbd: { fontSize: 10, color: t.color.textMuted },
  navCol: { marginTop: 24, gap: 10 },
  navItem: { height: 32, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, borderRadius: 4, borderWidth: 1, borderColor: t.color.divider, backgroundColor: t.color.panel },
  navOn: { backgroundColor: '#262626', borderColor: '#262626' },
  navText: { fontSize: 12, color: t.color.text, fontWeight: '500' },
  navTextOn: { color: '#FFFFFF', fontWeight: '500' },
  divider: { height: 1, backgroundColor: t.color.divider, marginVertical: 16 },
  wsLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wsLabel: { fontSize: 11, color: t.color.textSecondary, fontWeight: '500', letterSpacing: 0.6 },
  wsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  avatar: { width: 24, height: 24, borderRadius: 4, backgroundColor: '#262626', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFF', fontWeight: '600', fontSize: 11 },
  wsName: { fontSize: 14, color: t.color.text, fontWeight: '600', flex: 1 },
  wsProj: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 4, paddingVertical: 6 },
  wsDash: { fontSize: 12, color: t.color.textMuted },
  wsProjText: { fontSize: 12, color: t.color.text },
  localLabel: { fontSize: 9, letterSpacing: 1, color: t.color.textSecondary, fontWeight: '700' },
  localText: { fontSize: 12, color: t.color.text, marginTop: 4 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, backgroundColor: t.color.panel, paddingHorizontal: 10, height: 32 },
  profileText: { fontSize: 12, color: t.color.text, fontWeight: '500' },
  helpRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 10 },
  helpText: { fontSize: 12, color: t.color.textSecondary },
  main: { flex: 1, minWidth: 0, backgroundColor: t.color.panel },
  header: { height: 80, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 32, gap: 12, flexWrap: 'wrap' },
  headerTitle: { fontSize: 24, fontWeight: '600', color: t.color.text },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 16, flex: 1, justifyContent: 'flex-end' },
  newBtn: { minWidth: 152, backgroundColor: '#262626', borderRadius: 4, paddingHorizontal: 16, height: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  newText: { color: '#FFF', fontWeight: '500', fontSize: 12 },
  importBtn: { borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 14, height: 32, justifyContent: 'center', backgroundColor: t.color.panel, minWidth: 130, alignItems: 'center' },
  importText: { color: t.color.text, fontWeight: '500', fontSize: 12 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 32, marginTop: 12, backgroundColor: t.color.sidebar, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 12, paddingVertical: 10 },
  noticeText: { flex: 1, fontSize: 12, color: t.color.text },
  noticeDismiss: { fontSize: 12, color: t.color.text, fontWeight: '600' },
  confirm: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 32, marginTop: 12, backgroundColor: t.color.dangerSoft, borderWidth: 1, borderColor: t.color.danger, borderRadius: 4, paddingHorizontal: 12, paddingVertical: 10, flexWrap: 'wrap' },
  confirmText: { flex: 1, minWidth: 240, fontSize: 12, color: t.color.text },
  confirmDelete: { backgroundColor: t.color.danger, borderRadius: 4, paddingHorizontal: 14, paddingVertical: 8 },
  confirmDeleteText: { color: '#FFF', fontSize: 12, fontWeight: '600' },
  confirmCancel: { borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: t.color.panel },
  confirmCancelText: { color: t.color.text, fontSize: 12, fontWeight: '500' },
  headerDivider: { height: 1, backgroundColor: t.color.divider },
  scroll: { paddingHorizontal: 32, paddingTop: 28, paddingBottom: 24 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  mainSearch: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 10, height: 36, width: 400, maxWidth: '100%', backgroundColor: t.color.panel },
  intro: { display: 'none' },
  introLeft: { flex: 1 },
  eyebrow: { fontSize: 11, color: t.color.textSecondary, fontWeight: '500' },
  hero: { fontSize: 24, fontWeight: '600', color: t.color.text },
  introDesc: { fontSize: 12, color: t.color.textSecondary },
  chips: { display: 'none' },
  chip: { display: 'none' },
  chipText: { fontSize: 12, color: t.color.text },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 36, marginBottom: 24, gap: 12, flexWrap: 'wrap' },
  sectionTitle: { fontSize: 16, fontWeight: '600', color: t.color.text },
  sectionCount: { fontSize: 12, color: t.color.textSecondary, marginTop: 9 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  drop: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 12, height: 32, backgroundColor: t.color.panel, minWidth: 140, justifyContent: 'center' },
  dropText: { fontSize: 12, color: t.color.text, fontWeight: '500' },
  viewToggle: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, overflow: 'hidden', height: 32, minWidth: 120 },
  viewBtn: { flex: 1, height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: t.color.panel, paddingHorizontal: 12 },
  viewOn: { backgroundColor: '#262626' },
  empty: { fontSize: 12, color: t.color.textSecondary, paddingVertical: 24 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 24 },
  card: { width: 280, minHeight: 236, borderRadius: 4, borderWidth: 1, borderColor: t.color.divider, backgroundColor: t.color.panel, overflow: 'hidden', padding: 16 },
  preview: { height: 132, alignItems: 'center', justifyContent: 'center', borderRadius: 4, overflow: 'hidden' },
  thumbCanvas: { flex: 1, alignItems: 'center', justifyContent: 'center', width: '100%' },
  thumbInner: { width: '100%', height: 132, position: 'relative', overflow: 'hidden' },
  info: { paddingTop: 12 },
  infoTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  infoIcon: { display: 'none' },
  name: { fontSize: 12, fontWeight: '500', color: t.color.text },
  cardMeta: { fontSize: 11, color: t.color.textSecondary, marginTop: 6 },
  pills: { display: 'none' },
  pillGray: { display: 'none' },
  pillGrayText: { fontSize: 11, color: t.color.textSecondary },
  pillPurple: { display: 'none' },
  pillPurpleText: { fontSize: 11, color: t.color.text },
  muted: { fontSize: 11, color: t.color.textMuted },
  menuBtn: { paddingHorizontal: 6, paddingVertical: 2 },
  menu: { borderTopWidth: 1, borderColor: t.color.divider, padding: 6, backgroundColor: t.color.panel },
  menuItem: { fontSize: 12, color: t.color.text, paddingVertical: 7, paddingHorizontal: 8 },
  rename: { borderWidth: 1, borderColor: t.color.text, borderRadius: 4, padding: 6, fontSize: 12, color: t.color.text },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, marginBottom: 8, padding: 8 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowThumb: { width: 96, height: 54, backgroundColor: t.color.sidebar, borderRadius: 4, borderWidth: 1, borderColor: t.color.divider, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  rowThumbInner: { width: 84, height: 46, borderRadius: 4, position: 'relative', overflow: 'hidden' },
  rowName: { fontSize: 12, fontWeight: '600', color: t.color.text },
  rowMeta: { fontSize: 11, color: t.color.textSecondary, marginTop: 3 },
  rowMenuBtn: { paddingHorizontal: 10, paddingVertical: 8 },
  details: { backgroundColor: t.color.sidebar, borderRadius: 4, paddingHorizontal: 16, paddingVertical: 12, marginTop: 56, gap: 12 },
  detailsTitle: { fontSize: 16, fontWeight: '600', color: t.color.text },
  detailRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: t.color.panel, height: 40, paddingHorizontal: 16, borderRadius: 4, gap: 16 },
  detailName: { fontSize: 12, fontWeight: '500', color: t.color.text, flex: 1 },
  detailMeta: { fontSize: 11, color: t.color.textSecondary },
  workflow: { display: 'none' },
  workflowTitle: { fontSize: 14, fontWeight: '600', color: t.color.text, marginTop: 56 },
  workflowDesc: { fontSize: 12, color: t.color.textSecondary, marginTop: 12 },
  footer: { fontSize: 11, color: t.color.textMuted, marginTop: 16 },
});
