// Shared theme tokens — reconciled to the authoritative Figma file
// https://www.figma.com/design/e63iUkl3nLeV147oKdfbfp/Unwritten-Studio-—-Product-Design
// Frames 4:10 Home, 6:2 Design, 6:75 Motion (inspected via Figma MCP 2026-12-04).
// Figma chrome is near-neutral grayscale; keep semantic names as aliases so
// existing components converge without a rewrite. Distinct hues survive only
// inside user content (layer fills) and destructive states.
export const tokens = {
  color: {
    app: '#F0F0F0',
    panel: '#FFFFFF',
    sidebar: '#F8F8F8',
    canvas: '#F0F0F0',
    divider: '#D4D4D4',
    dividerSoft: '#E5E5E5',
    text: '#171717',
    textSecondary: '#525252',
    textMuted: '#737373',
    // Primary action / selected state in Figma is near-black #262626.
    accent: '#171717',
    blueAction: '#262626',
    accentSoft: '#E5E5E5',
    accentBorder: '#D4D4D4',
    accentText: '#171717',
    brand: '#262626',
    brandSoft: '#E5E5E5',
    coral: '#262626',
    purple: '#262626',
    purpleSoft: '#E5E5E5',
    purpleBorder: '#D4D4D4',
    purpleText: '#171717',
    eyebrow: '#525252',
    caption: '#525252',
    stage: '#E5E5E5',
    stageSoft: '#F8F8F8',
    // Figma timeline: unselected keyframes #525252, selected #171717.
    keyframe: '#525252',
    keyframeBorder: '#525252',
    playhead: '#171717',
    danger: '#B91C1C',
    dangerSoft: '#FEF2F2',
    field: '#FFFFFF',
    chip: '#F8F8F8',
    hover: 'rgba(23, 23, 23, 0.045)',
    pressed: 'rgba(23, 23, 23, 0.09)',
    thumbLavender: '#E5E5E5',
    thumbPeach: '#E5E5E5',
    thumbMint: '#E5E5E5',
    thumbCream: '#E5E5E5',
    gold: '#525252',
    green: '#525252',
    primary: '#262626',
    selected: '#E5E5E5',
  },
  layout: {
    header: 56,
    menu: 32,
    leftPanel: 240,
    rail: 240,
    rightPanel: 272,
    radiusField: 4,
    radiusButton: 4,
    radiusCard: 4,
  },
  space: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
  },
  type: {
    metadata: 11,
    panel: 11,
    control: 12,
    body: 12,
    section: 14,
    title: 24,
  },
} as const;

export type Tokens = typeof tokens;
