# Design System

Authority: Figma file `e63iUkl3nLeV147oKdfbfp` frames `4:10` (Home), `6:2`
(Design), `6:75` (Motion), inspected via MCP. Single implementation source:
[src/theme/tokens.ts](../src/theme/tokens.ts) — screens must import tokens,
never redeclare hex values.

## Foundations (as rendered in Figma)

- Surfaces: app `#F0F0F0`, panel `#FFFFFF`, sidebar `#F8F8F8`.
- Text: `#171717` primary, `#525252` secondary, `#737373` muted.
- Dividers: `#D4D4D4` / soft `#E5E5E5`. Fields white on light panels.
- Primary action / selection: near-black `#262626` on white; selected rows
  `#E5E5E5`. **No purple identity, no gradients** (directive §7 + Figma).
  Semantic token names (`purple`, `blueAction`, `coral`…) remain only as
  aliases pointing at grays so components converge without a rewrite.
- Danger is the only functional hue: `#B91C1C` / `#FEF2F2`. User content
  (layer fills, thumbnails' artwork) may be colorful; chrome may not.
- Type: Inter 400–800 (`@expo-google-fonts/inter`), sizes 11–24 per tokens.
- Geometry: header 56, menu 32, left panel 240, right panel 272, radii 4.
  Dense editor layout; no oversized empty states in workspaces.

## Components and states

Property controls (`fieldBox`), chips, track rows, keyframe diamonds
(rotated squares; unselected `#525252`, selected `#171717`), playhead
`#171717`. Every control defines default/pressed/selected/disabled/active
via tokens (`hover`, `pressed`, `accentSoft`); iconography comes from
`assets/figma/` SVGs via `src/theme/figmaAssets.tsx` with `icons.tsx`
fallback. Reusable-component extraction (shared field/chip primitives across
Design/Motion) remains open refactoring — styles are token-driven but still
declared per workspace.

## Responsive rules

Desktop: three panels + timeline. Tablet (<1100/<900): panels compress.
Mobile: canvas-first with toggleable overlay panels (Layers/Comps/Inspector)
— functionality is never removed, only rehoused.
