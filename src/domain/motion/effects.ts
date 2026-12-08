import type { MotionEffects } from './composition';

/** Deliberately small, deterministic effect stack shared by Motion preview
 * and SVG/GIF export. No remote resources or custom user CSS. */
export const EMPTY_EFFECTS: MotionEffects = { blur: 0, brightness: 100 };
export const EFFECT_PRESETS: { name: string; effects: MotionEffects }[] = [
  { name: 'Clean', effects: {} },
  { name: 'Soft shadow', effects: { shadow: { x: 0, y: 8, blur: 16, opacity: 0.22, color: '#1F2340' } } },
  { name: 'Glow', effects: { shadow: { x: 0, y: 0, blur: 18, opacity: 0.55, color: '#786CFF' }, brightness: 112 } },
  { name: 'Soft focus', effects: { blur: 4, brightness: 105 } },
];

export function isValidMotionEffects(value: unknown): value is MotionEffects {
  if (value === undefined) return true;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const fx = value as MotionEffects;
  if (fx.blur !== undefined && (!Number.isFinite(fx.blur) || fx.blur < 0 || fx.blur > 50)) return false;
  if (fx.brightness !== undefined && (!Number.isFinite(fx.brightness) || fx.brightness < 0 || fx.brightness > 300)) return false;
  if (fx.shadow !== undefined) {
    const s = fx.shadow;
    if (!s || typeof s !== 'object' || Array.isArray(s)) return false;
    if (!Number.isFinite(s.x) || !Number.isFinite(s.y) || Math.abs(s.x) > 1000 || Math.abs(s.y) > 1000
      || !Number.isFinite(s.blur) || s.blur < 0 || s.blur > 100
      || !Number.isFinite(s.opacity) || s.opacity < 0 || s.opacity > 1
      || !/^#[0-9a-fA-F]{6}$/.test(s.color)) return false;
  }
  return true;
}

const number = (v: number) => Math.round(v * 1000) / 1000;
function rgba(hex: string, opacity: number) {
  const c = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${number(opacity)})`;
}
export function motionEffectsCss(effects?: MotionEffects): string | undefined {
  if (!effects) return undefined;
  const filters: string[] = [];
  if (effects.blur) filters.push(`blur(${number(effects.blur)}px)`);
  if (effects.brightness !== undefined && effects.brightness !== 100) filters.push(`brightness(${number(effects.brightness)}%)`);
  if (effects.shadow && effects.shadow.opacity > 0)
    filters.push(`drop-shadow(${number(effects.shadow.x)}px ${number(effects.shadow.y)}px ${number(effects.shadow.blur)}px ${rgba(effects.shadow.color, effects.shadow.opacity)})`);
  return filters.length ? filters.join(' ') : undefined;
}
export function motionEffectsSvg(effects: MotionEffects | undefined, id: string): { defs: string; attribute: string } {
  if (!effects || !motionEffectsCss(effects)) return { defs: '', attribute: '' };
  const stages: string[] = [];
  let previous = 'SourceGraphic';
  if (effects.blur) {
    stages.push(`<feGaussianBlur in="${previous}" stdDeviation="${number(effects.blur)}" result="soft"/>`);
    previous = 'soft';
  }
  if (effects.brightness !== undefined && effects.brightness !== 100) {
    const slope = number(effects.brightness / 100);
    stages.push(`<feComponentTransfer in="${previous}" result="light"><feFuncR type="linear" slope="${slope}"/><feFuncG type="linear" slope="${slope}"/><feFuncB type="linear" slope="${slope}"/></feComponentTransfer>`);
    previous = 'light';
  }
  if (effects.shadow && effects.shadow.opacity > 0) {
    const s = effects.shadow;
    stages.push(`<feDropShadow in="${previous}" dx="${number(s.x)}" dy="${number(s.y)}" stdDeviation="${number(s.blur)}" flood-color="${s.color}" flood-opacity="${number(s.opacity)}"/>`);
  }
  const defs = `<defs><filter id="${id}" x="-200%" y="-200%" width="500%" height="500%" color-interpolation-filters="sRGB">${stages.join('')}</filter></defs>`;
  return { defs, attribute: ` filter="url(#${id})"` };
}
