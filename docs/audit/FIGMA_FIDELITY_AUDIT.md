# Figma Fidelity Audit

Source: `https://www.figma.com/design/e63iUkl3nLeV147oKdfbfp/Unwritten-Studio-—-Product-Design`
Re-inspected via Figma MCP on 2026-12-04 for the visual-fidelity correction
pass: frames `4:10` Home, `6:2` Design, `6:75` Motion (full node trees,
fills, typography and geometry). `docs/VISUAL_DIRECTION.md` now records the
same grayscale authority.

## Figma screens inspected

| Figma frame | Content | Role |
|---|---|---|
| `4:10` D / Home / Recents (1440×900) | 240px `#F8F8F8` nav, Recents 24px header, Import (white) + New Project (`#262626`), divider y80, search/filter row, 280×236 cards (132px `#E5E5E5` preview), Project details panel | Project browser spec |
| `6:2` D / Design / Single selected (1440×900) | 56px header + 32px menu (File/Edit/View/Object/Text/Arrange/Resources/Help), 240px Layers panel, 672×378 artboard on `#F0F0F0`, contextual + creation toolbars, 272px inspector with 112×32 property controls | Design spec |
| `6:75` D / Motion / Selected layer (1440×900) | 56px header + 32px menu (Composition/Layer/Animation/Effects/Render), 240px layers (eye+lock), 560×315 viewer + safe areas, 272px Properties inspector (Transform, +Keyframe, interpolation graph, selected keyframe), 1168×344 timeline (28px tracks, gray diamonds, 1px playhead `02:12`) | Motion spec |

## Correction pass (2026-12-04, this session)

Implemented — see `IMPLEMENTATION_LOG.md` for file-level detail:

- **Tokens**: `src/theme/tokens.ts` converged to Figma grayscale
  (`#171717`/`#262626`/`#FFFFFF`/`#F8F8F8`/`#F0F0F0`/`#D4D4D4`/`#E5E5E5`),
  4px radius, 56px header + 32px menu tokens. Legacy purple/blue/coral
  names remain only as grayscale aliases; no decorative gradients remain.
- **Home `4:10`**: oversized editorial hero removed. 240px rail with
  UNWRITTEN/STUDIO brand, workspace search, dark selected nav, Workspace
  section and bottom profile. Main toolbar (Search projects 400px, All
  types, Last edited, Grid/List), Recent projects title/meta, 280×236
  cards with 132px previews and single-line meta, Project details panel
  and Figma bottom copy. Real project data and all controls preserved;
  Export JSON kept as an extra functional secondary action.
- **Design `6:2`**: flat full-bleed layout — 56px header (back, project,
  local-draft status, undo/redo, zoom %, Open in Motion, dark Export),
  32px menu row, 240px Layers panel (dark Layers tab, search, pages,
  layers with eye+lock), `#F0F0F0` canvas with 672px-fit artboard,
  selection handles now include the Figma rotation stem/handle,
  contextual toolbar and creation toolbar (Select/Frame/Shape/Add
  Text/Image/Pan), 272px inspector with bordered 32px property fields.
- **Motion `6:75`**: 56px header (back, project · composition, save
  status, undo/redo, Design, Preview, dark Export), 32px menu row,
  240px composition/layers panel with functional layer search and
  eye+lock, 560px-wide viewer with safe areas, 272px Properties
  inspector (evaluator-backed Transform, dark +Keyframe, interpolation,
  selected-keyframe editor), timeline spanning left+center with
  Frame/Play/Loop/Snap transport, ruler, 28px property tracks, `#525252`
  diamonds (selected `#171717`) and a 1px `#171717` playhead.
- **Starter content**: new projects seed the Figma light artboard
  (`#E5E5E5`, dark headline); existing persisted projects are untouched.

## Remaining visual deltas (honest)

- **Screenshot verification: NOT VERIFIED.** No browser automation exists
  in this environment, so no 1440×900 screenshot diff was performed.
  Layout/colors/dimensions were matched from the Figma node data, not
  from rendered pixel comparison.
- Header right-side buttons differ in label set from Figma (Design uses
  Open in Motion instead of Preview/Save; Motion uses Design/Preview) —
  every shipped button is functional; no dead Figma labels were copied.
- Menu rows are visual labels only (no dropdown menus), as before.
- Easing graph is still the downloaded Figma SVG illustration, not a
  data-driven curve (see TECHNICAL_DEBT).
- Inspector grouping approximates Figma (Position/Layout/Appearance vs
  Figma Position/Size & constraints/Appearance/Typography/Fill/Effects/
  Export); all Figma-implied fields remain editable.
- Home cards are fixed 280px wide per the task spec; the Figma grid row
  (1136px, 24px gaps) can therefore show whitespace after the third card
  at exactly 1440px when few projects exist.
- Mobile/tablet layouts remain adaptive overlays, not matched Figma
  mobile frames.
