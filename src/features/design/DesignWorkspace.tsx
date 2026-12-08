import { ExportDialog } from '../export/ExportDialog';
import { EditorHeader } from '../editor/EditorHeader';
import { CanvasZoomMenu } from '../editor/CanvasZoomMenu';
import { readPageSession, writePageSession } from '../editor/session';
import { DesignCanvas } from './DesignCanvas';
import { EditorButton, SegmentedControl, PropertyField, InspectorSection, editorStyles as ui } from '../editor/EditorControls';
import { ColorSwatch } from '../editor/ColorSwatch';
import { DesignSidebar } from './DesignSidebar';
import { DesignToolbar } from './DesignToolbar';
import type { MenuItem } from '../editor/Menu.types';
import { DesignInspector, alignmentOptions } from './DesignInspector';
import { AutoLayoutSection } from './AutoLayoutSection';
import { ComponentSection } from './ComponentSection';
import { HierarchySection } from './HierarchySection';
import { ImageSection } from './ImageSection';
import { loadImageAsset } from './imageImport';
import { PrototypeFrame } from './PrototypeFrame';
import { addAutoLayoutToSelection, canUngroupSelection, canWrapSelection, dropSelection, frameSelection, groupSelection, moveSelection, ungroupSelection, type HierarchyResult } from '../../domain/design/hierarchy';
import { layoutManagedAxes } from '../../domain/design/layout';
import { ConstraintsControls } from './ConstraintsSection';
import { cloneComponentLayers } from '../../domain/design/components';
import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, PanResponder, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text, TextInput } from '../../theme/typography';
import { selectedTree, createLayer, FRAME_PRESETS, framesOf, type DesignDocument, type DesignLayer, type LayerKind } from '../../domain/design/document';
import { tokens as t } from '../../theme/tokens';
import { DesignIcon as Icon } from '../../theme/figmaAssets';
import type { IconName } from '../../theme/icons';
import { createPage, pageLayers, sourceFrame } from '../../domain/design/pages';
import { layerState, parentDelta, selectionRoots, worldBounds } from '../../domain/design/geometry';
import { designFrameToSvg } from '../../domain/export/svg';
import type { EditPhase, ProjectHistoryControls } from '../../domain/commands/projectHistory';
import type { Project } from '../../domain/project/project';

type Props = { doc: DesignDocument; projectName: string; projectSnapshot: Project; onChange: (d: DesignDocument, phase?: EditPhase) => void; history: ProjectHistoryControls; onBack: () => void; initialFrame?: string; initialPage?: string; onPageChange?: (id: string) => void; durable: boolean; onMotion: (id: string) => void; checkHierarchy?: (next: DesignDocument) => string | undefined };
type InspectorTab = 'design' | 'prototype';
const iconFor = (type: LayerKind): IconName => (type === 'frame' ? 'frame' : type === 'text' ? 'text' : type === 'ellipse' ? 'ellipse' : type === 'line' ? 'line' : type === 'image' ? 'image' : 'rect');

