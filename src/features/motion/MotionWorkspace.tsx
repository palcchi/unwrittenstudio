import { ExportDialog } from '../export/ExportDialog';
import { EditorHeader } from '../editor/EditorHeader';
import { EditorToolbar, WorkspaceModeSwitch } from '../editor/EditorToolbar';
import { CanvasZoomMenu } from '../editor/CanvasZoomMenu';
import { MotionCanvas } from './MotionCanvas';
import { EFFECT_PRESETS } from '../../domain/motion/effects';
import { Timeline } from './Timeline';
import { MotionCurveEditor } from './MotionCurveEditor';
import { MotionProperties, motionPropertyLabel } from './MotionProperties';
import { editMotionProperty, makePropertyStatic, propertyState, restorePropertySource } from '../../domain/motion/propertyEditing';
import { deleteKeyframes, patchKeyframes, retimeKeyframes, type KeyframeRef } from '../../domain/timeline/keyframes';
import type { EditPhase, ProjectHistoryControls } from '../../domain/commands/projectHistory';
import { readPageSession, writePageSession, type CanvasView } from '../editor/session';
import { pageLayers } from '../../domain/design/pages';
import { EditorButton, SegmentedControl } from '../editor/EditorControls';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text, TextInput } from '../../theme/typography';
import { canParent, evaluateMotionLayer } from '../../domain/animation/evaluate';
import { tokens as t } from '../../theme/tokens';
import { MotionIcon as Icon } from '../../theme/figmaAssets';
import { ANIMATABLE, BEZIER_PRESETS, deleteKeyframe, findKeyframe, findProp, is3DProperty, updateKeyframe, upsertKeyframe, type AnimatableProperty, type BezierHandles, type Composition, type Interpolation, type MotionLayer } from '../../domain/motion/composition';
import { ensureComposition, frameSummaries, isOrphanComposition, orphanCompositions, syncProject, type Project } from '../../domain/project/project';
import { formatTimecode, frameToSeconds, secondsToFrame, snapTimeToFrame } from '../../domain/timeline/time';
import { compositionFrameToSvg } from '../../domain/export/svg';
import { createId, type DesignLayer } from '../../domain/design/document';
import type { IconName } from '../../theme/icons';

type Props = { project: Project; durable: boolean; onChange: (p: Project, phase?: EditPhase) => void; history: ProjectHistoryControls; onBack: () => void; initialFrame?: string; initialPage?: string; onFrameChange: (frame: string) => void; onDesign: (frame?: string) => void };
const fmtClock = (seconds: number, fps = 30) => formatTimecode(seconds, fps);
const propertyLabel = motionPropertyLabel;
const INTERPS: Interpolation[] = ['linear', 'hold', 'ease-in', 'ease-out', 'ease-in-out', 'bezier'];

