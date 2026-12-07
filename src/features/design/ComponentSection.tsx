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
  return <InspectorSection title="Component">
    <div style={styles.content} data-component-context={context.kind}>
      {context.kind === 'ordinary' ? <>
        <EditorButton label="Make component" icon="diamond" disabled={disabled}
          onPress={() => change(makeComponent(doc, context.root.id))} />
        <span style={styles.hint}>Reuse this artwork and keep its instances in sync.</span>
      </> : context.kind === 'main' ? <>
        <div style={styles.name}><Icon name="diamond" color="#8050C6" /><span>Main component</span></div>
        <span style={styles.hint}>{context.instances} linked {context.instances === 1 ? 'instance' : 'instances'} in this file.</span>
        <EditorButton label="Insert instance" icon="plus" onPress={insert} disabled={disabled} />
      </> : <>
        <div style={styles.name}><Icon name="diamond" color="#8050C6" /><span>{context.main?.name ?? context.root.name}</span></div>
        <span style={styles.hint}>{context.root.id !== selectedIds[0] ? 'Part of an instance. ' : 'Instance. '}
          {context.overriddenLayers ? `${context.overriddenLayers} ${context.overriddenLayers === 1 ? 'layer has' : 'layers have'} overrides.` : 'Properties follow the main component.'}</span>
        <EditorButton label="Go to main component" icon="external" disabled={!context.main}
          onPress={() => { if (context.main) goToMain(context.main.id); }} />
        <div style={styles.actions}>
          <EditorButton label="Reset overrides" icon="undo" disabled={disabled || !context.overriddenLayers}
            onPress={() => change(resetComponentOverrides(doc, context.root.id))} />
          <EditorButton label="Detach instance" disabled={disabled}
            onPress={() => change(detachComponentInstance(doc, context.root.id))} />
        </div>
        <span style={styles.hint}>Structure follows the main. Editing its structure detaches this instance.</span>
      </>}
    </div>
  </InspectorSection>;
}

const styles: Record<string, CSSProperties> = {
  content: { display: 'flex', flexDirection: 'column', gap: 6 },
  name: { display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 500, color: t.color.text, overflowWrap: 'anywhere' },
  actions: { display: 'flex', flexWrap: 'wrap', gap: 3 },
  hint: { fontSize: 11, lineHeight: '16px', color: t.color.textMuted },
};