function Draggable({ layer, scale, fitScale, selected, onSelect, onMove, onDragStart, onDragEnd, onResize, preview, onActivate }: { layer: DesignLayer; scale: number; fitScale: number; preview?: boolean; onActivate?: () => void; selected: boolean; onSelect: () => void; onMove: (x: number, y: number) => void; onDragStart?: () => void; onDragEnd?: () => void; onResize?: (w: number, h: number) => void }) {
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
  const Container = preview ? Pressable : View;
  const isText = layer.type === 'text';
  const textScale = layer.renderAtFitScale ? scale / Math.max(0.001, fitScale) : scale;
  return (
    <Container {...(preview ? {} : pan?.panHandlers ?? {})} onPress={onActivate}
      pointerEvents={preview && !onActivate ? 'none' : 'auto'} accessibilityLabel={preview && onActivate ? `Activate ${layer.name}` : undefined} style={{ position: 'absolute', left: layer.x * scale, top: layer.y * scale, width: Math.max(8, layer.width * scale), height: Math.max(4, layer.height * scale), backgroundColor: isText ? 'transparent' : layer.fill, opacity: layer.opacity, borderRadius: layer.type === 'ellipse' ? 999 : layer.cornerRadius * scale, borderWidth: selected ? 2 : layer.strokeWidth ? 1 : 0, borderColor: selected ? t.color.accent : layer.stroke, transform: [{ rotate: `${layer.rotation}deg` }, { scaleX: layer.scaleX }, { scaleY: layer.scaleY }], justifyContent: 'center', alignItems: isText || layer.label ? 'center' : 'stretch', zIndex: 1 }}>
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
    </Container>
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

export function DesignWorkspace({ doc, projectName, projectSnapshot, onChange, history, onBack, onMotion, initialFrame, initialPage, onPageChange, durable, checkHierarchy }: Props) {
  const { width: winW, height: winH } = useWindowDimensions();
  const narrow = winW < 1024;
  const initialRoot = doc.layers.find(l => l.id === initialFrame);
  const firstPage = doc.pages.find(p => p.id === initialPage) ?? doc.pages.find(p => p.id === initialRoot?.pageId) ?? doc.pages[0];
  const initialSession = readPageSession(doc.id, firstPage.id);
  const [activePageId, setActivePageId] = useState(firstPage.id);
  const page = doc.pages.find(p => p.id === activePageId) ?? doc.pages[0];
  const pageRef = useRef(page.id);
  useEffect(() => { pageRef.current = page.id; }, [page.id]);
  const visibleLayers = pageLayers(doc, page.id);
  const firstFrame = visibleLayers.find(f => f.id === (initialFrame ?? initialSession.activeFrameId) && f.type === 'frame') ?? visibleLayers.find(f => f.type === 'frame');
  const initialSelection = initialSession.selectedIds?.filter(id => visibleLayers.some(l => l.id === id))
    ?? (initialFrame && visibleLayers.some(l => l.id === initialFrame) ? [initialFrame] : []);
  const [selectedId, setSelectedId] = useState<string | null>(initialSelection.at(-1) ?? null);
  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelection);
  const [activeFrameId, setActiveFrameId] = useState<string>(firstFrame?.id ?? '');
  const [zoom, setZoom] = useState(initialSession.view?.zoom ?? 1);
  const [pan, setPan] = useState(initialSession.view?.pan ?? { x: 0, y: 0 });
  const initialFit = useRef(!initialSession.view).current;
  const [tab, setTab] = useState<InspectorTab>('design');
  const [tool, setTool] = useState<'move' | LayerKind | 'hand'>('move');
  const [rememberedShape, setRememberedShape] = useState<'rectangle' | 'ellipse' | 'line'>('rectangle');
  const [rememberedMove, setRememberedMove] = useState<'move' | 'hand'>('move');
  const [presenting, setPresenting] = useState<string | null>(null);
  const previewFrame = doc.layers.find(l => l.id === presenting && l.type === 'frame');
  const previewScale = previewFrame ? Math.min((winW - 24) / previewFrame.width, Math.max(80, winH - 120) / previewFrame.height, 1) : 1;
  const [fitPageRequest, setFitPageRequest] = useState(0);
  const [fitSelectionRequest, setFitSelectionRequest] = useState(0);
  const [hasClipboard, setHasClipboard] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [layerQuery, setLayerQuery] = useState('');
  const [sidebarWidth, setSidebarWidth] = useState(240);
  const [showLayers, setShowLayers] = useState(false);
  const [showInspector, setShowInspector] = useState(false);
  const [notice, setNotice] = useState('');
  const [importing, setImporting] = useState(false);
  const imageInput = useRef<HTMLInputElement>(null);
  const imageRequest = useRef<{ replaceId?: string; parentId: string | null; pageId: string } | null>(null);
  const frames = framesOf(doc);
  const pageFrames = visibleLayers.filter(l => l.type === 'frame');
  const frame = pageFrames.find(f => f.id === activeFrameId) ?? pageFrames[0];
  const children = frame ? doc.layers.filter((l) => l.parentId === frame.id) : [];
  const shownChildren = layerQuery.trim() ? children.filter((l) => l.name.toLowerCase().includes(layerQuery.trim().toLowerCase())) : children;
  const selected = visibleLayers.find((l) => l.id === selectedId) ?? null;
  useEffect(() => {
    writePageSession(doc.id, page.id, { view: { zoom, pan }, selectedIds, activeFrameId });
  }, [doc.id, page.id, zoom, pan, selectedIds, activeFrameId]);
  const openMotion = () => {
    if (!frame) return;
    writePageSession(doc.id, page.id, { view: { zoom, pan }, selectedIds, activeFrameId: frame.id });
    onMotion(frame.id);
  };
  const docRef = useRef(doc);
  useEffect(() => { docRef.current = doc; });
  const applyDocument = (next: DesignDocument, phase: EditPhase = 'preview') => {
    if (!next.pages.some(p => p.id === activePageId)) { setActivePageId(next.pages[0].id); setSelectedIds([]); setSelectedId(null); setFitPageRequest(n => n + 1); onPageChange?.(next.pages[0].id); }
    docRef.current = next; onChange(next, phase);
  };
  useEffect(() => {
    if (!doc.pages.some(item => item.id === activePageId)) {
      setActivePageId(doc.pages[0].id); setSelectedIds([]); setSelectedId(null);
      setFitPageRequest(n => n + 1); onPageChange?.(doc.pages[0].id);
    }
  }, [doc.pages, activePageId, onPageChange]);
  const commit = (next: DesignDocument) => applyDocument(next, 'commit');
  const update = (id: string, patch: Partial<DesignLayer>, record = true) => {
    const cur = docRef.current;
    const next = { ...cur, layers: cur.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) };
    if (record) commit(next); else applyDocument(next);
  };
  const updateSelection = (patch: Partial<DesignLayer>, record = true) => {
    if (!selected) return;
    const primaryOnly = ['name', 'text', 'textRuns', 'fontSize', 'fontWeight', 'fontFamily', 'lineHeight', 'letterSpacing', 'textSizing', 'image'].some(key => key in patch);
    const transform = ['x', 'y', 'rotation', 'scaleX', 'scaleY'].some(key => key in patch);
    const ids = primaryOnly && patch.fill === undefined ? [selected.id]
      : transform ? selectionRoots(docRef.current, selectedIds).map(layer => layer.id) : selectedIds;
    const next = { ...docRef.current, layers: docRef.current.layers.map(layer => {
      if (!ids.includes(layer.id) || (layerState(docRef.current, layer).locked && patch.locked !== false)) return layer;
      const layerPatch = { ...patch };
      if (selectedIds.length > 1 && patch.fill !== undefined) delete layerPatch.textRuns;
      return { ...layer, ...layerPatch,
        ...(selectedIds.length > 1 && patch.fill !== undefined && layer.textRuns
          ? { textRuns: layer.textRuns.map(run => ({ ...run, fill: patch.fill! })) } : {}),
      };
    }) };
    if (record) commit(next); else applyDocument(next);
  };
  // Transient edits (drag, resize, typing) mutate without history on every
  // keystroke/pixel; the snapshot taken at gesture start becomes one undo step.
  const beginTransient = history.begin;
  const endTransient = () => history.end();
  const flipSelection = (axis: 'x' | 'y') => {
    const property = axis === 'x' ? 'scaleX' : 'scaleY';
    const ids = new Set(selectionRoots(docRef.current, selectedIds).filter(layer => !layerState(docRef.current, layer).locked).map(layer => layer.id));
    commit({ ...docRef.current, layers: docRef.current.layers.map(layer => ids.has(layer.id) ? { ...layer, [property]: -layer[property] } : layer) });
  };
  const selectIds = (ids: string[]) => {
    setSelectedIds(ids); setSelectedId(ids.at(-1) ?? null);
    const owner = ids.length ? sourceFrame(docRef.current, ids.at(-1)!) : undefined;
    if (owner) setActiveFrameId(owner.id);
  };
  const selectLayer = (id: string | null, additive = false) => {
    selectIds(!id ? [] : additive ? selectedIds.includes(id) ? selectedIds.filter(x => x !== id) : [...selectedIds, id] : [id]);
  };
  const applyHierarchy = (result: HierarchyResult) => {
    const error = result.error ?? checkHierarchy?.(result.document);
    if (error) { setNotice(error); return; }
    setNotice('');
    if (result.document !== docRef.current) commit(result.document);
    selectIds(result.selectedIds);
    // Wrapping artwork is still an edit within the current composition. A
    // nested frame's independent Motion workspace remains an explicit choice.
    if (result.document.layers.some(layer => layer.id === activeFrameId && layer.type === 'frame')
      && result.selectedIds.every(id => selectedTree(result.document, [activeFrameId]).some(layer => layer.id === id))) setActiveFrameId(activeFrameId);
  };
  const groupSelected = () => applyHierarchy(groupSelection(docRef.current, selectedIds));
  const ungroupSelected = () => applyHierarchy(ungroupSelection(docRef.current, selectedIds));
  const frameSelected = () => applyHierarchy(frameSelection(docRef.current, selectedIds));
  const autoLayoutSelected = () => applyHierarchy(addAutoLayoutToSelection(docRef.current, selectedIds));
  const moveSelected = (parentId: string | null) => applyHierarchy(moveSelection(docRef.current, selectedIds, parentId));
  const requestImage = (replaceId?: string) => {
    if (importing) return;
    const container = selected && (selected.type === 'frame' || selected.type === 'group') ? selected
      : docRef.current.layers.find(layer => layer.id === selected?.parentId) ?? frame;
    imageRequest.current = { replaceId, parentId: container?.id ?? null, pageId: page.id };
    imageInput.current?.click();
  };
  const importImage = async (file: File) => {
    const request = imageRequest.current;
    if (!request) return;
    setImporting(true); setNotice('');
    try {
      const asset = await loadImageAsset(file);
      const current = docRef.current;
      if (pageRef.current !== request.pageId) throw new Error('The page changed while importing. Place the image on the current page.');
      if (!current.pages.some(item => item.id === request.pageId)) throw new Error('The destination page is no longer available.');
      if (request.replaceId) {
        const target = current.layers.find(item => item.id === request.replaceId);
        if (!target || layerState(current, target).locked) throw new Error('Select an unlocked image to replace.');
        update(target.id, { image: { ...asset.image, fit: target.image?.fit ?? 'cover', positionX: target.image?.positionX ?? 50, positionY: target.image?.positionY ?? 50 } });
      } else {
        const parent = current.layers.find(item => item.id === request.parentId);
        if (request.parentId && (!parent || layerState(current, parent).locked)) throw new Error('Choose an unlocked container for the image.');
        const factor = Math.min(1, (parent ? parent.width * 0.8 : 960) / asset.image.naturalWidth, (parent ? parent.height * 0.8 : 720) / asset.image.naturalHeight);
        const width = Math.max(4, asset.image.naturalWidth * factor), height = Math.max(4, asset.image.naturalHeight * factor);
        const layer: DesignLayer = { ...createLayer('image', 1, parent?.id ?? null), pageId: request.pageId,
          name: asset.name, width, height, x: parent ? (parent.width - width) / 2 : 0, y: parent ? (parent.height - height) / 2 : 0,
          fill: 'transparent', image: asset.image };
        commit({ ...current, layers: [...current.layers, layer] }); selectIds([layer.id]);
        setTool('move'); setFitSelectionRequest(value => value + 1);
      }
    } catch (error) { setNotice(error instanceof Error ? error.message : 'The image could not be imported.'); }
    finally { setImporting(false); }
  };
  const openPage = (id: string) => {
    if (id === page.id) return;
    writePageSession(doc.id, page.id, { view: { zoom, pan }, selectedIds, activeFrameId });
    const session = readPageSession(doc.id, id);
    const ids = (session.selectedIds ?? []).filter(layerId => pageLayers(doc, id).some(l => l.id === layerId));
    setActivePageId(id); setSelectedIds(ids); setSelectedId(ids.at(-1) ?? null); setActiveFrameId(session.activeFrameId ?? ''); onPageChange?.(id);
    const view = session.view;
    if (view) { setZoom(view.zoom); setPan(view.pan); }
    else setFitPageRequest(n => n + 1);
  };
  const addPage = () => {
    const next = createPage(`Page ${doc.pages.length + 1}`);
    commit({ ...doc, pages: [...doc.pages, next] }); openPage(next.id);
  };
  const renamePage = (id: string, name: string) => commit({ ...docRef.current, pages: docRef.current.pages.map(p => p.id === id ? { ...p, name } : p) });
  const updateBackground = (background: string) => applyDocument({ ...docRef.current, pages: docRef.current.pages.map(p => p.id === page.id ? { ...p, background } : p) });
  const undo = history.undo;
  const redo = history.redo;
  const addFramePreset = (w: number, ht: number) => {
    const roots = visibleLayers.filter(l => !l.parentId);
    const x = roots.length ? Math.max(...roots.map(l => worldBounds(doc, l)).map(b => b.x + b.width)) + 120 : 0;
    const l = { ...createLayer('frame', pageFrames.length + 1, null), pageId: page.id, x, y: 0, width: w, height: ht, fill: '#FFFFFF' };
    commit({ ...doc, layers: [...doc.layers, l] }); setActiveFrameId(l.id); selectIds([l.id]); setFitPageRequest(n => n + 1);
  };
  const add = (kind: LayerKind) => {
    if (kind === 'frame') { addFramePreset(1920, 1080); return; }
    const l = { ...createLayer(kind, children.length + 1, frame?.id ?? null), pageId: page.id, ...(kind === 'text' ? { textSizing: 'auto-width' as const } : {}) };
    commit({ ...doc, layers: [...doc.layers, l] }); selectIds([l.id]);
  };
  const insertCopies = (items: DesignLayer[], destination?: string) => {
    if (!items.length) return;
    const copies = cloneComponentLayers(items, destination).map(l => ({ ...l, pageId: page.id }));
    const copyIds = new Set(copies.map(l => l.id));
    for (const copy of copies) {
      if (copy.parentId && !copyIds.has(copy.parentId) && !visibleLayers.some(l => l.id === copy.parentId)) copy.parentId = null;
    }
    commit({ ...doc, layers: [...doc.layers, ...copies] });
    const ids = new Set(copies.map(l => l.id));
    const roots = copies.filter(l => !l.parentId || !ids.has(l.parentId));
    const first = roots[0];
    if (first?.type === 'frame') setActiveFrameId(first.id);
    setSelectedIds(roots.map(l => l.id));
    setSelectedId(first?.id ?? null);
  };
  const duplicate = () => insertCopies(selectedTree(doc, selectedIds));
  const remove = () => {
    if (!selectedIds.length) return;
    const dropping = new Set(selectedTree(doc, selectedIds.filter(id => !doc.layers.find(l => l.id === id)?.locked)).map(l => l.id));
    commit({ ...doc, layers: doc.layers.filter(l => !dropping.has(l.id)).map(l => dropping.has(l.prototypeTargetId ?? '') ? { ...l, prototypeTargetId: undefined } : l) });
    selectLayer(null);
  };
  const siblings = visibleLayers.filter(layer => layer.parentId === selected?.parentId);
  const orderIndex = siblings.findIndex(layer => layer.id === selectedId);
  const reorder = (dir: 1 | -1) => {
    if (!selected || selected.locked) return;
    const neighbor = siblings[orderIndex + dir];
    if (!neighbor) return;
    const layers = [...docRef.current.layers];
    const from = layers.findIndex(layer => layer.id === selected.id);
    const to = layers.findIndex(layer => layer.id === neighbor.id);
    [layers[from], layers[to]] = [layers[to], layers[from]];
    commit({ ...docRef.current, layers });
  };
  const clipboardRef = useRef<DesignLayer[] | null>(null);
  const copySelection = () => {
    const picked = selectedTree(doc, selectedIds);
    if (picked.length) { clipboardRef.current = JSON.parse(JSON.stringify(picked)) as DesignLayer[]; setHasClipboard(true); }
  };
  const pasteSelection = () => {
    const clip = clipboardRef.current;
    if (clip?.length) insertCopies(clip, frame?.id);
  };
  const nudge = (dx: number, dy: number) => {
    if (!selectedIds.length) return;
    const cur = docRef.current;
    const moving = selectionRoots(cur, selectedIds).filter(l => !layerState(cur, l).locked && !layoutManagedAxes(cur, l).position);
    commit({ ...cur, layers: cur.layers.map(l => { if (!moving.some(m => m.id === l.id)) return l; const d = parentDelta(cur, l, { x: dx, y: dy }); return { ...l, x: l.x + d.x, y: l.y + d.y }; }) });
  };
  const distributeSelected = (axis: 'x' | 'y') => {
    const targets = selectionRoots(doc, selectedIds).filter(l => !layerState(doc, l).locked && !layoutManagedAxes(doc, l).position).map(layer => ({ layer, bounds: worldBounds(doc, layer) }));
    if (targets.length < 3) return;
    targets.sort((a, b) => a.bounds[axis] - b.bounds[axis]);
    const dimension = axis === 'x' ? 'width' : 'height';
    const first = targets[0].bounds[axis], last = targets.at(-1)!;
    const gap = (last.bounds[axis] + last.bounds[dimension] - first - targets.reduce((sum, t) => sum + t.bounds[dimension], 0)) / (targets.length - 1);
    let position = first;
    const patches = new Map(targets.map(({ layer, bounds }) => {
      const delta = position - bounds[axis]; position += bounds[dimension] + gap;
      const d = parentDelta(doc, layer, { x: axis === 'x' ? delta : 0, y: axis === 'y' ? delta : 0 });
      return [layer.id, { x: layer.x + d.x, y: layer.y + d.y }];
    }));
    commit({ ...doc, layers: doc.layers.map(l => patches.has(l.id) ? { ...l, ...patches.get(l.id) } : l) });
  };
  const alignSelected = (mode: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom') => {
    const targets = selectionRoots(doc, selectedIds).filter(l => !layerState(doc, l).locked && !layoutManagedAxes(doc, l).position);
    if (!targets.length) return;
    const bounds = targets.map(l => worldBounds(doc, l));
    const parent = targets.length === 1 ? doc.layers.find(l => l.id === targets[0].parentId) : undefined;
    if (targets.length === 1 && !parent) return;
    const area = parent ? [worldBounds(doc, parent)] : bounds;
    const left = Math.min(...area.map(b => b.x)), top = Math.min(...area.map(b => b.y));
    const right = Math.max(...area.map(b => b.x + b.width)), bottom = Math.max(...area.map(b => b.y + b.height));
    const patches = new Map(targets.map((l, i) => {
      const b = bounds[i];
      const delta = mode === 'left' ? { x: left - b.x, y: 0 } : mode === 'centerX' ? { x: (left + right - b.width) / 2 - b.x, y: 0 } : mode === 'right' ? { x: right - b.width - b.x, y: 0 } : mode === 'top' ? { x: 0, y: top - b.y } : mode === 'centerY' ? { x: 0, y: (top + bottom - b.height) / 2 - b.y } : { x: 0, y: bottom - b.height - b.y };
      const d = parentDelta(doc, l, delta); return [l.id, { x: l.x + d.x, y: l.y + d.y }];
    }));
    commit({ ...doc, layers: doc.layers.map(l => patches.has(l.id) ? { ...l, ...patches.get(l.id) } : l) });
  };
  const fitToScreen = () => { if (Platform.OS === 'web') setFitPageRequest(n => n + 1); else { setZoom(1); setPan({ x: 0, y: 0 }); } };

  const fitScale = frame ? 672 / frame.width : 0.35;
  const fitWidth = Math.min(760, Math.max(100, winW - (narrow ? 32 : sidebarWidth + 436)), frame ? Math.max(100, winH - 240) * frame.width / frame.height : 672);
  const cw = fitWidth * zoom;
  const ch = frame ? cw / (frame.width / frame.height) : 400;
  const renderScale = Platform.OS === 'web' ? zoom : frame ? cw / frame.width : zoom;
  const pct = Math.round(renderScale * 100);
  const setZoomClamped = (z: number) => setZoom(Math.max(0.02, Math.min(8, z)));
  const pick = (t2: 'move' | LayerKind | 'hand') => {
    setTool(t2);
    if (t2 === 'rectangle' || t2 === 'ellipse' || t2 === 'line') setRememberedShape(t2);
    if (t2 === 'move' || t2 === 'hand') setRememberedMove(t2);
    if (Platform.OS === 'web') return;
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
      onStartShouldSetPanResponderCapture: () => toolRef.current === 'hand',
      onStartShouldSetPanResponder: () => toolRef.current === 'hand',
      onMoveShouldSetPanResponder: () => toolRef.current === 'hand',
      onPanResponderGrant: (e) => { panGrant.current = { x: panRef.current.x, y: panRef.current.y, pageX: e.nativeEvent.pageX, pageY: e.nativeEvent.pageY }; },
      onPanResponderMove: (e) => { setPan({ x: panGrant.current.x + (e.nativeEvent.pageX - panGrant.current.pageX), y: panGrant.current.y + (e.nativeEvent.pageY - panGrant.current.pageY) }); },
    }));
  }, []);
  // Web keyboard shortcuts. Typing in a field never triggers document commands.
  const keysRef = useRef({ undo, redo, remove, duplicate, copySelection, pasteSelection, nudge, selectLayer, pick, groupSelected, ungroupSelected, frameSelected, autoLayoutSelected, requestImage, presenting });
  useEffect(() => { keysRef.current = { undo, redo, remove, duplicate, copySelection, pasteSelection, nudge, selectLayer, pick, groupSelected, ungroupSelected, frameSelected, autoLayoutSelected, requestImage, presenting }; });
  useEffect(() => {
    const w = globalThis as any;
    if (!w.addEventListener) return;
    const onKey = (e: any) => {
      if (e.defaultPrevented) return;
      const target = e.target as { tagName?: string; isContentEditable?: boolean } | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      const mod = e.metaKey || e.ctrlKey;
      const k = String(e.key ?? '').toLowerCase();
      const fn = keysRef.current;
      if (fn.presenting) return;
      if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); fn.undo(); }
      else if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); fn.redo(); }
      else if (mod && k === 'd') { e.preventDefault(); fn.duplicate(); }
      else if (mod && k === 'c') { fn.copySelection(); }
      else if (mod && k === 'v') { fn.pasteSelection(); }
      else if (mod && k === 'g') { e.preventDefault(); if (e.shiftKey) fn.ungroupSelected(); else if (e.altKey) fn.frameSelected(); else fn.groupSelected(); }
      else if (mod && e.shiftKey && k === 'k') { e.preventDefault(); fn.requestImage(); }
      else if (!mod && e.shiftKey && !e.altKey && k === 'a') { e.preventDefault(); fn.autoLayoutSelected(); }
      else if (!mod && !e.altKey && ['v','h','r','o','t','f','l'].includes(k)) {
        const keys = { v: 'move', h: 'hand', r: 'rectangle', o: 'ellipse', t: 'text', f: 'frame', l: 'line' } as const;
        e.preventDefault();
        fn.pick(keys[k as keyof typeof keys]);
      }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); fn.remove(); }
      else if (e.key === 'Escape') { fn.selectLayer(null); fn.pick('move'); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); fn.nudge(e.shiftKey ? -10 : -1, 0); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); fn.nudge(e.shiftKey ? 10 : 1, 0); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); fn.nudge(0, e.shiftKey ? -10 : -1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); fn.nudge(0, e.shiftKey ? 10 : 1); }
    };
    w.addEventListener('keydown', onKey);
    return () => w.removeEventListener('keydown', onKey);
  }, []);

  const freeSelection = selectionRoots(doc, selectedIds).filter(layer => !layerState(doc, layer).locked && !layoutManagedAxes(doc, layer).position);
  const canAlign = freeSelection.length > 1 || (freeSelection.length === 1 && !!freeSelection[0].parentId);
  const menuItems: { label: string; items: MenuItem[] }[] = [
    { label: 'File', items: [
      { label: 'Back to projects', icon: 'chevL', action: onBack },
      { label: 'New page', icon: 'plus', action: addPage, separator: true },
      { label: 'New frame', icon: 'frame', action: () => add('frame'), separator: true },
      { label: 'Place image…', icon: 'image', shortcut: 'Ctrl+Shift+K', action: () => requestImage(), disabled: importing },
      { label: 'Preview prototype', icon: 'play', action: () => setPresenting(frame?.id ?? null), disabled: !frame },
      { label: 'Export frame…', icon: 'export', action: () => setExporting(true), disabled: !frame, separator: true },
    ] },
    { label: 'Edit', items: [
      { label: 'Undo', shortcut: 'Ctrl+Z', icon: 'undo', action: undo, disabled: !history.canUndo },
      { label: 'Redo', shortcut: 'Ctrl+Shift+Z', icon: 'redo', action: redo, disabled: !history.canRedo },
      { label: 'Copy', shortcut: 'Ctrl+C', action: copySelection, disabled: !selectedIds.length, separator: true },
      { label: 'Paste', shortcut: 'Ctrl+V', action: pasteSelection, disabled: !hasClipboard },
      { label: 'Duplicate', shortcut: 'Ctrl+D', icon: 'duplicate', action: duplicate, disabled: !selectedIds.length },
      { label: 'Delete', shortcut: 'Del', icon: 'trash', action: remove, disabled: !doc.layers.some(layer => selectedIds.includes(layer.id) && !layer.locked) },
      { label: 'Select all layers', shortcut: 'Ctrl+A', action: () => { selectIds(visibleLayers.filter(l => !l.parentId && l.visible && !l.locked).map(l => l.id)); }, separator: true },
    ] },
    { label: 'View', items: [
      { label: 'Zoom in', action: () => setZoomClamped(zoom * 1.25) },
      { label: 'Zoom out', action: () => setZoomClamped(zoom / 1.25) },
      { label: 'Fit page', shortcut: 'Shift+1', action: fitToScreen, separator: true },
      { label: 'Fit selection', shortcut: 'Shift+2', action: () => setFitSelectionRequest(n => n + 1), disabled: !selectedIds.length },
    ] },
    { label: 'Arrange', items: [
      { label: 'Group selection', icon: 'group', shortcut: 'Ctrl+G', action: groupSelected, disabled: !canWrapSelection(doc, selectedIds) },
      { label: 'Ungroup selection', icon: 'ungroup', shortcut: 'Ctrl+Shift+G', action: ungroupSelected, disabled: !canUngroupSelection(doc, selectedIds) },
      { label: 'Frame selection', icon: 'frame', shortcut: 'Ctrl+Alt+G', action: frameSelected, disabled: !canWrapSelection(doc, selectedIds) },
      { label: 'Add auto layout', icon: 'layout', shortcut: 'Shift+A', action: autoLayoutSelected, disabled: !selectedIds.length || selectedIds.some(id => { const layer = doc.layers.find(item => item.id === id); return layer && layerState(doc, layer).locked; }) },
      { label: 'Bring forward', icon: 'layers', action: () => reorder(1), disabled: !selected || selected.locked || orderIndex < 0 || orderIndex === siblings.length - 1, separator: true },
      { label: 'Send backward', icon: 'layers', action: () => reorder(-1), disabled: !selected || selected.locked || orderIndex <= 0 },
      ...alignmentOptions.map((option, index) => ({ label: option.label, icon: option.icon, action: () => alignSelected(option.value), disabled: !canAlign || !selected || layerState(doc, selected).locked, separator: index === 0 })),
      { label: 'Distribute horizontally', icon: 'distributeH', action: () => distributeSelected('x'), disabled: selectedIds.length < 3, separator: true },
      { label: 'Distribute vertically', icon: 'distributeV', action: () => distributeSelected('y'), disabled: selectedIds.length < 3 },
    ] },
  ];
  const leftVisible = !narrow || showLayers;
  const rightVisible = !narrow || showInspector;
  const canvasZoom = <CanvasZoomMenu percent={pct}
    zoomIn={() => setZoomClamped(zoom * 1.25)} zoomOut={() => setZoomClamped(zoom / 1.25)}
    fitPage={fitToScreen} fitSelection={() => setFitSelectionRequest(n => n + 1)} canFitSelection={!!selectedIds.length} />;
  return (
    <View style={s.root}>
      <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,.svg" aria-label="Import image file" style={{ display: 'none' }}
        onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; if (file) void importImage(file); }} />
      <Modal visible={!!previewFrame} onRequestClose={() => setPresenting(null)} animationType="fade">
        {previewFrame && <View style={{ flex: 1, backgroundColor: '#e9ecf0', padding: 12, justifyContent: 'center', alignItems: 'center', gap: 12 }}>
          <Text style={s.selName}>{previewFrame.name}</Text>
          <div onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setPresenting(null); } }}>
            <PrototypeFrame doc={doc} frame={previewFrame} scale={previewScale} navigate={setPresenting} />
          </div>
          <Pressable accessibilityRole="button" onPress={() => setPresenting(null)} style={s.headBtn}><Text>Close preview</Text></Pressable>
        </View>}
      </Modal>
      {exporting && frame && <ExportDialog name={frame.name} width={frame.width} height={frame.height} frame={() => designFrameToSvg(doc, frame.id)!} close={() => setExporting(false)} />}
      <EditorHeader shareProject={projectSnapshot} project={projectName} status={durable ? 'Saved on device' : 'Session only'} onHome={onBack}
        viewControls={narrow ? canvasZoom : undefined}
        menus={menuItems} actions={[
          ...(narrow ? [
            { icon: 'layers' as const, label: 'Layers', active: showLayers, press: () => { setShowInspector(false); setShowLayers(!showLayers); } },
            { icon: 'inspector' as const, label: 'Inspector', active: showInspector, press: () => { setShowLayers(false); setShowInspector(!showInspector); } },
          ] : []),
          { icon: 'undo', label: 'Undo', press: undo, disabled: !history.canUndo }, { icon: 'redo', label: 'Redo', press: redo, disabled: !history.canRedo },
          ...(!narrow ? [{ icon: 'play' as const, label: 'Preview prototype', press: () => setPresenting(frame?.id ?? null), disabled: !frame }] : []),
          { icon: 'export', label: 'Export frame', press: () => setExporting(true), disabled: !frame }
        ]} />
      <View style={s.body}>

      {narrow && (showLayers || showInspector) && <Pressable accessibilityRole="button" accessibilityLabel="Close panel" onPress={() => { setShowLayers(false); setShowInspector(false); }} style={s.scrim} />}
      {leftVisible && <DesignSidebar doc={doc} pageId={page.id} openPage={openPage} addPage={addPage} renamePage={renamePage} frame={frame} selectedIds={selectedIds} narrow={narrow}
        width={sidebarWidth} resize={setSidebarWidth} maxHeight={winH * 0.72} select={selectLayer}
        openFrame={id => { setActiveFrameId(id); selectLayer(id); }} update={update} back={onBack}
        motion={openMotion} close={() => setShowLayers(false)} pick={pick} tool={tool} preset={addFramePreset}
        drop={(ids, targetId, position) => applyHierarchy(dropSelection(docRef.current, ids, targetId, position))}
        canDrop={(ids, targetId, position) => { const result = dropSelection(docRef.current, ids, targetId, position); return !result.error && !checkHierarchy?.(result.document); }}
        fallback={
      (
        <View style={[ui.panel, s.left, narrow && s.overlayLeft, narrow && { maxHeight: winH * 0.72 }]}>
          <View style={s.fileTabs}>
            <Text style={ui.panelTitle}>Layers</Text>
            <View style={{ flex: 1 }} />
            {narrow && <EditorButton label="Close layers" icon="x" iconOnly onPress={() => setShowLayers(false)} />}
          </View>
          <View style={s.searchBox}>
            <Icon name="search" size={13} color={t.color.textMuted} />
            <TextInput value={layerQuery} onChangeText={setLayerQuery} placeholder="Search layers…" placeholderTextColor={t.color.textMuted} style={s.searchInput} accessibilityLabel="Search layers" />
          </View>
          <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
            <View style={s.secRow}><Text style={s.secLabel}>Frames</Text><Pressable onPress={() => add('frame')} accessibilityLabel="Add frame"><Icon name="plus" size={15} color={t.color.textSecondary} /></Pressable></View>
            {frames.map((f) => (
              <Pressable key={f.id} onPress={() => { setActiveFrameId(f.id); selectLayer(f.id); }} style={[s.pageRow, activeFrameId === f.id && s.pageOn]}>
                <Text style={[s.pageText, activeFrameId === f.id && s.pageTextOn]} numberOfLines={1}>{f.name}</Text>
              </Pressable>
            ))}
            {frames.length === 0 && <Text style={s.muted}>No frames yet.</Text>}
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
                  <Icon name={l.name === 'Background' ? 'image' : iconFor(l.type)} size={14} color={primary ? t.color.text : sel ? t.color.text : t.color.textSecondary} />
                  <Text style={[s.layerName, sel && s.layerNameSel, primary && { color: t.color.text }]} numberOfLines={1}>{l.name}</Text>
                  <Pressable onPress={() => update(l.id, { visible: !l.visible })} accessibilityLabel={l.visible ? `Hide ${l.name}` : `Show ${l.name}`}><Icon name={l.visible ? 'eye' : 'eyeOff'} size={14} color={primary ? t.color.text : t.color.textSecondary} /></Pressable>
                  <Pressable onPress={() => update(l.id, { locked: !l.locked })} accessibilityLabel={l.locked ? `Unlock ${l.name}` : `Lock ${l.name}`}><Icon name={l.locked ? 'lock' : 'unlock'} size={11} color={primary ? t.color.text : l.locked ? t.color.text : t.color.textMuted} /></Pressable>
                </Pressable>
              );
            })}
            {layerQuery.trim().length > 0 && shownChildren.length === 0 && <Text style={s.muted}>No layers match “{layerQuery.trim()}”.</Text>}
            {selectedIds.length > 1 && <Text style={s.muted}>{selectedIds.length} layers selected · Delete/Duplicate/arrows act on all · Shift-click toggles</Text>}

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
      )
        } />}
      <View style={[s.center, { backgroundColor: page.background }]}>
        <DesignCanvas doc={doc} pageId={page.id} initialFit={initialFit} fitPageRequest={fitPageRequest} frame={frame} selectedIds={selectedIds} scale={renderScale} zoom={zoom} pan={pan} tool={tool}
          fitSelectionRequest={fitSelectionRequest} select={selectIds} change={applyDocument} begin={beginTransient} end={endTransient}
          setView={(nextZoom, nextPan) => { setZoom(nextZoom); setPan(nextPan); }}
          create={(kind, bounds, parentId) => {
            const count = docRef.current.layers.filter(l => l.type === kind && (kind === 'frame' || l.parentId === frame?.id)).length + 1;
            const layer = { ...createLayer(kind, count, kind === 'frame' ? null : parentId), pageId: page.id, ...(kind === 'frame' ? { fill: '#FFFFFF' } : {}), ...(kind === 'text' ? { textSizing: 'auto-height' as const } : {}), ...bounds };
            commit({ ...docRef.current, layers: [...docRef.current.layers, layer] });
            if (kind === 'frame') setActiveFrameId(layer.id);
            selectLayer(layer.id); setTool('move');
          }} fallback={
        <ScrollView contentContainerStyle={s.stage} showsVerticalScrollIndicator={false}>
          {frame && (
            <View style={s.frameMeta}>
              <Text style={s.frameLabel}>{frame.name}</Text>
              <Text onPress={fitToScreen} accessibilityRole="button" accessibilityLabel="Fit canvas" style={s.frameSize}>{frame.width} × {frame.height} · Fit</Text>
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
          {frame && children.length === 0 && <Text style={s.muted}>Choose Shape or Add Text in the toolbar to start this frame.</Text>}
          {selected && selected.type !== 'frame' && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, maxWidth: '96%' }} contentContainerStyle={s.contextBar}>
              <Text style={s.contextLabel} numberOfLines={1}>{selected.name}</Text>
              {alignmentOptions.map(option => <EditorButton key={option.value} label={option.label} icon={option.icon} iconOnly onPress={() => alignSelected(option.value)} disabled={selected.locked} />)}
              <View style={s.toolDivider} />
              <EditorButton label="Duplicate selected" icon="duplicate" iconOnly onPress={duplicate} />
              <EditorButton label={selected.locked ? 'Unlock selected' : 'Lock selected'} icon={selected.locked ? 'lock' : 'unlock'} iconOnly onPress={() => update(selected.id, { locked: !selected.locked })} />
              {selectedIds.length >= 3 && <><EditorButton label="Distribute horizontally" icon="distributeH" iconOnly onPress={() => distributeSelected('x')} /><EditorButton label="Distribute vertically" icon="distributeV" iconOnly onPress={() => distributeSelected('y')} /></>}
            </ScrollView>
          )}
        </ScrollView>
        } />
        <div className={`editor-canvas-dock${!narrow && winW - sidebarWidth - t.layout.rightPanel < 440 ? ' is-compact' : ''}`}>
          <DesignToolbar rememberedShape={rememberedShape} rememberedMove={rememberedMove} tool={tool} pick={pick} preset={addFramePreset}
            onSwitch={openMotion} switchDisabled={!frame} placeImage={() => requestImage()} />
        </div>
        {(notice || importing) && <div role="status" className="editor-notice">
          <span>{importing ? 'Importing image…' : notice}</span>
          {!importing && <EditorButton iconOnly icon="x" label="Dismiss message" onPress={() => setNotice('')} />}
        </div>}
      </View>
      {rightVisible && (
        <View style={[ui.panel, ui.floatingPanel, s.right, narrow && s.overlayRight, narrow && { maxHeight: winH * 0.72 }]}>
          <View style={ui.panelHeader}>
            <View style={ui.row}><View style={{ flex: 1 }}><SegmentedControl label="Inspector tabs" value={tab} onChange={setTab} variant="tabs"
              options={[{ value: 'design', label: 'Design' }, { value: 'prototype', label: 'Prototype' }]} /></View>
              {!narrow && canvasZoom}
              {narrow && <EditorButton label="Close inspector" icon="x" iconOnly onPress={() => setShowInspector(false)} />}
            </View>
          </View>
          {tab !== 'design' ? (
            <View style={s.soonPanel}>
              <Text style={s.soonTitle}>On tap</Text>
              <Text style={s.muted}>{selected && selected.type !== 'frame' ? `Choose the destination for ${selected.name}.` : 'Select a layer to link it to another frame.'}</Text>
              {selected && selected.type !== 'frame' && <ScrollView style={{ maxHeight: 240 }}>
                {[{ id: '', name: 'No destination' }, ...frames.filter(f => f.id !== frame?.id)].map(f =>
                  <Pressable key={f.id} accessibilityRole="button" accessibilityLabel={`Destination: ${f.name}`} onPress={() => update(selected.id, { prototypeTargetId: f.id || undefined })} style={s.pageRow}>
                    <Text>{(selected.prototypeTargetId ?? '') === f.id ? '✓  ' : ''}{f.name}</Text>
                  </Pressable>)}
              </ScrollView>}
              <Pressable disabled={!frame} accessibilityRole="button" onPress={() => setPresenting(frame?.id ?? null)} style={s.headBtn}><Text>Preview prototype</Text></Pressable>
            </View>
          ) : selected ? (
            <DesignInspector key={selected.id} canAlign={canAlign} inheritedLocked={layerState(doc, selected).locked && !selected.locked} layer={selected} count={selectedIds.length} update={updateSelection}
              positionControls={<ConstraintsControls doc={doc} selectedIds={selectedIds} update={update} />}
              selectedLayers={visibleLayers.filter(layer => selectedIds.includes(layer.id))} lockedCount={visibleLayers.filter(layer => selectedIds.includes(layer.id) && layerState(doc, layer).locked).length} flip={flipSelection}
              managed={selectedIds.reduce<{ position: boolean; width: boolean; height: boolean }>((axes, id) => { const layer = doc.layers.find(item => item.id === id); const managed = layer ? layoutManagedAxes(doc, layer) : axes; return { position: axes.position || managed.position, width: axes.width || managed.width, height: axes.height || managed.height }; }, { position: false, width: false, height: false })}
              layoutControls={<>
                <HierarchySection doc={doc} pageId={page.id} selectedIds={selectedIds} group={groupSelected} ungroup={ungroupSelected} frame={frameSelected} autoLayout={autoLayoutSelected} move={moveSelected} />
                <AutoLayoutSection doc={doc} selectedIds={selectedIds} update={update} begin={beginTransient} end={endTransient} />
                {selectedIds.length === 1 && selected.type === 'image' && <ImageSection layer={selected} disabled={layerState(doc, selected).locked || importing} replace={() => requestImage(selected.id)} update={updateSelection} begin={beginTransient} end={endTransient} />}
                <ComponentSection doc={doc} selectedIds={selectedIds} change={(next, ids) => { commit(next); if (ids) selectIds(ids); }}
                  goToMain={id => { const main = doc.layers.find(layer => layer.id === id); if (main?.pageId && main.pageId !== page.id) openPage(main.pageId); selectIds([id]); setFitSelectionRequest(value => value + 1); }} />
              </>}
              begin={beginTransient} end={endTransient} align={alignSelected} duplicate={duplicate} remove={remove} reorder={reorder} />
          ) : (
            <View>
              <InspectorSection title="Canvas">
                <PropertyField label="Canvas color hex" value={page.background} onFocus={beginTransient} onBlur={endTransient} onChange={updateBackground}
                  leading={<ColorSwatch value={page.background} label="Choose canvas color" begin={beginTransient} end={endTransient} change={updateBackground} />} />
              </InspectorSection>
            </View>
          )}
        </View>
      )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.12)', zIndex: 22 },
  toolDivider: { width: 1, height: 20, backgroundColor: t.color.dividerSoft, marginHorizontal: 3 },
  root: { flex: 1, backgroundColor: t.color.canvas, flexDirection: 'column' },
  header: { height: 56, backgroundColor: t.color.panel, borderBottomWidth: 1, borderColor: t.color.divider, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16 },
  backBtn: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  backGlyph: { fontSize: 16, color: t.color.text },
  headerTitle: { fontSize: 14, fontWeight: '600', color: t.color.text, maxWidth: 260 },
  menuRow: { height: 32, backgroundColor: t.color.sidebar, borderBottomWidth: 1, borderColor: t.color.divider, flexDirection: 'row', alignItems: 'center', gap: 64, paddingHorizontal: 16 },
  menuItem: { fontSize: 12, color: t.color.text },
  menuRight: { fontSize: 12, color: t.color.textSecondary },
  body: { flex: 1, flexDirection: 'row', minHeight: 0, padding: 0, gap: 0 },
  headBtn: { height: 32, borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: t.color.panel, minWidth: 88, alignItems: 'center' },
  headBtnText: { fontSize: 12, color: t.color.text, fontWeight: '500' },
  iconBtn: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  iconGlyph: { fontSize: 15, color: t.color.text },
  exportHead: { height: 32, backgroundColor: '#262626', borderRadius: 4, paddingHorizontal: 16, justifyContent: 'center', minWidth: 132, alignItems: 'center' },
  exportHeadText: { color: '#FFF', fontSize: 12, fontWeight: '500' },
  left: { width: 240, padding: 12 },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandHit: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  mark: { width: 22, height: 22, borderRadius: 4, backgroundColor: t.color.brand },
  logo: { fontSize: 14, fontWeight: '600', color: t.color.text },
  projRow: { marginTop: 12 },
  projNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  projName: { fontSize: 13, fontWeight: '600', color: t.color.text, flex: 1 },
  projSub: { fontSize: 11, color: t.color.textSecondary, marginTop: 2 },
  fileTabs: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  fileTabOn: { flex: 1, backgroundColor: '#262626', borderRadius: 4, height: 32, alignItems: 'center', justifyContent: 'center' },
  fileTabOnText: { fontSize: 12, fontWeight: '500', color: '#FFFFFF' },
  fileTab: { flex: 1, fontSize: 12, color: t.color.text, textAlign: 'center', borderWidth: 1, borderColor: t.color.divider, borderRadius: 4, height: 32, lineHeight: 30, backgroundColor: t.color.panel, overflow: 'hidden' },
  secRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, marginBottom: 6 },
  secLabel: { fontSize: 11, fontWeight: '500', color: t.color.textSecondary, letterSpacing: 0.4 },
  pageRow: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 7, marginTop: 4 },
  pageOn: { backgroundColor: t.color.field },
  pageText: { fontSize: 12, color: t.color.text },
  pageTextOn: { color: t.color.text, fontWeight: '600' },
  presetWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  preset: { backgroundColor: t.color.field, borderRadius: 6, paddingHorizontal: 8, height: 28, justifyContent: 'center' },
  presetText: { fontSize: 11, color: t.color.text, fontWeight: '500' },
  layerFrame: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 34, paddingHorizontal: 8, borderRadius: 6, marginTop: 4 },
  layerFrameText: { fontSize: 12, fontWeight: '600', color: t.color.text, flex: 1 },
  layerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 32, paddingHorizontal: 8, borderRadius: 4, borderWidth: 1, borderColor: 'transparent', marginTop: 4 },
  layerIndent: { marginLeft: 12 },
  layerSel: { backgroundColor: t.color.selected },
  layerPrimary: { backgroundColor: t.color.accentSoft, borderColor: t.color.divider },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: 7, paddingHorizontal: 10, height: 34, marginTop: 12, backgroundColor: t.color.field },
  searchInput: { flex: 1, fontSize: 12, color: t.color.text, outlineStyle: 'none' as never },
  overlayLeft: { position: 'absolute', left: 0, right: 0, bottom: 0, width: 'auto', zIndex: 25, elevation: 8, borderRadius: 0 },
  overlayRight: { position: 'absolute', left: 0, right: 0, bottom: 0, width: 'auto', zIndex: 25, elevation: 8, borderRadius: 0 },
  contextBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: t.color.panel, borderWidth: 1, borderColor: t.color.divider, borderRadius: 12, padding: 4, marginTop: 16, gap: 2 },
  contextLabel: { fontSize: 11, fontWeight: '500', color: t.color.textSecondary, maxWidth: 100, paddingHorizontal: 10 },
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
  quickAdd: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderColor: t.color.dividerSoft },
  quickBtn: { backgroundColor: t.color.field, borderRadius: 6, paddingHorizontal: 9, height: 30, justifyContent: 'center' },
  quickOff: { opacity: 0.45 },
  quickText: { fontSize: 11, color: t.color.text, fontWeight: '500' },
  muted: { fontSize: 11, color: t.color.textMuted, lineHeight: 16 },
  leftFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: t.color.divider, paddingTop: 10, marginTop: 8 },
  footZoom: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  footZoomText: { fontSize: 11, color: t.color.textSecondary },
  center: { flex: 1, minWidth: 0, minHeight: 0, overflow: 'hidden', borderRadius: 0 },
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
  frameMeta: { width: '92%', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  frameLabel: { fontSize: 12, color: t.color.textSecondary },
  frameSize: { fontSize: 11, color: t.color.textSecondary },
  artWrap: { alignItems: 'center', justifyContent: 'center' },
  stageNote: { fontSize: 11, color: t.color.textMuted, marginTop: 12 },
  dock: { flexDirection: 'row', backgroundColor: '#EBEBEB', borderWidth: 1, borderColor: t.color.divider, borderRadius: 16, padding: 5, gap: 4, justifyContent: 'center', maxWidth: '100%', boxShadow: '0 2px 6px rgba(0,0,0,0.06)' },
  tool: { width: 62, flexShrink: 1, minWidth: 36, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 11, gap: 4 },
  toolOn: { backgroundColor: t.color.accentSoft, boxShadow: '0 1px 3px rgba(0,0,0,0.12)' },
  toolLabel: { fontSize: 10, color: t.color.textSecondary },
  toolLabelOn: { color: t.color.text, fontWeight: '500' },
  right: { width: t.layout.rightPanel, borderWidth: 0, borderLeftWidth: 1 },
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
  soonPanel: { gap: 8, padding: 16 },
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
  fieldK: { flexShrink: 0, fontSize: 12, color: t.color.textSecondary, minWidth: 12 },
  fieldV: { width: 0, flex: 1, fontSize: 12, color: t.color.text, outlineStyle: 'none' as never },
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
