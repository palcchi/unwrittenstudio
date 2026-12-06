# Unwritten Studio — Visual Direction (Figma Source of Truth)

The edited Figma file is the only visual source of truth:
https://www.figma.com/design/e63iUkl3nLeV147oKdfbfp/Unwritten-Studio-—-Product-Design

- `4:10` — Home / Recents (1440×900)
- `6:2` — Design / Single selected (1440×900)
- `6:75` — Motion / Selected layer (1440×900)

Re-inspected via Figma MCP on 2026-12-04 for the visual-fidelity correction
pass. Rendered Figma chrome is near-neutral grayscale; any earlier
purple/blue/coral token system is superseded.

## Palette and type

- Text `#171717`; secondary `#525252`; muted `#737373`.
- Primary action / selected state `#262626` (white text); surfaces `#FFFFFF`;
  subtle sidebar/menu `#F8F8F8`; app/canvas `#F0F0F0`; borders `#D4D4D4`;
  selected/alt surface `#E5E5E5`.
- Timeline: unselected keyframes `#525252`, selected `#171717`, playhead
  `#171717` (1px). Selection handles: white fill, `#525252` stroke, with
  rotation stem/handle in Design.
- Danger `#B91C1C` / `#FEF2F2` only for destructive states.
- Typography is Inter: 11–12px UI text, 12px medium controls, 14px semibold
  panel titles, 16px section titles, 24px Home page title.
- Radius is 4px for fields, buttons, cards and panels; dividers are 1px.

## Layout targets

- Home: 240px `#F8F8F8` navigation rail (UNWRITTEN/STUDIO brand, workspace
  search, Recents/Starred/Drafts/All Projects/Shared Projects/Community,
  Workspace section, bottom profile). Main content starts at x=240: Recents
  header (24px) with Import Project (white) + New Project (`#262626`),
  1px divider, search/filter/sort/grid-list toolbar, Recent projects
  title/meta, 280×236 cards with 132px `#E5E5E5` previews, Project details
  panel below. No editorial hero.
- Design: 56px white header + 32px `#F8F8F8` menu row
  (File/Edit/View/Object/Text/Arrange/Resources/Help), 240px Layers panel,
  `#F0F0F0` canvas with 672×378-fit artboard, contextual toolbar and 64px
  creation toolbar, 272px inspector. Panels are flat with 1px dividers —
  no floating rounded cards.
- Motion: same 56+32 header/menu (Composition/Layer/Animation/Effects/
  Render), 240px composition/layers panel with eye+lock, viewer with safe
  areas, 272px Properties inspector (Transform, +Keyframe, interpolation,
  selected keyframe), and a timeline spanning the left+center width with
  Frame/Play/Loop/Snap transport, ruler, Position/Scale/Rotation/Opacity
  tracks, gray diamonds and a 1px playhead.
- Desktop 1440×900 first; narrower widths collapse panels to overlays.

## Assets and implementation

- `src/theme/tokens.ts` owns the grayscale tokens; legacy semantic names
  (`accent`, `purple`, `blueAction`, …) are aliases of the grayscale values.
- Starter content created by `createDesignDocument` matches the Figma
  artboard (`#E5E5E5` ground, `#171717` headline, `#525252` caption);
  pre-existing persisted projects keep their saved colors untouched.
- `src/theme/figmaAssets.tsx` maps local Figma SVGs; `src/theme/icons.tsx`
  remains the fallback icon set.

## Product UX (preserve)

- Home is a browser over real persisted projects; no fake projects.
  Starred/Shared/Community remain honest empty/soon states.
- One project connects editable Design layers to Motion compositions by
  stable source IDs; never flatten source layers. Deleted sources orphan —
  never delete — their compositions/keyframes.
- All editing interactions (drag/resize, keyframes, scrubbing, playback,
  undo/redo, import/export, persistence) are preserved.

## Verification

`npx tsc --noEmit`, `npx expo lint`, `npx expo export --platform web` pass.
Preview on port 8081 returns HTTP 200. Browser screenshot comparison at
1440×900 was NOT performed in this environment (no browser automation) —
do not claim pixel-perfect parity. See `docs/audit/QA_REPORT.md`.
