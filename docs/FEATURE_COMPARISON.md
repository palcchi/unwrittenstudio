# Feature Comparison

Statuses per directive §11: NOT STARTED · IN PROGRESS · IMPLEMENTED · VERIFIED · BLOCKED.
“Implemented” = code exists and typechecks; “Verified” = exercised by an
oracle/gate/bundle check. Nothing is marked from UI existence alone.
References: F=Figma, AE=After Effects, AM=Alight Motion, CC=CapCut.

| Capability | Ref | Unwritten status | Evidence |
|---|---|---|---|
| Project browser, search, sort, grid/list | F/CC | VERIFIED | Bundle strings; real persisted projects |
| Create/rename/duplicate project | F | IMPLEMENTED | Code + tsc; browser untested |
| Delete with confirmation | F | VERIFIED | Bundle `Delete project` confirm flow |
| Canvas pan/zoom/fit, selection handles | F/AM | IMPLEMENTED | Code; no browser test |
| Multi-selection + align/distribute | F | IMPLEMENTED | Shift-click, Distribute H/V code |
| Layers panel (rename/eye/lock/search) | F | IMPLEMENTED | Code |
| Inspector (transform/fill/stroke/type) | F | IMPLEMENTED | Code |
| Undo/redo + autosave | F | IMPLEMENTED | Snapshot history; localStorage |
| Components/assets libraries | F | NOT STARTED | Honest absence |
| Composition/FPS/duration model | AE | VERIFIED | Domain oracles |
| Timeline, playhead, frame-step, loop/snap | AE/AM | IMPLEMENTED | Px-per-second lanes |
| Keyframe add/edit/retime/delete | AE/AM | VERIFIED | Oracles (upsert/update/retime/delete) |
| Linear/hold/ease presets | AE | VERIFIED | Oracles |
| Bezier easing + presets + custom handles | AE | VERIFIED | Oracles (identity/symmetry/overshoot-free solve) |
| Live value graph | AE | IMPLEMENTED | Samples real evaluator |
| Anchor point (keyframable) | AE | VERIFIED | Oracles (anchoredPosition) |
| Parenting (position) | AE | VERIFIED | Oracle follow-delta |
| Playback (deterministic) | AE/AM | IMPLEMENTED | Same evaluator; 33 ms loop |
| Effects stack / masks / pre-comps | AE/AM | NOT STARTED | Honest Effects empty state |
| Classic 3D (Z/RotX/Y/camera/lights data) | AE | IN PROGRESS | 2.5D perspective; no mesh/shading |
| Audio/video tracks, trim/split | CC/AE | NOT STARTED | No media pipeline |
| SVG/JSON export | — | VERIFIED | Oracles + bundle |
| PNG/GIF/MP4 export | AE/CC | BLOCKED | No encoder; FFmpegKit retired — see Architecture |
| Native persistence (SQLite) | — | BLOCKED | Needs dev-build phase; web durable today |
| Native gestures (GH/Reanimated/Skia) | AM | BLOCKED | SDK58-compatible, unverifiable here |

See [FEATURE_MATRIX](./audit/FEATURE_MATRIX.md) for the finer-grained matrix
from the previous session (COMPLETE/PARTIAL labels map: COMPLETE≈VERIFIED,
PARTIAL≈IN PROGRESS, NOT IMPLEMENTED≈NOT STARTED).
