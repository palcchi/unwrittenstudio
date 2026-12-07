import { ExportDialog } from '../export/ExportDialog';
import { EditorHeader } from '../editor/EditorHeader';
import { MotionCanvas } from './MotionCanvas';
import { readPageSession, writePageSession, type CanvasView } from '../editor/session';
import { pageLayers } from '../../domain/design/pages';
import { EditorButton, SegmentedControl } from '../editor/EditorControls';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text, TextInput } from '../../theme/typography';
import { canParent, evaluateMotionLayer } from '../../domain/animation/evaluate';
import { tokens as t } from '../../theme/tokens';
import { MotionIcon as Icon } from '../../theme/figmaAssets';
import type { IconName } from '../../theme/icons';
import { ANIMATABLE, BEZIER_PRESETS, deleteKeyframe, findKeyframe, findProp, is3DProperty, retimeKeyframe, updateKeyframe, upsertKeyframe, type AnimatableProperty, type BezierHandles, type Composition, type Interpolation, type MotionLayer } from '../../domain/motion/composition';
import { ensureComposition, frameSummaries, isOrphanComposition, orphanCompositions, syncProject, type Project } from '../../domain/project/project';
import { MOTION_HISTORY_LIMIT, isSameProject, takeFuture, takePast } from '../../domain/commands/motionHistory';
import { formatTimecode, frameToSeconds, secondsToFrame, snapTimeToFrame } from '../../domain/timeline/time';
import { compositionFrameToSvg } from '../../domain/export/svg';
import { createId, type DesignLayer } from '../../domain/design/document';

type Props = { project: Project; durable: boolean; onChange: (p: Project) => void; onBack: () => void; initialFrame?: string; initialPage?: string; onFrameChange: (frame: string) => void; onDesign: (frame?: string) => void };
const fmtClock = (seconds: number, fps = 30) => formatTimecode(seconds, fps);
const propertyLabel = (p: AnimatableProperty) => p === 'x' ? 'Position X' : p === 'y' ? 'Position Y' : p === 'opacity' ? 'Opacity' : p;
const INTERPS: Interpolation[] = ['linear', 'hold', 'ease-in', 'ease-out', 'ease-in-out', 'bezier'];

