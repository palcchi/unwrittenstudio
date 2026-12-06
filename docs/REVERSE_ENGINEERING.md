# Reverse Engineering Research

Method: observable behavior, public documentation and interaction patterns of
the reference products (Figma, After Effects, Alight Motion, CapCut), studied
from product knowledge, vendor docs, and the Unwritten Figma file. No
proprietary code, assets, or private APIs were used; every capability below
is independently implemented in `src/domain` + `src/features`.

## A. Figma — design/workspace principles

| Feature | User interaction | Expected behavior | Engineering concept | Data model | Rendering | Our strategy | Testing |
|---|---|---|---|---|---|---|---|
| Infinite canvas | Pan (hand/space), zoom to cursor | Artboards float on unbounded plane | Viewport transform (scale+translate) separate from document | Document coords only | Apply viewport matrix at render | Zoom state + hand-pan + Fit (`DesignWorkspace`) | Domain: n/a; manual pan/zoom |
| Selection | Click, Shift-click, marquee | Primary + set semantics | Selection is UI state, never persisted | ID sets in UI state | Outline + handles overlay | Shift-click multi, bulk ops | Code-verified; browser pending |
| Layers panel | Rename, eye/lock, reorder | Mirrors document order | Single ordered layer list per frame | `parentId` + array order | Panel is a view of the same list | Search/eye/lock/reorder wired to document | Oracle: sync/order checks |
| Inspector | Numeric fields, swatches | Edits commit to document | Property editors write document mutations | Typed layer fields | Re-render from document | Transient-snapshot undo per gesture | Oracle: mutation purity |
| Undo/autosave | Ctrl+Z, continuous save | Every gesture one step; no Save button | Snapshot/command history + write-through store | Versioned envelope | n/a | 40-step snapshots + autosave, honest “Local draft” | Oracle: sanitize/history |

Separation learned: document ≠ selection ≠ viewport. Unwritten keeps all
three apart (`document.ts` vs workspace `useState`).

## B. After Effects — motion engineering

| Feature | Interaction | Behavior | Concept | Data model | Rendering | Our strategy | Testing |
|---|---|---|---|---|---|---|---|
| Composition | Comp settings (size/FPS/duration) | Independent timebase per comp | Frame-snapped seconds (`frame = round(t·fps)`) | `Composition{frameRate,duration}` | Evaluator per frame | `timeline/time.ts` | Oracle: `00:03:18` @30fps |
| Keyframes | Diamond click, value/time edit | Property value is a function of time | Sorted keyframe list + segment interpolation | `Keyframe{time,value,interpolation,bezier?}` | `evaluateProperty` | CRUD + retime ±frame | 22 oracles incl. retime-replace |
| Interpolation | Easy Ease, Bezier handles | Easing leaves the starting keyframe | Cubic Bezier y(x) solved numerically | `bezier{x1,y1,x2,y2}` on start kf | Same solver in preview/export | Presets + custom handles + live value graph | Oracle: symmetry/identity/overshoot |
| Graph editor | Value curve over time | Curve IS the evaluated function | Sample evaluator, don't store curve | Derived, never persisted | SVG polyline from samples | `ValueGraph` (28 samples) | Code-verified |
| Anchor point | Anchor tool | Scale/rotation pivot | Render pos compensates `-anchor·(scale−1)` | Keyframable `anchorX/Y` | `anchoredPosition` shared preview/export | Inspector fields + evaluator | Oracle: scale-1 identity, scale-2 shift |
| Parenting | Pick-whip | Child follows parent motion | Child += parent delta from parent base | `parentId` on MotionLayer | Second pass in `evaluateCompositionAtTime` | Parent picker; position-only (rotation/scale inheritance open) | Oracle: follow-delta 0→900 |
| Playback | Space, RAM-preview model | Deterministic frame evaluation | Same evaluator for scrub/play/export | n/a | 33 ms interval, loop/snap | Transport + frame-step | Bundle-verified |
| Pre-comps/masks/effects | Nest, mask, effect stack | Recursive comps; per-layer effect lists | Not yet modeled | — | — | **Open** (honest empty Effects state) | — |

## C. Alight Motion — mobile interaction

Touch-first lessons adopted: canvas-first layout, panels as overlays/sheets on
small screens instead of squeezed desktops, large touch targets, keyframe
diamonds tappable on lanes, transform via numeric fields when gestures are
imprecise. Animation presets map to our Bezier preset chips. Gesture Handler/
Reanimated adoption is pending a development-build phase (see Architecture).

## D. CapCut — media workflow

Adopted: project-browser recency model, export as an explicit honest step.
Not adopted (yet): media import/trim/split, audio/video tracks — Unwritten
has no media pipeline until the export renderer exists; showing fake video
tracks would violate the no-fake rule. Frame-sequence export
(`expo-video-encoder` class) is the documented Phase-6 path now that
FFmpegKit is retired.