export function MotionWorkspace({ project, durable, onChange, history, onBack, onDesign, initialFrame, initialPage, onFrameChange }: Props) {
  const { width: winW, height: winH } = useWindowDimensions();
  const narrow = winW < 1024;
  const initialPageId = project.design.layers.find(layer => layer.id === initialFrame)?.pageId ?? initialPage ?? project.design.pages[0].id;
  const initialSession = readPageSession(project.design.id, initialPageId);
  const initialFrames = new Set(pageLayers(project.design, initialPageId).filter(layer => layer.type === 'frame').map(layer => layer.id));
  const firstComp = project.compositions.find(c => c.sourceFrameId === (initialFrame ?? initialSession.activeFrameId)) ?? project.compositions.find(c => initialFrames.has(c.sourceFrameId)) ?? project.compositions[0];
  const rememberedMotion = firstComp ? initialSession.motionSelections?.[firstComp.id] : undefined;
  const sourceSelection = initialSession.selectedIds?.at(-1);
  const initialLayerId = sourceSelection ? firstComp?.layers.find(layer => layer.sourceLayerId === sourceSelection)?.id ?? null
    : rememberedMotion?.layerId ?? firstComp?.layers.at(-1)?.id ?? null;
  const [activePageId, setActivePageId] = useState(initialPageId);
  const [canvasView, setCanvasView] = useState<CanvasView>(() => initialSession.view ?? { zoom: 1, pan: { x: 0, y: 0 } });
  const [initialFit] = useState(() => !initialSession.view);
  const [fitPageRequest, setFitPageRequest] = useState(0);
  const [fitFrameRequest, setFitFrameRequest] = useState(0);
  const [activeCompId, setActiveCompId] = useState<string | null>(firstComp?.id ?? null);
  const [timeRaw, setTime] = useState(() => firstComp ? initialSession.motionTimes?.[firstComp.id] ?? 0 : 0); const [playing, setPlaying] = useState(false);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(initialLayerId);
  const [selectedProp, setSelectedProp] = useState<AnimatableProperty>(rememberedMotion?.property ?? 'x');
  const [selectedKeys, setSelectedKeys] = useState<KeyframeRef[]>(rememberedMotion?.layerId === initialLayerId ? rememberedMotion?.keys ?? [] : []);
  const [autoKey, setAutoKey] = useState(initialSession.autoKey ?? false);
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
  const bezier = BEZIER_PRESETS[3].handles;
  const proj = project;
  const projRef = useRef(project);
  useEffect(() => { projRef.current = project; });
  const editing = useRef(false);
  const beginEdit = () => { setPlaying(false); if (!editing.current) { editing.current = true; history.begin(); } };
  const endEdit = (cancel = false) => { editing.current = false; history.end(cancel); };
  const commit = (next: Project) => {
    projRef.current = next;
    onChange(next, editing.current ? 'preview' : 'commit');
  };
  const undo = history.undo, redo = history.redo;
  const canUndo = history.canUndo, canRedo = history.canRedo;
  const comp: Composition | undefined = proj.compositions.find((c) => c.id === activeCompId) ?? proj.compositions[0];
  const time = comp ? Math.max(0, Math.min(comp.duration, snap ? snapTimeToFrame(timeRaw, comp.frameRate) : timeRaw)) : timeRaw;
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
      motionSelections: comp ? { [comp.id]: { layerId: selectedLayerId, property: selectedProp, keys: selectedKeys } } : {}, autoKey,
    });
  }, [proj.design.id, page.id, canvasView, selMotion, comp, timeRaw, selectedLayerId, selectedProp, selectedKeys, autoKey]);
  const last = useRef(0);
  const validKeys = selectedKeys.filter(ref => comp?.layers.find(layer => layer.id === ref.layerId)?.properties
    .find(track => track.property === ref.property)?.keyframes.some(key => key.id === ref.keyframeId));
  const singleKey = validKeys.length === 1 ? validKeys[0] : undefined;
  const selectedKfId = singleKey?.layerId === selectedLayerId && singleKey?.property === selectedProp ? singleKey.keyframeId : null;
  const compId = comp?.id; const compDuration = comp?.duration;
  const loopRef = useRef(loop);
  useEffect(() => { loopRef.current = loop; });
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

  const patchComp = (patch: Partial<Composition>) => {
    if (!comp) return;
    const current = projRef.current;
    commit({ ...current, compositions: current.compositions.map(item => item.id === comp.id ? { ...item, ...patch } : item) });
  };
  const patchLayer = (id: string, fn: (layer: MotionLayer) => MotionLayer) => {
    const latest = projRef.current.compositions.find(item => item.id === comp?.id);
    if (latest) patchComp({ layers: latest.layers.map(layer => layer.id === id ? fn(layer) : layer) });
  };
  const currentValue = (layer: MotionLayer, property: AnimatableProperty) => evaluateMotionLayer(layer, sources.get(layer.sourceLayerId) ?? null, time, comp?.camera.fov ?? 50)[property];
  const setProperty = (property: AnimatableProperty, value: number) => {
    if (!selMotion || !comp) return;
    patchLayer(selMotion.id, layer => editMotionProperty(layer, property, time, value, { autoKey, frameRate: comp.frameRate, interpolation: interp, bezier }));
  };
  const togglePropertyKey = (property: AnimatableProperty) => {
    if (!selMotion || selMotion.locked || selMotion.orphaned || !comp) return;
    setPlaying(false);
    const existing = findProp(selMotion, property)?.keyframes.find(key => Math.abs(key.time - time) < 0.5 / comp.frameRate);
    patchLayer(selMotion.id, layer => existing ? deleteKeyframe(layer, property, existing.id)
      : upsertKeyframe(is3DProperty(property) ? { ...layer, is3D: true } : layer, property, time, currentValue(layer, property), interp, comp.frameRate, bezier));
    setSelectedKeys([]);
  };
  const addKf = () => {
    if (!selMotion || selMotion.locked || selMotion.orphaned || !comp) return;
    setPlaying(false);
    const existing = findProp(selMotion, selectedProp)?.keyframes.find(key => Math.abs(key.time - time) < 0.5 / comp.frameRate);
    if (existing) { selectKeyframe(selMotion, selectedProp, existing.id, existing.time); return; }
    const next = upsertKeyframe(is3DProperty(selectedProp) ? { ...selMotion, is3D: true } : selMotion,
      selectedProp, time, currentValue(selMotion, selectedProp), interp, comp.frameRate, bezier);
    patchLayer(selMotion.id, () => next);
    const added = findProp(next, selectedProp)?.keyframes.find(key => Math.abs(key.time - time) < 0.5 / comp.frameRate);
    if (added) selectKeyframe(next, selectedProp, added.id, added.time);
  };
  const selectedKf = selMotion && selectedKfId ? findKeyframe(selMotion, selectedProp, selectedKfId) : null;
  const selectKeyframe = (layer: MotionLayer, property: AnimatableProperty, keyframeId: string, keyframeTime: number) => {
    setSelectedLayerId(layer.id); setSelectedProp(property); setSelectedKeys([{ layerId: layer.id, property, keyframeId }]); setPlaying(false); setTime(keyframeTime);
  };
  const selectProperty = (property: AnimatableProperty) => { if (property !== selectedProp) setSelectedKeys([]); setSelectedProp(property); };
  const patchSelectedKf = (patch: Partial<{ value: number; interpolation: Interpolation; bezier: BezierHandles }>) => {
    if (comp) patchComp({ layers: patchKeyframes(comp, validKeys, patch).layers });
  };
  const retimeSelectedKf = (frames: number) => {
    if (!comp) return;
    const next = retimeKeyframes(comp, validKeys, frames / comp.frameRate, true);
    patchComp({ layers: next.layers });
  };
  const deleteSelectedKf = () => {
    if (comp) patchComp({ layers: deleteKeyframes(comp, validKeys).layers });
    setSelectedKeys([]);
  };
  const editTimeline = (next: Composition, phase: 'preview' | 'commit' | 'cancel') => {
    setPlaying(false);
    if (phase === 'cancel') { endEdit(true); return; }
    if (phase === 'preview') beginEdit();
    patchComp({ layers: next.layers, classic3D: next.classic3D });
    if (phase === 'commit') endEdit();
  };
  const stepFrame = (dir: 1 | -1) => { if (!comp) return; setPlaying(false); setTime(Math.min(comp.duration, frameToSeconds(Math.max(0, Math.min(secondsToFrame(comp.duration, comp.frameRate), secondsToFrame(time, comp.frameRate) + dir)), comp.frameRate))); };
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
    const selection = remembered.motionSelections?.[next.id];
    setSelectedLayerId(sourceLayerId ? next.layers.find(layer => layer.sourceLayerId === sourceLayerId && !layer.orphaned)?.id ?? null : selection?.layerId ?? null);
    setSelectedProp(selection?.property ?? 'x'); setSelectedKeys(sourceLayerId ? [] : selection?.keys ?? []);
    setCompNameEdit(null);
    setPlaying(false);
    if (next.id !== comp?.id) setTime(remembered.motionTimes?.[next.id] ?? 0);
    onFrameChange(next.sourceFrameId);
    if (narrow) setShowBrowser(false);
  };
  const openFrame = (frameId: string, sourceLayerId?: string) => {
    endEdit();
    const next = ensureComposition(projRef.current, frameId);
    if (next !== projRef.current) { projRef.current = next; onChange(next, 'system'); }
    const composition = next.compositions.find(c => c.sourceFrameId === frameId);
    if (composition) selectComposition(composition, sourceLayerId);
  };
  // Web shortcuts: Space play/pause, arrows step one frame, Home/End jump,
  // Ctrl/⌘ Z undo/redo, Delete removes the selected keyframe. Typing is exempt.
  const keysRef = useRef({ stepFrame, deleteSelectedKf, undo, redo });
  useEffect(() => { keysRef.current = { stepFrame, deleteSelectedKf, undo, redo }; });
  useEffect(() => {
    const w = globalThis as any;
    if (!w.addEventListener) return;
    const onKey = (e: any) => {
      if (e.defaultPrevented) return;
      const target = e.target as { tagName?: string; isContentEditable?: boolean } | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      if (e.key === ' ' && (e.target as HTMLElement | null)?.closest?.('button, [role="button"], [role="tab"]')) return;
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

  if (!comp) return <View style={s.root}>
    <EditorHeader shareProject={project} project={project.name} status={durable ? 'Saved on device' : 'Session only'} onHome={onBack}
      actions={[
        { icon: 'undo', label: 'Undo', press: undo, disabled: !canUndo },
        { icon: 'redo', label: 'Redo', press: redo, disabled: !canRedo },
      ]} />
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
      <Text style={s.h}>No composition yet</Text>
      <Text style={s.muted}>Create a frame in Design, then open it here as a composition.</Text>
      {summaries.map(({ frame }) => <EditorButton key={frame.id} label={`Animate ${frame.name}`} onPress={() => openFrame(frame.id)} />)}
      <div className="editor-canvas-dock">
        <EditorToolbar label="Motion tools"><WorkspaceModeSwitch mode="Motion" onSwitch={() => onDesign()} /></EditorToolbar>
      </div>
    </View>
  </View>;

  const zoomBy = (factor: number) => setCanvasView(view => {
    const zoom = Math.max(0.02, Math.min(8, view.zoom * factor));
    const ratio = zoom / view.zoom;
    return { zoom, pan: { x: view.pan.x * ratio, y: view.pan.y * ratio } };
  });
  const canvasZoom = <CanvasZoomMenu percent={Math.round(canvasView.zoom * 100)} motion
    zoomIn={() => zoomBy(1.2)} zoomOut={() => zoomBy(1 / 1.2)}
    fitPage={() => setFitPageRequest(n => n + 1)} fitSelection={() => setFitFrameRequest(n => n + 1)} />;

  const sourceIcon = (layer?: DesignLayer): IconName => layer?.type === 'text' ? 'text' : layer?.type === 'frame' ? 'frame'
    : layer?.type === 'group' ? 'group' : layer?.type === 'image' ? 'image' : layer?.type === 'ellipse' ? 'ellipse' : layer?.type === 'line' ? 'line' : 'rect';
  const sourceChildren = new Map<string, DesignLayer[]>();
  for (const source of proj.design.layers) {
    if (!source.parentId) continue;
    const children = sourceChildren.get(source.parentId) ?? [];
    children.push(source); sourceChildren.set(source.parentId, children);
  }
  const sourceRows = (parentId: string, depth = 0, ancestors = new Set<string>()): { source: DesignLayer; depth: number }[] => {
    if (ancestors.has(parentId) || depth > 50) return [];
    const path = new Set(ancestors).add(parentId);
    return [...(sourceChildren.get(parentId) ?? [])].reverse().flatMap(source => [
      { source, depth }, ...sourceRows(source.id, depth + 1, path),
    ]);
  };
  const motionLayerRow = (layer: MotionLayer, depth = 0) => (
    <View key={layer.id} style={[s.layerRow, { paddingLeft: 8 + Math.min(depth, 8) * 12 }, selectedLayerId === layer.id && s.layerSel]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Select ${layer.name} in layers`}
        accessibilityState={{ selected: selectedLayerId === layer.id }} style={s.layerPick}
        onPress={() => { setSelectedLayerId(layer.id); setSelectedKeys([]); }}>
        <Icon name={sourceIcon(sources.get(layer.sourceLayerId))} size={16} color={t.color.textSecondary} />
        <Text style={[s.layerName, selectedLayerId === layer.id && s.layerNameOn, layer.orphaned && { color: t.color.danger }]} numberOfLines={1}>{layer.name}{layer.orphaned ? sources.has(layer.sourceLayerId) ? ' · unlinked' : ' · deleted' : ''}</Text>
      </Pressable>
      <Pressable onPress={() => patchLayer(layer.id, previous => ({ ...previous, visible: !previous.visible }))} style={s.eyeHit} accessibilityRole="button" accessibilityLabel={layer.visible ? `Hide ${layer.name} in preview` : `Show ${layer.name} in preview`}>
        <Icon name={layer.visible ? 'eye' : 'eyeOff'} size={14} color={layer.visible ? t.color.textSecondary : t.color.textMuted} />
      </Pressable>
      <Pressable onPress={() => patchLayer(layer.id, previous => ({ ...previous, locked: !previous.locked }))} style={s.eyeHit} accessibilityRole="button" accessibilityLabel={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`}>
        <Icon name={layer.locked ? 'lock' : 'unlock'} size={13} color={layer.locked ? t.color.text : t.color.textMuted} />
      </Pressable>
    </View>
  );
  const browserPanel = (
    <View style={[s.left, narrow && s.overlayPanel, narrow && { maxHeight: winH * 0.65 }]}>
      <View style={s.panelTitleRow}><Text style={s.panelTitle}>Layers</Text>{narrow && <EditorButton label="Close layers" icon="x" iconOnly onPress={() => setShowBrowser(false)} />}</View>
      <View style={s.searchBox}>
        <Icon name="search" size={16} color={t.color.textMuted} />
        <TextInput value={layerQuery} onChangeText={setLayerQuery} placeholder="Search layers" placeholderTextColor={t.color.textMuted} style={s.searchInput} accessibilityLabel="Search layers" />
      </View>
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        <View style={s.secRow}><Text style={s.secLabel}>{page.name}</Text></View>
        {summaries.map(({ frame }) => {
          const active = comp.sourceFrameId === frame.id;
          const rows = sourceRows(frame.id);
          const query = layerQuery.trim().toLowerCase();
          const frameMatches = frame.name.toLowerCase().includes(query);
          const matching = new Set<string>();
          for (const { source } of rows) {
            if (!frameMatches && !source.name.toLowerCase().includes(query)) continue;
            let current: DesignLayer | undefined = source;
            const seen = new Set<string>();
            while (current && current.id !== frame.id && !seen.has(current.id)) {
              matching.add(current.id); seen.add(current.id); current = sources.get(current.parentId ?? '');
            }
          }
          if (query && !frameMatches && !matching.size) return null;
          return <View key={frame.id}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Open frame ${frame.name} in Motion`} accessibilityState={{ selected: active }} onPress={() => openFrame(frame.id)} style={[s.compRow, active && s.compSel]}>
              <Icon name={active ? 'chevD' : 'chevR'} size={12} color={t.color.textMuted} />
              <Icon name="frame" size={16} color={t.color.textSecondary} />
              <Text style={[s.compName, active && s.compNameOn]} numberOfLines={1}>{frame.name}</Text>
            </Pressable>
            {active && <View style={s.layerTree}>
              {rows.filter(({ source }) => !query || matching.has(source.id)).map(({ source, depth }) => {
                const motion = comp.layers.find(layer => layer.sourceLayerId === source.id && !layer.orphaned);
                return motion ? motionLayerRow(motion, depth) : <View key={source.id} style={[s.layerRow, { paddingLeft: 8 + Math.min(depth, 8) * 12 }]}>
                  <Icon name={sourceIcon(source)} size={16} color={t.color.textMuted} />
                  <Text numberOfLines={1} style={s.layerName}>{source.name}</Text><Text style={s.muted}>Static</Text>
                </View>;
              })}
              {comp.layers.filter(layer => layer.orphaned).map(layer => motionLayerRow(layer))}
            </View>}
          </View>;
        })}
        {orphans.length > 0 && <>
          <Text style={[s.secLabel, { padding: 8, marginTop: 12 }]}>Unlinked animations</Text>
          {orphans.map(orphan => <View key={orphan.id}>
            <Pressable onPress={() => selectComposition(orphan)} style={[s.compRow, comp.id === orphan.id && s.compSel]} accessibilityRole="button" accessibilityLabel={`Open unlinked animation ${orphan.name}`}>
              <Icon name="frame" size={16} color={t.color.danger} /><Text style={s.compName}>{orphan.name}</Text>
            </Pressable>
            {comp.id === orphan.id && <View style={s.layerTree}>{orphan.layers.map(layer => motionLayerRow(layer))}</View>}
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
    <Text style={s.note}>{comp.width} × {comp.height}</Text>
  </>;
  const inspectorPanel = (
    <View style={[s.right, narrow && s.overlayRight, narrow && { maxHeight: winH * 0.72 }]}>
      {narrow && <View style={s.panelTitleRow}><Text style={s.panelTitle}>Inspector</Text><EditorButton label="Close inspector" icon="x" iconOnly onPress={() => setShowInspector(false)} /></View>}
      <View style={s.tabs}>
        <View style={{ flex: 1, minWidth: 0 }}><SegmentedControl variant="tabs" label="Motion inspector tabs" value={inspectorTab} onChange={setInspectorTab}
          options={[{ value: 'properties', label: 'Properties' }, { value: 'effects', label: 'Effects' }]} /></View>
        {!narrow && canvasZoom}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        <View style={s.selectionHeading}>
          <Icon name={selMotion ? sources.get(selMotion.sourceLayerId)?.type === 'text' ? 'text' : 'rect' : 'frame'} size={18} color={t.color.textSecondary} />
          <Text style={s.selName} numberOfLines={1}>{selMotion?.name ?? comp.name}</Text>
          {selMotion?.locked && <Icon name="lock" size={14} color={t.color.textMuted} />}
        </View>
        {selMotion?.orphaned && <Text style={s.selType}>{sources.has(selMotion.sourceLayerId) ? 'Unlinked animation' : 'Source deleted'}</Text>}
        {inspectorTab === 'effects' ? (
          selMotion ? <>
            <View style={[s.actionRow, { marginBottom: 8 }]}><Text style={s.groupTitle}>Effect presets</Text>
              <EditorButton label="Reset all effects" icon="undo" iconOnly disabled={selMotion.locked || !selMotion.effects} onPress={() => patchLayer(selMotion.id, l => ({ ...l, effects: undefined }))} /></View>
            <View style={[s.interpWrap, { marginBottom: 14 }]}>
              {EFFECT_PRESETS.map(preset => <Pressable key={preset.name} disabled={selMotion.locked} accessibilityRole="button"
                accessibilityLabel={`Apply ${preset.name} effects`} onPress={() => patchLayer(selMotion.id, l => ({ ...l, effects: preset.effects }))}
                style={{ paddingHorizontal: 10, paddingVertical: 8, backgroundColor: t.color.field, borderRadius: 7, borderWidth: 1, borderColor: t.color.divider }}>
                <Text style={s.kfText}>{preset.name}</Text>
              </Pressable>)}
            </View>
            <Text style={s.groupTitle}>Appearance</Text>
            <View style={s.grid2}>
              {(['blur', 'brightness'] as const).map(field => <View key={field} style={s.fieldBox}>
                <Text style={s.fieldK}>{field === 'blur' ? 'Blur (px)' : 'Brightness (%)'}</Text>
                <TextInput keyboardType="numeric" accessibilityLabel={field === 'blur' ? 'Effect blur' : 'Effect brightness'}
                  editable={!selMotion.locked} style={s.fieldV}
                  value={String(selMotion.effects?.[field] ?? (field === 'blur' ? 0 : 100))}
                  onChangeText={raw => {
                    const n = Number(raw);
                    if (!raw.trim() || !Number.isFinite(n)) return;
                    const limit = field === 'blur' ? 50 : 300;
                    patchLayer(selMotion.id, layer => ({ ...layer, effects: { ...layer.effects, [field]: Math.max(0, Math.min(limit, n)) } }));
                  }} />
              </View>)}
            </View>
            <View style={[s.actionRow, { marginTop: 12 }]}>
              <Text style={s.actionHeading}>Drop shadow</Text>
              <EditorButton icon={selMotion.effects?.shadow ? 'eye' : 'plus'} label={selMotion.effects?.shadow ? 'Remove drop shadow' : 'Add drop shadow'} iconOnly
                disabled={selMotion.locked} onPress={() => patchLayer(selMotion.id, layer => ({ ...layer, effects: { ...layer.effects,
                  shadow: layer.effects?.shadow ? undefined : { x: 0, y: 8, blur: 16, opacity: .22, color: '#1F2340' } } }))} />
            </View>
            {selMotion.effects?.shadow && <>
              <View style={s.grid2}>
                {(['x', 'y', 'blur', 'opacity'] as const).map(field => <View key={field} style={s.fieldBox}>
                  <Text style={s.fieldK}>{field === 'x' ? 'Offset X' : field === 'y' ? 'Offset Y' : field === 'blur' ? 'Softness' : 'Opacity (%)'}</Text>
                  <TextInput keyboardType="numeric" editable={!selMotion.locked} style={s.fieldV}
                    accessibilityLabel={`Effect shadow ${field}`}
                    value={String(field === 'opacity' ? Math.round(selMotion.effects!.shadow!.opacity * 100) : selMotion.effects!.shadow![field])}
                    onChangeText={raw => {
                      const n = Number(raw);
                      if (!raw.trim() || !Number.isFinite(n)) return;
                      const value = field === 'opacity' ? Math.max(0, Math.min(100, n)) / 100 : field === 'blur' ? Math.max(0, Math.min(100, n)) : Math.max(-1000, Math.min(1000, n));
                      patchLayer(selMotion.id, layer => ({ ...layer, effects: { ...layer.effects, shadow: { ...layer.effects!.shadow!, [field]: value } } }));
                    }} />
                </View>)}
              </View>
              <View style={[s.interpWrap, { marginTop: 8, marginBottom: 10 }]}>
                {['#1F2340', '#7666F8', '#FFFFFF', '#000000'].map(color =>
                  <Pressable key={color} accessibilityRole="button" accessibilityLabel={`Shadow color ${color}`}
                    disabled={selMotion.locked} onPress={() => patchLayer(selMotion.id, layer => ({ ...layer, effects: { ...layer.effects, shadow: { ...layer.effects!.shadow!, color } } }))}
                    style={{ width: 30, height: 30, borderRadius: 7, backgroundColor: color, borderWidth: selMotion.effects!.shadow!.color === color ? 3 : 1, borderColor: selMotion.effects!.shadow!.color === color ? t.color.accent : t.color.divider }} />)}
              </View>
            </>}
            <Text style={s.groupTitle}>Color overlay</Text>
            <View style={s.interpWrap}>{['#263449', '#697DF8', '#EE725A', '#37B79A', '#FFFFFF'].map(color =>
              <Pressable key={color} disabled={selMotion.locked} accessibilityRole="button" accessibilityLabel={`Apply color ${color}`}
                accessibilityState={{ selected: selMotion.fillOverride === color }} onPress={() => patchLayer(selMotion.id, l => ({ ...l, fillOverride: color }))}
                style={{ width: 32, height: 32, borderRadius: 8, backgroundColor: color, borderWidth: selMotion.fillOverride === color ? 3 : 1, borderColor: selMotion.fillOverride === color ? t.color.accent : t.color.divider }} />
            )}<EditorButton label="Restore design color" icon="undo" iconOnly disabled={!selMotion.fillOverride || selMotion.locked} onPress={() => patchLayer(selMotion.id, l => ({ ...l, fillOverride: undefined }))} /></View>
          </> : <Text style={s.note}>Select a layer to apply a color overlay.</Text>
        ) : <>
          {selMotion ? <>
            <Text style={s.groupTitle}>Transform</Text>
            <MotionProperties layer={selMotion} source={sources.get(selMotion.sourceLayerId) ?? null} time={time} frameRate={comp.frameRate}
              classic3D={comp.classic3D} autoKey={autoKey} selectedProperty={selectedProp} onSelectProperty={selectProperty}
              onChange={setProperty} onToggleKey={togglePropertyKey} begin={beginEdit} end={() => endEdit()} />
            <Text style={s.groupTitle}>Animation</Text>
            <CompactSelect label="Animated property" caption="Property" value={selectedProp} onChange={value => selectProperty(value as AnimatableProperty)}
              options={ANIMATABLE.filter(property => comp.classic3D || !is3DProperty(property)).map(property => ({ value: property, label: propertyLabel(property) }))} />
            <View style={s.actionRow}>
              <Text style={s.actionStatus}>{propertyState(selMotion, selectedProp, time, comp.frameRate) === 'static' ? 'Static' : 'Animated'}</Text>
              <EditorButton label="Add keyframe" icon="keyframeAdd" iconOnly disabled={selMotion.locked || selMotion.orphaned} onPress={addKf} />
              {!!findProp(selMotion, selectedProp)?.keyframes.length && <EditorButton label="Make property static" icon="keyframeOff" iconOnly disabled={selMotion.locked || selMotion.orphaned} onPress={() => { patchLayer(selMotion.id, layer => makePropertyStatic(layer, sources.get(layer.sourceLayerId) ?? null, selectedProp, time)); setSelectedKeys([]); }} />}
              {selMotion.baseValues?.[selectedProp] !== undefined && !findProp(selMotion, selectedProp)?.keyframes.length &&
                <EditorButton label="Use Design value" icon="undo" iconOnly disabled={selMotion.locked || selMotion.orphaned} onPress={() => patchLayer(selMotion.id, layer => restorePropertySource(layer, selectedProp))} />}
            </View>
            {validKeys.length > 1 && <View style={s.kfEditor}>
              <View style={s.actionRow}><Text style={s.actionHeading}>{validKeys.length} keyframes selected</Text><EditorButton label="Delete selected keyframes" icon="trash" iconOnly onPress={deleteSelectedKf} /></View>
              <CompactSelect label="Selected keyframes easing" caption="Easing" value="" onChange={value => patchSelectedKf({ interpolation: value as Interpolation, ...(value === 'bezier' ? { bezier } : {}) })}
                options={[{ value: '', label: 'Set easing…' }, ...INTERPS.map(value => ({ value, label: value }))]} />
            </View>}
            {selectedKf && <View style={s.kfEditor}>
              <View style={[s.actionRow, { marginBottom: 8 }]}><Text style={s.actionHeading}>Keyframe</Text><Text style={s.keyTime}>{fmtClock(selectedKf.time, comp.frameRate)}</Text></View>
              <View style={s.actionRow}>
                <View style={s.fieldBox}><Text style={s.fieldK}>Value</Text><TextInput keyboardType="numeric" editable={!selMotion.locked} value={String(Math.round(selectedKf.value * 100) / 100)} onFocus={beginEdit} onBlur={() => endEdit()} onChangeText={value => { if (value.trim() && Number.isFinite(Number(value))) patchSelectedKf({ value: Number(value) }); }} style={s.fieldV} accessibilityLabel="Selected keyframe value" /></View>
                <EditorButton label="Move keyframe one frame earlier" icon="chevL" iconOnly disabled={selMotion.locked} onPress={() => retimeSelectedKf(-1)} />
                <EditorButton label="Move keyframe one frame later" icon="chevR" iconOnly disabled={selMotion.locked} onPress={() => retimeSelectedKf(1)} />
                <EditorButton label="Delete selected keyframe" icon="trash" iconOnly disabled={selMotion.locked} onPress={deleteSelectedKf} />
              </View>
            </View>}
            <Disclosure title="Animation curve" defaultOpen={!!selectedKf}>
              <CompactSelect label="Easing for new keyframes" caption="New key easing" value={interp} onChange={value => setInterp(value as Interpolation)} options={INTERPS.map(value => ({ value, label: value }))} />
              {validKeys.length <= 1 ? <MotionCurveEditor layer={selMotion} property={selectedProp} source={sources.get(selMotion.sourceLayerId) ?? null}
                duration={comp.duration} frameRate={comp.frameRate} time={time} selectedKeyframeId={selectedKfId}
                onSelectKeyframe={(id, at) => selectKeyframe(selMotion, selectedProp, id, at)} onBeginEdit={beginEdit}
                onChangeKeyframe={(id, patch) => patchLayer(selMotion.id, layer => updateKeyframe(layer, selectedProp, id, patch))} onEndEdit={endEdit} />
                : <Text style={s.note}>Select one keyframe to edit its curve.</Text>}
            </Disclosure>
            <Disclosure title="Layer options">
              <CompactSelect label="Parent layer" value={selMotion.parentId ?? ''} disabled={selMotion.locked} onChange={value => patchLayer(selMotion.id, layer => ({ ...layer, parentId: value || null }))} options={[{ value: '', label: 'None' }, ...comp.layers.filter(other => canParent(comp.layers, selMotion.id, other.id)).map(other => ({ value: other.id, label: other.name }))]} />
              <View style={s.actionRow}><Text style={s.actionStatus}>3D layer</Text><EditorButton label={selMotion.is3D ? 'Disable 3D layer' : 'Enable 3D layer'} icon="cube" iconOnly selected={selMotion.is3D} disabled={selMotion.locked} onPress={() => { patchComp({ classic3D: selMotion.is3D ? comp.classic3D : true, layers: comp.layers.map(layer => layer.id === selMotion.id ? { ...layer, is3D: !layer.is3D } : layer) }); }} /></View>
            </Disclosure>
            <Disclosure title="Frame settings">{frameSettings}</Disclosure>
          </> : <>
            {frameSettings}
            <Text style={s.note}>Select a layer in this frame to animate it.</Text>
          </>}
          <Disclosure title="Camera and lights">
            <View style={s.actionRow}><Text style={s.actionStatus}>Classic 3D</Text><EditorButton label={comp.classic3D ? 'Disable Classic 3D' : 'Enable Classic 3D'} icon="cube" iconOnly selected={comp.classic3D} onPress={() => patchComp({ classic3D: !comp.classic3D })} /></View>
            {comp.classic3D && <>
              <Text style={s.field}>Camera</Text>
              {([['x', 'y'], ['z', 'fov'], ['rotationX', 'rotationY'], ['rotationZ']] as const).map(pair => <View key={pair[0]} style={s.grid2}>{pair.map(key => <View key={key} style={s.fieldBox}><Text style={s.fieldK}>{key}</Text><TextInput keyboardType="numeric" value={String(comp.camera[key])} onChangeText={value => patchComp({ camera: { ...comp.camera, [key]: Number(value) || 0 } })} style={s.fieldV} accessibilityLabel={`Camera ${key}`} /></View>)}</View>)}
              <View style={s.actionRow}><Text style={s.actionHeading}>Lights</Text><EditorButton label="Add light" icon="plus" iconOnly onPress={() => patchComp({ lights: [...comp.lights, { id: createId('light'), name: `Point ${comp.lights.length + 1}`, kind: 'point', x: 0, y: 0, z: 120, intensity: 1, color: '#FFFFFF' }] })} /></View>
              {comp.lights.map(light => <View key={light.id} style={s.lightRow}>
                <Text style={s.kfText}>{light.name}</Text>
                <TextInput keyboardType="numeric" value={String(light.intensity)} onChangeText={value => patchComp({ lights: comp.lights.map(item => item.id === light.id ? { ...item, intensity: Math.max(0, Number(value) || 0) } : item) })} style={[s.input, { width: 52 }]} accessibilityLabel={`${light.name} intensity`} />
                <EditorButton label={`Delete ${light.name}`} icon="trash" iconOnly onPress={() => patchComp({ lights: comp.lights.filter(item => item.id !== light.id) })} />
              </View>)}
              <Text style={s.note}>Shading unavailable</Text>
            </>}
          </Disclosure>
        </>}
      </ScrollView>
    </View>
  );
  const timeline = (
      <View accessibilityLabel={`Timeline for ${comp.name}`} style={[s.timeline, narrow && { height: Math.min(260, winH * 0.38) }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.tlHead}>
          {!narrow && <Text numberOfLines={1} style={s.tlTitle}>{comp.name}</Text>}
          <View style={s.transport}>
            <View style={s.controlGroup}>
              <EditorButton label={autoKey ? 'Auto-key on' : 'Auto-key off'} icon="diamond" iconOnly selected={autoKey} onPress={() => setAutoKey(value => !value)} />
            </View>
            <div className="motion-playback" role="group" aria-label="Playback controls" style={{ display: 'flex', alignItems: 'center', gap: 2, padding: 3, borderRadius: 11, background: t.color.field }}>
              <EditorButton label="Go to start" icon="skipBack" iconOnly onPress={() => { setPlaying(false); setTime(0); }} />
              <EditorButton label="Previous frame" icon="chevL" iconOnly onPress={() => stepFrame(-1)} />
              <EditorButton label={playing ? 'Pause' : 'Play'} icon={playing ? 'pause' : 'play'} iconOnly primary onPress={() => setPlaying((p) => !p)} />
              <EditorButton label="Next frame" icon="chevR" iconOnly onPress={() => stepFrame(1)} />
              <EditorButton label="Stop" icon="stop" iconOnly onPress={() => setPlaying(false)} />
              <EditorButton label="Go to end" icon="skipFwd" iconOnly onPress={() => { setPlaying(false); setTime(comp.duration); }} />
            </div>
            <View style={s.controlGroup}>
              <EditorButton label={loop ? 'Loop on' : 'Loop off'} icon="sync" iconOnly selected={loop} onPress={() => setLoop((v) => !v)} />
              <EditorButton label={snap ? 'Snap on' : 'Snap off'} icon="magnet" iconOnly selected={snap} onPress={() => setSnap((v) => !v)} />
            </View>
          </View>
          <View style={s.tlRight}>
            <span aria-label="Current time" title={`${comp.frameRate} FPS`} style={{ font: '12px Inter, sans-serif', fontVariantNumeric: 'tabular-nums', color: t.color.text, whiteSpace: 'nowrap', marginRight: 8 }}>{fmtClock(time, comp.frameRate)} <span style={{ color: t.color.textMuted }}> / {fmtClock(comp.duration, comp.frameRate)} · Frame {secondsToFrame(time, comp.frameRate)}</span></span>
            <View style={s.controlDivider} />
            <EditorButton label="Zoom timeline out" icon="minus" iconOnly onPress={() => setTlZoom((z) => Math.max(0.5, z - 0.25))} />
            <Text accessibilityLabel="Timeline zoom" style={s.tlZoom}>{Math.round(tlZoom * 100)}%</Text>
            <EditorButton label="Zoom timeline in" icon="plus" iconOnly onPress={() => setTlZoom((z) => Math.min(3, z + 0.25))} />
          </View>
        </ScrollView>
        <Timeline composition={comp} time={time} selected={validKeys} selectedLayerId={selectedLayerId} selectedProp={selectedProp}
          onSelection={setSelectedKeys} onLayerSelect={(id, property) => { setSelectedLayerId(id); if (property) setSelectedProp(property); }}
          onTimeChange={at => { setPlaying(false); setTime(at); }} onEdit={editTimeline} snap={snap} zoom={tlZoom} sources={sources} />
      </View>
  );
  return (
    <View style={s.root}>
      {exporting && <ExportDialog name={comp.name} width={comp.width} height={comp.height} duration={comp.duration} frameRate={comp.frameRate} time={time} frame={seconds => compositionFrameToSvg(proj, comp, seconds)} close={() => setExporting(false)} />}
      <EditorHeader shareProject={project} project={project.name} status={durable ? 'Saved on device' : 'Session only'} onHome={onBack}
        viewControls={narrow ? canvasZoom : undefined}
        menus={[
          { label: 'File', items: [
            { label: 'Back to projects', icon: 'chevL', action: onBack },
            { label: 'Open in Design', action: () => onDesign(comp.sourceFrameId) },
            { label: 'Export composition…', icon: 'export', action: () => setExporting(true), separator: true },
          ] },
          { label: 'Edit', items: [
            { label: 'Undo', icon: 'undo', shortcut: 'Ctrl+Z', action: undo, disabled: !canUndo },
            { label: 'Redo', icon: 'redo', shortcut: 'Ctrl+Shift+Z', action: redo, disabled: !canRedo },
            { label: 'Refresh linked frame', action: () => commit(syncProject(projRef.current)), separator: true },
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
        ]} actions={[
          ...(narrow ? [
            { icon: 'layers' as const, label: 'Layers', active: showBrowser, press: () => { setShowInspector(false); setShowBrowser(!showBrowser); } },
            { icon: 'inspector' as const, label: 'Inspector', active: showInspector, press: () => { setShowBrowser(false); setShowInspector(!showInspector); } },
          ] : []),
          { icon: 'undo', label: 'Undo', press: undo, disabled: !canUndo }, { icon: 'redo', label: 'Redo', press: redo, disabled: !canRedo },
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
                onLayerSelect={id => { setSelectedLayerId(id); setSelectedKeys([]); }}
                onDesign={() => onDesign(comp.sourceFrameId)}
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

function Disclosure({ title, children, defaultOpen = false }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => { if (defaultOpen) setOpen(true); }, [defaultOpen]);
  return <View style={s.disclosure}>
    <Pressable accessibilityRole="button" accessibilityLabel={title} aria-expanded={open} accessibilityState={{ expanded: open }} onPress={() => setOpen(value => !value)} style={s.disclosureTitle}>
      <Icon name={open ? 'chevD' : 'chevR'} size={12} color={t.color.textSecondary} />
      <Text style={s.secLabel}>{title}</Text>
    </Pressable>
    {open && children}
  </View>;
}

function CompactSelect({ label, caption, value, onChange, options, disabled }: { label: string; caption?: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[]; disabled?: boolean }) {
  return <label style={{ display: 'flex', flexDirection: 'column', gap: 8, margin: '8px 0', minWidth: 0, font: '12px Inter, sans-serif', color: t.color.textSecondary }}>
    {caption ?? label}
    <select aria-label={label} disabled={disabled} value={value} onChange={event => onChange(event.target.value)} style={{ width: '100%', boxSizing: 'border-box', minHeight: 36, border: '1px solid transparent', borderRadius: 8, padding: '0 10px', background: t.color.field, font: '13px Inter, sans-serif', color: t.color.text, outlineColor: t.color.accent }}>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </label>;
}

const s = StyleSheet.create({
  layerTree: { paddingLeft: 14, paddingRight: 4 },
  disclosure: { borderTopWidth: 1, borderColor: t.color.dividerSoft, marginTop: 16 },
  disclosureTitle: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.12)', zIndex: 25 },
  panelTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingHorizontal: 16 },
  panelTitle: { fontSize: 13, fontWeight: '600', color: t.color.text },
  root: { flex: 1, flexDirection: 'column', backgroundColor: '#FFFFFF' },
  header: { height: 56, backgroundColor: t.color.panel, borderBottomWidth: 1, borderColor: t.color.divider, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16 },
  body: { flex: 1, flexDirection: 'row', minHeight: 0 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 8, marginHorizontal: 12, paddingHorizontal: 10, height: 36, backgroundColor: t.color.field },
  searchInput: { flex: 1, fontSize: 13, color: t.color.text, outlineStyle: 'none' as never },
  mainColumn: { flex: 1, minWidth: 0 },
  workRow: { flex: 1, flexDirection: 'row', minHeight: 0 },
  left: { width: 240, backgroundColor: t.color.panel, borderRightWidth: 1, borderColor: t.color.divider },
  secRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, minHeight: 40, marginTop: 8 },
  secLabel: { fontSize: 13, fontWeight: '600', color: t.color.text },
  compRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, minHeight: 34, marginHorizontal: 4, borderRadius: 6 },
  compSel: { backgroundColor: t.color.field },
  compName: { flex: 1, fontSize: 13, color: t.color.text, fontWeight: '500' },
  compNameOn: { color: t.color.text, fontWeight: '600' },
  layerRow: { flexDirection: 'row', gap: 8, minHeight: 34, paddingHorizontal: 8, alignItems: 'center', borderRadius: 6 },
  layerSel: { backgroundColor: t.color.selected },
  layerPick: { flex: 1, minWidth: 0, minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 8 },
  layerName: { fontSize: 13, color: t.color.text, flex: 1 },
  layerNameOn: { color: t.color.text, fontWeight: '600' },
  center: { flex: 1, minWidth: 0, minHeight: 0, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  orphanBadge: { fontSize: 11, color: t.color.danger, backgroundColor: t.color.dangerSoft, paddingHorizontal: 12, paddingVertical: 6 },
  right: { width: 304, backgroundColor: t.color.panel, borderLeftWidth: 1, borderColor: t.color.divider, overflow: 'hidden' },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderBottomWidth: 1, borderColor: t.color.dividerSoft },
  selectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingTop: 4 },
  selName: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '600', color: t.color.text },
  selType: { fontSize: 11, color: t.color.textSecondary, marginTop: 0, marginBottom: 4 },
  groupTitle: { fontSize: 13, fontWeight: '600', color: t.color.text, marginTop: 16, marginBottom: 12, paddingTop: 16, borderTopWidth: 1, borderColor: t.color.dividerSoft },
  grid2: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 0, minHeight: 36 },
  actionStatus: { flex: 1, minWidth: 0, fontSize: 12, color: t.color.textSecondary },
  actionHeading: { flex: 1, minWidth: 0, fontSize: 13, fontWeight: '600', color: t.color.text },
  keyTime: { fontSize: 11, fontVariant: ['tabular-nums'], color: t.color.textMuted },
  fieldBox: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.color.field, borderRadius: 8, paddingHorizontal: 10, minHeight: 36 },
  fieldK: { flexShrink: 0, fontSize: 11, color: t.color.textSecondary, minWidth: 12 },
  fieldV: { width: 0, flex: 1, minWidth: 0, fontSize: 13, fontVariant: ['tabular-nums'], color: t.color.text, outlineStyle: 'none' as never },
  field: { fontSize: 12, color: t.color.textSecondary, marginTop: 12, marginBottom: 8 },
  input: { minWidth: 0, minHeight: 36, borderWidth: 1, borderColor: 'transparent', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, color: t.color.text, backgroundColor: t.color.field },
  interpWrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 8 },
  graph: { width: 240, minHeight: 116, alignSelf: 'center', backgroundColor: '#FFFFFF', marginTop: 8, paddingBottom: 8 },
  brand: { fontSize: 14, fontWeight: '600', color: t.color.text },
  h: { fontSize: 13, color: t.color.text, fontWeight: '600', marginBottom: 8 },
  muted: { fontSize: 11, color: t.color.textMuted },
  primary: { backgroundColor: '#262626', borderRadius: 2, height: 32, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  primaryText: { color: '#FFF', fontSize: 12, fontWeight: '500' },
  kfText: { fontSize: 11, color: t.color.text, flex: 1 },
  link: { fontSize: 11, color: t.color.text, fontWeight: '600' },
  note: { fontSize: 11, lineHeight: 16, color: t.color.textMuted, marginTop: 10 },
  timeline: { height: 276, backgroundColor: t.color.panel, borderTopWidth: 1, borderColor: t.color.divider, paddingBottom: 6, overflow: 'hidden' },
  tlHead: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 60, borderBottomWidth: 1, borderColor: t.color.dividerSoft },
  tlTitle: { marginRight: 4, maxWidth: 120, fontSize: 13, fontWeight: '600', color: t.color.text },
  timelineSummary: { fontSize: 11, color: t.color.textMuted, paddingHorizontal: 10, marginVertical: 4 },
  trackScroller: { flex: 1, backgroundColor: '#FAFAFA', borderLeftWidth: 1, borderColor: t.color.divider },
  transport: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  controlGroup: { flexDirection: 'row', alignItems: 'center', gap: 2, padding: 3, borderRadius: 11, backgroundColor: t.color.field },
  tBtn: { minWidth: 30, minHeight: 30, paddingHorizontal: 6, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  play: { width: 30, height: 30, borderRadius: 2, backgroundColor: t.color.brand, alignItems: 'center', justifyContent: 'center' },
  playTouch: { width: 44, height: 44 },
  tlRight: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 2, paddingLeft: 8 },
  tlTime: { fontSize: 11, fontVariant: ['tabular-nums'], color: t.color.textSecondary, marginRight: 8 },
  tlZoom: { fontSize: 12, fontVariant: ['tabular-nums'], minWidth: 36, textAlign: 'center', color: t.color.textSecondary },
  controlDivider: { width: 1, height: 16, backgroundColor: t.color.divider, marginHorizontal: 4 },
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
