# Unwritten Studio — Technical Architecture

## 1. Architecture goals
Build a landscape-first native creative workspace with dedicated Design, Motion, and Video environments with a stable document model, deterministic animation evaluation, a responsive composition renderer, and a separately validated export pipeline.

The three workspaces share a versioned project and asset foundation while retaining focused tools and inspectors. The UI must not own the project data model or rendering rules. Editor panels are views/controllers over shared project state.

## 2. Initial application layout
- Orientation: landscape-first; support both landscape directions.
- Portrait is a later responsive workspace mode, not the initial design target.
- Main workspace: top command bar, left project/layer context panel, central composition viewer, right contextual inspector, bottom timeline.
- On smaller phones, panels collapse into focused drawers/sheets while the viewer and timeline remain primary.
- On tablets, keep the side panels visible where space permits.

## 3. Proposed code boundaries
- app/: Expo Router routes and app-level navigation.
- src/features/home/: project launcher and recent projects.
- src/features/editor/: editor shell, panels, tools, selection and commands.
- src/features/timeline/: ruler, tracks, playhead, keyframe interaction.
- src/features/composition/: canvas viewport, selection overlays and renderer adapter.
- src/features/inspector/: contextual property controls.
- src/features/assets/: import and asset browser.
- src/features/export/: export settings, queue and progress.
- src/domain/project/: serializable project schema, validation and migrations.
- src/domain/timeline/: time units, keyframes, interpolation and evaluation.
- src/domain/commands/: undo/redo command model.
- src/engine/render/: renderer interfaces and Skia implementation when validated.
- src/engine/export/: platform export adapters and capability checks.
- src/storage/: SQLite metadata, project persistence and asset file management.
- src/state/: app/editor state stores and selectors.
- src/theme/: tokens, typography, spacing and component styles.
- src/shared/: reusable UI primitives and utilities.

## 4. Project document model
Use a versioned JSON-compatible document:
- Project: id, schemaVersion, name, createdAt, updatedAt, compositions, asset manifest.
- Composition: id, name, width, height, frameRate, durationFrames, background, ordered layer IDs.
- Layer: id, type, name, enabled, locked, visible, startFrame, endFrame, transform, content, effects, animated properties.
- Asset: id, type, uri, metadata, checksum when available.
- Animated property: property path, base value, keyframes.
- Keyframe: id, frame, value, interpolation, optional temporal/spatial handles.

Store time as integer frames, not floating-point seconds. Convert to seconds only at media/rendering boundaries. Keep the document serializable and independent from React components.

## 5. Timeline and animation engine
- Timeline timebase is integer frames tied to composition frame rate.
- Evaluator accepts a composition document and frame index, then returns evaluated layer properties.
- Interpolation functions are pure and deterministic.
- Initial interpolation: hold, linear, ease-in, ease-out, ease-in-out.
- Later: cubic Bezier temporal interpolation, spatial paths, speed/value graph editing.
- Scrubbing, playback, and export must call the same evaluator to avoid preview/export mismatch.
- Undo/redo should be command-based and operate on document mutations.

## 6. Rendering architecture
- Define a renderer interface before committing the UI to a graphics implementation.
- React Native Skia is the leading candidate for 2D composition rendering.
- First proof of concept: background, rectangles, ellipses, text, image textures, transforms, opacity, and z-order.
- Selection bounds and transform handles are editor overlays, not part of exported composition.
- Benchmark frame update cost, text shaping, image memory, and device compatibility.
- Effects and masks enter the renderer only after parity and performance tests.
- Never assume a visual preview effect can be reproduced in final export automatically.

## 7. Export architecture
- Export is an adapter boundary, not a direct UI concern.
- Phase 0 must validate native video rendering/export on Android and iOS, including frame composition, audio muxing, output sharing, cancellation, memory use, and licensing.
- FFmpeg-based options may be evaluated, but no library is selected until current Expo compatibility, native build requirements, license, platform support, and maintenance are reviewed.
- MVP export should support a small tested profile set only.
- Export must use the same document evaluator and composition semantics as preview.
- If full video export cannot be made reliable in the first pass, do not fake it; report the technical blocker and keep the adapter interface ready.

