# Architecture

## Document model (persistent, versioned `schemaVersion: 2`)

```
Project ─┬─ DesignDocument ── DesignLayer[] (frames are layers; parentId tree)
         └─ Composition[] ─── MotionLayer[] ── AnimatedProperty[] ── Keyframe[]
                              (sourceLayerId → DesignLayer, parentId → MotionLayer)
```

Entities from directive §8 map: Project ✓, Frame ✓ (as layer), Layer ✓,
Composition ✓, Keyframe ✓ (+Bezier), Timeline ✓ (timebase helpers),
Asset/MediaReference — **not modeled** (no media pipeline), Page — frames
serve as pages, Effect — **not modeled** (honest empty state), Track —
derived (layer×property rows). Persistent document state is fully separated
from UI state (selection, zoom, pan, playhead, panel visibility live only in
workspace components) and from playback state (`time`, `playing`, `loop`).

## Animation evaluation

`evaluateProperty(keyframes, base, time)` → segment search → interpolation
(linear/hold/ease presets/cubic Bezier solved in `cubicBezierY`). Base values
come from the Design source (Motion owns anchor). `evaluateCompositionAtTime`
adds visibility, parenting deltas, anchor compensation (`anchoredPosition`),
3D perspective scale and Z-order. Playback, scrubbing, the value graph and
SVG export all call this one evaluator — preview/export parity by construction.

## Synchronization (Design → Motion)

`syncProject` is idempotent (same reference when unchanged): renames/resizes
propagate, new source layers gain empty Motion layers, deleted sources flip
`orphaned` with keyframes intact, restored IDs relink. Composition rename
writes through to the frame so sync cannot revert it.

## Dependency decisions (directive §6 checklist, Expo SDK 58)

Checked against `https://docs.expo.dev/versions/v58.0.0/` and package sources
on 2026-12-04. Rule applied: `npx expo install` only, Android+iOS support,
native-config impact, conflict check.

| Dependency | SDK 58 compatible | Decision |
|---|---|---|
| Expo Router | Yes (`sdk/router`) | **Deferred.** Requires entry migration (`index.ts`→router), file routes under `src/app/`, and re-testing all navigation. Do with the native phase, not silently mid-feature. Current `App.tsx` shell is the documented interim. |
| Zustand | Yes (plain JS) | **Deferred.** State is small and prop-drilled deliberately; adopt when Router lands so stores replace mode props once. |
| NativeWind | Yes (Tailwind) | **Rejected for now.** Would duplicate the StyleSheet+tokens system; two styling authorities violate the design-system rule. Revisit only as a full migration. |
| Reanimated 4.7 / Gesture Handler ~3.3 / Skia 2.14 | Yes via `expo install` | **Blocked here.** Require development builds (`expo run:*`/EAS); Expo Go and this web-preview environment cannot verify them. PanResponder/View rendering stays until a dev-build phase can test on device. |
| expo-sqlite / expo-file-system | Yes | **Blocked here** (same dev-build reason). Web localStorage envelope is the interim store; SQLite adopts the same v2 JSON payload. |
| FFmpeg (`ffmpeg-kit-react-native`) | **No** | **Rejected.** Project retired Jan 2025; binaries removed from Maven/GitHub (404). Installing would ship a broken native dependency. Phase-6 path: frame-sequence encoding (`expo-video-encoder`-class, AVFoundation/MediaCodec) behind `src/domain/export`, evaluated when a dev build exists. |

## Performance notes

Bounded histories (40/50), evaluator is allocation-light and pure, timeline
uses fixed px-per-second geometry, value graph samples 28 points memoized per
layer/property. Known ceiling: `View`-based rendering for many-layer comps;
Skia is the planned renderer behind the same evaluator.
