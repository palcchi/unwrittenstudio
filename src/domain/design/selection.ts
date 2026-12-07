import type { DesignLayer } from './document';

/** Undefined represents a mixed field. Numeric noise below a millionth should
 * not turn an otherwise identical inspector value into a Mixed placeholder. */
export function commonLayerValue<K extends keyof DesignLayer>(layers: DesignLayer[], key: K): DesignLayer[K] | undefined {
  if (!layers.length) return undefined;
  const first = layers[0][key];
  return layers.every(layer => {
    const value = layer[key];
    return typeof value === 'number' && typeof first === 'number'
      ? Math.abs(value - first) < 1e-6
      : Object.is(value, first);
  }) ? first : undefined;
}