export function MotionWorkspace({ project, durable, onChange, onBack, onDesign, initialFrame, initialPage, onFrameChange }: Props) {
  const { width: winW, height: winH } = useWindowDimensions();
  const narrow = winW < 900;
  const synced = useMemo(() => syncProject(project), [project]);
  const initialPageId = project.design.layers.find(layer => layer.id === initialFrame)?.pageId ?? initialPage ?? project.design.pages[0].id;
  const initialSession = readPageSession(project.design.id, initialPageId);
  const initialFrames = new Set(pageLayers(project.design, initialPageId).filter(layer => layer.type === 'frame').map(layer => layer.id));
  const firstComp = project.compositions.find(c => c.sourceFrameId === (initialFrame ?? initialSession.activeFrameId)) ?? project.compositions.find(c => initialFrames.has(c.sourceFrameId)) ?? project.compositions[0];
  const [activePageId, setActivePageId] = useState(initialPageId);
  const [canvasView, setCanvasView] = useState<CanvasView>(() => initialSession.view ?? { zoom: 1, pan: { x: 0, y: 0 } });
  const [initialFit] = useState(() => !initialSession.view);
  const [fitPageRequest, setFitPageRequest] = useState(0);
  const [fitFrameRequest, setFitFrameRequest] = useState(0);
  const [activeCompId, setActiveCompId] = useState<string | null>(firstComp?.id ?? null);
  const [timeRaw, setTime] = useState(() => firstComp ? initialSession.motionTimes?.[firstComp.id] ?? 0 : 0); const [playing, setPlaying] = useState(false);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(() => {
    const sourceId = initialSession.selectedIds?.at(-1);
    return sourceId ? firstComp?.layers.find(layer => layer.sourceLayerId === sourceId)?.id ?? null : firstComp?.layers.at(-1)?.id ?? null;
  }); const [selectedProp, setSelectedProp] = useState<AnimatableProperty>('x');
  const [selectedKfId, setSelectedKfId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'properties' | 'effects'>('properties');
  const [loop, setLoop] = useState(true);
  const [snap, setSnap] = useState(true);
  const [showSafe, setShowSafe] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [showBrowser, setShowBrowser] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [compNameEdit, setCompNameEdit] = useState<string | null>(null);
  const [layerQuery, setLayerQuery] = useState('');
  const [interp, setInterp] = useState<Interpolation>('ease-in-out'); const [tlZoom, setTlZoom] = useState(1);
  const [bezier, setBezier] = useState<BezierHandles>(BEZIER_PRESETS[3].handles);
  // (lane geometry is derived from pxPerSec/contentW — no measured ruler state)
  const [syncSuppressed, setSyncSuppressed] = useState(false);
  const proj = syncSuppressed ? project : synced;
  const [past, setPast] = useState<Project[]>([]);
  const [future, setFuture] = useState<Project[]>([]);
  const projRef = useRef(project);
  // Keep the last committed parent snapshot, not the derived `synced` view.
  // This lets the first Design→Motion reconciliation itself be undoable.
  useEffect(() => { projRef.current = project; });
  const onChangeRef = useRef(onChange); useEffect(() => { onChangeRef.current = onChange; });
  const projectId = project.id;
  const lastProjectId = useRef(projectId);
  useEffect(() => {
    if (lastProjectId.current !== projectId) {
      lastProjectId.current = projectId;
      setPast([]); setFuture([]); setSyncSuppressed(false);
    }
  }, [projectId]);
  const commit = (next: Project) => {
    const cur = projRef.current;
    if (isSameProject(cur, next)) return;
    setPast((p) => takePast(p, cur, MOTION_HISTORY_LIMIT));
    setFuture([]);
    onChangeRef.current({ ...next, updatedAt: Date.now() });
  };
  const commitRef = useRef(commit);
  useEffect(() => { commitRef.current = commit; });
  const undo = () => {
    const prev = past[past.length - 1];
    if (!prev) return;
    const cur = projRef.current;
    setPast((p) => p.slice(0, -1));
    setFuture((f) => takeFuture(f, cur, MOTION_HISTORY_LIMIT));
    setSyncSuppressed(!isSameProject(prev, syncProject(prev)));
    onChangeRef.current(prev);
  };
  const redo = () => {
    const nxt = future[0];
    if (!nxt) return;
    const cur = projRef.current;
    setFuture((f) => f.slice(1));
    setPast((p) => takePast(p, cur, MOTION_HISTORY_LIMIT));
    setSyncSuppressed(!isSameProject(nxt, syncProject(nxt)));
    onChangeRef.current(nxt);
  };
  const canUndo = past.length > 0;
  const canRedo = future.length > 0;
  const comp: Composition | undefined = proj.compositions.find((c) => c.id === activeCompId) ?? proj.compositions[0];
  const time = comp ? (snap ? snapTimeToFrame(Math.min(timeRaw, comp.duration), comp.frameRate) : Math.max(0, Math.min(comp.duration, timeRaw))) : timeRaw;
  const sources = useMemo(() => new Map(proj.design.layers.map((l) => [l.id, l])), [proj.design]);
  const selMotion: MotionLayer | null = comp?.layers.find((l) => l.id === selectedLayerId) ?? null;
  const page = proj.design.pages.find(page => page.id === activePageId) ?? proj.design.pages[0];
  const pageFrameIds = new Set(pageLayers(proj.design, page.id).filter(layer => layer.type === 'frame').map(layer => layer.id));
  const summaries = frameSummaries(proj).filter(({ frame }) => pageFrameIds.has(frame.id));
  const orphans = orphanCompositions(proj);
  const compOrphaned = comp ? isOrphanComposition(proj, comp) : false;
  useEffect(() => {
    writePageSession(proj.design.id, page.id, {
      view: canvasView,
      selectedIds: selMotion ? [selMotion.sourceLayerId] : comp ? [comp.sourceFrameId] : [],
      activeFrameId: comp?.sourceFrameId,
      motionTimes: comp ? { [comp.id]: timeRaw } : {},
    });
  }, [proj.design.id, page.id, canvasView, selMotion, comp, timeRaw]);
  const last = useRef(0);
  // Timeline scrub gesture state. Zone widths come from onLayout state; the
  // responders are created once in a mount effect and read the latest
  // geometry through scrubState, so no ref is touched during render.
  const dragStart = useRef(0);
  const scrubState = useRef({ time: 0, duration: 10, pxPerSec: 76 });
  useEffect(() => { scrubState.current = { time, duration: comp?.duration ?? 10, pxPerSec: 76 * tlZoom }; });
  type ScrubPan = ReturnType<typeof PanResponder.create>;
  const [pans, setPans] = useState<{ ruler: ScrubPan; lane: ScrubPan } | null>(null);
  useEffect(() => {
    const make = () => PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 4 && Math.abs(g.dx) >= Math.abs(g.dy),
      onPanResponderGrant: () => { dragStart.current = scrubState.current.time; },
      onPanResponderMove: (_e, g) => {
        const s = scrubState.current;
        setPlaying(false);
        setTime(Math.max(0, Math.min(s.duration, dragStart.current + g.dx / Math.max(12, s.pxPerSec))));
      },
      onPanResponderTerminationRequest: () => true,
    });
    setPans({ ruler: make(), lane: make() });
  }, []);

  const compId = comp?.id; const compDuration = comp?.duration;
  const loopRef = useRef(loop);
  useEffect(() => { loopRef.current = loop; });
  useEffect(() => { if (syncSuppressed) return; if (synced !== project) commitRef.current(synced); }, [synced, project, syncSuppressed]);
  const timeRef = useRef(timeRaw);
  useEffect(() => { timeRef.current = timeRaw; });
  useEffect(() => {
    if (!playing || compDuration == null) return;
    const duration: number = compDuration;
    last.current = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      const dt = (now - last.current) / 1000;
      last.current = now;
      const n = timeRef.current + dt;
      if (n >= duration) {
        if (loopRef.current) setTime(0);
        else { setPlaying(false); setTime(duration); }
      } else setTime(n);
    }, 33);
    return () => clearInterval(id);
  }, [playing, compId, compDuration]);

  const patchComp = (patch: Partial<Composition>) => comp && commit({ ...proj, compositions: proj.compositions.map((c) => (c.id === comp.id ? { ...c, ...patch } : c)) });
  const patchLayer = (id: string, fn: (l: MotionLayer) => MotionLayer) => comp && patchComp({ layers: comp.layers.map((l) => (l.id === id ? fn(l) : l)) });
  const currentValue = (l: MotionLayer, p: AnimatableProperty) => evaluateMotionLayer(l, sources.get(l.sourceLayerId) ?? null, time, comp?.camera.fov ?? 50)[p] as number;
  const addKf = () => {
    if (!selMotion || selMotion.locked || !comp) return;
    const apply = (l: MotionLayer) => upsertKeyframe(l, selectedProp, time, currentValue(l, selectedProp), interp, comp.frameRate, interp === 'bezier' ? bezier : undefined);
    if (is3DProperty(selectedProp) && !selMotion.is3D) patchLayer(selMotion.id, (l) => apply({ ...l, is3D: true }));
    else patchLayer(selMotion.id, apply);
    setSelectedKfId(null);
  };
  const setKfValue = (v: number) => { if (!selMotion || selMotion.locked) return; patchLayer(selMotion.id, (l) => upsertKeyframe(l, selectedProp, time, v, interp, comp?.frameRate ?? 30, interp === 'bezier' ? bezier : undefined)); };
  const selectedKf = selMotion && selectedKfId ? findKeyframe(selMotion, selectedProp, selectedKfId) : null;
  const selectKeyframe = (layer: MotionLayer, prop: AnimatableProperty, kfId: string, kfTime: number) => { setSelectedLayerId(layer.id); setSelectedProp(prop); setSelectedKfId(kfId); setPlaying(false); setTime(kfTime); };
  const patchSelectedKf = (patch: Partial<{ value: number; interpolation: Interpolation; bezier: BezierHandles }>) => { if (!selMotion || selMotion.locked || !selectedKfId) return; patchLayer(selMotion.id, (l) => updateKeyframe(l, selectedProp, selectedKfId, patch)); if (patch.interpolation) setInterp(patch.interpolation); if (patch.bezier) setBezier(patch.bezier); };
  const retimeSelectedKf = (frameDelta: number) => {
    if (!selMotion || selMotion.locked || !selectedKf || !comp) return;
    const nextFrame = secondsToFrame(selectedKf.time, comp.frameRate) + frameDelta;
    patchLayer(selMotion.id, (l) => retimeKeyframe(l, selectedProp, selectedKf.id, frameToSeconds(nextFrame, comp.frameRate), comp.frameRate));
    setTime(frameToSeconds(Math.max(0, nextFrame), comp.frameRate));
  };
  const deleteSelectedKf = () => { if (!selMotion || selMotion.locked || !selectedKfId) return; patchLayer(selMotion.id, (l) => deleteKeyframe(l, selectedProp, selectedKfId)); setSelectedKfId(null); };
  const stepFrame = (dir: 1 | -1) => { if (!comp) return; setPlaying(false); setTime(frameToSeconds(Math.max(0, Math.min(secondsToFrame(comp.duration, comp.frameRate), secondsToFrame(time, comp.frameRate) + dir)), comp.frameRate)); };
  const renameComposition = (name: string) => {
    if (!comp) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    // Keep the Design frame name in step so the next sync does not revert it.
    commit({ ...proj, compositions: proj.compositions.map((c) => (c.id === comp.id ? { ...c, name: trimmed } : c)), design: { ...proj.design, layers: proj.design.layers.map((l) => (l.id === comp.sourceFrameId ? { ...l, name: trimmed } : l)) } });
  };

  const selectComposition = (next: Composition, sourceLayerId?: string) => {
    const nextPage = proj.design.layers.find(layer => layer.id === next.sourceFrameId)?.pageId ?? page.id;
    if (comp) writePageSession(proj.design.id, page.id, { motionTimes: { [comp.id]: timeRaw } });
    const remembered = readPageSession(proj.design.id, nextPage);
    if (nextPage !== page.id) {
      setActivePageId(nextPage);
      if (remembered.view) setCanvasView(remembered.view);
      else setFitPageRequest(n => n + 1);
    }
    setActiveCompId(next.id);
    setSelectedLayerId(sourceLayerId ? next.layers.find(layer => layer.sourceLayerId === sourceLayerId)?.id ?? null : null);
    setSelectedKfId(null);
    setCompNameEdit(null);
    setPlaying(false);
    if (next.id !== comp?.id) setTime(remembered.motionTimes?.[next.id] ?? 0);
    onFrameChange(next.sourceFrameId);
    if (narrow) setShowBrowser(false);
  };
  const openFrame = (frameId: string, sourceLayerId?: string) => {
    const next = ensureComposition(proj, frameId);
    if (next !== proj) commit(next);
    const composition = next.compositions.find(c => c.sourceFrameId === frameId);
    if (composition) selectComposition(composition, sourceLayerId);
  };
  const scrubTo = (x: number) => { if (!comp) return; setPlaying(false); setTime(Math.max(0, Math.min(comp.duration, x / Math.max(12, 76 * tlZoom)))); };
  // Web shortcuts: Space play/pause, arrows step one frame, Home/End jump,
  // Ctrl/⌘ Z undo/redo, Delete removes the selected keyframe. Typing is exempt.
  const keysRef = useRef({ stepFrame, deleteSelectedKf, undo, redo });
  useEffect(() => { keysRef.current = { stepFrame, deleteSelectedKf, undo, redo }; });
  useEffect(() => {
    const w = globalThis as any;
    if (!w.addEventListener) return;
    const onKey = (e: any) => {
      const target = e.target as { tagName?: string; isContentEditable?: boolean } | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      const mod = e.metaKey || e.ctrlKey;
      const fn = keysRef.current;
      if (mod && String(e.key).toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); fn.undo(); }
      else if (mod && (String(e.key).toLowerCase() === 'y' || (String(e.key).toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); fn.redo(); }
      else if (e.key === ' ') { e.preventDefault(); setPlaying((p) => !p); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); fn.stepFrame(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); fn.stepFrame(1); }
      else if (e.key === 'Home') { e.preventDefault(); setPlaying(false); setTime(0); }
      else if (e.key === 'End' && compDuration != null) { e.preventDefault(); setPlaying(false); setTime(compDuration); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { fn.deleteSelectedKf(); }
    };
    w.addEventListener('keydown', onKey);
    return () => w.removeEventListener('keydown', onKey);
  }, [compDuration]);

  if (!comp) return <View style={s.root}><View style={s.header}><Pressable onPress={onBack}><Text style={s.brand}>unwritten <Text style={s.muted}>/ MOTION</Text></Text></Pressable><Pressable onPress={() => onDesign()} style={s.primary}><Text style={s.primaryText}>Design</Text></Pressable></View><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}><Text style={s.h}>No composition yet</Text><Text style={s.muted}>Create a frame in Design, then open it here as a composition.</Text>{summaries.map(({ frame }) => <Pressable key={frame.id} onPress={() => openFrame(frame.id)} style={s.primary}><Text style={s.primaryText}>Create composition from “{frame.name}”</Text></Pressable>)}</View></View>;

  const pxPerSec = 76 * tlZoom;
  const contentW = Math.max(160, Math.round(comp.duration * pxPerSec));
  const totalKeyframes = comp.layers.reduce((n, l) => n + l.properties.reduce((m, p) => m + p.keyframes.length, 0), 0);
  const totalTracks = comp.layers.reduce((n, l) => n + Math.max(1, l.properties.length), 0);
  const tickStep = Math.max(1, Math.ceil(comp.duration / 120));
  const rulerTicks = Array.from({ length: Math.floor(comp.duration / tickStep) + 1 }, (_, i) => i * tickStep);
  const motionLayerRow = (layer: MotionLayer) => (
    <Pressable key={layer.id} accessibilityRole="button" accessibilityLabel={`Select ${layer.name} in layers`} accessibilityState={{ selected: selectedLayerId === layer.id }} onPress={() => { setSelectedLayerId(layer.id); setSelectedKfId(null); }} style={[s.layerRow, selectedLayerId === layer.id && s.layerSel]}>
      <Icon name={sources.get(layer.sourceLayerId)?.type === 'text' ? 'text' : 'rect'} size={14} color={t.color.textSecondary} />
      <Text style={[s.layerName, selectedLayerId === layer.id && s.layerNameOn, layer.orphaned && { color: t.color.danger }]} numberOfLines={1}>{layer.name}{layer.orphaned ? sources.has(layer.sourceLayerId) ? ' · unlinked' : ' · deleted' : ''}</Text>
      <Pressable onPress={event => { event.stopPropagation(); patchLayer(layer.id, previous => ({ ...previous, visible: !previous.visible })); }} style={s.eyeHit} accessibilityRole="button" accessibilityLabel={layer.visible ? `Hide ${layer.name} in preview` : `Show ${layer.name} in preview`}>
        <Icon name={layer.visible ? 'eye' : 'eyeOff'} size={14} color={layer.visible ? t.color.textSecondary : t.color.textMuted} />
      </Pressable>
      <Pressable onPress={event => { event.stopPropagation(); patchLayer(layer.id, previous => ({ ...previous, locked: !previous.locked })); }} style={s.eyeHit} accessibilityRole="button" accessibilityLabel={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`}>
        <Icon name={layer.locked ? 'lock' : 'unlock'} size={11} color={layer.locked ? t.color.text : t.color.textMuted} />
      </Pressable>
    </Pressable>
  );
  const browserPanel = (
    <View style={[s.left, narrow && s.overlayPanel, narrow && { maxHeight: winH * 0.65 }]}>
      <View style={s.panelTitleRow}><Text style={s.panelTitle}>Layers</Text>{narrow && <EditorButton label="Close layers" icon="x" iconOnly onPress={() => setShowBrowser(false)} />}</View>
      <View style={s.searchBox}>
        <Icon name="search" size={13} color={t.color.textMuted} />
        <TextInput value={layerQuery} onChangeText={setLayerQuery} placeholder="Search layers" placeholderTextColor={t.color.textMuted} style={s.searchInput} accessibilityLabel="Search layers" />
      </View>
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        <View style={s.secRow}><Text style={s.secLabel}>{page.name}</Text></View>
        {summaries.map(({ frame }) => {
          const active = comp.sourceFrameId === frame.id;
          const children = proj.design.layers.filter(layer => layer.parentId === frame.id);
          const query = layerQuery.trim().toLowerCase();
          if (query && !frame.name.toLowerCase().includes(query) && !children.some(layer => layer.name.toLowerCase().includes(query))) return null;
          return <View key={frame.id}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Open frame ${frame.name} in Motion`} accessibilityState={{ selected: active }} onPress={() => openFrame(frame.id)} style={[s.compRow, active && s.compSel]}>
              <Icon name={active ? 'chevD' : 'chevR'} size={10} color={t.color.textMuted} />
              <Icon name="frame" size={14} color={active ? t.color.accentText : t.color.textSecondary} />
              <Text style={[s.compName, active && s.compNameOn]} numberOfLines={1}>{frame.name}</Text>
            </Pressable>
            {active && <View style={s.layerTree}>
              {[...children].reverse().filter(layer => !query || layer.name.toLowerCase().includes(query)).map(source => {
                const motion = comp.layers.find(layer => layer.sourceLayerId === source.id && !layer.orphaned);
                return motion ? motionLayerRow(motion) : <View key={source.id} style={s.layerRow}>
                  <Icon name={source.type === 'text' ? 'text' : 'rect'} size={14} color={t.color.textMuted} />
                  <Text numberOfLines={1} style={s.layerName}>{source.name}</Text><Text style={s.muted}>Static</Text>
                </View>;
              })}
              {comp.layers.filter(layer => layer.orphaned).map(motionLayerRow)}
            </View>}
          </View>;
        })}
        {orphans.length > 0 && <>
          <Text style={[s.secLabel, { padding: 8, marginTop: 12 }]}>Unlinked animations</Text>
          {orphans.map(orphan => <View key={orphan.id}>
            <Pressable onPress={() => selectComposition(orphan)} style={[s.compRow, comp.id === orphan.id && s.compSel]} accessibilityRole="button" accessibilityLabel={`Open unlinked animation ${orphan.name}`}>
              <Icon name="frame" size={14} color={t.color.danger} /><Text style={s.compName}>{orphan.name}</Text>
            </Pressable>
            {comp.id === orphan.id && <View style={s.layerTree}>{orphan.layers.map(motionLayerRow)}</View>}
          </View>)}
        </>}
      </ScrollView>
    </View>
  );
  const frameSettings = <>
    <Text style={s.field}>Frame name</Text>
    <TextInput value={compNameEdit ?? comp.name} onChangeText={setCompNameEdit} onBlur={() => { if (compNameEdit != null) { renameComposition(compNameEdit); setCompNameEdit(null); } }} onSubmitEditing={() => { if (compNameEdit != null) { renameComposition(compNameEdit); setCompNameEdit(null); } }} style={s.input} accessibilityLabel="Composition name" />
    <View style={s.grid2}>
      <View style={{ flex: 1 }}><Text style={s.field}>Frame rate</Text><TextInput keyboardType="numeric" value={String(comp.frameRate)} onChangeText={(v) => patchComp({ frameRate: Math.min(240, Math.max(1, Math.round(Number(v) || 30))) })} style={s.input} accessibilityLabel="Frames per second" /></View>
      <View style={{ flex: 1 }}><Text style={s.field}>Duration · seconds</Text><TextInput keyboardType="numeric" value={String(comp.duration)} onChangeText={(v) => patchComp({ duration: Math.max(1, Number(v) || 5) })} style={s.input} accessibilityLabel="Duration seconds" /></View>
    </View>
    <Text style={s.note}>{comp.width} × {comp.height} · Size follows the Design frame</Text>
  </>;
  const inspectorPanel = (
    <View style={[s.right, narrow && s.overlayRight, narrow && { maxHeight: winH * 0.72 }]}>
      {narrow && <View style={s.panelTitleRow}><Text style={s.panelTitle}>Inspector</Text><EditorButton label="Close inspector" icon="x" iconOnly onPress={() => setShowInspector(false)} /></View>}
      <View style={s.tabs}><SegmentedControl variant="tabs" label="Motion inspector tabs" value={inspectorTab} onChange={setInspectorTab}
        options={[{ value: 'properties', label: 'Properties' }, { value: 'effects', label: 'Effects' }]} /></View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        <Text style={s.selName} numberOfLines={1}>{selMotion?.name ?? comp.name}</Text>
        <Text style={s.selType}>{selMotion ? `${sources.get(selMotion.sourceLayerId)?.type ?? 'layer'}${selMotion.orphaned ? sources.has(selMotion.sourceLayerId) ? ' · unlinked animation' : ' · source deleted' : ''}${selMotion.locked ? ' · locked' : ''}` : 'Frame'}</Text>
        {inspectorTab === 'effects' ? (
          selMotion ? <>
            <Text style={s.groupTitle}>Color overlay</Text>
            <View style={s.interpWrap}>{['#263449', '#697DF8', '#EE725A', '#37B79A', '#FFFFFF'].map(color =>
              <Pressable key={color} disabled={selMotion.locked} accessibilityRole="button" accessibilityLabel={`Apply color ${color}`}
                accessibilityState={{ selected: selMotion.fillOverride === color }} onPress={() => patchLayer(selMotion.id, l => ({ ...l, fillOverride: color }))}
                style={{ width: 28, height: 28, borderRadius: 2, backgroundColor: color, borderWidth: selMotion.fillOverride === color ? 3 : 1, borderColor: selMotion.fillOverride === color ? t.color.accent : t.color.divider }} />
            )}</View>
            <EditorButton label="Restore design color" disabled={!selMotion.fillOverride || selMotion.locked} onPress={() => patchLayer(selMotion.id, l => ({ ...l, fillOverride: undefined }))} />
          </> : <Text style={s.note}>Select a layer to apply a color overlay.</Text>
        ) : <>
          {selMotion ? <>
            <Text style={s.groupTitle}>Transform</Text>
            <TransformFields comp={comp} selMotion={selMotion} sources={sources} time={time} patchLayer={patchLayer} interp={interp} bezier={bezier} />
            <Text style={s.groupTitle}>Animation</Text>
            <CompactSelect label="Animated property" value={selectedProp} onChange={value => { setSelectedProp(value as AnimatableProperty); setSelectedKfId(null); }}
              options={ANIMATABLE.filter(prop => comp.classic3D || !is3DProperty(prop)).map(prop => ({ value: prop, label: propertyLabel(prop) }))} />
            <View style={s.grid2}>
              <View style={s.fieldBox}><Text style={s.fieldK}>Value</Text><TextInput keyboardType="numeric" editable={!selMotion.locked} value={String(Math.round(currentValue(selMotion, selectedProp) * 100) / 100)} onChangeText={value => setKfValue(Number(value) || 0)} style={s.fieldV} accessibilityLabel={`Value for ${selectedProp} at playhead`} /></View>
              <EditorButton label="Add keyframe" icon="diamond" disabled={selMotion.locked} onPress={addKf} />
            </View>
            {selectedKf && <View style={s.kfEditor}>
              <Text style={s.secLabel}>Keyframe · {fmtClock(selectedKf.time, comp.frameRate)}</Text>
              <View style={[s.fieldBox, { marginTop: 8 }]}><Text style={s.fieldK}>Value</Text><TextInput keyboardType="numeric" editable={!selMotion.locked} value={String(Math.round(selectedKf.value * 100) / 100)} onChangeText={value => patchSelectedKf({ value: Number(value) || 0 })} style={s.fieldV} accessibilityLabel="Selected keyframe value" /></View>
              <CompactSelect label="Keyframe easing" value={selectedKf.interpolation} disabled={selMotion.locked} onChange={value => patchSelectedKf({ interpolation: value as Interpolation, ...(value === 'bezier' ? { bezier: selectedKf.bezier ?? bezier } : {}) })} options={INTERPS.map(value => ({ value, label: value }))} />
              {selectedKf.interpolation === 'bezier' && <CompactSelect label="Keyframe curve preset" value={BEZIER_PRESETS.find(preset => JSON.stringify(preset.handles) === JSON.stringify(selectedKf.bezier))?.name ?? ''} disabled={selMotion.locked} onChange={name => { const preset = BEZIER_PRESETS.find(preset => preset.name === name); if (preset) patchSelectedKf({ bezier: preset.handles }); }} options={[{ value: '', label: 'Custom curve' }, ...BEZIER_PRESETS.map(preset => ({ value: preset.name, label: preset.name }))]} />}
              <View style={s.grid2}>
                <EditorButton label="Move keyframe one frame earlier" icon="chevL" iconOnly disabled={selMotion.locked} onPress={() => retimeSelectedKf(-1)} />
                <EditorButton label="Move keyframe one frame later" icon="chevR" iconOnly disabled={selMotion.locked} onPress={() => retimeSelectedKf(1)} />
                <EditorButton label="Delete selected keyframe" icon="trash" disabled={selMotion.locked} onPress={deleteSelectedKf} />
              </View>
            </View>}
            <Disclosure title="Animation curve">
              <CompactSelect label="Easing for new keyframes" value={interp} onChange={value => setInterp(value as Interpolation)} options={INTERPS.map(value => ({ value, label: value }))} />
              {interp === 'bezier' && <>
                <CompactSelect label="Bezier preset" value={BEZIER_PRESETS.find(preset => JSON.stringify(preset.handles) === JSON.stringify(bezier))?.name ?? ''} onChange={name => { const preset = BEZIER_PRESETS.find(preset => preset.name === name); if (preset) setBezier(preset.handles); }} options={[{ value: '', label: 'Custom curve' }, ...BEZIER_PRESETS.map(preset => ({ value: preset.name, label: preset.name }))]} />
                {([['x1', 'y1'], ['x2', 'y2']] as const).map(pair => <View key={pair[0]} style={s.grid2}>{pair.map(key => <View key={key} style={s.fieldBox}><Text style={s.fieldK}>{key}</Text><TextInput keyboardType="numeric" value={String(bezier[key])} onChangeText={value => setBezier(previous => ({ ...previous, [key]: key.startsWith('x') ? Math.max(0, Math.min(1, Number(value) || 0)) : Number(value) || 0 }))} style={s.fieldV} accessibilityLabel={`Bezier ${key}`} /></View>)}</View>)}
              </>}
              <ValueGraph layer={selMotion} prop={selectedProp} sources={sources} duration={comp.duration} time={time} />
            </Disclosure>
            <Disclosure title="Layer options">
              <CompactSelect label="Parent layer" value={selMotion.parentId ?? ''} disabled={selMotion.locked} onChange={value => patchLayer(selMotion.id, layer => ({ ...layer, parentId: value || null }))} options={[{ value: '', label: 'None' }, ...comp.layers.filter(other => canParent(comp.layers, selMotion.id, other.id)).map(other => ({ value: other.id, label: other.name }))]} />
              <EditorButton label={selMotion.is3D ? 'Disable 3D layer' : 'Enable 3D layer'} disabled={selMotion.locked} onPress={() => { patchComp({ classic3D: selMotion.is3D ? comp.classic3D : true, layers: comp.layers.map(layer => layer.id === selMotion.id ? { ...layer, is3D: !layer.is3D } : layer) }); }} />
            </Disclosure>
            <Disclosure title="Frame settings">{frameSettings}</Disclosure>
          </> : <>
            {frameSettings}
            <Text style={s.note}>Select a layer in this frame to animate it.</Text>
          </>}
          <Disclosure title="Camera and lights">
            <EditorButton label={comp.classic3D ? 'Disable Classic 3D' : 'Enable Classic 3D'} onPress={() => patchComp({ classic3D: !comp.classic3D })} />
            {comp.classic3D && <>
              <Text style={s.field}>Camera</Text>
              {([['x', 'y'], ['z', 'fov'], ['rotationX', 'rotationY'], ['rotationZ']] as const).map(pair => <View key={pair[0]} style={s.grid2}>{pair.map(key => <View key={key} style={s.fieldBox}><Text style={s.fieldK}>{key}</Text><TextInput keyboardType="numeric" value={String(comp.camera[key])} onChangeText={value => patchComp({ camera: { ...comp.camera, [key]: Number(value) || 0 } })} style={s.fieldV} accessibilityLabel={`Camera ${key}`} /></View>)}</View>)}
              <Text style={s.field}>Lights</Text>
              {comp.lights.map(light => <View key={light.id} style={s.lightRow}>
                <Text style={s.kfText}>{light.name}</Text>
                <TextInput keyboardType="numeric" value={String(light.intensity)} onChangeText={value => patchComp({ lights: comp.lights.map(item => item.id === light.id ? { ...item, intensity: Math.max(0, Number(value) || 0) } : item) })} style={[s.input, { width: 52 }]} accessibilityLabel={`${light.name} intensity`} />
                <EditorButton label={`Delete ${light.name}`} icon="trash" iconOnly onPress={() => patchComp({ lights: comp.lights.filter(item => item.id !== light.id) })} />
              </View>)}
              <EditorButton label="Add light" icon="plus" onPress={() => patchComp({ lights: [...comp.lights, { id: createId('light'), name: `Point ${comp.lights.length + 1}`, kind: 'point', x: 0, y: 0, z: 120, intensity: 1, color: '#FFFFFF' }] })} />
              <Text style={s.note}>Lights are saved with the project; shading is not available.</Text>
            </>}
          </Disclosure>
        </>}
      </ScrollView>
    </View>
  );
  const timeline = (
      <View accessibilityLabel={`Timeline for ${comp.name}`} style={[s.timeline, narrow && { height: Math.min(260, winH * 0.38), paddingHorizontal: 8 }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.tlHead}>
          {!narrow && <Text style={s.tlTitle}>{comp.name}</Text>}
          <View style={s.transport}>
            <Pressable onPress={() => { setPlaying(false); setTime(0); }} style={s.tBtn} accessibilityLabel="Go to start"><Icon name="skipBack" size={18} color={t.color.text} /></Pressable>
            <EditorButton label="Previous frame" icon="chevL" iconOnly onPress={() => stepFrame(-1)} />
            <Pressable onPress={() => setPlaying((p) => !p)} style={[s.play, narrow && s.playTouch]} accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'}><Icon name={playing ? 'pause' : 'play'} size={18} color="#FFFFFF" /></Pressable>
            <EditorButton label="Next frame" icon="chevR" iconOnly onPress={() => stepFrame(1)} />
            <Pressable onPress={() => setPlaying(false)} style={s.tBtn} accessibilityLabel="Stop"><Icon name="stop" size={18} color={t.color.text} /></Pressable>
            <EditorButton label="Go to end" icon="skipFwd" iconOnly onPress={() => { setPlaying(false); setTime(comp.duration); }} />
            <Pressable onPress={() => setLoop((v) => !v)} accessibilityState={{ selected: loop }} style={[s.tBtn, loop && s.toggleOn]} accessibilityLabel={loop ? 'Loop on' : 'Loop off'}><Icon name="sync" size={16} /></Pressable>
            <Pressable onPress={() => setSnap((v) => !v)} accessibilityState={{ selected: snap }} style={[s.tBtn, snap && s.toggleOn]} accessibilityLabel={snap ? 'Snap on' : 'Snap off'}><Text style={s.link}>Snap</Text></Pressable>
          </View>
          <View style={s.tlRight}>
            <Text accessibilityLabel="Current time" style={s.tlTime}>{fmtClock(time, comp.frameRate)}  /  {fmtClock(comp.duration, comp.frameRate)} · Frame {secondsToFrame(time, comp.frameRate)}</Text>
            <Pressable onPress={() => setTlZoom((z) => Math.max(0.5, z - 0.25))} style={s.zoomStep} accessibilityLabel="Zoom timeline out"><Icon name="minus" size={10} color={t.color.textSecondary} /></Pressable>
            <Text accessibilityLabel="Timeline zoom" style={s.tlTime}>{Math.round(tlZoom * 100)}%</Text>
            <Pressable onPress={() => setTlZoom((z) => Math.min(3, z + 0.25))} style={s.zoomStep} accessibilityLabel="Zoom timeline in"><Icon name="plus" size={10} color={t.color.textSecondary} /></Pressable>
          </View>
        </ScrollView>
        <Text style={s.timelineSummary}>{totalTracks} track{totalTracks === 1 ? '' : 's'} · {totalKeyframes} keyframe{totalKeyframes === 1 ? '' : 's'}</Text>
        <ScrollView style={{ maxHeight: 230 }} showsVerticalScrollIndicator={false}>
          <View style={{ flexDirection: 'row' }}>
            <View style={{ width: narrow ? 116 : 240 }}>
              <View style={[s.trackHead, s.rulerHead, { height: 40 }]}><Text style={s.muted}>Layer / property</Text><Text style={s.muted}>{comp.frameRate} FPS</Text></View>
              {[...comp.layers].reverse().flatMap((l) => {
                const props = l.properties.length ? l.properties : [null];
                return props.map((p) => {
                  const prop = p?.property ?? null;
                  const sel = selectedLayerId === l.id && (prop ? selectedProp === prop : true);
                  const source = sources.get(l.sourceLayerId);
                  const isBackground = l.name === 'Background';
                  const iconName: IconName = isBackground ? 'rect' : prop ? 'diamond' : source?.type === 'text' ? 'diamond' : 'rect';
                  const label = prop && !isBackground ? `${l.name} · ${propertyLabel(prop)}` : l.name;
                  const valueText = prop ? (prop === 'opacity' ? `${Math.round(currentValue(l, prop) * 100)}%` : prop === 'rotation' || prop === 'rotationX' || prop === 'rotationY' ? `${Math.round(currentValue(l, prop))}°` : prop === 'scaleX' || prop === 'scaleY' ? `${Math.round(currentValue(l, prop) * 100)}%` : `${Math.round(currentValue(l, prop) * 100) / 100}`) : '';
                  return (
                    <Pressable key={`head-${l.id}-${prop ?? 'layer'}`} onPress={() => { setSelectedLayerId(l.id); if (prop) setSelectedProp(prop); setSelectedKfId(null); }} style={[s.trackHeadCell, sel && s.trackSel]}>
                      <View style={s.trackName}>
                        <Icon name={iconName} size={13} color={sel ? t.color.purple : t.color.textMuted} />
                        <Text style={[s.trackText, sel && s.trackTextOn]} numberOfLines={1}>{label}{l.is3D ? ' · 3D' : ''}</Text>
                        {!!valueText && <Text style={s.trackValue}>{valueText}</Text>}
                      </View>
                    </Pressable>
                  );
                });
              })}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator style={s.trackScroller}>
              <View style={{ width: contentW }}>
                <View style={[s.ruler, { width: contentW, height: 40 }]} {...(pans ? pans.ruler.panHandlers : {})}>
                  <Pressable onPress={(e) => scrubTo(e.nativeEvent.locationX ?? 0)} style={s.rulerHit} accessibilityRole="button" accessibilityLabel="Scrub timeline">
                    <View style={{ height: 18 }}>
                      {rulerTicks.map((sec) => <Text key={sec} style={[s.tick, { position: 'absolute', left: sec * pxPerSec + 2 }]}>{fmtClock(sec, comp.frameRate).slice(0, 5)}</Text>)}
                    </View>
                    <View style={s.rulerBase} />
                  </Pressable>
                  <View style={[s.playhead, { left: time * pxPerSec }]} />
                  <View style={[s.playheadTag, { left: Math.max(0, Math.min(contentW - 42, time * pxPerSec - 21)) }]}>
                    <Text style={s.playheadText}>{fmtClock(time, comp.frameRate).slice(3)}</Text>
                  </View>
                </View>
                {[...comp.layers].reverse().flatMap((l) => {
                  const props = l.properties.length ? l.properties : [null];
                  return props.map((p) => {
                    const prop = p?.property ?? null;
                    const sel = selectedLayerId === l.id && (prop ? selectedProp === prop : true);
                    const keyframes = p?.keyframes ?? [];
                    return (
                      <View key={`lane-${l.id}-${prop ?? 'layer'}`} style={[s.trackLane, sel && s.trackSel]}>
                        <View style={[s.trackArea, { width: contentW }]} {...(pans ? pans.lane.panHandlers : {})}>
                          <Pressable onPress={(e) => { setSelectedLayerId(l.id); if (prop) setSelectedProp(prop); setPlaying(false); setTime(Math.max(0, Math.min(comp.duration, (e.nativeEvent.locationX ?? 0) / Math.max(12, pxPerSec)))); }} style={s.trackFill} accessibilityRole="button" accessibilityLabel={`Select ${l.name} and move playhead`}>
                            <View style={[s.clipBar, { backgroundColor: sel ? '#E5E5E5' : '#F8F8F8', borderColor: sel ? '#D4D4D4' : 'transparent' }]} />
                            {keyframes.map((k) => {
                              const kfSel = prop != null && selectedLayerId === l.id && selectedProp === prop && selectedKfId === k.id;
                              return (
                                <Pressable key={k.id} onPress={() => prop && selectKeyframe(l, prop, k.id, k.time)} style={[s.keyframeWrap, { left: k.time * pxPerSec }]} accessibilityLabel={`Keyframe at ${fmtClock(k.time, comp.frameRate)}`}>
                                  <View style={[s.keyframeMarker, kfSel && s.keyframeSel, { backgroundColor: kfSel ? '#171717' : '#525252' }]} />
                                </Pressable>
                              );
                            })}
                            <View style={[s.playhead, { left: time * pxPerSec }]} />
                          </Pressable>
                        </View>
                      </View>
                    );
                  });
                })}
              </View>
            </ScrollView>
          </View>
        </ScrollView>
      </View>
  );
  return (
    <View style={s.root}>
      {exporting && <ExportDialog name={comp.name} width={comp.width} height={comp.height} duration={comp.duration} frameRate={comp.frameRate} time={time} frame={seconds => compositionFrameToSvg(proj, comp, seconds)} close={() => setExporting(false)} />}
      <EditorHeader project={project.name} mode="Motion" status={durable ? 'Saved on device' : 'Session only'} onHome={onBack}
        menus={[
          { label: 'File', items: [
            { label: 'Back to projects', icon: 'chevL', action: onBack },
            { label: 'Open in Design', action: () => onDesign(comp.sourceFrameId) },
            { label: 'Export composition…', icon: 'export', action: () => setExporting(true), separator: true },
          ] },
          { label: 'Edit', items: [
            { label: 'Undo', icon: 'undo', shortcut: 'Ctrl+Z', action: undo, disabled: !canUndo },
            { label: 'Redo', icon: 'redo', shortcut: 'Ctrl+Shift+Z', action: redo, disabled: !canRedo },
            { label: 'Refresh linked frame', action: () => { setSyncSuppressed(false); commit(syncProject(projRef.current)); }, separator: true },
          ] },
          { label: 'View', items: [
            { label: 'Fit all frames', shortcut: 'Shift+1', action: () => setFitPageRequest(n => n + 1) },
            { label: 'Fit active frame', shortcut: 'Shift+2', action: () => setFitFrameRequest(n => n + 1) },
            { label: 'Safe areas', selected: showSafe, action: () => setShowSafe(value => !value), separator: true },
          ] },
          { label: 'Playback', items: [
            { label: playing ? 'Pause' : 'Play', icon: playing ? 'pause' : 'play', shortcut: 'Space', action: () => setPlaying(value => !value) },
            { label: 'Go to start', shortcut: 'Home', action: () => { setPlaying(false); setTime(0); } },
            { label: 'Go to end', shortcut: 'End', action: () => { setPlaying(false); setTime(comp.duration); } },
            { label: 'Loop', selected: loop, action: () => setLoop(value => !value), separator: true },
          ] },
        ]} onSwitch={() => onDesign(comp.sourceFrameId)} actions={[
          ...(narrow ? [
            { icon: 'layers' as const, label: 'Layers', active: showBrowser, press: () => { setShowInspector(false); setShowBrowser(!showBrowser); } },
            { icon: 'inspector' as const, label: 'Inspector', active: showInspector, press: () => { setShowBrowser(false); setShowInspector(!showInspector); } },
          ] : []),
          { icon: 'undo', label: 'Undo motion edit', press: undo, disabled: !canUndo }, { icon: 'redo', label: 'Redo motion edit', press: redo, disabled: !canRedo },
          { icon: 'export', label: 'Export composition', press: () => setExporting(true) }
        ]} />
      <View style={s.body}>
        {narrow && (showBrowser || showInspector) && <Pressable accessibilityRole="button" accessibilityLabel="Close panel" onPress={() => { setShowBrowser(false); setShowInspector(false); }} style={s.scrim} />}
        {(!narrow || showBrowser) && browserPanel}
        <View style={s.mainColumn}>
          <View style={s.workRow}>
            <View style={s.center}>
              <MotionCanvas doc={proj.design} pageId={page.id} composition={comp} time={time}
                selectedLayerId={selectedLayerId} view={canvasView} initialFit={initialFit}
                fitPageRequest={fitPageRequest} fitFrameRequest={fitFrameRequest} showSafe={showSafe}
                onViewChange={setCanvasView} onFrameSelect={openFrame}
                onLayerSelect={id => { setSelectedLayerId(id); setSelectedKfId(null); }}
                onTogglePlayback={() => setPlaying(value => !value)} />
              {compOrphaned && <Text style={s.orphanBadge}>Source frame deleted — animation kept in the timeline</Text>}
            </View>
            {!narrow && inspectorPanel}
          </View>
          {timeline}
        </View>
        {narrow && showInspector && inspectorPanel}
      </View>
    </View>
  );
}

