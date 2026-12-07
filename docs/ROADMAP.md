# Roadmap

## Current target

Unwritten Studio is a desktop web editor built with React and Vite and hosted as static files. Pages and frames share one world coordinate system across Design and Motion. A composition references its Design frame, with surrounding frames remaining visible. The current interface uses flat, adjoining panels, a plain canvas surface, and one drawing toolbar.

## Workflows implemented

| Area | Current behavior |
|---|---|
| Editing history | One project history across Design and Motion; a gesture and its derived updates form one undo step. History remains in the running application session. |
| Design precision | Mixed values for multi-selection, shared property edits, visible alignment guides, move/resize snapping, and Alt/Option bypass. |
| Auto layout | Horizontal/vertical stacks, gap, individual padding, cross-axis alignment, nested Fixed/Hug/Fill sizing, and saved computed geometry. |
| Reusable artwork | Main components, linked instances, field overrides, reset, detach, and stable instance/source IDs within a file. |
| Animation setup | Static Motion overrides, manual keys, visible Auto-key state, and making a property static at the playhead. |
| Timeline | Layer/property rows, key selection and box selection, group retiming, frame snapping, internal copy/cut/paste/duplicate, and keyboard edits. |
| Curves | Evaluator-based value graphs, segment easing, Bézier presets, pointer/keyboard handle editing, and numeric controls. |
| Delivery | SVG/PNG/JPEG stills, browser-generated GIFs with displayed output limits, and editable project JSON backup/import. |

The [editor guide](./EDITOR_WORKSPACE.md) explains the controls, shortcuts, persistence, and constraints. These are implemented workflows with explicit limits; they do not establish feature or file-format parity with other editors.

## Follow-up work

| Area | Remaining work | Acceptance check |
|---|---|---|
| Canvas structure | Drag reparenting between frames and clearer placement feedback. | Move a transformed subtree between frames, preserve its world appearance and IDs, and undo the move. |
| Layout | Wrap/grid, absolute-position exceptions, and intrinsic text sizing. | Reflow nested artwork after content changes without circular sizing or preview/export differences. |
| Components | Variants, exposed component properties, and shared libraries. | Change a source, retain intentional instance overrides, and preserve links through backup/import. |
| Motion compositing | Layer masks, nested compositions, and audio/video tracks. | Edit timing and composition structure, then compare evaluated preview frames with exported frames. |
| Video output | A browser-supported video encoding path with cancellation and explicit format limits. | Export the stated duration, dimensions, and rate; verify playback and error handling in supported browsers. |
| Rendering and collaboration | A complete 3D renderer and collaborative document editing require separate designs and implementations. | Define their rendering, synchronization, persistence, and conflict behavior before claiming support. |

Auto layout currently uses one-dimensional local boxes, and components use a local main/instance model. Animation curves are temporal easing controls. Current camera/light fields and perspective approximation are not production 3D rendering. Native Android/iOS development builds are not part of the active target.

## Verification

All seven domain check groups, lint, typecheck, and the production build passed. All four production-browser suites passed in Chromium on [Actions run 47748569896](https://github.com/palcchi/unwrittenstudio/actions/runs/47748569896), including shared canvas navigation, Design/Motion history, static and keyed values, direct timeline and curve editing, snapping, layout, reusable components, and reload. The current screenshots were inspected for the shared Motion canvas, curve editor, component controls, and auto-layout sizing. These desktop checks do not establish native or comprehensive mobile-browser support.

Run the commands in [AGENTS.md](../AGENTS.md) and the relevant scripts under `scripts/` before release. Record completed browser results and remaining issues in [QA_REPORT.md](./QA_REPORT.md).

## Historical planning context

Earlier plans targeted Expo and native Android/iOS builds, system pickers, and native video export. The project migrated to React/Vite web; those mobile milestones are historical context rather than current release requirements. Remaining React Native Web components are a transition layer. See [WEB_MIGRATION.md](./WEB_MIGRATION.md).

The December 6, 2026 reference-image pass used floating editor panels and recorded responsive screenshots. The later shared-page editor replaced those panels with adjoining surfaces and simplified tool placement. Historical QA captures describe their original build only.
