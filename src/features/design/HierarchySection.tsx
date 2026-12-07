import type { DesignDocument } from '../../domain/design/document';
import { pageLayers } from '../../domain/design/pages';
import { selectionRoots, layerState } from '../../domain/design/geometry';
import { canWrapSelection, canUngroupSelection, moveSelection } from '../../domain/design/hierarchy';
import { EditorButton, InspectorSection } from '../editor/EditorControls';
import { tokens as t } from '../../theme/tokens';

export function HierarchySection({ doc, pageId, selectedIds, group, ungroup, frame, autoLayout, move }: {
  doc: DesignDocument; pageId: string; selectedIds: string[];
  group: () => void; ungroup: () => void; frame: () => void; autoLayout: () => void;
  move: (parent: string | null) => void;
}) {
  const roots = selectionRoots(doc, selectedIds);
  if (!roots.length) return null;
  const disabled = roots.some(layer => layerState(doc, layer).locked);
  const canWrap = canWrapSelection(doc, selectedIds);
  const parent = roots.every(layer => layer.parentId === roots[0].parentId) ? roots[0].parentId ?? '' : '__mixed';
  const targets = pageLayers(doc, pageId).filter(layer => (layer.type === 'frame' || layer.type === 'group')
    && !moveSelection(doc, selectedIds, layer.id).error);
  return <InspectorSection title="Structure" action={<div style={{ display: 'flex', gap: 2 }}>
    <EditorButton iconOnly icon="group" label="Group selection" disabled={!canWrap} onPress={group} />
    <EditorButton iconOnly icon="ungroup" label="Ungroup selection" disabled={!canUngroupSelection(doc, selectedIds)} onPress={ungroup} />
    <EditorButton iconOnly icon="frame" label="Frame selection" disabled={!canWrap} onPress={frame} />
    <EditorButton iconOnly icon="layout" label="Auto layout selection" disabled={disabled} onPress={autoLayout} />
  </div>}>
    <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: t.color.textSecondary, fontSize: 12 }}>
      <span>Parent</span>
      <select aria-label="Move selection to container" value={parent} disabled={disabled}
        onChange={event => move(event.target.value || null)}
        style={{ minWidth: 0, flex: 1, height: 36, border: 0, borderRadius: 8, padding: '0 8px', background: t.color.field, color: t.color.text, font: 'inherit' }}>
        {parent === '__mixed' && <option value="__mixed" disabled>Mixed</option>}
        <option value="" disabled={!!moveSelection(doc, selectedIds, null).error}>Page</option>
        {targets.map(layer => <option key={layer.id} value={layer.id}>{layer.name}</option>)}
      </select>
    </label>
  </InspectorSection>;
}
