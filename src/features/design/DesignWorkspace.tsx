import { downloadRaster } from '../export/raster';
import { useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text, TextInput } from '../../theme/typography';
import { createId, createLayer, FRAME_PRESETS, framesOf, type DesignDocument, type DesignLayer, type LayerKind } from '../../domain/design/document';
import { tokens as t } from '../../theme/tokens';
import { DesignIcon as Icon } from '../../theme/figmaAssets';
import type { IconName } from '../../theme/icons';
import { designFrameToSvg } from '../../domain/export/svg';
import { downloadTextFile, safeFilename } from '../export/download';

type Props = { doc: DesignDocument; projectName: string; onChange: (d: DesignDocument) => void; onBack: () => void; onMotion: () => void };
type InspectorTab = 'design' | 'prototype' | 'inspect';
const PALETTE = ['#171717', '#262626', '#525252', '#A3A3A3', '#E5E5E5', '#FFFFFF'];
const iconFor = (type: LayerKind): IconName => (type === 'frame' ? 'frame' : type === 'text' ? 'text' : type === 'ellipse' ? 'ellipse' : type === 'line' ? 'line' : type === 'image' ? 'image' : 'rect');

function Draggable({ layer, scale, fitScale, selected, onSelect, onMove, onDragStart, onDragEnd, onResize }: { layer: DesignLayer; scale: number; fitScale: number; selected: boolean; onSelect: () => void; onMove: (x: number, y: number) => void; onDragStart?: () => void; onDragEnd?: () => void; onResize?: (w: number, h: number) => void }) {
  const latest = useRef({ layer, scale, onSelect, onMove, onDragStart, onDragEnd, onResize });
  useEffect(() => { latest.current = { layer, scale, onSelect, onMove, onDragStart, onDragEnd, onResize }; });
  const grant = useRef({ x: 0, y: 0, pageX: 0, pageY: 0 });
  const sizeGrant = useRef({ w: 0, h: 0, pageX: 0, pageY: 0 });
  const [pan, setPan] = useState<ReturnType<typeof PanResponder.create> | null>(null);
  const [sizePan, setSizePan] = useState<ReturnType<typeof PanResponder.create> | null>(null);
  useEffect(() => {
    const responder = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => { const cur = latest.current; cur.onSelect(); cur.onDragStart?.(); grant.current = { x: cur.layer.x, y: cur.layer.y, pageX: e.nativeEvent.pageX, pageY: e.nativeEvent.pageY }; },
      onPanResponderMove: (e) => { const cur = latest.current; if (cur.layer.locked) return; const dx = (e.nativeEvent.pageX - grant.current.pageX) / cur.scale; const dy = (e.nativeEvent.pageY - grant.current.pageY) / cur.scale; if (dx || dy) cur.onMove(Math.round(grant.current.x + dx), Math.round(grant.current.y + dy)); },
      onPanResponderRelease: () => { latest.current.onDragEnd?.(); },
      onPanResponderTerminate: () => { latest.current.onDragEnd?.(); },
    });
    setPan(responder);
    const sizer = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => { const cur = latest.current; cur.onDragStart?.(); sizeGrant.current = { w: cur.layer.width, h: cur.layer.height, pageX: e.nativeEvent.pageX, pageY: e.nativeEvent.pageY }; },
      onPanResponderMove: (e) => { const cur = latest.current; if (cur.layer.locked || !cur.onResize) return; const dw = (e.nativeEvent.pageX - sizeGrant.current.pageX) / cur.scale; const dh = (e.nativeEvent.pageY - sizeGrant.current.pageY) / cur.scale; cur.onResize(Math.max(8, Math.round(sizeGrant.current.w + dw)), Math.max(4, Math.round(sizeGrant.current.h + dh))); },
      onPanResponderRelease: () => { latest.current.onDragEnd?.(); },
      onPanResponderTerminate: () => { latest.current.onDragEnd?.(); },
    });
    setSizePan(sizer);
  }, []);
  const isText = layer.type === 'text';
  const textScale = layer.renderAtFitScale ? scale / Math.max(0.001, fitScale) : scale;
  return (
    <View {...(pan?.panHandlers ?? {})} style={{ position: 'absolute', left: layer.x * scale, top: layer.y * scale, width: Math.max(8, layer.width * scale), height: Math.max(4, layer.height * scale), backgroundColor: isText ? 'transparent' : layer.fill, opacity: layer.opacity, borderRadius: layer.type === 'ellipse' ? 999 : layer.cornerRadius * scale, borderWidth: selected ? 2 : layer.strokeWidth ? 1 : 0, borderColor: selected ? t.color.accent : layer.stroke, transform: [{ rotate: `${layer.rotation}deg` }, { scaleX: layer.scaleX }, { scaleY: layer.scaleY }], justifyContent: 'center', alignItems: isText || layer.label ? 'center' : 'stretch', zIndex: selected ? 5 : 1 }}>
      {isText && layer.textRuns?.length ? (
        <View style={{ width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', gap: 16 * textScale }}>
          {layer.textRuns.map((run, i) => <Text key={i} style={{ width: '100%', fontSize: Math.max(8, run.fontSize * textScale), fontWeight: (run.fontWeight as '400' | '500' | '600' | '700' | '800') ?? '400', color: run.fill, lineHeight: Math.max(10, run.fontSize * textScale * 1.15), textAlign: layer.textAlign ?? 'left' }}>{run.text}</Text>)}
        </View>
      ) : isText ? (
        <Text style={{ width: '100%', fontSize: Math.max(8, (layer.fontSize ?? 32) * textScale), fontWeight: (layer.fontWeight as '400' | '500' | '600' | '700' | '800') ?? '700', color: layer.fill, lineHeight: Math.max(10, (layer.fontSize ?? 32) * textScale * 1.15), textAlign: layer.textAlign ?? 'left' }}>{layer.text ?? layer.name}</Text>
      ) : layer.label ? (
        <Text style={{ width: '100%', fontSize: Math.max(8, (layer.labelFontSize ?? 16) * textScale), fontWeight: (layer.labelFontWeight as '400' | '500' | '600' | '700' | '800') ?? '600', color: layer.labelFill ?? '#FFFFFF', lineHeight: Math.max(10, (layer.labelFontSize ?? 16) * textScale * 1.15), textAlign: 'center' }}>{layer.label}</Text>
      ) : null}
      {selected && <><View style={h.stem} /><View style={h.rot} /><View style={h.tl} /><View style={h.tr} /><View style={h.bl} /><View {...(sizePan?.panHandlers ?? {})} style={h.br} accessibilityLabel="Resize layer" /></>}
    </View>
  );
}
const h = StyleSheet.create({
  stem: { position: 'absolute', left: '50%', top: -22, width: 1, height: 22, backgroundColor: '#525252', marginLeft: -0.5 },
  rot: { position: 'absolute', left: '50%', top: -28, width: 7, height: 7, marginLeft: -3.5, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#525252', borderRadius: 4 },
  tl: { position: 'absolute', left: -5, top: -5, width: 9, height: 9, backgroundColor: '#FFF', borderWidth: 2, borderColor: t.color.accent, borderRadius: 2 },
  tr: { position: 'absolute', right: -5, top: -5, width: 9, height: 9, backgroundColor: '#FFF', borderWidth: 2, borderColor: t.color.accent, borderRadius: 2 },
  bl: { position: 'absolute', left: -5, bottom: -5, width: 9, height: 9, backgroundColor: '#FFF', borderWidth: 2, borderColor: t.color.accent, borderRadius: 2 },
  br: { position: 'absolute', right: -5, bottom: -5, width: 9, height: 9, backgroundColor: '#FFF', borderWidth: 2, borderColor: t.color.accent, borderRadius: 2 },
});

export function DesignWorkspace({ doc, projectName, onChange, onBack, onMotion }: Props) {
  const { width: winW } = useWindowDimensions();
  const compact = winW < 1100;
  const narrow = winW < 760;
  const [selectedId, setSelectedId] = useState<string | null>('layer-headline');
  const [selectedIds, setSelectedIds] = useState<string[]>(['layer-headline']);
  const [activeFrameId, setActiveFrameId] = useState<string>('frame-main');
  const [zoom, setZoom] = useState(0.42);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [tab, setTab] = useState<InspectorTab>('design');
  const [tool, setTool] = useState<'move' | LayerKind | 'hand'>('move');
  const [format, setFormat] = useState<'svg' | 'png' | 'jpeg'>('svg');
  const [exportScale, setExportScale] = useState(1);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [layerQuery, setLayerQuery] = useState('');
  const [showLayers, setShowLayers] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [past, setPast] = useState<DesignDocument[]>([]);
  const [future, setFuture] = useState<DesignDocument[]>([]);
  const frames = framesOf(doc);
  const frame = frames.find((f) => f.id === activeFrameId) ?? frames[0];
  const children = frame ? doc.layers.filter((l) => l.parentId === frame.id) : [];
  const shownChildren = layerQuery.trim() ? children.filter((l) => l.name.toLowerCase().includes(layerQuery.trim().toLowerCase())) : children;
  const selected = doc.layers.find((l) => l.id === selectedId) ?? null;
  const docRef = useRef(doc);
  useEffect(() => { docRef.current = doc; });
  const commit = (next: DesignDocument) => { setPast((p) => [...p.slice(-40), docRef.current]); setFuture([]); onChange(next); };
  const update = (id: string, patch: Partial<DesignLayer>, record = true) => {
    const cur = docRef.current;
    const next = { ...cur, layers: cur.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) };
    if (record) commit(next); else onChange(next);
  };
  // Transient edits (drag, resize, typing) mutate without history on every
  // keystroke/pixel; the snapshot taken at gesture start becomes one undo step.
  const transientRef = useRef<DesignDocument | null>(null);
  const beginTransient = () => { if (!transientRef.current) transientRef.current = docRef.current; };
  const endTransient = () => {
    const snap = transientRef.current;
    transientRef.current = null;
    if (snap && snap !== docRef.current) { setPast((p) => [...p.slice(-40), snap]); setFuture([]); }
  };
  const selectLayer = (id: string | null, additive = false) => {
    if (!id) { setSelectedId(null); setSelectedIds([]); return; }
    setSelectedId(id);
    setSelectedIds((prev) => (additive ? (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]) : [id]));
  };
  const undo = () => { const prev = past[past.length - 1]; if (!prev) return; setPast(past.slice(0, -1)); setFuture((f) => [doc, ...f]); onChange(prev); };
  const redo = () => { const nxt = future[0]; if (!nxt) return; setFuture(future.slice(1)); setPast((p) => [...p, doc]); onChange(nxt); };
  const add = (kind: LayerKind) => {
    if (kind === 'frame') { const n = frames.length + 1; const l = { ...createLayer('frame', n, null), width: 1920, height: 1080 }; commit({ ...doc, layers: [...doc.layers, l] }); setActiveFrameId(l.id); selectLayer(l.id); return; }
    if (!frame) return;
    const l = createLayer(kind, children.length + 1, frame.id);
    commit({ ...doc, layers: [...doc.layers, l] });
    selectLayer(l.id);
  };
  const addFramePreset = (w: number, ht: number) => { const n = frames.length + 1; const l = { ...createLayer('frame', n, null), name: `Frame ${n} · ${w}×${ht}`, width: w, height: ht }; commit({ ...doc, layers: [...doc.layers, l] }); setActiveFrameId(l.id); };
  const duplicate = () => {
    const targets = doc.layers.filter((l) => selectedIds.includes(l.id));
    if (!targets.length) return;
    const copies = targets.map((src) => ({ ...src, id: createId('layer'), name: src.name + ' copy', x: src.x + 28, y: src.y + 28 }));
    commit({ ...doc, layers: [...doc.layers, ...copies] });
    setSelectedIds(copies.map((c) => c.id));
    setSelectedId(copies[copies.length - 1].id);
  };
  const remove = () => {
    if (!selectedIds.length) return;
    const dropping = new Set(selectedIds);
    commit({ ...doc, layers: doc.layers.filter((l) => !dropping.has(l.id) && !(l.parentId && dropping.has(l.parentId))) });
    selectLayer(null);
  };
  const reorder = (dir: 1 | -1) => { if (!selected) return; const idx = doc.layers.findIndex((l) => l.id === selected.id); const j = idx + dir; if (j < 0 || j >= doc.layers.length) return; const layers = [...doc.layers]; const tmp = layers[idx]; layers[idx] = layers[j]; layers[j] = tmp; commit({ ...doc, layers }); };
  const clipboardRef = useRef<DesignLayer[] | null>(null);
  const copySelection = () => {
    const picked = doc.layers.filter((l) => selectedIds.includes(l.id));
    if (picked.length) clipboardRef.current = JSON.parse(JSON.stringify(picked)) as DesignLayer[];
  };
  const pasteSelection = () => {
    const clip = clipboardRef.current;
    if (!clip?.length || !frame) return;
    const copies = clip.map((src) => ({ ...src, id: createId('layer'), parentId: src.type === 'frame' ? null : frame.id, x: src.x + 28, y: src.y + 28 }));
    commit({ ...docRef.current, layers: [...docRef.current.layers, ...copies] });
    setSelectedIds(copies.map((c) => c.id));
    setSelectedId(copies[copies.length - 1].id);
  };
  const nudge = (dx: number, dy: number) => {
    if (!selectedIds.length) return;
    const cur = docRef.current;
    commit({ ...cur, layers: cur.layers.map((l) => (selectedIds.includes(l.id) && !l.locked ? { ...l, x: l.x + dx, y: l.y + dy } : l)) });
  };
  const distributeSelected = (axis: 'x' | 'y') => {
    const targets = doc.layers.filter((l) => selectedIds.includes(l.id) && !l.locked && l.type !== 'frame');
    if (targets.length < 3) return;
    const sorted = [...targets].sort((a, b) => (axis === 'x' ? a.x - b.x : a.y - b.y));
    const first = axis === 'x' ? sorted[0].x : sorted[0].y;
    const last = axis === 'x' ? sorted[sorted.length - 1].x : sorted[sorted.length - 1].y;
    const step = (last - first) / (sorted.length - 1);
    const positions = new Map(sorted.map((l, i) => [l.id, Math.round(first + step * i)]));
    const cur = docRef.current;
    commit({ ...cur, layers: cur.layers.map((l) => (positions.has(l.id) ? { ...l, [axis]: positions.get(l.id) } : l)) });
  };
  const alignSelected = (mode: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom') => {
    if (!selected || !frame || selected.type === 'frame') return;
    const patch: Partial<DesignLayer> =
      mode === 'left' ? { x: 0 } : mode === 'centerX' ? { x: Math.round((frame.width - selected.width) / 2) }
        : mode === 'right' ? { x: frame.width - selected.width } : mode === 'top' ? { y: 0 }
          : mode === 'centerY' ? { y: Math.round((frame.height - selected.height) / 2) } : { y: frame.height - selected.height };
    update(selected.id, patch);
  };
  const fitToScreen = () => { setZoom(frame ? 672 / frame.width : 0.35); setPan({ x: 0, y: 0 }); };
  const exportSvg = async () => {
    if (!frame) return;
    const svg = designFrameToSvg(docRef.current, frame.id);
    if (!svg) return;
    const filename = safeFilename(frame.name);
    try {
      if (format === 'svg') {
        const result = downloadTextFile(filename + '.svg', svg);
        setExportNote(result === 'downloaded' ? 'SVG download started.' : 'File downloads are available in the web editor.');
      } else {
        const size = await downloadRaster(svg, filename, format, exportScale);
        setExportNote(format.toUpperCase() + ' download started · ' + size);
      }
    } catch (error) {
      setExportNote(error instanceof Error ? error.message : 'Could not export the frame.');
    }
  };
  const fitScale = frame ? 672 / frame.width : 0.35;
  const cw = frame ? Math.min(672, frame.width * zoom) : 600;
  const ch = frame ? cw / (frame.width / frame.height) : 400;
  const renderScale = frame ? cw / frame.width : zoom;
  const pct = Math.round(renderScale * 100);
  const setZoomClamped = (z: number) => setZoom(Math.max(0.12, Math.min(1.2, z)));
  const pick = (t2: 'move' | LayerKind | 'hand') => {
    setTool(t2);
    if (t2 === 'frame' || t2 === 'rectangle' || t2 === 'ellipse' || t2 === 'line' || t2 === 'text' || t2 === 'image') add(t2);
  };
  // Hand-tool pan: drag the stage to move the artboard; Fit/Reset recenter it.
  // Scrolling the stage also pans when zoomed in, so both paths stay available.
  const toolRef = useRef(tool);
  useEffect(() => { toolRef.current = tool; });
  const panRef = useRef(pan);
  useEffect(() => { panRef.current = pan; });
  const panGrant = useRef({ x: 0, y: 0, pageX: 0, pageY: 0 });
  const [stagePan, setStagePan] = useState<ReturnType<typeof PanResponder.create> | null>(null);
  useEffect(() => {
    setStagePan(PanResponder.create({
      onStartShouldSetPanResponder: () => toolRef.current === 'hand',
      onMoveShouldSetPanResponder: () => toolRef.current === 'hand',
      onPanResponderGrant: (e) => { panGrant.current = { x: panRef.current.x, y: panRef.current.y, pageX: e.nativeEvent.pageX, pageY: e.nativeEvent.pageY }; },
      onPanResponderMove: (e) => { setPan({ x: panGrant.current.x + (e.nativeEvent.pageX - panGrant.current.pageX), y: panGrant.current.y + (e.nativeEvent.pageY - panGrant.current.pageY) }); },
    }));
  }, []);
  // Web keyboard shortcuts. Typing in a field never triggers document commands.
  const keysRef = useRef({ undo, redo, remove, duplicate, copySelection, pasteSelection, nudge, selectLayer });
  useEffect(() => { keysRef.current = { undo, redo, remove, duplicate, copySelection, pasteSelection, nudge, selectLayer }; });
  useEffect(() => {
    const w = globalThis as any;
    if (!w.addEventListener) return;
    const onKey = (e: any) => {
      const target = e.target as { tagName?: string; isContentEditable?: boolean } | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      const mod = e.metaKey || e.ctrlKey;
      const k = String(e.key ?? '').toLowerCase();
      const fn = keysRef.current;
      if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); fn.undo(); }
      else if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); fn.redo(); }
      else if (mod && k === 'd') { e.preventDefault(); fn.duplicate(); }
      else if (mod && k === 'c') { fn.copySelection(); }
      else if (mod && k === 'v') { fn.pasteSelection(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); fn.remove(); }
      else if (e.key === 'Escape') { fn.selectLayer(null); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); fn.nudge(e.shiftKey ? -10 : -1, 0); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); fn.nudge(e.shiftKey ? 10 : 1, 0); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); fn.nudge(0, e.shiftKey ? -10 : -1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); fn.nudge(0, e.shiftKey ? 10 : 1); }
    };
    w.addEventListener('keydown', onKey);
    return () => w.removeEventListener('keydown', onKey);
  }, []);

  const leftVisible = !narrow || showLayers;
  const rightVisible = !narrow || showInspector;
  return (
    <View style={s.root}>
      <View style={s.header}>
        <Pressable onPress={onBack} style={s.backBtn} accessibilityLabel="Back to projects"><Text style={s.backGlyph}>←</Text></Pressable>
        <Text style={s.headerTitle} numberOfLines={1}>{projectName}</Text>
        <Text style={s.saved}>Saved on this device · Local draft</Text>
        <View style={{ flex: 1 }} />
        {narrow && (<><Pressable onPress={() => setShowLayers((v) => !v)} style={s.headBtn}><Text style={s.headBtnText}>Layers</Text></Pressable><Pressable onPress={() => setShowInspector((v) => !v)} style={s.headBtn}><Text style={s.headBtnText}>Inspector</Text></Pressable></>)}
        <Pressable onPress={undo} disabled={past.length === 0} style={s.iconBtn} accessibilityLabel="Undo"><Text style={[s.iconGlyph, past.length === 0 && s.dim]}>↩</Text></Pressable>
        <Pressable onPress={redo} disabled={future.length === 0} style={s.iconBtn} accessibilityLabel="Redo"><Text style={[s.iconGlyph, future.length === 0 && s.dim]}>↪</Text></Pressable>
        <Pressable onPress={fitToScreen} style={s.headBtn} accessibilityLabel="Fit to screen"><Text style={s.headBtnText}>{pct}%</Text></Pressable>
        <Pressable onPress={onMotion} style={s.headBtn} accessibilityRole="button" accessibilityLabel="Open in Motion"><Text style={s.headBtnText}>Open in Motion</Text></Pressable>
        <Pressable onPress={exportSvg} style={s.exportHead} accessibilityRole="button" accessibilityLabel={`Export frame as ${format.toUpperCase()}`}><Text style={s.exportHeadText}>Export</Text></Pressable>
      </View>
      <View style={s.menuRow}>
        {['File', 'Edit', 'View', 'Object', 'Text', 'Arrange', 'Resources', 'Help'].map((m) => <Text key={m} style={s.menuItem}>{m}</Text>)}
        <View style={{ flex: 1 }} />
        <Text style={s.menuRight}>Design workspace</Text>
      </View>
      <View style={s.body}>
      {leftVisible && (
        <View style={[s.left, narrow && s.overlayLeft]}>
          <View style={s.fileTabs}>
            <View style={s.fileTabOn}><Text style={s.fileTabOnText}>Layers</Text></View>
            <Text style={s.fileTab}>Assets</Text>
            <View style={{ flex: 1 }} />
            <Icon name="search" size={16} color={t.color.textSecondary} />
          </View>
          <View style={s.searchBox}>
            <Icon name="search" size={13} color={t.color.textMuted} />
            <TextInput value={layerQuery} onChangeText={setLayerQuery} placeholder="Search layers…" placeholderTextColor={t.color.textMuted} style={s.searchInput} accessibilityLabel="Search layers" />
          </View>
          <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
            <View style={s.secRow}><Text style={s.secLabel}>Pages</Text><Pressable onPress={() => add('frame')} accessibilityLabel="Add frame"><Icon name="plus" size={15} color={t.color.textSecondary} /></Pressable></View>
            {frames.map((f) => (
              <Pressable key={f.id} onPress={() => { setActiveFrameId(f.id); selectLayer(f.id); }} style={[s.pageRow, activeFrameId === f.id && s.pageOn]}>
                <Text style={[s.pageText, activeFrameId === f.id && s.pageTextOn]} numberOfLines={1}>{f.name}</Text>
              </Pressable>
            ))}
            {frames.length === 0 && <Text style={s.muted}>No frames yet.</Text>}
            <Pressable onPress={onMotion} style={s.pageRow}><Text style={s.pageText}>Motion</Text></Pressable>
            <View style={s.presetWrap}>
              {FRAME_PRESETS.map((p) => <Pressable key={p.label} onPress={() => addFramePreset(p.width, p.height)} style={s.preset}><Text style={s.presetText}>{p.label}</Text></Pressable>)}
            </View>
            <View style={s.secRow}><Text style={s.secLabel}>Layers</Text><Pressable onPress={() => add('rectangle')} accessibilityLabel="Add layer"><Icon name="plus" size={15} color={t.color.textSecondary} /></Pressable></View>
            {frame && (
              <Pressable onPress={() => selectLayer(frame.id)} style={[s.layerFrame, selectedId === frame.id && s.rowSel]}>
                <Icon name="chevD" size={12} color={t.color.textSecondary} />
                <Icon name="frame" size={16} color={t.color.text} />
                <Text style={s.layerFrameText} numberOfLines={1}>{frame.name}</Text>
              </Pressable>
            )}
            {[...shownChildren].reverse().map((l) => {
              const sel = selectedIds.includes(l.id);
              const primary = selectedId === l.id;
              return (
                <Pressable key={l.id} onPress={(e) => selectLayer(l.id, !!(e.nativeEvent as { shiftKey?: boolean }).shiftKey)} style={[s.layerRow, sel && s.layerSel, primary && s.layerPrimary, l.parentId === frame?.id && s.layerIndent]}>
                  <Icon name={l.name === 'Background' ? 'image' : iconFor(l.type)} size={14} color={primary ? '#FFFFFF' : sel ? t.color.text : t.color.textSecondary} />
                  <Text style={[s.layerName, sel && s.layerNameSel, primary && { color: '#FFFFFF' }]} numberOfLines={1}>{l.name}</Text>
                  <Pressable onPress={() => update(l.id, { visible: !l.visible })} accessibilityLabel={l.visible ? `Hide ${l.name}` : `Show ${l.name}`}><Icon name={l.visible ? 'eye' : 'eyeOff'} size={14} color={primary ? '#FFFFFF' : t.color.textSecondary} /></Pressable>
                  <Pressable onPress={() => update(l.id, { locked: !l.locked })} accessibilityLabel={l.locked ? `Unlock ${l.name}` : `Lock ${l.name}`}><Icon name={l.locked ? 'lock' : 'unlock'} size={11} color={primary ? '#FFFFFF' : l.locked ? t.color.text : t.color.textMuted} /></Pressable>
                </Pressable>
              );
            })}
            {layerQuery.trim() && shownChildren.length === 0 && <Text style={s.muted}>No layers match “{layerQuery.trim()}”.</Text>}
            {selectedIds.length > 1 && <Text style={s.muted}>{selectedIds.length} layers selected · Delete/Duplicate/arrows act on all · Shift-click toggles</Text>}
            <View style={s.quickAdd}>
              {(['rectangle', 'ellipse', 'line'] as LayerKind[]).map((k) => (
                <Pressable key={k} onPress={() => add(k)} style={s.quickBtn}><Text style={s.quickText}>{k === 'rectangle' ? 'Rect' : k === 'ellipse' ? 'Ellipse' : 'Line'}</Text></Pressable>
              ))}
              <Pressable onPress={undo} disabled={past.length === 0} style={[s.quickBtn, past.length === 0 && s.quickOff]}><Text style={s.quickText}>Undo</Text></Pressable>
              <Pressable onPress={redo} disabled={future.length === 0} style={[s.quickBtn, future.length === 0 && s.quickOff]}><Text style={s.quickText}>Redo</Text></Pressable>
            </View>
          </ScrollView>
          <View style={s.leftFoot}>
            <View style={s.footZoom}>
              <Pressable onPress={() => setZoomClamped(zoom - 0.05)} accessibilityLabel="Zoom out"><Icon name="minus" size={11} color={t.color.textSecondary} /></Pressable>
              <Pressable onPress={fitToScreen} accessibilityLabel="Fit to screen"><Text style={s.footZoomText}>{pct}% · Fit</Text></Pressable>
              <Pressable onPress={() => setZoomClamped(zoom + 0.05)} accessibilityLabel="Zoom in"><Icon name="plus" size={11} color={t.color.textSecondary} /></Pressable>
            </View>
            <Icon name="layout" size={16} color={t.color.textMuted} />
          </View>
        </View>
      )}
      <View style={s.center}>
        {narrow && (showLayers || showInspector) && <Text style={s.muted}>Panels open as overlays on small screens — canvas stays primary. Tap Layers/Inspector again to close.</Text>}
        <ScrollView contentContainerStyle={s.stage} showsVerticalScrollIndicator={false}>
          {frame && (
            <View style={s.frameMeta}>
              <Text style={s.frameLabel}>{frame.name === 'frame-main' || frame.name === 'Main Intro' ? 'Hero Frame' : frame.name}</Text>
              <Text style={s.frameSize}>{frame.width} × {frame.height}</Text>
            </View>
          )}
          <View style={s.artWrap} {...(stagePan ? stagePan.panHandlers : {})}>
            {frame ? (
              <View style={{ transform: [{ translateX: pan.x }, { translateY: pan.y }] }}>
                <Pressable onPress={() => selectLayer(frame.id)} style={{ width: cw, height: ch, backgroundColor: frame.fill, position: 'relative', overflow: frame.clip ? 'hidden' : 'visible', borderWidth: 1, borderColor: 'rgba(0,0,0,0.2)' }} accessibilityLabel={`${frame.name} canvas`}>
                  {children.filter((l) => l.visible).map((l) => (
                    <Draggable key={l.id} layer={l} scale={renderScale} fitScale={fitScale} selected={selectedIds.includes(l.id)} onSelect={() => selectLayer(l.id)} onMove={(x, y) => { if (!l.locked) update(l.id, { x, y }, false); }} onDragStart={beginTransient} onDragEnd={endTransient} onResize={(w, hgt) => { if (!l.locked) update(l.id, { width: w, height: hgt }, false); }} />
                  ))}
                </Pressable>
              </View>
            ) : <Text style={s.muted}>Add a frame to begin.</Text>}
          </View>
          {selected && selected.type !== 'frame' && (
            <View style={s.contextBar}>
              <Text style={s.contextLabel} numberOfLines={1}>{selected.name}</Text>
              {(['left', 'centerX', 'right', 'top', 'centerY', 'bottom'] as const).map((m) => (
                <Pressable key={m} onPress={() => alignSelected(m)} style={s.contextBtn} accessibilityLabel={`Align ${m}`}><Text style={s.contextText}>{m === 'centerX' ? 'Center H' : m === 'centerY' ? 'Center V' : m[0].toUpperCase() + m.slice(1)}</Text></Pressable>
              ))}
              <Pressable onPress={duplicate} style={s.contextBtn} accessibilityLabel="Duplicate selected"><Text style={s.contextText}>Duplicate</Text></Pressable>
              <Pressable onPress={() => update(selected.id, { locked: !selected.locked })} style={s.contextBtn} accessibilityLabel={selected.locked ? 'Unlock selected' : 'Lock selected'}><Text style={s.contextText}>{selected.locked ? 'Unlock' : 'Lock'}</Text></Pressable>
              {selectedIds.length >= 3 && <Pressable onPress={() => distributeSelected('x')} style={s.contextBtn} accessibilityLabel="Distribute horizontally"><Text style={s.contextText}>Distribute H</Text></Pressable>}
              {selectedIds.length >= 3 && <Pressable onPress={() => distributeSelected('y')} style={s.contextBtn} accessibilityLabel="Distribute vertically"><Text style={s.contextText}>Distribute V</Text></Pressable>}
              <Pressable onPress={() => { setPan({ x: 0, y: 0 }); }} style={s.contextBtn} accessibilityLabel="Reset canvas pan"><Text style={s.contextText}>Reset view</Text></Pressable>
            </View>
          )}
          {!compact && <Text style={s.stageNote}>{children.length} layers · drag to move · drag corner to resize · arrows nudge · source IDs stay stable into Motion</Text>}
          {exportNote && <Text style={s.stageNote}>{exportNote}</Text>}
        </ScrollView>
        <View style={s.dockWrap}>
          <View style={s.dock}>
            {([
              { k: 'move', icon: 'move', label: 'Select' },
              { k: 'frame', icon: 'frame', label: 'Frame' },
              { k: 'rectangle', icon: 'rect', label: 'Shape' },
              { k: 'ellipse', icon: 'ellipse', label: 'Ellipse' },
              { k: 'line', icon: 'line', label: 'Line' },
              { k: 'text', icon: 'text', label: 'Add Text' },
              { k: 'image', icon: 'image', label: 'Image' },
              { k: 'hand', icon: 'hand', label: 'Pan' },
            ] as { k: 'move' | LayerKind | 'hand'; icon: IconName; label: string }[]).map((b) => {
              const on = tool === b.k;
              return (
                <Pressable key={b.k} onPress={() => pick(b.k)} style={[s.tool, on && s.toolOn]} accessibilityLabel={b.label}>
                  <Icon name={b.icon} size={20} color={on ? '#FFFFFF' : t.color.text} />
                  <Text style={[s.toolLabel, on && s.toolLabelOn]}>{b.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
      {rightVisible && (
        <View style={[s.right, narrow && s.overlayRight]}>
          <View style={s.tabs}>
            {(['design', 'prototype'] as InspectorTab[]).map((k) => (
              <Pressable key={k} onPress={() => setTab(k)} style={[s.tabWrap, tab === k && { backgroundColor: '#262626', borderColor: '#262626' }]}>
                <Text style={[s.tabText, tab === k && s.tabTextOn]}>{k === 'design' ? 'Design' : 'Prototype'}</Text>
                {tab === k && <View style={s.tabLine} />}
              </Pressable>
            ))}
            <View style={{ flex: 1 }} />
            <Text style={s.zoomPct}>{pct}%</Text>
          </View>
          {tab !== 'design' ? (
            <View style={s.soonPanel}>
              <Text style={s.soonTitle}>Prototype — Coming next</Text>
              <Text style={s.muted}>Interactive prototyping and spec inspect are planned. Design properties stay fully editable here.</Text>
              <Pressable onPress={() => setTab('design')} style={s.ghostBtn}><Text style={s.ghostText}>Back to Design</Text></Pressable>
            </View>
          ) : selected ? (
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={s.selName} numberOfLines={1}>{selected.name}</Text>
              <Text style={s.selType}>{selected.type === 'text' ? 'Text' : selected.type === 'frame' ? 'Frame' : selected.type[0].toUpperCase() + selected.type.slice(1)}{selectedIds.length > 1 ? ` · +${selectedIds.length - 1} more selected` : ''}</Text>
              <View style={s.groupHead}><Text style={s.groupTitle}>Position</Text></View>
              <View style={s.alignRow}>
                {(['left', 'centerX', 'right', 'top', 'centerY', 'bottom'] as const).map((m) => (
                  <Pressable key={m} onPress={() => alignSelected(m)} style={s.alignBtn} accessibilityLabel={`Align ${m}`}><Text style={s.alignBtnText}>{m === 'centerX' ? 'Ctr H' : m === 'centerY' ? 'Ctr V' : m}</Text></Pressable>
                ))}
              </View>
              <View style={s.grid2}>
                <View style={s.fieldBox}><Text style={s.fieldK}>X</Text><TextInput keyboardType="numeric" value={String(Math.round(selected.x))} onFocus={beginTransient} onBlur={endTransient} onChangeText={(v) => update(selected.id, { x: Number(v) || 0 }, false)} style={s.fieldV} accessibilityLabel="Position X" /></View>
                <View style={s.fieldBox}><Text style={s.fieldK}>Y</Text><TextInput keyboardType="numeric" value={String(Math.round(selected.y))} onFocus={beginTransient} onBlur={endTransient} onChangeText={(v) => update(selected.id, { y: Number(v) || 0 }, false)} style={s.fieldV} accessibilityLabel="Position Y" /></View>
              </View>
              <View style={s.grid2}>
                <View style={s.fieldBox}><Text style={s.fieldK}>∠</Text><TextInput keyboardType="numeric" value={String(selected.rotation)} onFocus={beginTransient} onBlur={endTransient} onChangeText={(v) => update(selected.id, { rotation: Number(v) || 0 }, false)} style={s.fieldV} accessibilityLabel="Rotation degrees" /></View>
                <View style={s.fieldBox}><Text style={s.fieldK}>Name</Text><TextInput value={selected.name} onFocus={beginTransient} onBlur={endTransient} onChangeText={(v) => update(selected.id, { name: v }, false)} style={s.fieldV} accessibilityLabel="Layer name" /></View>
              </View>
              <View style={s.grid2}>
                <Pressable onPress={() => update(selected.id, { scaleX: -selected.scaleX })} style={s.small} accessibilityLabel="Flip horizontal"><Text style={s.smallText}>Flip H</Text></Pressable>
                <Pressable onPress={() => update(selected.id, { scaleY: -selected.scaleY })} style={s.small} accessibilityLabel="Flip vertical"><Text style={s.smallText}>Flip V</Text></Pressable>
              </View>
              <Text style={s.groupTitle}>Layout</Text>
              <View style={s.grid2}>
                <View style={s.fieldBox}><Text style={s.fieldK}>W</Text><TextInput keyboardType="numeric" value={String(Math.round(selected.width))} onFocus={beginTransient} onBlur={endTransient} onChangeText={(v) => update(selected.id, { width: Math.max(4, Number(v) || 0) }, false)} style={s.fieldV} accessibilityLabel="Width" /></View>
                <View style={s.fieldBox}><Text style={s.fieldK}>H</Text><TextInput keyboardType="numeric" value={String(Math.round(selected.height))} onFocus={beginTransient} onBlur={endTransient} onChangeText={(v) => update(selected.id, { height: Math.max(4, Number(v) || 0) }, false)} style={s.fieldV} accessibilityLabel="Height" /></View>
              </View>
              <View style={s.grid2}>
                <View style={s.fieldBox}><Text style={s.fieldK}>SX %</Text><TextInput keyboardType="numeric" value={String(Math.round(selected.scaleX * 100))} onFocus={beginTransient} onBlur={endTransient} onChangeText={(v) => update(selected.id, { scaleX: (Number(v) || 0) / 100 }, false)} style={s.fieldV} accessibilityLabel="Scale X percent" /></View>
                <View style={s.fieldBox}><Text style={s.fieldK}>SY %</Text><TextInput keyboardType="numeric" value={String(Math.round(selected.scaleY * 100))} onFocus={beginTransient} onBlur={endTransient} onChangeText={(v) => update(selected.id, { scaleY: (Number(v) || 0) / 100 }, false)} style={s.fieldV} accessibilityLabel="Scale Y percent" /></View>
              </View>
              <Text style={s.groupTitle}>Appearance</Text>
              <View style={s.grid2}>
                <View style={s.fieldBox}><Text style={s.fieldK}>● %</Text><TextInput keyboardType="numeric" value={String(Math.round(selected.opacity * 100))} onFocus={beginTransient} onBlur={endTransient} onChangeText={(v) => update(selected.id, { opacity: Math.max(0, Math.min(1, (Number(v) || 0) / 100)) }, false)} style={s.fieldV} accessibilityLabel="Opacity percent" /></View>
                <View style={s.fieldBox}><Text style={s.fieldK}>⌐</Text><TextInput keyboardType="numeric" value={String(selected.cornerRadius)} onFocus={beginTransient} onBlur={endTransient} onChangeText={(v) => update(selected.id, { cornerRadius: Math.max(0, Number(v) || 0) }, false)} style={s.fieldV} accessibilityLabel="Corner radius" /></View>
              </View>
              <View style={s.grid2}>
                <View style={s.fieldBox}><Text style={s.fieldK}>Stroke</Text><TextInput value={selected.stroke} onFocus={beginTransient} onBlur={endTransient} onChangeText={(v) => update(selected.id, { stroke: v }, false)} style={s.fieldV} accessibilityLabel="Stroke color hex" /></View>
                <View style={s.fieldBox}><Text style={s.fieldK}>SW</Text><TextInput keyboardType="numeric" value={String(selected.strokeWidth)} onFocus={beginTransient} onBlur={endTransient} onChangeText={(v) => update(selected.id, { strokeWidth: Math.max(0, Number(v) || 0) }, false)} style={s.fieldV} accessibilityLabel="Stroke width" /></View>
              </View>
              {selected.type === 'text' && (
                <View>
                  <Text style={s.groupTitle}>Typography</Text>
                  <View style={s.fieldWide}><Text style={s.fieldWideText}>Inter</Text></View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
                    {(['400', '500', '600', '700', '800'] as const).map((w) => (
                      <Pressable key={w} onPress={() => update(selected.id, { fontWeight: w, ...(selected.textRuns?.length ? { textRuns: selected.textRuns.map((run, i) => (i === 1 ? { ...run, fontWeight: w } : run)) } : {}) })} style={[s.weightChip, selected.fontWeight === w && s.weightOn]} accessibilityLabel={`Font weight ${w}`}><Text style={[s.weightText, selected.fontWeight === w && s.weightTextOn]}>{w}</Text></Pressable>
                    ))}
                  </View>
                  <View style={s.grid2}>
                    <View style={s.fieldBox}><Text style={s.fieldK}>Size</Text><TextInput keyboardType="numeric" value={String(selected.fontSize ?? 32)} onFocus={beginTransient} onBlur={endTransient} onChangeText={(v) => { const fontSize = Number(v) || 32; update(selected.id, { fontSize, ...(selected.textRuns?.length ? { textRuns: selected.textRuns.map((run, i) => i === 1 ? { ...run, fontSize } : run) } : {}) }, false); }} style={s.fieldV} accessibilityLabel="Font size" /></View>
                    <View style={s.fieldBox}><Text style={s.fieldK}>Align</Text><View style={{ flexDirection: 'row', gap: 4 }}>{(['left', 'center', 'right'] as const).map((a) => <Pressable key={a} onPress={() => update(selected.id, { textAlign: a })} accessibilityLabel={`Align text ${a}`}><Text style={[s.alignChoice, selected.textAlign === a && s.alignChoiceOn]}>{a === 'left' ? 'L' : a === 'center' ? 'C' : 'R'}</Text></Pressable>)}</View></View>
                  </View>
                  <Text style={s.fieldLabel}>TEXT</Text>
                  <TextInput multiline value={selected.text ?? ''} onFocus={beginTransient} onBlur={endTransient} onChangeText={(v) => update(selected.id, { text: v, ...(selected.textRuns?.length ? { textRuns: selected.textRuns.map((run, i) => i === 1 ? { ...run, text: v } : run) } : {}) }, false)} style={[s.input, { minHeight: 52 }]} accessibilityLabel="Text content" />
                </View>
              )}
              <View style={s.groupHead}><Text style={s.groupTitle}>Fill</Text></View>
              <View style={s.fillRow}>
                <View style={[s.swatchBig, { backgroundColor: /^#[0-9A-Fa-f]{6}$/.test(selected.fill) ? selected.fill : '#FFFFFF' }]} />
                <TextInput value={selected.fill} onFocus={beginTransient} onBlur={endTransient} onChangeText={(v) => { const fill = v.startsWith('#') ? v : `#${v}`; update(selected.id, { fill, ...(selected.textRuns?.length ? { textRuns: selected.textRuns.map((run, i) => i === 1 ? { ...run, fill } : run) } : {}) }, false); }} style={[s.fieldV, { flex: 1 }]} accessibilityLabel="Fill color hex" />
                <Text style={s.fillPct}>{Math.round(selected.opacity * 100)}%</Text>
              </View>
              <Text style={s.brandLabel}>Grayscale</Text>
              <View style={s.swRow}>
                {PALETTE.map((c) => <Pressable key={c} onPress={() => update(selected.id, { fill: c, ...(selected.textRuns?.length ? { textRuns: selected.textRuns.map((run, i) => i === 1 ? { ...run, fill: c } : run) } : {}) })} style={[s.sw, { backgroundColor: c }, selected.fill === c && s.swOn]} />)}
              </View>
              {selected.type === 'frame' && (
                <View>
                  <Text style={s.fieldLabel}>CLIP CONTENT</Text>
                  <Pressable onPress={() => update(selected.id, { clip: !selected.clip })} style={s.toggle}><Text style={s.toggleText}>{selected.clip ? 'Clipping on' : 'Clipping off'}</Text></Pressable>
                </View>
              )}
              <View style={s.btnRow}>
                <Pressable onPress={() => update(selected.id, { visible: !selected.visible })} style={s.small}><Text style={s.smallText}>{selected.visible ? 'Hide' : 'Show'}</Text></Pressable>
                <Pressable onPress={() => update(selected.id, { locked: !selected.locked })} style={s.small}><Text style={s.smallText}>{selected.locked ? 'Unlock' : 'Lock'}</Text></Pressable>
                <Pressable onPress={duplicate} style={s.small}><Text style={s.smallText}>Duplicate</Text></Pressable>
              </View>
              <View style={s.btnRow}>
                <Pressable onPress={() => reorder(1)} style={s.small}><Text style={s.smallText}>Bring fwd</Text></Pressable>
                <Pressable onPress={() => reorder(-1)} style={s.small}><Text style={s.smallText}>Send back</Text></Pressable>
              </View>
              <Pressable onPress={remove} style={s.delete}><Text style={s.deleteText}>Delete layer{selectedIds.length > 1 ? `s (${selectedIds.length})` : ''}</Text></Pressable>
              <View style={s.groupHead}><Text style={s.groupTitle}>Export</Text></View>
              {typeof document !== 'undefined' && <View style={{ flexDirection: 'row', gap: 4, marginVertical: 6 }}>
                {(['svg', 'png', 'jpeg'] as const).map(option => <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: option === format }} onPress={() => setFormat(option)} style={[s.small, option === format && { backgroundColor: t.color.selected }]}><Text style={s.smallText}>{option.toUpperCase()}</Text></Pressable>)}
                {format !== 'svg' && <Pressable accessibilityRole="button" accessibilityLabel="Change export scale" style={s.small} onPress={() => setExportScale(exportScale === 1 ? 2 : 1)}><Text style={s.smallText}>{exportScale}×</Text></Pressable>}
              </View>}
              <Pressable onPress={exportSvg} style={s.exportBtn} accessibilityRole="button" accessibilityLabel={`Export frame as ${format.toUpperCase()}`}><Text style={s.exportText}>Export frame as {format.toUpperCase()}</Text></Pressable>
              {exportNote && <Text style={s.shareNote}>{exportNote}</Text>}
              <Text style={s.inspectorFoot}>INSPECTOR · Ctrl/⌘ Z undo · Del delete · Ctrl/⌘ D duplicate · arrows nudge</Text>
            </ScrollView>
          ) : (
            <Text style={s.muted}>Select a frame or layer. Drag on canvas to move; edit numbers for precision.</Text>
          )}
        </View>
      )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: t.color.canvas, flexDirection: 'column' },
  header: { height: 56, backgroundColor: t.color.panel, borderBottomWidth: 1, borderColor: t.color.divider, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16 },
  backBtn: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 16, color: t.color.text },
  headerTitle: { fontSize: 14, fontWeight: '600', color: t.color.text, maxWidth: 260 },
  menuRow: { height: 32, backgroundColor: t.color.sidebar, borderBottomWidth: 1, borderColor: t.color.divider, flexDirection: 'row', alignItems: 'center', gap: 64, paddingHorizontal: 16 },
  menuItem: { fontSize: 12, color: t.color.text },
  menuRight: { fontSize: 12, color: t.color.textSecondary },
  body: { flex: 1, flexDirection: 'row', minHeight: 0 },
  headBtn: { height: 32, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: t.color.panel, minWidth: 88, alignItems: 'center' },
  headBtnText: { fontSize: 12, color: t.color.text, fontWeight: '500' },
  iconBtn: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  iconGlyph: { fontSize: 15, color: t.color.text },
  exportHead: { height: 32, backgroundColor: '#262626', borderRadius: 4, paddingHorizontal: 16, justifyContent: 'center', minWidth: 132, alignItems: 'center' },
  exportHeadText: { color: '#FFF', fontSize: 12, fontWeight: '500' },
  left: { width: 240, backgroundColor: t.color.panel, borderRightWidth: 1, borderColor: t.color.divider, padding: 12 },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandHit: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mark: { width: 22, height: 22, borderRadius: 4, backgroundColor: t.color.brand },
  logo: { fontSize: 14, fontWeight: '600', color: t.color.text },
  projRow: { marginTop: 12 },
  projNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  projName: { fontSize: 13, fontWeight: '600', color: t.color.text, flex: 1 },
  projSub: { fontSize: 11, color: t.color.textSecondary, marginTop: 2 },
  fileTabs: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fileTabOn: { flex: 1, backgroundColor: '#262626', borderRadius: 4, height: 32, alignItems: 'center', justifyContent: 'center' },
  fileTabOnText: { fontSize: 12, fontWeight: '500', color: '#FFFFFF' },
  fileTab: { flex: 1, fontSize: 12, color: t.color.text, textAlign: 'center', borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, height: 32, lineHeight: 30, backgroundColor: t.color.panel, overflow: 'hidden' },
  secRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, marginBottom: 6 },
  secLabel: { fontSize: 11, fontWeight: '500', color: t.color.textSecondary, letterSpacing: 0.4 },
  pageRow: { height: 32, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 4, borderWidth: 1, borderColor: t.color.divider, marginTop: 6, backgroundColor: t.color.panel },
  pageOn: { backgroundColor: t.color.selected, borderColor: t.color.divider },
  pageText: { fontSize: 12, color: t.color.text },
  pageTextOn: { color: t.color.text, fontWeight: '600' },
  presetWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  preset: { backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 8, height: 28, justifyContent: 'center' },
  presetText: { fontSize: 11, color: t.color.text, fontWeight: '500' },
  layerFrame: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 32, paddingHorizontal: 8, borderRadius: 4, borderWidth: 1, borderColor: t.color.divider, marginTop: 4 },
  layerFrameText: { fontSize: 12, fontWeight: '600', color: t.color.text, flex: 1 },
  layerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 32, paddingHorizontal: 8, borderRadius: 4, borderWidth: 1, borderColor: 'transparent', marginTop: 4 },
  layerIndent: { marginLeft: 12 },
  layerSel: { backgroundColor: t.color.selected },
  layerPrimary: { backgroundColor: '#262626', borderColor: '#262626' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 10, height: 32, marginTop: 12, backgroundColor: t.color.panel },
  searchInput: { flex: 1, fontSize: 12, color: t.color.text, outlineStyle: 'none' as never },
  overlayLeft: { position: 'absolute', left: 0, top: 88, bottom: 0, zIndex: 20, elevation: 8 },
  overlayRight: { position: 'absolute', right: 0, top: 88, bottom: 0, zIndex: 20, elevation: 8 },
  contextBar: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'space-between', backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, padding: 12, marginTop: 16, width: 672, maxWidth: '92%', minHeight: 48 },
  contextLabel: { fontSize: 12, fontWeight: '600', color: t.color.text, maxWidth: 120 },
  contextBtn: { flex: 1, minWidth: 100, height: 32, borderWidth: 1, borderColor: t.color.divider, backgroundColor: t.color.panel, borderRadius: 4, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  contextText: { fontSize: 12, color: t.color.text, fontWeight: '500' },
  alignBtn: { backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 7, height: 28, justifyContent: 'center' },
  alignBtnText: { fontSize: 11, color: t.color.text, fontWeight: '500' },
  weightChip: { backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 9, height: 28, justifyContent: 'center' },
  weightOn: { backgroundColor: '#262626', borderColor: '#262626' },
  weightText: { fontSize: 11, color: t.color.textSecondary, fontWeight: '500' },
  weightTextOn: { color: '#FFF' },
  alignChoice: { fontSize: 11, color: t.color.textSecondary, fontWeight: '600', paddingHorizontal: 6, paddingVertical: 4, borderRadius: 4 },
  alignChoiceOn: { color: '#FFF', backgroundColor: '#262626' },
  exportBtn: { backgroundColor: '#262626', borderRadius: 4, height: 32, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  exportText: { color: '#FFF', fontSize: 12, fontWeight: '500' },
  layerName: { fontSize: 12, color: t.color.text, flex: 1 },
  layerNameSel: { color: t.color.text, fontWeight: '600' },
  rowSel: { backgroundColor: t.color.selected },
  quickAdd: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  quickBtn: { backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 9, height: 28, justifyContent: 'center' },
  quickOff: { opacity: 0.45 },
  quickText: { fontSize: 11, color: t.color.text, fontWeight: '500' },
  muted: { fontSize: 11, color: t.color.textMuted, lineHeight: 16 },
  leftFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: t.color.divider, paddingTop: 10, marginTop: 8 },
  footZoom: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  footZoomText: { fontSize: 11, color: t.color.textSecondary },
  center: { flex: 1, minWidth: 0, backgroundColor: t.color.canvas },
  topbar: { display: 'none' },
  crumb: { fontSize: 12, fontWeight: '600', color: t.color.text },
  crumbDim: { fontWeight: '400', color: t.color.textSecondary },
  saved: { fontSize: 12, color: t.color.textSecondary, marginLeft: 24 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  undoRow: { flexDirection: 'row', gap: 8 },
  undoBtn: { paddingHorizontal: 6, paddingVertical: 6 },
  undoText: { fontSize: 11, color: t.color.textSecondary, fontWeight: '500' },
  dim: { opacity: 0.4 },
  openMotion: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 12, height: 32, backgroundColor: t.color.panel },
  openMotionText: { fontSize: 12, color: t.color.text, fontWeight: '500' },
  stage: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 24 },
  frameMeta: { width: 672, maxWidth: '92%', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  frameLabel: { fontSize: 12, color: t.color.textSecondary },
  frameSize: { fontSize: 11, color: t.color.textSecondary },
  artWrap: { alignItems: 'center', justifyContent: 'center' },
  stageNote: { fontSize: 11, color: t.color.textMuted, marginTop: 12 },
  dockWrap: { alignItems: 'center', paddingBottom: 12 },
  dock: { flexDirection: 'row', backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, padding: 12, gap: 8, flexWrap: 'wrap', justifyContent: 'space-between', width: 672, maxWidth: '92%', minHeight: 64 },
  tool: { width: 72, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 4, gap: 3 },
  toolOn: { backgroundColor: '#262626' },
  toolLabel: { fontSize: 11, color: t.color.textSecondary },
  toolLabelOn: { color: '#FFF', fontWeight: '500' },
  right: { width: 272, backgroundColor: t.color.panel, borderLeftWidth: 1, borderColor: t.color.divider, padding: 12 },
  shareRow: { display: 'none' },
  avatar: { width: 24, height: 24, borderRadius: 4, backgroundColor: t.color.selected, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: t.color.text, fontWeight: '600', fontSize: 11 },
  share: { backgroundColor: '#262626', borderRadius: 4, paddingHorizontal: 14, height: 32, justifyContent: 'center' },
  shareText: { color: '#FFF', fontSize: 12, fontWeight: '500' },
  shareNote: { fontSize: 11, color: t.color.textSecondary, marginTop: 8, lineHeight: 16 },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tabWrap: { flex: 1, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 4, borderWidth: 1, borderColor: t.color.divider, backgroundColor: t.color.panel },
  tabText: { fontSize: 12, color: t.color.text },
  tabTextOn: { color: '#FFFFFF', fontWeight: '500' },
  tabLine: { display: 'none' },
  zoomPct: { fontSize: 11, color: t.color.text, fontWeight: '500' },
  soonPanel: { gap: 8, paddingTop: 12 },
  soonTitle: { fontSize: 12, fontWeight: '600', color: t.color.text },
  ghostBtn: { borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, height: 32, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  ghostText: { fontSize: 12, color: t.color.text, fontWeight: '500' },
  selName: { fontSize: 14, fontWeight: '600', color: t.color.text, marginTop: 16 },
  selType: { fontSize: 11, color: t.color.textSecondary, marginTop: 4 },
  groupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, marginBottom: 8 },
  groupTitle: { fontSize: 12, fontWeight: '500', color: t.color.text, marginTop: 16, marginBottom: 8 },
  alignRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8, flexWrap: 'wrap' },
  alignT: { fontSize: 12, fontWeight: '600', color: t.color.textSecondary },
  grid2: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  fieldBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 8, height: 32 },
  fieldK: { fontSize: 12, color: t.color.textSecondary, minWidth: 12 },
  fieldV: { flex: 1, fontSize: 12, color: t.color.text, outlineStyle: 'none' as never },
  fieldWide: { backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 8, height: 32, justifyContent: 'center', marginBottom: 8 },
  fieldWideText: { fontSize: 12, color: t.color.text },
  fieldLabel: { fontSize: 11, color: t.color.textSecondary, marginTop: 12, marginBottom: 5, fontWeight: '500' },
  input: { borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, padding: 8, fontSize: 12, color: t.color.text, backgroundColor: t.color.field },
  fillRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 8, height: 32 },
  swatchBig: { width: 18, height: 18, borderRadius: 4, borderWidth: 1, borderColor: t.color.divider },
  fillHex: { fontSize: 12, color: t.color.text, flex: 1 },
  fillPct: { fontSize: 11, color: t.color.textSecondary },
  brandLabel: { fontSize: 11, color: t.color.textSecondary, marginTop: 10, marginBottom: 6 },
  swRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  sw: { width: 22, height: 22, borderRadius: 4, borderWidth: 1, borderColor: t.color.divider },
  swSm: { width: 22, height: 22, borderRadius: 4, borderWidth: 1, borderColor: t.color.divider },
  swOn: { borderWidth: 2, borderColor: t.color.text },
  toggle: { backgroundColor: t.color.selected, borderRadius: 4, height: 32, alignItems: 'center', justifyContent: 'center' },
  toggleText: { fontSize: 12, color: t.color.text, fontWeight: '500' },
  btnRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
  small: { flex: 1, backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, height: 32, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  smallText: { fontSize: 11, color: t.color.text, fontWeight: '500' },
  delete: { marginTop: 10, backgroundColor: t.color.dangerSoft, padding: 10, borderRadius: 4, alignItems: 'center', borderWidth: 1, borderColor: t.color.divider },
  deleteText: { color: t.color.danger, fontSize: 12, fontWeight: '600' },
  inspectorFoot: { fontSize: 11, color: t.color.textMuted, marginTop: 16, lineHeight: 16 },
});
