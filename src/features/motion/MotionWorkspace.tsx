import { previewMatrix } from '../../domain/animation/affine';
import { ExportDialog } from '../export/ExportDialog';
import { EditorHeader } from '../editor/EditorHeader';
import { CanvasGrid } from '../editor/CanvasGrid';
import { EditorButton, SegmentedControl } from '../editor/EditorControls';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text, TextInput } from '../../theme/typography';
import { canParent, evaluateCompositionAtTime, evaluateMotionLayer } from '../../domain/animation/evaluate';
import { tokens as t } from '../../theme/tokens';
import { MotionIcon as Icon } from '../../theme/figmaAssets';
import type { IconName } from '../../theme/icons';
import { ANIMATABLE, BEZIER_PRESETS, deleteKeyframe, findKeyframe, findProp, is3DProperty, retimeKeyframe, updateKeyframe, upsertKeyframe, type AnimatableProperty, type BezierHandles, type Composition, type Interpolation, type MotionLayer } from '../../domain/motion/composition';
import { ensureComposition, frameSummaries, isOrphanComposition, orphanCompositions, syncProject, type Project } from '../../domain/project/project';
import { MOTION_HISTORY_LIMIT, isSameProject, takeFuture, takePast } from '../../domain/commands/motionHistory';
import { formatTimecode, frameToSeconds, secondsToFrame, snapTimeToFrame } from '../../domain/timeline/time';
import { compositionFrameToSvg } from '../../domain/export/svg';
import { createId, type DesignLayer } from '../../domain/design/document';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

type Props = { project: Project; durable: boolean; onChange: (p: Project) => void; onBack: () => void; initialFrame?: string; onFrameChange: (frame: string) => void; onDesign: (frame?: string) => void };
const fmtClock = (seconds: number, fps = 30) => formatTimecode(seconds, fps);
const propertyLabel = (p: AnimatableProperty) => p === 'x' || p === 'y' ? 'Position' : p === 'opacity' ? 'Opacity' : p;
const INTERPS: Interpolation[] = ['linear', 'hold', 'ease-in', 'ease-out', 'ease-in-out', 'bezier'];

