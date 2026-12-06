# Feature Comparison

Statuses per directive §11: NOT STARTED · IN PROGRESS · IMPLEMENTED · VERIFIED · BLOCKED.
“Implemented” = code exists and typechecks; “Verified” = exercised by an
oracle/gate/bundle check. Nothing is marked from UI existence alone.
References: F=Figma, AE=After Effects, AM=Alight Motion, CC=CapCut.

| Capability | Ref | Unwritten status | Evidence |
|---|---|---|---|
| Project browser, search, sort, grid/list | F/CC | VERIFIED | Bundle strings; real persisted projects |
| Create/rename/duplicate project | F | IMPLEMENTED | New project exercised in browser. Rename and duplicate implemented |
| Delete with confirmation | F | VERIFIED | Bundle `Delete project` confirm flow |
| Canvas pan/zoom/fit, selection handles | F/AM | VERIFIED (web scope) | Shared page viewport, fit page/selection, drag and resize exercised in Chromium; see QA_REPORT |
| Pages and simultaneous frames | F | VERIFIED (web scope) | Create/rename pages; two visible frames; free objects; per-page view and color; reload; migration and frame-local Motion/SVG checks |
| Full page management | F | IN PROGRESS | Page duplication, deletion and reordering are not exposed |
| Smart guides/snapping, frame drag reparenting | F | NOT STARTED | Next canvas work |
| Multi-selection + align/distribute | F | IMPLEMENTED | Shift-click, Distribute H/V code |
| Layers panel (rename/eye/lock/search) | F | VERIFIED (web scope) | Page-wide tree, independent collapse, search ancestors, rename, visibility and parent locking exercised |
| Inspector (transform/fill/stroke/type) | F | IMPLEMENTED | Code |
| Undo/redo + autosave | F | IMPLEMENTED | Snapshot history and device storage. Browser reload exercised |
| Components/assets libraries | F | NOT STARTED | Honest absence |
| Composition/FPS/duration model | AE | VERIFIED | Domain oracles |
| Timeline, playhead, frame-step, loop/snap | AE/AM | IMPLEMENTED | Px-per-second lanes |
| Keyframe add/edit/retime/delete | AE/AM | VERIFIED | Oracles (upsert/update/retime/delete) |
| Linear/hold/ease presets | AE | VERIFIED | Oracles |
| Bezier easing + presets + custom handles | AE | VERIFIED | Oracles (identity/symmetry/overshoot-free solve) |
| Live value graph | AE | IMPLEMENTED | Samples real evaluator |
| Anchor point (keyframable) | AE | VERIFIED | Oracles (anchoredPosition) |
| 2D transform parenting | AE | VERIFIED | Nested rotation and scale exercised with hidden parent and reversed layer order |
| Playback (deterministic) | AE/AM | IMPLEMENTED | Same evaluator; 33 ms loop |
| Color overlay | AE/AM | IMPLEMENTED | Layer fill override in preview and export |
| Masks, composable effects and pre-comps | AE/AM | NOT STARTED | Planned |
| Classic 3D (Z/RotX/Y/camera/lights data) | AE | IN PROGRESS | 2.5D perspective; no mesh/shading |
| Audio/video tracks, trim/split | CC/AE | NOT STARTED | No media pipeline |
| SVG/JSON export | — | VERIFIED | Oracles + bundle |
| PNG/JPEG and animated GIF | AE/CC | IMPLEMENTED | Web canvas and GIF encoder |
| MP4 export | AE/CC | NOT STARTED | Native encoding milestone |
| Native persistence (SQLite) | — | IMPLEMENTED | SQLite storage adapter in native bundles. Device restart test pending |
| Native gestures (GH/Reanimated/Skia) | AM | BLOCKED | SDK58-compatible, unverifiable here |

See [FEATURE_MATRIX](./audit/FEATURE_MATRIX.md) for the finer-grained matrix
from the previous session (COMPLETE/PARTIAL labels map: COMPLETE≈VERIFIED,
PARTIAL≈IN PROGRESS, NOT IMPLEMENTED≈NOT STARTED).
