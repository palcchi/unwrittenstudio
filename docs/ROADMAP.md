# Roadmap

## Active web milestone

The current target is the web editor. The browser canvas now supports pointer-based drawing and selection, drag/resize, inline text editing, pan/zoom and history. Blue selection and fixed desktop panels follow the requested Figma direction.

Pages and multiple frames now render in one persistent world coordinate system per page, with backup-backed migration of legacy overlapping frames. The next canvas task is smart alignment guides and snapping. Drag reparenting across frames, Auto Layout and reusable components follow. The earlier mobile verification milestones below are historical planning context.

## Current visual milestone

The December 6 reference-image pass implements floating editor panels, a shared neutral toolbar, segmented tabs, a sectioned Design inspector and consistent line icons. Browser verification covers phone portrait/landscape, tablet and desktop. Captures and remaining device checks are in [QA_REPORT.md](./QA_REPORT.md).

## Available in the editor

Projects open directly into Design. Design and Motion share a project and the selected frame. Design supports shapes, text, layer ordering, frame duplication with content, and tap links between frames. Motion supports transform keyframes, easing, 2D transform parenting, and a color overlay. In the browser, export a still frame or an animated GIF and use project JSON for backup and transfer.

## Next milestones

| Priority | Outcome | Acceptance check |
|---|---|---|
| 1 | Verify the phone workflow in Android and iOS development builds | Create a project, edit and animate a layer, force-close the app, reopen it, share a file and import a backup using the system picker. Check the inspector and timeline with the keyboard open and in both orientations. |
| 2 | Make repeated Design edits faster with reusable components | Create a component with two instances, change the source, keep an instance override and preserve both after reopening. |
| 3 | Give animators direct curve editing and layer masks | Drag a Bézier handle, scrub the result, apply a mask and compare the preview with rendered frames. |
| 4 | Nest compositions and introduce audio/video tracks | Reuse a composition in another timeline, import a clip, trim it and keep timing after a project round trip. |
| 5 | Deliver native video export | Encode a file with the composition’s duration and frame rate, test playback on both platforms, and exercise cancellation and error handling. |

Production-quality Classic 3D rendering and collaborative editing require separate implementation and verification. Current test results are recorded in [QA_REPORT.md](./QA_REPORT.md).