## 8. Persistence and assets
- SQLite stores project metadata and indexing information.
- Project document is stored as versioned JSON in app storage (or a normalized database representation if justified later).
- Imported media files are copied or safely referenced in app-managed storage.
- Never store large binary media blobs in SQLite.
- Implement missing-asset detection and safe project reopening.
- Add schema migration hooks from the first persisted project version.

## 9. State management
- Separate persisted document state from transient editor UI state.
- Document state: compositions, layers, keyframes, assets and settings.
- UI state: selected layer, active tool, open panel, zoom, pan, playhead, timeline scroll.
- Zustand is the initial candidate for lightweight state coordination.
- Keep domain functions pure and independently testable.

## 10. Native and Expo strategy
- Expo + React Native + TypeScript.
- Expo development builds / prebuild are expected for native modules; Expo Go is not the target for native rendering/export validation.
- Expo Router for navigation.
- App config starts landscape-first.
- Keep native integrations behind adapters so package changes do not leak across the app.
- Validate Android first on the available development environment, then validate iOS on macOS/Xcode or an appropriate build service.

## 11. Initial dependency policy
Install only foundational dependencies at scaffold time.
- Expo and React Native versions are managed by the Expo SDK.
- Expo Router and required Expo modules must match the selected SDK.
- Add Skia, Reanimated, Gesture Handler, SQLite, and file APIs only with SDK-compatible versions and a small proof of concept.
- Avoid adding a video/FFmpeg dependency until its native build and licensing implications are confirmed.

## 12. Quality gates
1. App boots in a native development build.
2. Workspace remains landscape on supported devices.
3. Main editor layout adapts between phone and tablet landscape.
4. Domain model can serialize/deserialize without loss.
5. Timeline evaluator produces deterministic values at requested frames.
6. Renderer draws a test composition with correct z-order and transforms.
7. Export capability is proven on real devices before advertising a working export feature.
8. Save/reopen and undo/redo are covered by tests before advanced tools are added.


## 13. Multi-workspace architecture
- Home/project hub routes into Design, Motion, or Video.
- Shared domain entities: project, asset, color/style tokens, typography references, and reusable media.
- Workspace-specific documents: design pages/frames, motion compositions/layers, and video sequences/tracks.
- Use explicit conversion/handoff adapters rather than assuming every layer type maps perfectly across workspaces.
- Design starts with a Figma-like canvas model: pages, frames, vector/text/image nodes, constraints/layout metadata, and component references.
- Video starts with sequence, track, clip, source range, transform, audio gain, and transition metadata.
- Motion remains the most technically demanding workspace and owns the animation evaluator and Classic 3D scene model.

## 14. Classic 3D scene model
- Treat Classic 3D as a 2.5D compositing scene: 2D assets become planes with depth and 3D transforms.
- Layer properties include position XYZ, rotation XYZ, scale, anchor, orientation, and optional material/render flags.
- Camera and light are explicit scene entities with animated properties.
- Renderer evaluates camera projection, layer transforms, depth ordering, and supported lighting.
- Begin with a small real-device proof of concept: two 3D planes at different depths, one camera, one light, and animated camera movement.
- Do not advertise full 3D modeling, mesh editing, sculpting, or rigging.
- Benchmark Skia suitability against a dedicated native 3D/rendering approach before selecting the final 3D backend; keep it behind a renderer adapter.


## 15. Design canvas foundation prototype
The first interactive Design slice uses a serializable DesignDocument with shared LayerBase records. Layers expose stable IDs, type, name, geometry, rotation, opacity, visibility, lock state, and fill. The prototype supports selection, adding rectangle/ellipse/text layers, renaming, editing position and dimensions, rotation, fill palette, visibility, and z-order. This is an interaction prototype, not yet a production vector engine. Next iterations should add frame nesting, constraints, direct manipulation/drag/resize, undo/redo, local persistence, components, and multi-page documents.
