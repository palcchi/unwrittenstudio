# QA Report

## Precision and animation workflows — December 7, 2026

Verified the production React/Vite build at its `/unwrittenstudio/` hosting path in Chromium. [Actions run 47748569896](https://github.com/palcchi/unwrittenstudio/actions/runs/47748569896) passed on implementation commit `852a37af9eb31d55b1dfc675f67924ea429766b1`. The later documentation-only update records these results.

Local and CI lint, typecheck, all seven domain groups, and production build passed. The browser runner exercised four independent suites against one production preview server, retained failure/success captures, and returned their combined status.

| Workflow | Verified result |
|---|---|
| Shared canvas and navigation | Two frames remain on one page, source selection preserves the camera, negative-coordinate pan clips only at the viewport, and Space-drag returns without changing artwork. Design/Motion retain the page view and per-composition playhead. Hash-route reloads and missing-project recovery pass. |
| Shared editing history | A Design geometry edit and a Motion static-value edit can be undone and redone in order from either workspace. Source geometry and IDs remain intact. |
| Static/manual/auto-key | A static edit creates no track; an explicit diamond starts a track; animated properties record at the playhead; Auto-key starts a previously static property. Editing the same frame preserves its ID and easing. Starting a field edit pauses playback. |
| Selection safety | Choosing a different Design source before returning to Motion clears unrelated remembered key selection. Delete does not affect keys on the previous source. |
| Timeline | Shift and marquee selection, multi-key retiming, relative spacing, frame snapping, one-step undo, Escape/Ctrl+Z cancellation, keyboard nudging, copy/paste, and deletion pass. |
| Curves | Presets, pointer-handle editing and numeric handle inputs update the evaluated graph. A multi-event gesture is one undo step; Escape restores the curve. Making a property static retains its evaluated value and can be undone. Loop off stops at the end. |
| Multi-selection and precision | Mixed geometry/fill values render correctly. Shared fill preserves rich text. A painted alignment guide corresponds to saved snapped geometry. Alt bypass, pointer cancellation, and gesture undo pass. |
| Auto layout | Gap/padding, Hug/Fill constraints, disabled managed fields, one-step undo, removal preserving geometry, and persistence after reload pass. |
| Components | Main/instance creation, source text/style/geometry propagation, local overrides, repeated child-drag previews, Escape restoring the baseline, reset, component-aware duplication, detach, shared undo/redo, and reload pass. |
| Export and persistence | Existing frame SVG download, page membership, finite numeric edits, inherited visibility/locks, layout/component metadata and stable Motion source IDs remain covered. |

The existing canvas suite and Design/component workflow suites used 1440 × 900. The animation workflow suite used 1440 × 1000. The suites completed without page exceptions or console errors. Current artifact screenshots include shared Design/Motion frames, Mixed values, snapping, auto-layout sizing, components, timeline, and curve editing; their archive is attached to the run. Shared Motion, curve, component, and auto-layout screenshots were visually inspected.

The initial browser run exposed a Space-drag regression when a sidebar button retained focus. Restoring canvas Space handling fixed it. Browser assertions were also corrected to check actual selection rather than an unsupported legacy ARIA mapping, painted SVG strokes rather than zero-width line boxes, and atomically measured post-fit pointer targets. Shared controls now provide direct web ARIA selected/pressed/expanded states. The final run includes all of these corrections.

Reproduce with `npm run lint`, `npm run typecheck`, `npm run test:domain`, `VITE_BASE_PATH=/unwrittenstudio/ npm run build`, and `VITE_BASE_PATH=/unwrittenstudio/ npm run test:preview` after installing Chromium through Playwright. The browser fixtures use isolated contexts and do not modify a user's browser projects. The feature guide and current boundaries are in [EDITOR_WORKSPACE.md](./EDITOR_WORKSPACE.md).

The entries below describe historical builds and their original test environments.

## Pages and shared canvas — December 6, 2026

Tested the actual web application in Chromium, including the exported production build. The current target is web.

| Exercise | Actual result |
|---|---|
| New project and frames | Empty Page 1; drew two root frames on the same canvas. Both remain visible, and selecting either leaves the camera unchanged. |
| Parent movement and undo | Dragging a frame moved its rendered child by the same pixel delta. Child local coordinates stayed unchanged. One undo restored the frame movement. |
| Pages and tree | Created/renamed a second page, drew a free root shape there, switched back and restored its previous viewport. Independent frame collapse and ancestor-preserving search passed. |
| Fit and export | Shift+2 enlarged the selected frame; Shift+1 fitted both frames. Export produced an actual SVG download for the current source frame. |
| Motion and reload | Selecting Frame 1 opened its linked composition. Returning to Design, changing page and reloading retained the chosen page. |
| Page state and clipboard | Per-page background color, undo/redo, undo page creation and pasting a former child into a page without a frame passed. |
| Visibility and locking | Hiding a frame hid its descendants. A child of a locked frame had no active resize handles. Unlocking restored them. |
| Geometry editing | Southeast resize and undo passed. A temporary minus sign in X preserved finite geometry; -12.5 committed correctly and undo restored the prior position. |
| Migration/domain | `node scripts/check-design-pages.cjs` passed raw-save backup, overlap placement, stable IDs/children/tracks/SVG and idempotence. Frame world movement left synchronization/exports unchanged. Rotated/flipped parent inverse/delta math and selection ancestor deduplication passed. |
| Layout | 1920×1080, 1440×900, 1024×768 and 390×844: sidebar/tool drawer, inspector tabs and viewport bounds passed, without page exceptions or console errors. |
| Gates | `npx tsc --noEmit`, `npx expo lint`, `npx expo install --check`, `git diff --check` and the production web export passed. |

The first expanded browser scenario exposed history storing the next snapshot during deferred updates. Capturing the predecessor before scheduling history fixed it. A first production reload check also exposed the conflict between old frame and new page parameters; explicit page precedence and clearing the stale frame corrected it. The final production scenario passed these cases.

Actual captures: [shared frames and selected child](./audit/screenshots/pages-shared-canvas-web.png), [1024 px tools/inspector](./audit/screenshots/pages-layout-1024.png), [390 px inspector](./audit/screenshots/pages-layout-390.png).

Reproduce domain checks with `node scripts/check-design-pages.cjs`. `scripts/check-web-pages.cjs` requires an external Playwright runtime and Chromium. Configure `PLAYWRIGHT_MODULE` to that module's absolute path, `CHROMIUM_PATH` to the browser executable and `URL` to the running app (default localhost:8081). It uses an isolated browser context and writes captures under the system temporary directory, leaving user browser storage untouched.

Not established: full Figma parity, snapping/guides, drag reparenting, page duplication/deletion/reordering, Auto Layout/component instances, stress performance or native runtime behavior. Existing historical rows below refer to their original build, including the previous single-frame limitation, now replaced by this milestone.

## Sidebar and color refinement, December 6 at 08:29 UTC

Official Figma navigation and properties screenshots were inspected before this pass. The final production web build passed the sidebar scenario and the existing menu/export/Motion regression scenario.

| Exercise | Actual result |
|---|---|
| Tools panel | Selected Rectangle and Text from the rail's Tools panel and created both on the canvas. |
| Layer controls | Visibility toggled without losing the current selection. Lock disabled inspector editing and Unlock restored it. |
| Rename, search and collapse | Double-click rename committed on Enter. Find filtered the tree. Collapse/expand hid and restored child rows. |
| Sidebar sizing | A 70 px pointer drag changed panel width by 70 px. Keyboard ArrowLeft reduced it by 16 px. |
| Color and inspector | Fill and Stroke pickers wrote their actual colors. Width changed to 260. Values survived reload. |
| Canvas background | Canvas color changed the document background. Undo restored its previous value. |
| Layout | Tabs and viewport bounds passed at 1440, 1024 and 390 px widths. Selected inspector tabs were visually checked after fixing overlapping tab widths. |
| Regressions | Copy/paste, undo/redo, grouped tools, fit controls, layer ordering, SVG export and Motion menus passed on the production build. |
| Gates | TypeScript, Expo lint, whitespace checks and the production web export passed. Completed production scenarios had no page exceptions or console errors. |

The first integration had a JSX syntax error in the retained platform fallback, caught by TypeScript and corrected. Screenshot inspection exposed overlapping inspector tabs, corrected with minimum tab widths. The final production build passed after these corrections.

Captures show the [File sidebar and inspector](./audit/screenshots/figma-sidebar-file.png) and [Tools sidebar](./audit/screenshots/figma-sidebar-tools.png). This web pass adapts the Figma rail to the supported File/Tools/Motion workflows. Native fallback interaction remains unverified.

## Menus and grouped toolbar, 2026-12-06

The final production web build passed these Chromium scenarios.

| Exercise | Actual result |
|---|---|
| Grouped shape menu | Chose Ellipse, drew it on the canvas and reused the remembered Ellipse tool. Select/Pan switching passed. |
| Edit commands | Copy/paste created another layer. Undo removed the copy and redo restored it. Paste was disabled before a document copy existed. |
| Menu switching | Switching directly between Edit and View left one popup open. Arrow navigation and Escape restored focus without clearing the canvas selection. |
| View commands | Fit selection enlarged the selected layer in the viewport. Fit frame restored the original frame view. |
| Arrange commands | Bring forward was disabled at the top of the sibling order. Send backward changed that order. |
| Export | File → Export frame generated an SVG download. |
| Motion | Playback → Play/Pause and View → Fit preview operated on the existing timeline/viewer. |
| Responsive bounds | Menu bounds and keyboard End/Enter passed at 1024, 1440 and 390 px widths. The document stayed within each viewport. |
| Gates | TypeScript, Expo lint, whitespace checks and the final production web export passed. No page exceptions or console errors in the main production scenario. |

Testing caught and corrected a narrow-screen popup width calculation and a production focus timing issue. The first focus correction had a syntax error caught by the build/type checks. The final exported build passed both the complete menu scenario and the three-width scenario.

Captures show the [grouped toolbar](./audit/screenshots/grouped-toolbar-web.png) and [shape dropdown](./audit/screenshots/grouped-shape-menu-web.png). Native fallback interaction was outside this web-focused verification.

## Web canvas and blue UI pass, 2026-12-06

The active target is web. This pass introduces a browser pointer-event canvas while retaining the existing project document, history and Motion links.

| Exercise on the production web build | Actual result |
|---|---|
| Draw rectangle and ellipse with the pointer | Passed. Geometry reflects the pointer position and drawn dimensions. |
| Drag, undo and redo | Passed. One undo reversed the drag and redo restored it. |
| Resize using selection handles | Passed for the southeast handle. Eight handles are available. Rotated and flipped resizing needs broader coverage. |
| Shift-select and align multiple layers | Passed. The selection aligned to a shared left edge. |
| Multi-layer inspector edit | Passed. Setting width to 250 updated both selected shapes. |
| Space-drag and Ctrl-wheel | Passed. Space moved the viewport by the expected pixel distance and Ctrl-wheel changed its scale. |
| Inline text | Passed. Double-click, type and blur updated the actual text document. |
| Marquee and viewport shortcuts | Passed. Marquee selected all three layers. Fit-selection and fit-frame shortcuts completed. |
| Reopen | Passed. Shapes and edited text survived reload. |
| Diagonal line | Passed. A diagonal gesture produced a 45-degree, 2 px line. |
| Design to Motion | Passed. The linked composition accepted X keyframes at 100 and 200, returned 100 at the start and exported SVG. |
| Browser diagnostics | No page exceptions or console errors on the completed production run. |
| Desktop viewports and select-all | Ctrl+A, Escape and layout bounds passed at widths 1024, 1440 and 1920. |
| Final checks | TypeScript, Expo lint, whitespace checks and production web export passed. |

The first inline-edit test exposed pointer capture redirecting double-click events to the viewport. Hit testing now runs at the viewport. A conflicting CSS font shorthand/line-height warning was corrected. A development run restarted during formatting and was rerun after source changes settled.

Current capture is available at [web canvas with blue selection](./audit/screenshots/figma-blue-web-canvas.png).

The canvas currently displays one chosen frame at a time. Simultaneous multi-frame editing, smart snapping and reusable component instances remain incomplete. This pass does not establish full Figma feature parity.

## Reference UI pass, 2026-12-06 at 07:43 UTC

The latest request narrowed this pass to the six attached visual references. Design uses shared inspector sections, light property fields, segmented controls, original line icons, floating panels and a compact tool dock. Motion uses the same surfaces and controls.

| Check | Actual result |
|---|---|
| Browser sizes | Passed at 1440 × 900, 1024 × 768, 390 × 844, 360 × 780 and 844 × 390. Each viewport opened Design and Motion. The document stayed within the viewport and the export button remained reachable. |
| Inspector edits | Layer name, width 260, corner radius 12 and signed decimal position input worked. Focused fields displayed their focus border. |
| Panel interactions | Design and Motion sheets opened and closed using their own controls. The backdrop closed the Design sheet. |
| Editing regression | Undo/redo worked. Two keyframes, playback, reload and stored layer dimensions passed at every tested viewport. |
| Browser diagnostics | No page exceptions or console errors during the five-size development-browser test. |
| Export regression | Prototype navigation and SVG, PNG, JPEG and GIF downloads passed in the first reference-style production build. |
| TypeScript and lint | Passed after the UI and sheet corrections. |
| Final production export | Completed for web, Android and iOS. The export produced an HTML entry and both native Hermes bundles. |

One issue found during testing was the Motion backdrop intercepting touches on its nested layer sheet. The sheet now renders alongside the backdrop. A development-browser warning from an empty text child and an unsupported SVG accessibility property was also corrected. An initial preview attempt ran before the exported files were ready. The export was rerun and the preview was restarted after its files existed.

Actual captures are available for [Design desktop](./audit/screenshots/reference-design-desktop.png), [Motion desktop](./audit/screenshots/reference-motion-desktop.png), [mobile inspector](./audit/screenshots/reference-inspector-mobile.png) and [Motion mobile](./audit/screenshots/reference-motion-mobile.png).

These interaction tests ran in Chromium. Physical Android/iOS visual checks, software keyboard checks and touch performance remain unverified.

## Current verification, 2026-12-06

| Environment | Exercise | Result |
|---|---|---|
| Chromium, 390 × 844 | Create a blank project, add a rectangle, rename it, set its width to 150, open Motion, set X to 100 and 200 one frame apart, play, pause and reload | The layer width and both keyframes survived. The page fit the viewport without horizontal overflow. |
| Chromium, 1440 × 900 | Connect a layer on Frame 1 to Frame 2 and activate it in prototype preview. Open Frame 2 in Motion, switch to Frame 1 and reload | The prototype reached its destination. The inspector and reopened URL showed the chosen composition. |
| Browser exports | Apply a coral overlay to a moving layer and export SVG, PNG, JPEG and GIF | SVG included the selected fill and final position. PNG and JPEG decoded with the expected layer color. The 1-second GIF decoded to 15 frames with visible movement. |
| Project transfer | Star a project, reload, export a JSON backup, then import it into the same workspace | The star persisted. Both project records were accessible with distinct IDs. |
| Domain checks | Hidden animated parent, nested rotation and scale, reverse layer order, cycle prevention, exact hold boundary, frame-copy links and damaged import entries | Passed. Reordering and repeated sync preserved animation data. |
| Project gates | TypeScript, Expo lint and Expo production export | Web, Android and iOS JavaScript bundles built. |

Captured from the tested web build at [1440 × 900 in Design](./audit/screenshots/design-desktop.png) and [390 × 844 in Motion](./audit/screenshots/motion-mobile.png).

Physical-device and emulator verification is pending. The native checks still needed are SQLite after process restart, system pickers and sharing, touch gestures, software keyboard behavior and playback performance. Native video encoding and full 3D rendering remain on the roadmap.

## Historical checks, 2026-12-04

Date: 2026-12-04 · Directive §11 statuses: NOT STARTED · IN PROGRESS ·
IMPLEMENTED · VERIFIED · BLOCKED (IMPLEMENTED ≠ VERIFIED).

## Commands and actual results (Session 2)

| Check | Result | Status |
|---|---|---|
| `npx tsc --noEmit` | Pass (exit 0) | VERIFIED |
| `npx expo lint` | Pass (exit 0; 1 warning fixed during run) | VERIFIED |
| `npx expo export --platform web` | Pass; `dist/` written | VERIFIED |
| Node oracles `/tmp/verify-domain.cjs` | 22/22 pass (interpolation, sync/orphan, keyframes, Bezier, anchor, parenting, SVG, sanitize) | VERIFIED |
| Exported bundle grep (`Back Out`, `Distribute H`) | Present ×1 each | VERIFIED |
| Live server `curl localhost:8081` + dev bundle | HTTP 200; `PARENT (POSITION` present | VERIFIED (HTTP level) |
| Browser interaction/screenshots | Not run — no automation configured | IN PROGRESS (blocked by environment) |
| Android/iOS device tests | Not run — no dev build/emulator | BLOCKED |

Session-1 results (gates, 17 oracles, doctor 19/20) are in
[audit/QA_REPORT.md](./audit/QA_REPORT.md) and remain valid; code changed
since was re-gated above.

## Acceptance checklist (directive §14)

Professional browser ✓(IMPLEMENTED) · Design workspace ✓ · canvas ✓ ·
persistent frames/layers ✓ (web VERIFIED, native BLOCKED) · inspector ✓ ·
undo/redo ✓ · persistent documents ✓/BLOCKED · Design→Motion sync VERIFIED ·
timeline VERIFIED · keyframes VERIFIED · playback IMPLEMENTED ·
effects NOT STARTED · Classic 3D IN PROGRESS · export pipeline PARTIAL
(SVG/JSON VERIFIED; video BLOCKED) · Android/iOS BLOCKED · responsive
IMPLEMENTED (unverified on device) · data persistence ✓/BLOCKED · QA docs ✓.

The December 6 checks above supersede the historical browser status.