export function MotionWorkspace({ project, durable, onChange, onBack, onDesign, initialFrame, onFrameChange }: Props) {
  const { width: winW, height: winH } = useWindowDimensions();
  const narrow = winW < 900;
  const synced = useMemo(() => syncProject(project), [project]);
  const firstComp = project.compositions.find(c => c.sourceFrameId === initialFrame) ?? project.compositions[0];
  const [activeCompId, setActiveCompId] = useState<string | null>(firstComp?.id ?? null);
  const [timeRaw, setTime] = useState(0); const [playing, setPlaying] = useState(false);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(() => firstComp?.layers.at(-1)?.id ?? null); const [selectedProp, setSelectedProp] = useState<AnimatableProperty>('x');
  const [selectedKfId, setSelectedKfId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'properties' | 'effects'>('properties');
  const [loop, setLoop] = useState(true);
  const [snap, setSnap] = useState(true);
  const [showSafe, setShowSafe] = useState(false);
  const [previewZoom, setPreviewZoom] = useState(1);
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
  const evaluated = useMemo(() => (comp ? evaluateCompositionAtTime(comp, sources, time) : []), [comp, sources, time]);
  const selMotion: MotionLayer | null = comp?.layers.find((l) => l.id === selectedLayerId) ?? null;
  const summaries = frameSummaries(proj);
  const orphans = orphanCompositions(proj);
  const compOrphaned = comp ? isOrphanComposition(proj, comp) : false;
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
  const setKfValue = (v: number) => { if (!selMotion || selMotion.locked) return; patchLayer(selMotion.id, (l) => upsertKeyframe(l, selectedProp, time, v, interp, comp?.frameRate ?? 30)); };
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

  const selectComposition = (next: Composition) => {
    setActiveCompId(next.id);
    setSelectedLayerId(next.layers.at(-1)?.id ?? null);
    setSelectedKfId(null);
    setCompNameEdit(null);
    setPlaying(false);
    setTime(0);
    onFrameChange(next.sourceFrameId);
    if (narrow) setShowBrowser(false);
  };
  const openFrame = (frameId: string) => {
    const next = ensureComposition(proj, frameId);
    if (next !== proj) commit(next);
    const composition = next.compositions.find(c => c.sourceFrameId === frameId);
    if (composition) selectComposition(composition);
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
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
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

  const vw = Math.min(560, Math.max(100, winW - (narrow ? 32 : 620)), Math.max(90, winH * 0.5 - 70) * comp.width / comp.height) * previewZoom, vh = vw / (comp.width / comp.height), vScale = vw / comp.width;
  const pxPerSec = 76 * tlZoom;
  const contentW = Math.max(160, Math.round(comp.duration * pxPerSec));
  const totalKeyframes = comp.layers.reduce((n, l) => n + l.properties.reduce((m, p) => m + p.keyframes.length, 0), 0);
  const totalTracks = comp.layers.reduce((n, l) => n + Math.max(1, l.properties.length), 0);
  const tickStep = Math.max(1, Math.ceil(comp.duration / 120));
  const rulerTicks = Array.from({ length: Math.floor(comp.duration / tickStep) + 1 }, (_, i) => i * tickStep);
  const browserPanel = (
    <View style={[s.left, narrow && s.overlayPanel, narrow && { maxHeight: winH * 0.65 }]}>
      <View style={s.panelTitleRow}><Text style={s.panelTitle}>Compositions & layers</Text>{narrow && <EditorButton label="Close layers" icon="x" iconOnly onPress={() => setShowBrowser(false)} />}</View>
      <View style={s.searchBox}>
        <Icon name="search" size={13} color={t.color.textMuted} />
        <TextInput value={layerQuery} onChangeText={setLayerQuery} placeholder="Search layers" placeholderTextColor={t.color.textMuted} style={s.searchInput} accessibilityLabel="Search layers" />
      </View>


      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        <View style={s.secRow}><Text style={s.secLabel}>Compositions</Text></View>
        {summaries.map(({ frame, composition, childCount }) => {
          const active = comp.sourceFrameId === frame.id;
          return (
            <Pressable key={frame.id} onPress={() => openFrame(frame.id)} style={[s.compRow, active && s.compSel]}>
              <Icon name="frame" size={16} color={active ? t.color.text : t.color.textSecondary} />
              <View style={{ flex: 1 }}>
                <Text style={[s.compName, active && s.compNameOn]} numberOfLines={1}>{frame.name}</Text>
                <Text style={[s.compMeta, active && { color: t.color.textMuted }]}>{frame.width} × {frame.height} · {composition ? `${composition.frameRate} FPS` : `${childCount} layers · tap to create`}</Text>
              </View>
            </Pressable>
          );
        })}
        {orphans.length > 0 && <><Text style={[s.secLabel, { marginTop: 14 }]}>Orphaned compositions</Text>
          <Text style={s.orphanNote}>Source frame deleted — keyframes kept.</Text>
          {orphans.map((o) => (<Pressable key={o.id} onPress={() => selectComposition(o)} style={[s.compRow, comp.id === o.id && s.compSel]}><Icon name="frame" size={16} color={t.color.danger} /><View style={{ flex: 1 }}><Text style={s.compName}>{o.name}</Text><Text style={[s.compMeta, { color: t.color.danger }]}>{o.width}×{o.height} · source deleted</Text></View></Pressable>))}</>}
        <Text style={[s.secLabel, { marginTop: 16 }]}>Layers</Text>
        {[...comp.layers].reverse().filter((l) => !layerQuery.trim() || l.name.toLowerCase().includes(layerQuery.trim().toLowerCase())).map((l) => (
          <Pressable key={l.id} onPress={() => { setSelectedLayerId(l.id); setSelectedKfId(null); }} style={[s.layerRow, selectedLayerId === l.id && s.layerSel]}>
            <Icon name={sources.get(l.sourceLayerId)?.type === 'text' ? 'text' : 'rect'} size={14} color={selectedLayerId === l.id ? t.color.text : t.color.textSecondary} />
            <Text style={[s.layerName, selectedLayerId === l.id && s.layerNameOn, l.orphaned && { color: t.color.danger }]} numberOfLines={1}>{l.name}{l.orphaned ? ' (source deleted)' : ''}</Text>
            <Pressable onPress={() => patchLayer(l.id, (prev) => ({ ...prev, visible: !prev.visible }))} style={s.eyeHit} accessibilityRole="button" accessibilityLabel={l.visible ? `Hide ${l.name} in preview` : `Show ${l.name} in preview`}>
              <Icon name={l.visible ? 'eye' : 'eyeOff'} size={14} color={selectedLayerId === l.id ? t.color.text : l.visible ? t.color.textSecondary : t.color.textMuted} />
            </Pressable>
            <Pressable onPress={() => patchLayer(l.id, (prev) => ({ ...prev, locked: !prev.locked }))} style={s.eyeHit} accessibilityRole="button" accessibilityLabel={l.locked ? `Unlock ${l.name}` : `Lock ${l.name}`}>
              <Icon name={l.locked ? 'lock' : 'unlock'} size={11} color={selectedLayerId === l.id ? t.color.text : l.locked ? t.color.text : t.color.textMuted} />
            </Pressable>
          </Pressable>
        ))}
        <Pressable onPress={() => patchComp({ classic3D: !comp.classic3D })} style={s.classicBtn} accessibilityLabel={comp.classic3D ? 'Turn Classic 3D off' : 'Turn Classic 3D on'}>
          <Text style={s.classicText}>Camera + Layers</Text>
        </Pressable>

      </ScrollView>
    </View>
  );
  const inspectorPanel = (
      <View style={[s.right, narrow && s.overlayRight, narrow && { maxHeight: winH * 0.72 }]}>
        {narrow && <View style={s.panelTitleRow}><Text style={s.panelTitle}>Inspector</Text><EditorButton label="Close inspector" icon="x" iconOnly onPress={() => setShowInspector(false)} /></View>}
        <Pressable onPress={() => { setSyncSuppressed(false); commit(syncProject(projRef.current)); }} style={s.syncBtn} accessibilityLabel="Sync from Design"><Text style={s.syncBtnText}>Sync from Design</Text></Pressable>
        <View style={s.tabs}><SegmentedControl label="Motion inspector tabs" value={inspectorTab} onChange={setInspectorTab}
          options={[{ value: 'properties', label: 'Properties' }, { value: 'effects', label: 'Effects' }]} /></View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
          {inspectorTab === 'effects' ? (
            <View>
              <Text style={s.selName} numberOfLines={1}>{selMotion ? selMotion.name : comp.name}</Text>
              <Text style={s.selType}>Effects</Text>
              {selMotion ? <>
                <Text style={s.groupTitle}>Color overlay</Text>
                <View style={s.interpWrap}>{['#263449', '#697DF8', '#EE725A', '#37B79A', '#FFFFFF'].map(color =>
                  <Pressable key={color} disabled={selMotion.locked} accessibilityRole="button" accessibilityLabel={`Apply color ${color}`}
                    accessibilityState={{ selected: selMotion.fillOverride === color }} onPress={() => patchLayer(selMotion.id, l => ({ ...l, fillOverride: color }))}
                    style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: color, borderWidth: selMotion.fillOverride === color ? 3 : 1, borderColor: t.color.divider }} />
                )}</View>
                <Pressable disabled={!selMotion.fillOverride || selMotion.locked} onPress={() => patchLayer(selMotion.id, l => ({ ...l, fillOverride: undefined }))} style={s.small}><Text style={s.smallText}>Restore design color</Text></Pressable>
              </> : <Text style={s.note}>Select a layer to apply a color overlay.</Text>}

            </View>
          ) : (
          <>
          <Text style={s.selName} numberOfLines={1}>{selMotion ? selMotion.name : comp.name}</Text>
          <Text style={s.selType}>{selMotion ? `${sources.get(selMotion.sourceLayerId)?.type ?? 'layer'} layer${selMotion.orphaned ? ' · source deleted (keyframes kept)' : ''}${selMotion.is3D ? ' · 3D' : ''}` : 'Composition'}</Text>
          <Text style={s.groupTitle}>Transform</Text>
          <TransformFields comp={comp} selMotion={selMotion} sources={sources} time={time} patchLayer={patchLayer} interp={interp} bezier={bezier} />
          <View style={s.kfHead}><Text style={s.groupTitle}>Keyframes</Text><Icon name="diamond" size={17} color={t.color.purple} /></View>
          <View style={s.kfCard}>
            <View style={s.kfCardRow}><Text style={s.kfCardName}>{selMotion ? selMotion.name : comp.name} · {selectedProp === 'x' ? 'Position' : selectedProp}</Text><Icon name="diamond" size={18} color={t.color.purple} /></View>
            <Text style={s.kfCardTime}>{fmtClock(time, comp.frameRate)}</Text>
          </View>
          <Text style={s.groupTitle}>Easing (for new keyframes)</Text>
          <View style={s.easeBox}><Text style={s.easeText}>{interp === 'ease-in-out' ? 'Ease in and out' : interp}{interp === 'bezier' ? ` · ${bezier.x1}, ${bezier.y1}, ${bezier.x2}, ${bezier.y2}` : ''}</Text></View>
          <ValueGraph layer={selMotion} prop={selectedProp} sources={sources} duration={comp.duration} time={time} />
          <View style={s.interpWrap}>{INTERPS.map((i) => <Pressable key={i} onPress={() => setInterp(i)} style={[s.chip, interp === i && s.chipOn]}><Text style={[s.chipText, interp === i && { color: '#FFF' }]}>{i}</Text></Pressable>)}</View>
          {interp === 'bezier' && (
            <View>
              <View style={s.interpWrap}>{BEZIER_PRESETS.map((p) => <Pressable key={p.name} onPress={() => setBezier(p.handles)} style={s.chip}><Text style={s.chipText}>{p.name}</Text></Pressable>)}</View>
              <View style={s.grid2}>
                <View style={s.fieldBox}><Text style={s.fieldK}>x1</Text><TextInput keyboardType="numeric" value={String(bezier.x1)} onChangeText={(v) => setBezier((b) => ({ ...b, x1: Math.max(0, Math.min(1, Number(v) || 0)) }))} style={s.fieldV} accessibilityLabel="Bezier x1" /></View>
                <View style={s.fieldBox}><Text style={s.fieldK}>y1</Text><TextInput keyboardType="numeric" value={String(bezier.y1)} onChangeText={(v) => setBezier((b) => ({ ...b, y1: Number(v) || 0 }))} style={s.fieldV} accessibilityLabel="Bezier y1" /></View>
              </View>
              <View style={s.grid2}>
                <View style={s.fieldBox}><Text style={s.fieldK}>x2</Text><TextInput keyboardType="numeric" value={String(bezier.x2)} onChangeText={(v) => setBezier((b) => ({ ...b, x2: Math.max(0, Math.min(1, Number(v) || 0)) }))} style={s.fieldV} accessibilityLabel="Bezier x2" /></View>
                <View style={s.fieldBox}><Text style={s.fieldK}>y2</Text><TextInput keyboardType="numeric" value={String(bezier.y2)} onChangeText={(v) => setBezier((b) => ({ ...b, y2: Number(v) || 0 }))} style={s.fieldV} accessibilityLabel="Bezier y2" /></View>
              </View>
            </View>
          )}
          <Text style={s.groupTitle}>Composition</Text>
          <Text style={s.field}>NAME (RENAMES THE DESIGN FRAME TOO)</Text>
          <TextInput value={compNameEdit ?? comp.name} onChangeText={setCompNameEdit} onBlur={() => { if (compNameEdit != null) { renameComposition(compNameEdit); setCompNameEdit(null); } }} onSubmitEditing={() => { if (compNameEdit != null) { renameComposition(compNameEdit); setCompNameEdit(null); } }} style={s.input} accessibilityLabel="Composition name" />
          <View style={s.grid2}>
            <View style={{ flex: 1 }}><Text style={s.field}>FPS</Text><TextInput keyboardType="numeric" value={String(comp.frameRate)} onChangeText={(v) => patchComp({ frameRate: Math.min(240, Math.max(1, Math.round(Number(v) || 30))) })} style={s.input} accessibilityLabel="Frames per second" /></View>
            <View style={{ flex: 1 }}><Text style={s.field}>DURATION (S)</Text><TextInput keyboardType="numeric" value={String(comp.duration)} onChangeText={(v) => patchComp({ duration: Math.max(1, Number(v) || 5) })} style={s.input} accessibilityLabel="Duration seconds" /></View>
          </View>
          <Text style={s.note}>Keyframe times are stored in seconds and re-snapped to the new frame rate when edited; changing FPS does not delete keyframes.</Text>
          {selMotion ? (
            <View>
              <View style={s.propHeadRow}><Text style={s.field}>ANIMATED PROPERTY</Text><Text style={s.classicTag} onPress={() => patchComp({ classic3D: !comp.classic3D })}>Classic 3D {comp.classic3D ? 'ON' : 'OFF'}</Text></View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>{ANIMATABLE.filter((p) => comp.classic3D || !is3DProperty(p)).map((p) => <Pressable key={p} onPress={() => { setSelectedProp(p); setSelectedKfId(null); }} style={[s.chip, selectedProp === p && s.chipOn]}><Text style={[s.chipText, selectedProp === p && { color: '#FFF' }]}>{p}{findProp(selMotion, p)?.keyframes.length ? ` · ${findProp(selMotion, p)!.keyframes.length}` : ''}</Text></Pressable>)}</View>
              <Text style={s.field}>VALUE AT PLAYHEAD ({selectedProp}) — WRITES A KEYFRAME THERE</Text>
              <TextInput keyboardType="numeric" value={String(Math.round(currentValue(selMotion, selectedProp) * 100) / 100)} onChangeText={(vv) => setKfValue(Number(vv) || 0)} style={s.input} accessibilityLabel={`Value for ${selectedProp} at playhead`} />
              <Pressable onPress={addKf} style={[s.primary, s.primaryRow]}><Icon name="diamond" size={10} color="#FFFFFF" /><Text style={s.primaryText}>+ Keyframe at {fmtClock(time, comp.frameRate)}</Text></Pressable>
              {(findProp(selMotion, selectedProp)?.keyframes ?? []).map((k) => (
                <Pressable key={k.id} onPress={() => selectKeyframe(selMotion, selectedProp, k.id, k.time)} style={[s.kfRow, selectedKfId === k.id && s.kfRowSel]} accessibilityLabel={`Select keyframe at ${fmtClock(k.time, comp.frameRate)}`}>
                  <Icon name="diamond" size={13} color={selectedKfId === k.id ? t.color.text : t.color.textSecondary} />
                  <Text style={s.kfText}>{fmtClock(k.time, comp.frameRate)} (f{secondsToFrame(k.time, comp.frameRate)}) = {Math.round(k.value * 100) / 100} ({k.interpolation})</Text>
                  <Text style={s.link}>Select</Text>
                </Pressable>
              ))}
              {selectedKf && (
                <View style={s.kfEditor}>
                  <Text style={s.field}>SELECTED KEYFRAME · {selectedProp.toUpperCase()}</Text>
                  <Text style={s.kfText}>Time {fmtClock(selectedKf.time, comp.frameRate)} · Frame {secondsToFrame(selectedKf.time, comp.frameRate)} · Easing from this keyframe: {selectedKf.interpolation}</Text>
                  <Text style={s.field}>VALUE</Text>
                  <TextInput keyboardType="numeric" value={String(Math.round(selectedKf.value * 100) / 100)} onChangeText={(vv) => patchSelectedKf({ value: Number(vv) || 0 })} style={s.input} accessibilityLabel="Selected keyframe value" />
                  <View style={s.interpWrap}>{INTERPS.map((i) => <Pressable key={i} onPress={() => patchSelectedKf({ interpolation: i, ...(i === 'bezier' ? { bezier: selectedKf.bezier ?? bezier } : {}) })} style={[s.chip, selectedKf.interpolation === i && s.chipOn]}><Text style={[s.chipText, selectedKf.interpolation === i && { color: '#FFF' }]}>{i}</Text></Pressable>)}</View>
                  {selectedKf.interpolation === 'bezier' && (
                    <View style={s.interpWrap}>{BEZIER_PRESETS.map((p) => <Pressable key={p.name} onPress={() => patchSelectedKf({ bezier: p.handles })} style={s.chip}><Text style={s.chipText}>{p.name}</Text></Pressable>)}</View>
                  )}
                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                    <Pressable onPress={() => retimeSelectedKf(-1)} style={s.small} accessibilityLabel="Move keyframe one frame earlier"><Text style={s.smallText}>−1 frame</Text></Pressable>
                    <Pressable onPress={() => retimeSelectedKf(1)} style={s.small} accessibilityLabel="Move keyframe one frame later"><Text style={s.smallText}>+1 frame</Text></Pressable>
                    <Pressable onPress={deleteSelectedKf} style={s.small} accessibilityLabel="Delete selected keyframe"><Text style={[s.smallText, { color: t.color.danger }]}>Delete keyframe</Text></Pressable>
                  </View>
                </View>
              )}
              <View style={{ flexDirection: 'row', gap: 6, marginTop: 10 }}>
                <Pressable onPress={() => patchLayer(selMotion.id, (l) => ({ ...l, visible: !l.visible }))} style={s.small}><Text style={s.smallText}>{selMotion.visible ? 'Hide' : 'Show'}</Text></Pressable>
                <Pressable onPress={() => patchLayer(selMotion.id, (l) => ({ ...l, locked: !l.locked }))} style={s.small}><Text style={s.smallText}>{selMotion.locked ? 'Unlock' : 'Lock'}</Text></Pressable>
                <Pressable onPress={() => patchLayer(selMotion.id, (l) => ({ ...l, is3D: !l.is3D }))} style={s.small}><Text style={s.smallText}>3D {selMotion.is3D ? 'ON' : 'OFF'}</Text></Pressable>
              </View>
              <Text style={s.field}>PARENT LAYER</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                <Pressable onPress={() => patchLayer(selMotion.id, (l) => ({ ...l, parentId: null }))} style={[s.chip, !selMotion.parentId && s.chipOn]}><Text style={[s.chipText, !selMotion.parentId && { color: '#FFF' }]}>None</Text></Pressable>
                {comp.layers.filter((o) => canParent(comp.layers, selMotion.id, o.id)).map((o) => (
                  <Pressable key={o.id} onPress={() => patchLayer(selMotion.id, (l) => ({ ...l, parentId: o.id }))} style={[s.chip, selMotion.parentId === o.id && s.chipOn]}><Text style={[s.chipText, selMotion.parentId === o.id && { color: '#FFF' }]}>{o.name}</Text></Pressable>
                ))}
              </View>
              <Text style={s.note}>Select a layer track below, pick a property, then add a keyframe at the playhead. Click any diamond to edit that keyframe.</Text>
            </View>
          ) : (
            <Text style={s.note}>Animated layers remain independently editable. Select a layer to animate it.</Text>
          )}
          {comp.classic3D && (
            <View>
              <Text style={s.groupTitle}>Classic 3D — Camera</Text>
              <Text style={s.note}>2.5D perspective foundation: Z and rotation X/Y use perspective transforms and depth ordering. It is not a mesh renderer.</Text>
              {(['x', 'y', 'z', 'rotationX', 'rotationY', 'rotationZ', 'fov'] as const).map((k) => (
                <View key={k} style={{ marginBottom: 6 }}><Text style={s.field}>{k.toUpperCase()}</Text><TextInput keyboardType="numeric" value={String(comp.camera[k])} onChangeText={(vv) => patchComp({ camera: { ...comp.camera, [k]: Number(vv) || 0 } })} style={s.input} accessibilityLabel={`Camera ${k}`} /></View>
              ))}
              <Text style={s.groupTitle}>Lights</Text>
              {comp.lights.map((light) => (
                <View key={light.id} style={s.lightRow}>
                  <Text style={s.kfText}>{light.name} · {light.kind}</Text>
                  <TextInput keyboardType="numeric" value={String(light.intensity)} onChangeText={(vv) => patchComp({ lights: comp.lights.map((x) => (x.id === light.id ? { ...x, intensity: Math.max(0, Number(vv) || 0) } : x)) })} style={[s.input, { width: 64 }]} accessibilityLabel={`${light.name} intensity`} />
                  <Pressable onPress={() => patchComp({ lights: comp.lights.filter((x) => x.id !== light.id) })} accessibilityLabel={`Delete ${light.name}`}><Text style={[s.link, { color: t.color.danger }]}>Delete</Text></Pressable>
                </View>
              ))}
              <Pressable onPress={() => patchComp({ lights: [...comp.lights, { id: createId('light'), name: `Point ${comp.lights.length + 1}`, kind: 'point', x: 0, y: 0, z: 120, intensity: 1, color: '#FFFFFF' }] })} style={s.small} accessibilityLabel="Add light"><Text style={s.smallText}>Add point light (data only — no shading yet)</Text></Pressable>
              <Text style={s.note}>Light intensity is stored and exported in project data; preview shading does not consume it yet.</Text>
            </View>
          )}
          <Text style={s.groupTitle}>Export</Text>
          <Pressable onPress={() => setExporting(true)} style={s.exportBtn} accessibilityRole="button" accessibilityLabel="Export composition"><Text style={s.exportText}>Export frame</Text></Pressable>
          </>
          )}

        </ScrollView>
      </View>
  );
  const timeline = (
      <View style={[s.timeline, narrow && { height: Math.min(290, winH * 0.38), paddingHorizontal: 8 }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.tlHead}>
          {!narrow && <Text style={s.tlTitle}>Timeline</Text>}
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
            <Text style={s.tlTime}>{fmtClock(time, comp.frameRate)}  /  {fmtClock(comp.duration, comp.frameRate)} · Frame {secondsToFrame(time, comp.frameRate)}</Text>
            <Pressable onPress={() => setTlZoom((z) => Math.max(0.5, z - 0.25))} style={s.zoomStep} accessibilityLabel="Zoom timeline out"><Icon name="minus" size={10} color={t.color.textSecondary} /></Pressable>
            <Text style={s.tlTime}>{Math.round(tlZoom * 100)}%</Text>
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
          ] },
          { label: 'View', items: [
            { label: 'Fit preview', action: () => setPreviewZoom(1) },
            { label: 'Zoom in', action: () => setPreviewZoom(z => Math.min(2, z + 0.2)) },
            { label: 'Zoom out', action: () => setPreviewZoom(z => Math.max(0.4, z - 0.2)) },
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
            { icon: 'layers' as const, label: 'Compositions and layers', active: showBrowser, press: () => { setShowInspector(false); setShowBrowser(!showBrowser); } },
            { icon: 'inspector' as const, label: 'Inspector', active: showInspector, press: () => { setShowBrowser(false); setShowInspector(!showInspector); } },
          ] : []),
          { icon: 'undo', label: 'Undo motion edit', press: undo, disabled: !canUndo }, { icon: 'redo', label: 'Redo motion edit', press: redo, disabled: !canRedo },
          { icon: 'export', label: 'Export composition', press: () => setExporting(true) }
        ]} />
      <View style={[s.body, narrow && { padding: 8, gap: 8 }]}>
        <CanvasGrid />
        {narrow && (showBrowser || showInspector) && <Pressable accessibilityRole="button" accessibilityLabel="Close panel" onPress={() => { setShowBrowser(false); setShowInspector(false); }} style={s.scrim} />}
        {(!narrow || showBrowser) && browserPanel}
        <View style={s.mainColumn}>
          <View style={s.workRow}>
            <View style={s.center}>
              <View style={s.frameMeta}>
                <Icon name="frame" size={14} color={t.color.textMuted} />
                <Text numberOfLines={1} style={s.frameLabel}>{comp.name}</Text>
                <Text numberOfLines={1} style={s.frameSize}>{comp.width} × {comp.height} · {comp.frameRate} FPS</Text>
              </View>
              <ScrollView contentContainerStyle={s.stage} showsVerticalScrollIndicator={false}>
                <View style={{ width: vw, height: vh, backgroundColor: comp.background, position: 'relative', overflow: 'hidden' }}>
                  {evaluated.map((e) => {
                    const src = e.source;
                    if (!src) return null;
                    const isText = src.type === 'text';
                    const fitScale = Math.min(560 / comp.width, 315 / comp.height);
                    const textScale = src.renderAtFitScale ? vScale / Math.max(0.001, fitScale) : vScale;
                    const textValue = e.motion.textOverride ?? src.text ?? src.name;
                    return (
                      <Pressable key={e.motion.id} onPress={() => { setSelectedLayerId(e.motion.id); setSelectedKfId(null); }} accessibilityLabel={`Select ${e.motion.name} in preview`} style={{ position: 'absolute', left: 0, top: 0, width: Math.max(6, src.width * vScale), height: Math.max(4, src.height * vScale), backgroundColor: isText ? 'transparent' : e.motion.fillOverride ?? src.fill, opacity: e.opacity, borderRadius: src.type === 'ellipse' ? 999 : src.cornerRadius * vScale, transformOrigin: [0, 0, 0], transform: [{ matrix: Platform.OS === 'web' ? [...e.matrix.slice(0, 4), e.matrix[4] * vScale, e.matrix[5] * vScale] : previewMatrix(e.matrix, vScale) }, { perspective: 900 }, { rotateX: `${e.rotationX}deg` }, { rotateY: `${e.rotationY}deg` }], justifyContent: 'center', alignItems: isText || src.label ? 'center' : 'stretch', borderWidth: selectedLayerId === e.motion.id ? 1 : src.strokeWidth * vScale, borderColor: selectedLayerId === e.motion.id ? '#3886ce' : src.stroke }}>
                        {isText && src.textRuns?.length ? (
                          <View style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', gap: 16 * textScale }}>
                            {src.textRuns.map((run, i) => <Text key={i} style={{ width: '100%', fontSize: Math.max(8, run.fontSize * textScale), fontWeight: (run.fontWeight as '400' | '500' | '600' | '700' | '800') ?? '400', color: e.motion.fillOverride ?? run.fill, lineHeight: Math.max(10, run.fontSize * textScale * 1.15), textAlign: src.textAlign ?? 'left' }}>{run.text}</Text>)}
                          </View>
                        ) : isText ? (
                          <Text style={{ width: '100%', fontSize: Math.max(8, (src.fontSize ?? 32) * textScale), fontWeight: (src.fontWeight as '400' | '500' | '600' | '700' | '800') ?? '700', color: e.motion.fillOverride ?? src.fill, lineHeight: Math.max(10, (src.fontSize ?? 32) * textScale * 1.15), textAlign: src.textAlign ?? 'left' }}>{textValue}</Text>
                        ) : src.label ? (
                          <Text style={{ width: '100%', fontSize: Math.max(8, (src.labelFontSize ?? 16) * textScale), fontWeight: (src.labelFontWeight as '400' | '500' | '600' | '700' | '800') ?? '600', color: src.labelFill ?? '#FFFFFF', textAlign: 'center' }}>{src.label}</Text>
                        ) : null}
                      </Pressable>
                    );
                  })}
                  {showSafe && <View pointerEvents="none" style={s.safeGuide} />}
                  {comp.classic3D && <View style={s.axis}><Text style={{ color: '#171717', fontSize: 9 }}>X →</Text><Text style={{ color: '#525252', fontSize: 9 }}>Y ↑</Text><Text style={{ color: '#737373', fontSize: 9 }}>Z ·</Text></View>}
                </View>
                <View style={s.compFoot}>

                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Pressable onPress={() => setPreviewZoom(1)} style={s.fitBtn} accessibilityLabel="Fit composition"><Text style={s.fitText}>Fit</Text></Pressable>
                    <Pressable onPress={() => setPreviewZoom((z) => Math.max(0.4, z - 0.2))} style={s.fitBtn} accessibilityLabel="Zoom preview out"><Text style={s.fitText}>−</Text></Pressable>
                    <Text style={s.fitText}>{Math.round(previewZoom * 100)}%</Text>
                    <Pressable onPress={() => setPreviewZoom((z) => Math.min(2, z + 0.2))} style={s.fitBtn} accessibilityLabel="Zoom preview in"><Text style={s.fitText}>+</Text></Pressable>
                    <Pressable onPress={() => setShowSafe((v) => !v)} style={[s.fitBtn, showSafe && s.fitOn]} accessibilityLabel="Toggle safe areas"><Text style={s.fitText}>Safe areas</Text></Pressable>
                  </View>
                </View>
                {!compOrphaned && !comp.layers.length && <Pressable onPress={() => onDesign(comp.sourceFrameId)} style={s.fitBtn}><Text>Add a layer in Design to start animating</Text></Pressable>}
                {compOrphaned && <Text style={s.orphanBadge}>Source frame deleted — keyframes kept</Text>}
              </ScrollView>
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
    if (!l) return;
    const needs3D = is3DProperty(prop) && !l.is3D;
    patchLayer(l.id, (prev) => upsertKeyframe(needs3D ? { ...prev, is3D: true } : prev, prop, time, v, interp, comp.frameRate, interp === 'bezier' ? bezier : undefined));
  };
  if (!l || !evaluated) {
    return <Text style={s.note}>Select a layer to edit its transform. Values are evaluated at the playhead; editing creates a keyframe there.</Text>;
  }
  return (
    <View>
      <View style={s.grid2}>
        <View style={s.fieldBox}><Text style={s.fieldK}>X</Text><TextInput keyboardType="numeric" value={num(evaluated.x)} onChangeText={(v) => setProp('x', Number(v) || 0)} style={s.fieldV} accessibilityLabel="Position X at playhead" /></View>
        <View style={s.fieldBox}><Text style={s.fieldK}>Y</Text><TextInput keyboardType="numeric" value={num(evaluated.y)} onChangeText={(v) => setProp('y', Number(v) || 0)} style={s.fieldV} accessibilityLabel="Position Y at playhead" /></View>
      </View>
      <View style={s.grid2}>
        <View style={s.fieldBox}><Text style={s.fieldK}>Scale X %</Text><TextInput keyboardType="numeric" value={num(evaluated.scaleX * 100)} onChangeText={(v) => setProp('scaleX', (Number(v) || 0) / 100)} style={s.fieldV} accessibilityLabel="Scale X percent" /></View>
        <View style={s.fieldBox}><Text style={s.fieldK}>Scale Y %</Text><TextInput keyboardType="numeric" value={num(evaluated.scaleY * 100)} onChangeText={(v) => setProp('scaleY', (Number(v) || 0) / 100)} style={s.fieldV} accessibilityLabel="Scale Y percent" /></View>
      </View>
      <View style={s.grid2}>
        <View style={s.fieldBox}><Text style={s.fieldK}>W</Text><Text style={s.fieldV}>{Math.round(sources.get(l.sourceLayerId)?.width ?? comp.width)}</Text></View>
        <View style={s.fieldBox}><Text style={s.fieldK}>H</Text><Text style={s.fieldV}>{Math.round(sources.get(l.sourceLayerId)?.height ?? comp.height)}</Text></View>
      </View>
      <View style={s.grid2}>
        <View style={s.fieldBox}><Text style={s.fieldK}>∠ °</Text><TextInput keyboardType="numeric" value={num(evaluated.rotation)} onChangeText={(v) => setProp('rotation', Number(v) || 0)} style={s.fieldV} accessibilityLabel="Rotation degrees" /></View>
        <View style={s.fieldBox}><Text style={s.fieldK}>Opacity %</Text><TextInput keyboardType="numeric" value={num(evaluated.opacity * 100)} onChangeText={(v) => setProp('opacity', Math.max(0, Math.min(100, Number(v) || 0)) / 100)} style={s.fieldV} accessibilityLabel="Opacity percent" /></View>
      </View>
      <View style={s.grid2}>
        <View style={s.fieldBox}><Text style={s.fieldK}>Anchor X</Text><TextInput keyboardType="numeric" value={num(evaluated.anchorX)} onChangeText={(v) => setProp('anchorX', Number(v) || 0)} style={s.fieldV} accessibilityLabel="Anchor X at playhead" /></View>
        <View style={s.fieldBox}><Text style={s.fieldK}>Anchor Y</Text><TextInput keyboardType="numeric" value={num(evaluated.anchorY)} onChangeText={(v) => setProp('anchorY', Number(v) || 0)} style={s.fieldV} accessibilityLabel="Anchor Y at playhead" /></View>
      </View>
      <Text style={s.note}>Anchor is the fixed point for scale/rotation (0,0 = layer center). Editing writes anchor keyframes like any transform.</Text>
      {comp.classic3D && l.is3D && (
        <View style={s.grid2}>
          <View style={s.fieldBox}><Text style={s.fieldK}>Z</Text><TextInput keyboardType="numeric" value={num(evaluated.z)} onChangeText={(v) => setProp('z', Number(v) || 0)} style={s.fieldV} accessibilityLabel="Z position" /></View>
          <View style={s.fieldBox}><Text style={s.fieldK}>Rot X/Y</Text><Text style={s.fieldV}>{num(evaluated.rotationX)}° / {num(evaluated.rotationY)}°</Text></View>
        </View>
      )}
      <Text style={s.note}>W/H are owned by Design. Transform edits write keyframes at {formatTimecode(time, comp.frameRate)} with “{interp}” easing.</Text>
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
  if (!keyframes.length) return <View style={s.graph}><Text style={s.muted}>No keyframes for {prop} yet — the graph draws once you add one.</Text></View>;
  const points = samples.map((p) => `${p.x},${p.y}`).join(' ');
  const minV = Math.min(...keyframes.map((k) => k.value));
  const maxV = Math.max(...keyframes.map((k) => k.value));
  return (
    <View style={s.graph} accessibilityLabel={`Value graph for ${prop}`}>
      <Svg width={W} height={H}>
        {[0.25, 0.5, 0.75].map((f) => <Line key={f} x1={PAD + f * (W - PAD * 2)} y1={PAD} x2={PAD + f * (W - PAD * 2)} y2={H - PAD} stroke="#E5E5E5" strokeWidth={1} />)}
        <Line x1={PAD} y1={H / 2} x2={W - PAD} y2={H / 2} stroke="#E5E5E5" strokeWidth={1} />
        <Polyline points={points} fill="none" stroke="#171717" strokeWidth={2} />
        {keyframes.map((k) => {
          const span = Math.max(1e-6, maxV - minV);
          const cx = PAD + (k.time / Math.max(0.001, duration)) * (W - PAD * 2);
          const cy = H - PAD - ((k.value - minV) / span) * (H - PAD * 2);
          return <Circle key={k.id} cx={cx} cy={cy} r={3.5} fill="#171717" />;
        })}
        <Line x1={PAD + (time / Math.max(0.001, duration)) * (W - PAD * 2)} y1={PAD} x2={PAD + (time / Math.max(0.001, duration)) * (W - PAD * 2)} y2={H - PAD} stroke="#B91C1C" strokeWidth={1} />
      </Svg>
      <Text style={s.muted}>{prop} · {keyframes.length} keyframes · red line = playhead</Text>
    </View>
  );
}

