# Feature Matrix

Status labels only: COMPLETE · PARTIAL · NOT IMPLEMENTED · BLOCKED · NOT VERIFIED.
Verification key: `tsc`/`lint`/`export` = gates · `domain` = Node oracle checks
(`/tmp/verify-domain.cjs`, 17 checks) · `bundle` = live dev-bundle string/HTTP
checks · `—` = code inspection only.

| Feature | Status | Implementation | Verification | Notes |
|---|---|---|---|---|
| Project create/open/rename/duplicate | COMPLETE | [App.tsx](../../App.tsx), [HomeScreen.tsx](../../src/features/home/HomeScreen.tsx) | bundle | Duplicate deep-clones with fresh project ID |
| Project delete with confirmation | COMPLETE | HomeScreen confirm banner | bundle | Names frames/keyframes in warning |
| Project thumbnails/previews | COMPLETE | HomeScreen `ProjectCard`/`RowMini` | — | Neutral surround per Figma 4:10 |
| Recently opened / search / sort / grid-list | COMPLETE | HomeScreen | — | Recents = 8 most recent |
| Starred / Shared / Community | PARTIAL | Honest empty states | — | No starring/sharing backend (local-first) |
| Import/Export project JSON | COMPLETE | `sanitizeProjects` + file picker/download | domain (sanitize) | Web only; native reports honestly |
| Design canvas zoom/pan/fit | COMPLETE | DesignWorkspace zoom, hand pan, Fit | — | Scroll also pans when zoomed |
| Selection + multi-selection | PARTIAL | Shift-click multi, bulk ops | — | Canvas drag is single-select; inspector edits primary |
| Element positioning (drag/numeric/nudge) | COMPLETE | Draggable + inspector + arrows | — | Locked layers excluded |
| Resize handles | PARTIAL | Corner (SE) drag + W/H fields | — | Single-handle; no rotation handle drag |
| Alignment | COMPLETE | Context bar + inspector align | — | Within source frame |
| Elements (text/rect/ellipse/line/image/group) | PARTIAL | `createLayer` kinds | — | Image/group render as styled layers; no asset import, no group nesting |
| Inspector (pos/size/rotation/opacity/fill/stroke/scale/flip) | COMPLETE | DesignWorkspace inspector | — | Fill hex editable; palette kept |
| Typography (size/weight/align/text) | COMPLETE | Typography section | — | Inter only; runs preserved |
| Layers panel (select/rename/visibility/lock/reorder/search) | COMPLETE | Left panel | — | Reorder via Bring fwd/Send back buttons |
| Design undo/redo | COMPLETE | Snapshot history + transient grouping | — | 40-step cap |
| Design keyboard shortcuts | COMPLETE | Web key handler | bundle | Typing in fields exempt |
| Timeline ruler/playhead/scrub/zoom | COMPLETE | Pixels-per-second lanes, horizontal scroll | — | Per-second ticks, frame readout |
| Layer/property tracks + keyframe viz | COMPLETE | MotionWorkspace timeline | bundle | Selected keyframe highlighted |
| Keyframe add/update/delete | COMPLETE | `upsertKeyframe`/`deleteKeyframe` | domain | Same-frame upsert replaces |
| Keyframe select/edit/retime | COMPLETE | Selected-keyframe editor | domain (`updateKeyframe`/`retimeKeyframe`) | ±1 frame buttons; Delete key |
| Interpolation (linear/hold/ease-in/out/in-out) | COMPLETE | Evaluator + per-keyframe easing | domain | Easing applies from its keyframe |
| Playback play/pause/stop/start/end/step/loop | COMPLETE | Transport + 33 ms interval | — | Loop off pauses at end; deterministic evaluator |
| Motion inspector (transform/composition) | COMPLETE | Evaluator-backed fields | — | W/H owned by Design, shown read-only |
| Composition create/open/rename/FPS/duration | COMPLETE | `ensureComposition`, rename syncs frame | domain | FPS change never drops keyframes |
| Undo/redo (Motion) | COMPLETE | `motionHistory` (50-step) | — | Sync reconciliation is undoable |
| Design/Motion synchronization | COMPLETE | `syncProject` | domain | Orphans keep keyframes; verified |
| Classic 3D (3D flag, Z, RotX/Y, camera, depth) | PARTIAL | Perspective transforms + depth sort | domain (visibility/depth via evaluator) | 2.5D foundation, not a mesh renderer |
| Lights | PARTIAL | Editable light data | — | Stored/exported; preview shading not consumed |
| Persistence (web) | COMPLETE | localStorage v2 + sanitize | domain | Survives reload; corrupt save → safe empty |
| Persistence (native) | PARTIAL | In-memory fallback | — | **Does not survive restart**; UI says Local draft |
| Responsive desktop | COMPLETE | Three-panel layouts | — | Figma 1600×1000 reference |
| Responsive tablet | PARTIAL | Collapsing panels (<1100/<900) | — | No device test |
| Responsive mobile | PARTIAL | Overlay Layers/Inspector/Comps panels | — | Canvas-first; no device test |
| Export SVG / JSON | COMPLETE | [svg.ts](../../src/domain/export/svg.ts) | domain | Same evaluator as preview |
| Export PNG/JPEG/GIF/MP4 | NOT IMPLEMENTED | `EXPORT_SUPPORT` capability table | domain | No rasterizer/encoder in bundle; never faked |
| Effects stack | NOT IMPLEMENTED | Honest Effects empty state | bundle | No fake controls |
| Accessibility | PARTIAL | Labels/roles on major controls | — | No screen-reader or contrast audit |
| Performance | NOT VERIFIED | 669 KB web bundle; bounded histories | export | No frame-rate/device profiling |

## Visual-fidelity correction pass (2026-12-04)

| Feature | Status | Implementation | Verification | Notes |
|---|---|---|---|---|
| Figma grayscale token system | COMPLETE | `src/theme/tokens.ts`, `docs/VISUAL_DIRECTION.md` | tsc/lint/export | Legacy names aliased to grayscale; user-content colors untouched |
| Home `4:10` layout (rail/toolbar/cards/details) | COMPLETE | `HomeScreen.tsx` | — (code vs Figma node data) | Hero removed; screenshot diff NOT VERIFIED |
| Design `6:2` layout (56+32 header/menu, 240/272 panels, toolbars) | COMPLETE | `DesignWorkspace.tsx` | — | Rotation handle added; screenshot diff NOT VERIFIED |
| Motion `6:75` layout (header/menu, viewer, inspector, timeline) | COMPLETE | `MotionWorkspace.tsx` | — | Screenshot diff NOT VERIFIED |
| Browser screenshot QA at 1440×900 | NOT VERIFIED | — | — | No browser automation in environment |
