import { tokens as t } from './tokens';

const paths = {
  frame: 'M8 3v18 M16 3v18 M3 8h18 M3 16h18',
  motion: 'M3 5h18 M3 12h4 M15 12h6 M3 19h18 M11 8l4 4-4 4-4-4z',
  fitPage: 'M8 3H3v5 M16 3h5v5 M3 16v5h5 M21 16v5h-5 M7 8h4v8H7z M14 10h3v6h-3z',
  fitFrame: 'M8 3H3v5 M16 3h5v5 M3 16v5h5 M21 16v5h-5 M7 7h10v10H7z',
  zoom: 'M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0 M15 15l6 6 M7 10h6 M10 7v6',
  rect: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z',
  ellipse: 'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0', line: 'M4 20L20 4',
  text: 'M4 7V4h16v3 M12 4v16 M8 20h8',
  eye: 'M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12z M15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
  eyeOff: 'M3 3l18 18 M10 5c7-1 12 7 12 7s-1 3-4 5 M6 6c-3 2-4 6-4 6s3 7 10 7c2 0 3 0 5-1 M10 10a3 3 0 0 0 4 4',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3 M6 10h12v11H6z M12 14v3',
  unlock: 'M7 10V7a5 5 0 0 1 9-3 M6 10h12v11H6z M12 14v3',
  plus: 'M12 5v14 M5 12h14', minus: 'M5 12h14', x: 'M6 6l12 12 M18 6L6 18', check: 'M5 12l4 4L19 6',
  chevL: 'M15 5l-7 7 7 7', chevR: 'M9 5l7 7-7 7', chevD: 'M5 9l7 7 7-7', chevU: 'M5 15l7-7 7 7',
  play: 'M8 4l12 8-12 8z', pause: 'M8 4v16 M16 4v16', stop: 'M6 6h12v12H6z',
  skipBack: 'M5 5v14 M19 5l-10 7 10 7z', skipFwd: 'M19 5v14 M5 5l10 7-10 7z',
  clock: 'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0 M12 6v6l4 2',
  layers: 'M3 7l9-5 9 5-9 5z M3 12l9 5 9-5 M3 17l9 5 9-5',
  layout: 'M3 4h18v16H3z M9 4v16', grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  list: 'M9 5h12 M9 12h12 M9 19h12 M3 5h1 M3 12h1 M3 19h1',
  dots: 'M5 12h.01 M12 12h.01 M19 12h.01', sync: 'M20 8a8 8 0 0 0-14-3L3 8 M3 3v5h5 M4 16a8 8 0 0 0 14 3l3-3 M21 21v-5h-5',
  cube: 'M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10',
  diamond: 'M12 3l9 9-9 9-9-9z', star: 'M12 3l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  search: 'M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0 M15 15l6 6',
  pen: 'M3 21l2-7L16 3l5 5-11 11z M14 5l5 5 M5 14l5 5',
  image: 'M3 3h18v18H3z M3 16l6-6 7 7 3-3 2 2 M16 7h.01',
  hand: 'M8 12V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v5c0 4-2 7-6 7h-1c-2 0-4-1-5-3l-4-6a1.5 1.5 0 0 1 2-2z',
  comment: 'M21 4H3v14h5l4 4v-4h9z', move: 'M5 3l14 10-7 1-3 7z',
  help: 'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0 M9 8a3 3 0 0 1 6 0c0 3-3 2-3 5 M12 17h.01',
  external: 'M14 3h7v7 M21 3L10 14 M10 3H3v18h18v-7', draft: 'M5 3h10l4 4v14H5z M14 3v5h5 M8 12h8 M8 16h6',
  community: 'M15 7a3 3 0 1 0-6 0 3 3 0 1 0 6 0 M5 21v-4a7 7 0 0 1 14 0v4 M3 9a3 3 0 0 1 3-3 M21 9a3 3 0 0 0-3-3',
  undo: 'M9 5L4 10l5 5 M5 10h9a6 6 0 0 1 6 6v2', redo: 'M15 5l5 5-5 5 M19 10h-9a6 6 0 0 0-6 6v2',
  export: 'M12 15V3 M7 8l5-5 5 5 M4 15v5h16v-5',
  inspector: 'M3 4h18v16H3z M14 4v16 M17 8h2 M17 12h2',
  duplicate: 'M8 3h13v13 M3 8h13v13H3z', trash: 'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',
  alignLeft: 'M4 3v18 M8 7h12v3H8z M8 14h8v3H8z',
  alignCenterH: 'M12 3v18 M4 7h16v3H4z M7 14h10v3H7z',
  alignRight: 'M20 3v18 M4 7h12v3H4z M8 14h8v3H8z',
  alignTop: 'M3 4h18 M7 8h3v12H7z M14 8h3v8h-3z',
  alignCenterV: 'M3 12h18 M7 4h3v16H7z M14 7h3v10h-3z',
  alignBottom: 'M3 20h18 M7 4h3v12H7z M14 8h3v8h-3z',
  distributeH: 'M3 4v16 M21 4v16 M7 8h3v8H7z M14 8h3v8h-3z',
  distributeV: 'M4 3h16 M4 21h16 M8 7h8v3H8z M8 14h8v3H8z',
  flipH: 'M12 3v18 M3 6l6 6-6 6z M21 6l-6 6 6 6z',
  flipV: 'M3 12h18 M6 3l6 6 6-6z M6 21l6-6 6 6z',
  rotation: 'M4 10a8 8 0 1 1 1 8 M4 4v6h6', radius: 'M4 20V10a6 6 0 0 1 6-6h10 M4 14h6 M14 4v6',
};

export type IconName = keyof typeof paths;
export type IconProps = { name: IconName; size?: number; color?: string };
export function Icon({ name, size = 16, color = t.color.textSecondary }: IconProps) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden={true} focusable="false">
    <path d={paths[name]} stroke={color} strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}
