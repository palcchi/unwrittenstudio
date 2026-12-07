import type { CSSProperties, KeyboardEvent } from 'react';
import type { DesignDocument, DesignLayer } from '../../domain/design/document';
import { ImageArtwork, TextArtwork } from '../editor/LayerArtwork';

/** The same parent-local hierarchy as the editor, without editor handles.
 * Interaction bubbles through non-interactive children to a linked container. */
export function PrototypeFrame({ doc, frame, scale, navigate }: {
  doc: DesignDocument; frame: DesignLayer; scale: number; navigate: (id: string) => void;
}) {
  const children = new Map<string, DesignLayer[]>();
  for (const layer of doc.layers) {
    if (!layer.parentId) continue;
    const siblings = children.get(layer.parentId) ?? [];
    siblings.push(layer); children.set(layer.parentId, siblings);
  }
  const destinations = new Set(doc.layers.filter(layer => layer.type === 'frame').map(layer => layer.id));
  const render = (layer: DesignLayer, owner: DesignLayer, ancestors: Set<string>, root = false): React.ReactNode => {
    if (!layer.visible || ancestors.has(layer.id) || ancestors.size > 50) return null;
    const nextOwner = layer.type === 'frame' ? layer : owner;
    const path = new Set(ancestors).add(layer.id);
    const target = layer.prototypeTargetId && destinations.has(layer.prototypeTargetId) ? layer.prototypeTargetId : undefined;
    const textScale = layer.renderAtFitScale ? nextOwner.width / 672 : 1;
    const style: CSSProperties = {
      position: 'absolute', left: root ? 0 : layer.x, top: root ? 0 : layer.y,
      width: layer.width, height: layer.height, boxSizing: 'border-box',
      transform: root ? undefined : `rotate(${layer.rotation}deg) scale(${layer.scaleX},${layer.scaleY})`,
      opacity: layer.opacity, borderRadius: layer.type === 'ellipse' ? '50%' : layer.cornerRadius,
      background: layer.type === 'text' || layer.type === 'group' ? 'transparent' : layer.fill,
      border: `${layer.strokeWidth}px solid ${layer.stroke}`,
      overflow: layer.type === 'frame' && layer.clip ? 'hidden' : 'visible',
      cursor: target ? 'pointer' : undefined,
    };
    const activateKey = (event: KeyboardEvent<HTMLDivElement>) => {
      if (target && event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault(); event.stopPropagation(); navigate(target);
      }
    };
    return <div key={layer.id} data-prototype-layer={layer.id} style={style}
      role={target ? 'button' : undefined} tabIndex={target ? 0 : undefined}
      aria-label={target ? `Activate ${layer.name}` : `Preview layer ${layer.name}`}
      onKeyDown={activateKey} onClick={target ? event => { event.stopPropagation(); navigate(target); } : undefined}>
      <ImageArtwork layer={layer} />
      {layer.type === 'text' && <TextArtwork layer={layer} textScale={textScale} />}
      {layer.label && <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        textAlign: 'center', fontFamily: 'Inter, sans-serif', fontSize: (layer.labelFontSize ?? 16) * textScale,
        fontWeight: Number(layer.labelFontWeight ?? 600), color: layer.labelFill ?? '#fff', pointerEvents: 'none' }}>{layer.label}</span>}
      {(children.get(layer.id) ?? []).map(child => render(child, nextOwner, path))}
    </div>;
  };
  return <div aria-label={`Prototype frame ${frame.name}`} style={{ position: 'relative', flexShrink: 0, width: frame.width * scale, height: frame.height * scale, overflow: 'hidden' }}>
    <div style={{ position: 'absolute', width: frame.width, height: frame.height, transform: `scale(${scale})`, transformOrigin: '0 0' }}>
      {render(frame, frame, new Set(), true)}
    </div>
  </div>;
}
