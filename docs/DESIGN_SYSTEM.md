# Design system

## Current page and layer sidebar

The compact web sidebar combines File/Tools tabs above Pages and the Layers tree. It starts at 240 px and resizes from 208 to 360 px. This milestone removes the separate 56 px rail to free canvas space. It uses a familiar compact sidebar arrangement; it does not claim an exact reproduction of Figma's latest navigation bar.

Page rows and layer rows are 28 px high. Each container expands independently. Find retains ancestors of matching descendants. Layers use #E5F4FF selection and #007BE5 icon accents. Active tools and primary actions use #0D99FF with white icons. The canvas defaults to #F5F5F5; frames default to white, new shapes to #D9D9D9 with square corners, and new text to Inter 24/400. Existing artwork keeps its saved styling.

The inspector retains 32 px fields, 12 px section padding and 5 px radii. Numeric fields retain intermediate signs/decimal points locally and only write finite values to the document. Parent locks disable descendant geometry fields/handles. Alignment commands are disabled when there is no alignment target. Canvas color belongs to the current page.

## Grouped desktop controls

The current Design toolbar groups Select/Pan and Rectangle/Ellipse/Line into split controls. The main icon reuses the last chosen tool in each group. Frame and Text have independent buttons. A zoom menu includes Fit page and Fit selection.

Desktop application menus expose existing document operations. Popovers use DOM portals to avoid clipping by canvas/panel bounds. Pointer clicks outside dismiss the menu and continue to the clicked control. Keyboard navigation supports arrows, Home, End, Enter and Escape. Selected tools use the blue surface token. Disabled commands reflect selection/history state.

The paragraphs below describe the preceding reference-image pass.

The latest visual authority is the six image references supplied on December 6. Their mapping to the interface is in [VISUAL_DIRECTION.md](./VISUAL_DIRECTION.md).

## Foundations

| Element | Value |
|---|---|
| Canvas | `#F4F4F4` with subtle gray dots |
| Panel | `#FFFFFF` |
| Property field | `#F6F6F6` |
| Divider | `#E4E4E4`, soft divider `#ECECEC` |
| Text | `#171717`, secondary `#525252`, muted `#737373` |
| Selected row | `#EFEFEF` with dark text |
| Primary action | `#262626` with white text |
| Panel / field / dock radius | 12 / 8 / 16 px |
| Typography | Inter 400–800 |

`src/theme/tokens.ts` owns shared values. `src/theme/icons.tsx` contains original SVG line icons. `figmaAssets.tsx` preserves the previous icon import entry points.

## Shared controls

`EditorControls.tsx` provides `EditorButton`, `SegmentedControl`, `PropertyField` and `InspectorSection`. Buttons expose interaction states. Selected segments use a raised white surface. Focused fields receive a clear outline. Disabled fields retain their labels and values.

Design's inspector uses these controls for the existing document mutations. Motion shares the toolbar, segmented tabs and visual tokens. Canvas content, timeline markers and selection bounds continue to represent actual document data.