function Row({ k, v }: { k: string; v: string }) { return <View style={s.row}><Text style={s.label}>{k.toUpperCase()}</Text><Text style={s.rowV}>{v}</Text></View>; }
void Row;
const s = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.12)', zIndex: 25 },
  panelTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36, paddingHorizontal: 8 },
  panelTitle: { fontSize: 12, fontWeight: '600', color: t.color.text },
  root: { flex: 1, flexDirection: 'column', backgroundColor: t.color.canvas },
  header: { height: 56, backgroundColor: t.color.panel, borderBottomWidth: 1, borderColor: t.color.divider, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16 },
  backBtn: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 16, color: t.color.text },
  headerTitle: { fontSize: 14, fontWeight: '600', color: t.color.text, maxWidth: 320 },
  menuRow: { height: 32, backgroundColor: t.color.sidebar, borderBottomWidth: 1, borderColor: t.color.divider, flexDirection: 'row', alignItems: 'center', gap: 56, paddingHorizontal: 16 },
  menuItem: { fontSize: 12, color: t.color.text },
  menuRight: { fontSize: 12, color: t.color.textSecondary },
  body: { flex: 1, flexDirection: 'row', minHeight: 0, padding: 12, gap: 12 },
  headBtn: { height: 32, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: t.color.panel, minWidth: 88, alignItems: 'center' },
  headBtnText: { fontSize: 12, color: t.color.text, fontWeight: '500' },
  iconBtn: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  iconGlyph: { fontSize: 15, color: t.color.text },
  dim: { opacity: 0.4 },
  exportHead: { height: 32, backgroundColor: '#262626', borderRadius: 4, paddingHorizontal: 16, justifyContent: 'center', minWidth: 132, alignItems: 'center' },
  exportHeadText: { color: '#FFF', fontSize: 12, fontWeight: '500' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 7, paddingHorizontal: 10, height: 34, backgroundColor: t.color.field },
  searchInput: { flex: 1, fontSize: 12, color: t.color.text, outlineStyle: 'none' as never },
  compEyebrow: { fontSize: 11, fontWeight: '500', color: t.color.textSecondary, letterSpacing: 0.4, marginTop: 16 },
  syncBtn: { backgroundColor: t.color.field, borderRadius: 8, minHeight: 34, margin: 12, marginBottom: 0, alignItems: 'center', justifyContent: 'center' },
  syncBtnText: { fontSize: 12, color: t.color.text, fontWeight: '500' },
  mainColumn: { flex: 1, minWidth: 0, gap: 12 },
  workRow: { flex: 1, flexDirection: 'row', minHeight: 0, gap: 12 },
  left: { width: 232, backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: t.layout.radiusCard, padding: 12, boxShadow: t.shadow.panel },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandHit: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mark: { width: 22, height: 22, borderRadius: 4, backgroundColor: t.color.brand },
  logo: { fontSize: 14, fontWeight: '600', color: t.color.text },
  projName: { fontSize: 13, fontWeight: '600', color: t.color.text, marginTop: 12 },
  projSub: { fontSize: 11, color: t.color.textSecondary, marginTop: 4 },
  modeTabs: { flexDirection: 'row', gap: 8, marginTop: 12 },
  modeTab: { flex: 1, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 4, borderWidth: 1, borderColor: t.color.divider, backgroundColor: t.color.panel },
  modeText: { fontSize: 12, color: t.color.text, fontWeight: '500' },
  modeTabOn: { flex: 1, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 4, backgroundColor: '#262626' },
  modeTextOn: { fontSize: 12, color: '#FFFFFF', fontWeight: '500' },
  secRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, marginBottom: 6 },
  secLabel: { fontSize: 12, fontWeight: '600', color: t.color.text },
  compRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, height: 40, borderRadius: 4, marginTop: 4, borderWidth: 1, borderColor: 'transparent' },
  compSel: { backgroundColor: t.color.field, borderColor: t.color.divider },
  compName: { fontSize: 12, color: t.color.text, fontWeight: '500' },
  compNameOn: { color: t.color.text, fontWeight: '600' },
  compMeta: { fontSize: 11, color: t.color.textMuted, marginTop: 2 },
  orphanNote: { fontSize: 11, color: t.color.textSecondary, marginTop: 4 },
  layerRow: { flexDirection: 'row', gap: 8, height: 32, paddingHorizontal: 8, borderRadius: 4, alignItems: 'center', borderWidth: 1, borderColor: 'transparent', marginTop: 4 },
  layerSel: { backgroundColor: t.color.selected, borderColor: t.color.divider },
  layerName: { fontSize: 12, color: t.color.text, flex: 1 },
  layerNameOn: { color: t.color.text, fontWeight: '600' },
  classicBtn: { backgroundColor: t.color.field, borderRadius: 8, height: 32, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  classicText: { fontSize: 12, color: t.color.text, fontWeight: '500' },
  helper: { fontSize: 11, color: t.color.textMuted, marginTop: 10 },
  center: { flex: 1, minWidth: 0, backgroundColor: '#EEEFF0', borderRadius: t.layout.radiusCard, borderWidth: 1, borderColor: t.color.divider, overflow: 'hidden', boxShadow: t.shadow.panel },
  topbar: { display: 'none' },
  crumb: { fontSize: 12, fontWeight: '600', color: t.color.text },
  crumbMotion: { fontWeight: '600', color: t.color.text },
  saved: { fontSize: 12, color: t.color.textSecondary, marginLeft: 24 },
  undoRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  undoBtn: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 4 },
  undoOff: { opacity: 0.4 },
  undoText: { fontSize: 12, color: t.color.text, fontWeight: '500' },
  undoTextOff: { color: t.color.textMuted },
  backBtn2: { borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 14, height: 32, justifyContent: 'center', backgroundColor: t.color.panel },
  backText: { fontSize: 12, color: t.color.text, fontWeight: '500' },
  stage: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 18 },
  frameMeta: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, minHeight: 36, backgroundColor: t.color.panel, borderBottomWidth: 1, borderColor: t.color.dividerSoft },
  frameLabel: { flex: 1, minWidth: 0, fontSize: 12, fontWeight: '600', color: t.color.text },
  frameSize: { fontSize: 11, color: t.color.textSecondary },
  compFoot: { maxWidth: '96%', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 10, gap: 8 },
  compFootText: { fontSize: 11, color: t.color.textSecondary },
  fitBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 7, paddingHorizontal: 10, minHeight: 30, backgroundColor: '#FFFFFF', justifyContent: 'center' },
  fitText: { fontSize: 12, color: t.color.text },
  orphanBadge: { fontSize: 11, color: t.color.danger, fontWeight: '600', backgroundColor: t.color.dangerSoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 4, overflow: 'hidden', marginTop: 8 },
  axis: { position: 'absolute', right: 12, bottom: 12, gap: 2 },
  right: { width: 296, backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: t.layout.radiusCard, overflow: 'hidden', boxShadow: t.shadow.panel },
  shareRow: { display: 'none' },
  avatar: { width: 24, height: 24, borderRadius: 4, backgroundColor: t.color.selected, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: t.color.text, fontWeight: '600', fontSize: 11 },
  syncHit: { padding: 6 },
  share: { backgroundColor: '#262626', borderRadius: 4, paddingHorizontal: 14, height: 32, justifyContent: 'center' },
  shareText: { color: '#FFF', fontSize: 12, fontWeight: '500' },
  tabs: { padding: 12, borderBottomWidth: 1, borderColor: t.color.dividerSoft },
  tabWrapOn: { flex: 1, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 4, borderWidth: 1, borderColor: t.color.divider, backgroundColor: t.color.panel },
  tabText: { fontSize: 12, color: t.color.text },
  tabTextOn: { fontSize: 12, color: '#FFFFFF', fontWeight: '500' },
  tabLine: { display: 'none' },
  zoomPct: { fontSize: 11, color: t.color.text, fontWeight: '500' },
  selName: { fontSize: 14, fontWeight: '600', color: t.color.text, marginTop: 16 },
  selType: { fontSize: 11, color: t.color.textSecondary, marginTop: 4 },
  groupTitle: { fontSize: 12, fontWeight: '600', color: t.color.text, marginTop: 20, marginBottom: 12, paddingTop: 16, borderTopWidth: 1, borderColor: t.color.dividerSoft },
  grid2: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  fieldBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.color.field, borderRadius: 8, paddingHorizontal: 10, minHeight: 36 },
  fieldK: { flexShrink: 0, fontSize: 12, color: t.color.textSecondary, minWidth: 12 },
  fieldV: { width: 0, flex: 1, fontSize: 12, color: t.color.text, outlineStyle: 'none' as never },
  field: { fontSize: 11, color: t.color.textSecondary, marginTop: 12, marginBottom: 5, fontWeight: '500' },
  input: { borderWidth: 1, borderColor: 'transparent', borderRadius: 8, padding: 10, fontSize: 12, color: t.color.text, backgroundColor: t.color.field },
  kfHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  kfCard: { backgroundColor: t.color.sidebar, borderRadius: 4, padding: 12, marginTop: 4, borderWidth: 1, borderColor: t.color.divider },
  kfCardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kfCardName: { fontSize: 12, color: t.color.text, fontWeight: '500' },
  kfCardTime: { fontSize: 11, color: t.color.textSecondary, marginTop: 4 },
  easeBox: { backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 10, height: 32, justifyContent: 'center' },
  easeText: { fontSize: 12, color: t.color.text },
  interpWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 },
  graph: { width: 240, height: 116, alignSelf: 'center', backgroundColor: t.color.sidebar, borderRadius: 4, marginTop: 8, overflow: 'hidden', borderWidth: 1, borderColor: t.color.divider },
  graphGridV: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: t.color.divider },
  graphGridH: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: t.color.divider },
  graphDot: { position: 'absolute', width: 5, height: 5, borderRadius: 3, backgroundColor: '#525252', marginLeft: -2 },
  brand: { fontSize: 14, fontWeight: '600', color: t.color.text },
  h: { fontSize: 13, color: t.color.text, fontWeight: '600', marginBottom: 8 },
  muted: { fontSize: 11, color: t.color.textMuted },
  label: { fontSize: 11, color: t.color.textSecondary, fontWeight: '500' },
  row: { paddingVertical: 8, borderBottomWidth: 1, borderColor: t.color.dividerSoft, gap: 3 },
  rowV: { fontSize: 11, color: t.color.text },
  propHeadRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  classicTag: { fontSize: 11, color: t.color.text, fontWeight: '600' },
  chip: { backgroundColor: t.color.field, borderWidth: 1, borderColor: 'transparent', borderRadius: 6, paddingHorizontal: 9, minHeight: 30, justifyContent: 'center' },
  chipOn: { backgroundColor: '#262626', borderColor: '#262626' },
  chipText: { fontSize: 11, color: t.color.textSecondary, fontWeight: '500' },
  primary: { backgroundColor: '#262626', borderRadius: 4, height: 32, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  primaryRow: { flexDirection: 'row', justifyContent: 'center', gap: 7 },
  primaryText: { color: '#FFF', fontSize: 12, fontWeight: '500' },
  kfRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, borderBottomWidth: 1, borderColor: t.color.dividerSoft },
  kfText: { fontSize: 11, color: t.color.text, flex: 1 },
  link: { fontSize: 11, color: t.color.text, fontWeight: '600' },
  note: { fontSize: 11, lineHeight: 16, color: t.color.textMuted, marginTop: 10 },
  small: { flex: 1, backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, minHeight: 36, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  smallText: { fontSize: 11, color: t.color.text, fontWeight: '500' },
  inspectorFoot: { fontSize: 11, color: t.color.textMuted, marginTop: 16 },
  timeline: { height: 290, backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: t.layout.radiusCard, paddingTop: 6, paddingBottom: 10, paddingHorizontal: 10, overflow: 'hidden', boxShadow: t.shadow.panel },
  tlHead: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 3, backgroundColor: t.color.field, borderRadius: 10 },
  tlTitle: { marginLeft: 7, fontSize: 12, fontWeight: '600', color: t.color.text },
  timelineSummary: { fontSize: 11, color: t.color.textMuted, paddingHorizontal: 3, marginVertical: 4 },
  trackScroller: { flex: 1, backgroundColor: t.color.field, borderRadius: 8 },
  transport: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 0 },
  tBtn: { minWidth: 32, minHeight: 32, paddingHorizontal: 8, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  play: { width: 34, height: 34, borderRadius: 9, backgroundColor: t.color.brand, alignItems: 'center', justifyContent: 'center' },
  playTouch: { width: 44, height: 44 },
  tlRight: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  tlTime: { fontSize: 12, color: t.color.textSecondary, marginRight: 8 },
  zoomStep: { paddingVertical: 4, paddingHorizontal: 4 },
  rulerWrap: { flexDirection: 'row', alignItems: 'stretch', gap: 8, marginTop: 4 },
  trackHead: { justifyContent: 'center', gap: 2 },
  rulerHead: { paddingLeft: 0 },
  ruler: { flex: 1, minHeight: 32, backgroundColor: '#EBEBED', position: 'relative', justifyContent: 'flex-start', paddingTop: 5 },
  rulerHit: { flex: 1 },
  rulerBase: { height: 1, backgroundColor: t.color.divider, marginTop: 4 },
  tick: { fontSize: 11, color: t.color.textMuted },
  track: { flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderColor: t.color.dividerSoft, minHeight: 28 },
  trackSel: { backgroundColor: '#E5E5E5' },
  trackName: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  trackText: { fontSize: 12, color: t.color.text, flex: 1 },
  trackTextOn: { color: t.color.text, fontWeight: '600' },
  trackArea: { flex: 1, height: 22, backgroundColor: 'transparent', borderRadius: 4, position: 'relative', justifyContent: 'center', overflow: 'visible' },
  trackFill: { flex: 1, justifyContent: 'center' },
  eyeHit: { padding: 4 },
  clipBar: { height: 18, marginHorizontal: 2, borderRadius: 4, borderWidth: 1, opacity: 1 },
  keyframeWrap: { position: 'absolute', top: '50%', width: 11.314, height: 11.314, marginTop: -5.657, marginLeft: -5.657, alignItems: 'center', justifyContent: 'center', zIndex: 3 },
  keyframeMarker: { width: 8, height: 8, transform: [{ rotate: '-45deg' }], borderRadius: 1 },
  keyframeSel: { width: 11, height: 11, borderWidth: 2, borderColor: '#FFFFFF' },
  overlayPanel: { position: 'absolute', left: 8, right: 8, bottom: 8, width: 'auto', zIndex: 30, elevation: 8, borderRadius: 16 },
  overlayRight: { position: 'absolute', left: 8, right: 8, bottom: 8, width: 'auto', zIndex: 30, elevation: 8, borderRadius: 16 },
  safeGuide: { position: 'absolute', left: '5%', right: '5%', top: '5%', bottom: '5%', borderWidth: 1, borderColor: '#A3A3A3', borderStyle: 'dashed' },
  fitOn: { borderColor: t.color.text, backgroundColor: t.color.selected },
  toggleOn: { backgroundColor: t.color.selected },
  trackHeadCell: { minHeight: 28, justifyContent: 'center', borderTopWidth: 1, borderColor: t.color.dividerSoft, paddingHorizontal: 0, paddingRight: 8 },
  trackLane: { minHeight: 28, justifyContent: 'center', borderTopWidth: 1, borderColor: t.color.dividerSoft },
  trackValue: { fontSize: 11, color: t.color.textMuted },
  kfRowSel: { backgroundColor: t.color.selected, borderRadius: 4, paddingHorizontal: 6 },
  kfEditor: { backgroundColor: t.color.sidebar, borderRadius: 4, padding: 10, marginTop: 10, borderWidth: 1, borderColor: t.color.divider },
  lightRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderBottomWidth: 1, borderColor: t.color.dividerSoft },
  exportBtn: { backgroundColor: '#262626', borderRadius: 4, height: 32, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  exportText: { color: '#FFF', fontSize: 12, fontWeight: '500' },
  playhead: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: t.color.playhead, zIndex: 4 },
  playheadTag: { position: 'absolute', top: 3, backgroundColor: '#171717', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, zIndex: 5, pointerEvents: 'none' },
  playheadText: { color: '#FFF', fontSize: 11, fontWeight: '600' },
});