function TransformFields({ comp, selMotion, sources, time, patchLayer, interp, bezier }: { comp: Composition; selMotion: MotionLayer | null; sources: Map<string, DesignLayer>; time: number; patchLayer: (id: string, fn: (l: MotionLayer) => MotionLayer) => void; interp: Interpolation; bezier: BezierHandles }) {
  const l = selMotion;
  const num = (v: number) => String(Math.round(v * 100) / 100);
  // Values come from the same evaluator as the preview, so the inspector can
  // never disagree with the canvas. Editing writes a keyframe at the playhead
  // with the currently chosen easing (previously it forced 'hold' and read
  // stale keyframe values with hard-coded 120/84 fallbacks).
  const evaluated = l ? evaluateMotionLayer(l, sources.get(l.sourceLayerId) ?? null, time, comp.camera.fov) : null;
  const setProp = (prop: AnimatableProperty, v: number) => {
    if (!l || l.locked) return;
    const needs3D = is3DProperty(prop) && !l.is3D;
    patchLayer(l.id, (prev) => upsertKeyframe(needs3D ? { ...prev, is3D: true } : prev, prop, time, v, interp, comp.frameRate, interp === 'bezier' ? bezier : undefined));
  };
  if (!l || !evaluated) {
    return <Text style={s.note}>Select a layer to edit its transform.</Text>;
  }
  return (
    <View>
      <View style={s.grid2}>
        <View style={s.fieldBox}><Text style={s.fieldK}>X</Text><TextInput editable={!l.locked} keyboardType="numeric" value={num(evaluated.x)} onChangeText={(v) => setProp('x', Number(v) || 0)} style={s.fieldV} accessibilityLabel="Position X at playhead" /></View>
        <View style={s.fieldBox}><Text style={s.fieldK}>Y</Text><TextInput editable={!l.locked} keyboardType="numeric" value={num(evaluated.y)} onChangeText={(v) => setProp('y', Number(v) || 0)} style={s.fieldV} accessibilityLabel="Position Y at playhead" /></View>
      </View>
      <View style={s.grid2}>
        <View style={s.fieldBox}><Text style={s.fieldK}>Scale X %</Text><TextInput editable={!l.locked} keyboardType="numeric" value={num(evaluated.scaleX * 100)} onChangeText={(v) => setProp('scaleX', (Number(v) || 0) / 100)} style={s.fieldV} accessibilityLabel="Scale X percent" /></View>
        <View style={s.fieldBox}><Text style={s.fieldK}>Scale Y %</Text><TextInput editable={!l.locked} keyboardType="numeric" value={num(evaluated.scaleY * 100)} onChangeText={(v) => setProp('scaleY', (Number(v) || 0) / 100)} style={s.fieldV} accessibilityLabel="Scale Y percent" /></View>
      </View>
      <View style={s.grid2}>
        <View style={s.fieldBox}><Text style={s.fieldK}>W</Text><Text style={s.fieldV}>{Math.round(sources.get(l.sourceLayerId)?.width ?? comp.width)}</Text></View>
        <View style={s.fieldBox}><Text style={s.fieldK}>H</Text><Text style={s.fieldV}>{Math.round(sources.get(l.sourceLayerId)?.height ?? comp.height)}</Text></View>
      </View>
      <View style={s.grid2}>
        <View style={s.fieldBox}><Text style={s.fieldK}>∠ °</Text><TextInput editable={!l.locked} keyboardType="numeric" value={num(evaluated.rotation)} onChangeText={(v) => setProp('rotation', Number(v) || 0)} style={s.fieldV} accessibilityLabel="Rotation degrees" /></View>
        <View style={s.fieldBox}><Text style={s.fieldK}>Opacity %</Text><TextInput editable={!l.locked} keyboardType="numeric" value={num(evaluated.opacity * 100)} onChangeText={(v) => setProp('opacity', Math.max(0, Math.min(100, Number(v) || 0)) / 100)} style={s.fieldV} accessibilityLabel="Opacity percent" /></View>
      </View>
      <View style={s.grid2}>
        <View style={s.fieldBox}><Text style={s.fieldK}>Anchor X</Text><TextInput editable={!l.locked} keyboardType="numeric" value={num(evaluated.anchorX)} onChangeText={(v) => setProp('anchorX', Number(v) || 0)} style={s.fieldV} accessibilityLabel="Anchor X at playhead" /></View>
        <View style={s.fieldBox}><Text style={s.fieldK}>Anchor Y</Text><TextInput editable={!l.locked} keyboardType="numeric" value={num(evaluated.anchorY)} onChangeText={(v) => setProp('anchorY', Number(v) || 0)} style={s.fieldV} accessibilityLabel="Anchor Y at playhead" /></View>
      </View>
      {comp.classic3D && l.is3D && (
        <View style={s.grid2}>
          <View style={s.fieldBox}><Text style={s.fieldK}>Z</Text><TextInput editable={!l.locked} keyboardType="numeric" value={num(evaluated.z)} onChangeText={(v) => setProp('z', Number(v) || 0)} style={s.fieldV} accessibilityLabel="Z position" /></View>
          <View style={s.fieldBox}><Text style={s.fieldK}>Rot X/Y</Text><Text style={s.fieldV}>{num(evaluated.rotationX)}° / {num(evaluated.rotationY)}°</Text></View>
        </View>
      )}
      <Text style={s.note}>Edits add keyframes at {formatTimecode(time, comp.frameRate)}.</Text>
    </View>
  );
}
/** Live value graph: samples the real evaluator for the selected property, so
 * the curve always matches playback/export. Replaces the static Figma easing
 * illustration, which could not reflect user keyframes. */
