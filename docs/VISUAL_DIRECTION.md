# Visual direction

## Current shared-canvas direction, December 6

The current pass corrects the Page/Frame distinction and tightens the web layout. Pages appear above a real Layers tree. The compact sidebar is 240 px wide, resizable from 208 to 360 px, with 28 px rows and File/Tools tabs in its header. The former 56 px navigation rail is removed to increase canvas space. This is a compact adaptation of familiar design-editor patterns, not pixel parity with the latest Figma UI.

The page canvas remains neutral #F5F5F5, frames are white, fields are #F5F5F5 and selection is blue. Frame names appear above each artboard, and all frames stay visible while selection changes. The grouped bottom toolbar remains. Shift+1 fits the page; Shift+2 fits selection. Captures are in QA_REPORT.md.

The document hierarchy follows the official [Figma sidebar guide](https://help.figma.com/hc/en-us/articles/360039831974-Explore-the-navigation-bar-and-left-sidebar). The inspected properties reference remains the official [properties panel guide](https://help.figma.com/hc/en-us/articles/360039832014-Design-prototype-and-explore-layer-properties-in-the-right-sidebar).

The earlier notes below describe preceding UI passes.

## Active direction, web editor

The latest request prioritizes web, Figma-style interaction and blue accents. The canvas uses a neutral gray workspace, fixed desktop side panels, blue selection outlines, resize handles and primary actions. Earlier reference-image notes below describe the preceding UI pass.

Draw tools create objects at the pointer location. V returns to selection, H selects pan, Space temporarily pans, the wheel pans and Ctrl/Cmd plus wheel zooms around the cursor. Shift-click extends selection. Shift+1 fits the page and Shift+2 fits selected layers. Double-click text to edit on the canvas.

The six images supplied on December 6 are the visual references for this UI pass. The existing Figma file informed the earlier implementation. The latest request prioritizes the attached images.

| Reference | Applied detail |
|---|---|
| `reference/IMG_3272.jpeg` | Neutral surfaces, white selected segments, understated borders and grouped appearance controls |
| `reference/IMG_3273.jpeg` | Inspector sections for layout, appearance, border and fill, gray property fields and clear visibility controls |
| `reference/IMG_3274.jpeg` | Floating tool dock, compact contextual toolbar and a subtle dotted canvas |
| `reference/IMG_3275.jpeg` | Light segmented navigation, fine line icons and restrained typography |
| `reference/IMG_3276.jpeg` | Detached layer and inspector panels with consistent spacing |
| `reference/IMG_3277.jpeg` | A coordinated viewer, inspector and timeline in Motion |

## Surfaces and controls

Use white panels on a light neutral canvas. Panel borders are subtle. Panels use a 12 px radius, property fields 8 px and the tool dock 16 px. Use small shadows for raised selected segments and the floating dock. Selected rows stay light with dark text. Color in the composition belongs to the artwork.

Use Inter with 11–13 px interface text, 12 px section headings and compact metadata. Use original SVG line icons with a consistent 1.65 stroke and rounded joins. Icon-only actions retain accessible labels.

Shared control definitions live in `src/features/editor/EditorControls.tsx`. The toolbar and inspector share segmented controls, buttons and neutral surface tokens. Property fields show a border on focus. Buttons expose pressed, hovered, selected and disabled states.

## Responsive layout

At 900 px and above, Design uses a 232 px Layers panel, the canvas, and a 296 px inspector. Motion adds its timeline below the layer panel and viewer. The header floats above the workspace.

Below 900 px, panels open as dismissible sheets. The header exposes the panel controls. The canvas and bottom tool dock remain the main editing surfaces. Timeline controls scroll horizontally when space is limited.

Screenshots and actual interaction results are recorded in `docs/QA_REPORT.md`.
