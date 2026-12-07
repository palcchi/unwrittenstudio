import type { CSSProperties } from 'react';
import type { DesignDocument } from '../../domain/design/document';
import { componentContext, detachComponentInstance, insertComponentInstance, makeComponent, resetComponentOverrides } from '../../domain/design/components';
import { layerState } from '../../domain/design/geometry';
import { tokens as t } from '../../theme/tokens';
import { Icon } from '../../theme/icons';
import { EditorButton, InspectorSection } from '../editor/EditorControls';

export type ComponentSectionProps = {
  doc: DesignDocument;
  selectedIds: string[];
  change: (next: DesignDocument, selectedIds?: string[]) => void;
  goToMain: (id: string) => void;
};

/** Local reusable artwork, exposed where the selection is being edited. */
export function ComponentSection({ doc, selectedIds, change, goToMain }: ComponentSectionProps) {
  if (selectedIds.length !== 1) return null;
  const context = componentContext(doc, selectedIds[0]);
  if (!context) return null;
  const disabled = layerState(doc, context.root).locked;
  const insert = () => {
    const result = insertComponentInstance(doc, context.root.id);
    if (result.instanceId) change(result.doc, [result.instanceId]);
  };
  return <InspectorSection title={context.kind === 'instance' ? 'Instance' : 'Component'} action={
    <div style={styles.actions}>
      {context.kind === 'ordinary' ? <EditorButton label="Make component" title="Make component — reuse this artwork and keep instances in sync" icon="diamond" iconOnly disabled={disabled}
        onPress={() => change(makeComponent(doc, context.root.id))} />
        : context.kind === 'main' ? <EditorButton label="Insert instance" icon="plus" iconOnly onPress={insert} disabled={disabled} />
          : <>
            <EditorButton label="Go to main component" icon="external" iconOnly disabled={!context.main}
              onPress={() => { if (context.main) goToMain(context.main.id); }} />
            <EditorButton label="Reset overrides" icon="undo" iconOnly disabled={disabled || !context.overriddenLayers}
              onPress={() => change(resetComponentOverrides(doc, context.root.id))} />
            <EditorButton label="Detach instance" title="Detach instance — keep its appearance and edit independently" icon="unlink" iconOnly disabled={disabled}
              onPress={() => change(detachComponentInstance(doc, context.root.id))} />
          </>}
    </div>
  }>
    {context.kind === 'ordinary' ? null : <div style={styles.content} data-component-context={context.kind}>
      <div style={styles.name} title={context.kind === 'main' ? 'Main component' : context.main?.name ?? context.root.name}>
        <Icon name="diamond" size={18} color="#8050C6" />
        <span style={styles.nameText}>{context.kind === 'main' ? 'Main component' : context.main?.name ?? context.root.name}</span>
        {context.kind === 'main' && <span style={styles.meta}>{context.instances} {context.instances === 1 ? 'instance' : 'instances'}</span>}
      </div>
      {context.kind === 'instance' && <span style={styles.meta}
        title="Properties follow the main component. Editing the instance structure detaches it.">
        {context.overriddenLayers ? `${context.overriddenLayers} ${context.overriddenLayers === 1 ? 'layer overridden' : 'layers overridden'}` : 'Linked to main'}
      </span>}
    </div>}
  </InspectorSection>;
}

const styles: Record<string, CSSProperties> = {
  content: { display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 },
  name: { display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, minHeight: 36, padding: '0 10px', borderRadius: 8, background: t.color.field, fontSize: 13, fontWeight: 500, color: t.color.text },
  nameText: { flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  actions: { display: 'flex', alignItems: 'center', gap: 4 },
  meta: { flexShrink: 0, fontSize: 11, lineHeight: '16px', color: t.color.textMuted, fontWeight: 400 },
};