function ValueGraph({ layer, prop, sources, duration, time }: { layer: MotionLayer | null; prop: AnimatableProperty; sources: Map<string, DesignLayer>; duration: number; time: number }) {
  const W = 240, H = 116, PAD = 10;
  const keyframes = useMemo(() => (layer ? findProp(layer, prop)?.keyframes ?? [] : []), [layer, prop]);
  const source = layer ? sources.get(layer.sourceLayerId) ?? null : null;
  const samples = useMemo(() => {
    if (!layer) return [] as { x: number; y: number }[];
    const values: number[] = [];
    const N = 28;
    for (let i = 0; i <= N; i++) {
      const tt = (i / N) * duration;
      const ev = evaluateMotionLayer(layer, source, tt);
      values.push((ev as unknown as Record<string, number>)[prop] ?? 0);
    }
    const min = Math.min(...values, ...keyframes.map((k) => k.value));
    const max = Math.max(...values, ...keyframes.map((k) => k.value));
    const span = Math.max(1e-6, max - min);
    return values.map((v, i) => ({ x: PAD + (i / N) * (W - PAD * 2), y: H - PAD - ((v - min) / span) * (H - PAD * 2) }));
  }, [layer, prop, duration, source, keyframes]);
  if (!layer) return <View style={s.graph}><Text style={s.muted}>Select a layer to see its value graph.</Text></View>;
  if (!keyframes.length) return <View style={s.graph}><Text style={s.muted}>Add a keyframe to view the curve.</Text></View>;
  const points = samples.map((p) => `${p.x},${p.y}`).join(' ');
  const minV = Math.min(...keyframes.map((k) => k.value));
  const maxV = Math.max(...keyframes.map((k) => k.value));
  return (
    <View style={s.graph} accessibilityLabel={`Value graph for ${prop}`}>
      <svg width={W} height={H}>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={PAD + f * (W - PAD * 2)} y1={PAD} x2={PAD + f * (W - PAD * 2)} y2={H - PAD} stroke="#E5E5E5" strokeWidth={1} />)}
        <line x1={PAD} y1={H / 2} x2={W - PAD} y2={H / 2} stroke="#E5E5E5" strokeWidth={1} />
        <polyline points={points} fill="none" stroke="#171717" strokeWidth={2} />
        {keyframes.map((k) => {
          const span = Math.max(1e-6, maxV - minV);
          const cx = PAD + (k.time / Math.max(0.001, duration)) * (W - PAD * 2);
          const cy = H - PAD - ((k.value - minV) / span) * (H - PAD * 2);
          return <circle key={k.id} cx={cx} cy={cy} r={3.5} fill="#171717" />;
        })}
        <line x1={PAD + (time / Math.max(0.001, duration)) * (W - PAD * 2)} y1={PAD} x2={PAD + (time / Math.max(0.001, duration)) * (W - PAD * 2)} y2={H - PAD} stroke="#B91C1C" strokeWidth={1} />
      </svg>
      <Text style={s.muted}>{propertyLabel(prop)} · {keyframes.length} keyframes</Text>
    </View>
  );
}

