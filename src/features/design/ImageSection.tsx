import type { DesignLayer } from '../../domain/design/document';
import { EditorButton, InspectorSection, PropertyField } from '../editor/EditorControls';
import { tokens as t } from '../../theme/tokens';

type Props = { layer: DesignLayer; disabled?: boolean; replace: () => void; update: (patch: Partial<DesignLayer>, record?: boolean) => void; begin: () => void; end: () => void };

export function ImageSection({ layer, disabled, replace, update, begin, end }: Props) {
  if (layer.type !== 'image') return null;
  const image = layer.image;
  return <InspectorSection title="Image" action={<EditorButton label={image ? 'Replace image' : 'Choose image'} icon="image" iconOnly disabled={disabled} onPress={replace} />}>
    {image ? <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <img src={image.src} alt="" style={{ width: 36, height: 36, objectFit: 'cover', borderRadius: 6, background: t.color.field }} />
        <select aria-label="Image fit" value={image.fit} disabled={disabled} onChange={event => update({ image: { ...image, fit: event.target.value as 'cover' | 'contain' } })}
          style={{ flex: 1, minWidth: 0, height: 36, font: 'inherit', fontSize: 13, border: 0, borderRadius: 8, background: t.color.field, color: t.color.text, padding: '0 10px' }}>
          <option value="cover">Crop to fill</option><option value="contain">Fit image</option>
        </select>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        {(['X', 'Y'] as const).map(axis => <PropertyField key={axis} label={`Image focal ${axis} percent`} prefix={axis} value={image[`position${axis}`]} numeric disabled={disabled} onFocus={begin} onBlur={end}
          onChange={text => { const n = Number(text); if (text.trim() && Number.isFinite(n)) update({ image: { ...image, [`position${axis}`]: Math.max(0, Math.min(100, n)) } }, false); }} />)}
      </div>
    </div> : <button type="button" disabled={disabled} onClick={replace} style={{ width: '100%', height: 36, font: 'inherit', fontSize: 13, color: t.color.text, background: t.color.field, border: 0, borderRadius: 8, cursor: disabled ? 'default' : 'pointer' }}>Choose image</button>}
  </InspectorSection>;
}