function Disclosure({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return <View style={s.disclosure}>
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={s.disclosureTitle}>
      <Icon name={open ? 'chevD' : 'chevR'} size={12} color={t.color.textSecondary} /><Text style={s.secLabel}>{title}</Text>
    </Pressable>
    {open && <View style={{ paddingBottom: 10 }}>{children}</View>}
  </View>;
}

function CompactSelect({ label, value, onChange, options, disabled }: { label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[]; disabled?: boolean }) {
  return <label style={{ display: 'flex', flexDirection: 'column', gap: 5, margin: '10px 0 8px', font: '11px Inter, sans-serif', color: '#737373' }}>
    {label}
    <select aria-label={label} disabled={disabled} value={value} onChange={event => onChange(event.target.value)} style={{ width: '100%', minHeight: 30, border: '1px solid #E5E5E5', borderRadius: 2, padding: '0 6px', background: '#fff', font: '12px Inter, sans-serif', color: '#262626' }}>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </label>;
}

const s = StyleSheet.create({
  layerTree: { paddingLeft: 14 },
  disclosure: { borderTopWidth: 1, borderColor: t.color.dividerSoft, marginTop: 10 },
  disclosureTitle: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 6 },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.12)', zIndex: 25 },
  panelTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40, paddingHorizontal: 12 },
  panelTitle: { fontSize: 12, fontWeight: '600', color: t.color.text },
  root: { flex: 1, flexDirection: 'column', backgroundColor: '#FFFFFF' },
  header: { height: 56, backgroundColor: t.color.panel, borderBottomWidth: 1, borderColor: t.color.divider, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16 },
  body: { flex: 1, flexDirection: 'row', minHeight: 0 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 2, marginHorizontal: 8, paddingHorizontal: 8, height: 30, backgroundColor: t.color.field },
  searchInput: { flex: 1, fontSize: 12, color: t.color.text, outlineStyle: 'none' as never },
  mainColumn: { flex: 1, minWidth: 0 },
  workRow: { flex: 1, flexDirection: 'row', minHeight: 0 },
  left: { width: 240, backgroundColor: t.color.panel, borderRightWidth: 1, borderColor: t.color.divider },
  secRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, minHeight: 36, marginTop: 6 },
  secLabel: { fontSize: 12, fontWeight: '600', color: t.color.text },
  compRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, minHeight: 32 },
  compSel: { backgroundColor: t.color.field },
  compName: { flex: 1, fontSize: 12, color: t.color.text, fontWeight: '500' },
  compNameOn: { color: t.color.text, fontWeight: '600' },
  layerRow: { flexDirection: 'row', gap: 6, minHeight: 30, paddingHorizontal: 8, alignItems: 'center' },
  layerSel: { backgroundColor: t.color.selected },
  layerName: { fontSize: 12, color: t.color.text, flex: 1 },
  layerNameOn: { color: t.color.text, fontWeight: '600' },
  center: { flex: 1, minWidth: 0, minHeight: 0, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  orphanBadge: { fontSize: 11, color: t.color.danger, backgroundColor: t.color.dangerSoft, paddingHorizontal: 12, paddingVertical: 6 },
  right: { width: 280, backgroundColor: t.color.panel, borderLeftWidth: 1, borderColor: t.color.divider, overflow: 'hidden' },
  tabs: { paddingHorizontal: 8, borderBottomWidth: 1, borderColor: t.color.dividerSoft },
  selName: { fontSize: 14, fontWeight: '600', color: t.color.text, marginTop: 16 },
  selType: { fontSize: 11, color: t.color.textSecondary, marginTop: 4 },
  groupTitle: { fontSize: 12, fontWeight: '600', color: t.color.text, marginTop: 14, marginBottom: 10, paddingTop: 12, borderTopWidth: 1, borderColor: t.color.dividerSoft },
  grid2: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  fieldBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.color.field, borderRadius: 2, paddingHorizontal: 8, minHeight: 30 },
  fieldK: { flexShrink: 0, fontSize: 11, color: t.color.textSecondary, minWidth: 12 },
  fieldV: { width: 0, flex: 1, fontSize: 12, color: t.color.text, outlineStyle: 'none' as never },
  field: { fontSize: 11, color: t.color.textSecondary, marginTop: 10, marginBottom: 5 },
  input: { borderWidth: 1, borderColor: 'transparent', borderRadius: 2, paddingHorizontal: 8, paddingVertical: 7, fontSize: 12, color: t.color.text, backgroundColor: t.color.field },
  interpWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 },
  graph: { width: 240, minHeight: 116, alignSelf: 'center', backgroundColor: '#FFFFFF', marginTop: 8, paddingBottom: 8 },
  brand: { fontSize: 14, fontWeight: '600', color: t.color.text },
  h: { fontSize: 13, color: t.color.text, fontWeight: '600', marginBottom: 8 },
  muted: { fontSize: 11, color: t.color.textMuted },
  primary: { backgroundColor: '#262626', borderRadius: 2, height: 32, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  primaryText: { color: '#FFF', fontSize: 12, fontWeight: '500' },
  kfText: { fontSize: 11, color: t.color.text, flex: 1 },
  link: { fontSize: 11, color: t.color.text, fontWeight: '600' },
  note: { fontSize: 11, lineHeight: 16, color: t.color.textMuted, marginTop: 10 },
  timeline: { height: 260, backgroundColor: t.color.panel, borderTopWidth: 1, borderColor: t.color.divider, paddingBottom: 6, overflow: 'hidden' },
  tlHead: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, minHeight: 42, borderBottomWidth: 1, borderColor: t.color.dividerSoft },
  tlTitle: { marginRight: 4, maxWidth: 140, fontSize: 12, fontWeight: '600', color: t.color.text },
  timelineSummary: { fontSize: 11, color: t.color.textMuted, paddingHorizontal: 10, marginVertical: 4 },
  trackScroller: { flex: 1, backgroundColor: '#FAFAFA', borderLeftWidth: 1, borderColor: t.color.divider },
  transport: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  tBtn: { minWidth: 30, minHeight: 30, paddingHorizontal: 6, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  play: { width: 30, height: 30, borderRadius: 2, backgroundColor: t.color.brand, alignItems: 'center', justifyContent: 'center' },
  playTouch: { width: 44, height: 44 },
  tlRight: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  tlTime: { fontSize: 12, color: t.color.textSecondary, marginRight: 8 },
  zoomStep: { paddingVertical: 4, paddingHorizontal: 4 },
  trackHead: { justifyContent: 'center', gap: 2 },
  rulerHead: { paddingLeft: 10 },
  ruler: { flex: 1, minHeight: 32, backgroundColor: '#F5F5F5', position: 'relative', justifyContent: 'flex-start', paddingTop: 5 },
  rulerHit: { flex: 1 },
  rulerBase: { height: 1, backgroundColor: t.color.divider, marginTop: 4 },
  tick: { fontSize: 11, color: t.color.textMuted },
  trackSel: { backgroundColor: '#E5E5E5' },
  trackName: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  trackText: { fontSize: 12, color: t.color.text, flex: 1 },
  trackTextOn: { color: t.color.text, fontWeight: '600' },
  trackArea: { flex: 1, height: 22, backgroundColor: 'transparent', position: 'relative', justifyContent: 'center', overflow: 'visible' },
  trackFill: { flex: 1, justifyContent: 'center' },
  eyeHit: { padding: 4 },
  clipBar: { height: 18, marginHorizontal: 2, borderRadius: 1, borderWidth: 1, opacity: 1 },
  keyframeWrap: { position: 'absolute', top: '50%', width: 11.314, height: 11.314, marginTop: -5.657, marginLeft: -5.657, alignItems: 'center', justifyContent: 'center', zIndex: 3 },
  keyframeMarker: { width: 8, height: 8, transform: [{ rotate: '-45deg' }], borderRadius: 1 },
  keyframeSel: { width: 11, height: 11, borderWidth: 2, borderColor: '#FFFFFF' },
  overlayPanel: { position: 'absolute', left: 8, right: 8, bottom: 8, width: 'auto', zIndex: 30, maxWidth: 360, borderWidth: 1, borderColor: t.color.divider },
  overlayRight: { position: 'absolute', left: 8, right: 8, bottom: 8, width: 'auto', zIndex: 30, maxWidth: 360, borderWidth: 1, borderColor: t.color.divider },
  toggleOn: { backgroundColor: t.color.selected },
  trackHeadCell: { minHeight: 28, justifyContent: 'center', borderTopWidth: 1, borderColor: t.color.dividerSoft, paddingHorizontal: 10 },
  trackLane: { minHeight: 28, justifyContent: 'center', borderTopWidth: 1, borderColor: t.color.dividerSoft },
  trackValue: { fontSize: 11, color: t.color.textMuted },
  kfEditor: { paddingVertical: 10, marginTop: 6, borderTopWidth: 1, borderColor: t.color.divider },
  lightRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderBottomWidth: 1, borderColor: t.color.dividerSoft },
  playhead: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: t.color.playhead, zIndex: 4 },
  playheadTag: { position: 'absolute', top: 3, backgroundColor: '#171717', borderRadius: 2, paddingHorizontal: 6, paddingVertical: 2, zIndex: 5, pointerEvents: 'none' },
  playheadText: { color: '#FFF', fontSize: 11, fontWeight: '600' },
});
