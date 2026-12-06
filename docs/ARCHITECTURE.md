# Architecture

## Current web runtime — React and Vite

The active delivery target is a desktop browser application built with React, TypeScript, and Vite. `index.html` loads `src/main.tsx`, which mounts React DOM. `src/App.tsx` provides the project store and React Router's `HashRouter`. `ProjectsPage`, `DesignPage`, and `MotionPage` in `src/app/` render the existing workspaces.

Routes are `/`, `/project/:id/design`, and `/project/:id/motion` inside the URL hash. Page and source-frame selections are query parameters inside that hash; Motion resolves its composition from the source frame. This lets a project route reload on GitHub Pages without server-side rewrites. Vite's base path controls asset URLs separately from application routes; the Pages deployment builds with `/unwrittenstudio/`.

Expo, Expo Router, Metro, native SQLite setup, and native file-transfer adapters are removed from the active application. Inter is loaded as a browser font. Existing React Native-style UI components render through React Native Web while DOM canvas, menus, pointer handling, and export continue to use their browser implementations. This migration changes the application shell and build system; it does not replace the rendering engine or complete a React Native Web UI rewrite.

Browser localStorage remains the persistence backend with the same versioned envelopes and keys. JSON import/export is the transfer path between browser origins. Localhost, Codespaces, and GitHub Pages do not share browser storage. Project URLs refer to local project IDs, not remotely shared project records.

GitHub Actions runs validation, builds `dist/`, and checks that production bundle in Chromium for pull requests and manual runs. Pushes to `main` also publish that output with the Pages deployment actions after the checks pass. Only the deploy job has Pages/OIDC write permissions. See [WEB_MIGRATION.md](./WEB_MIGRATION.md) for the command and deployment contract.

## Pages and world coordinates — current web model

A DesignDocument owns `pages: DesignPage[]` and an ordered layer tree. Root layers have `pageId`; descendants inherit the root's page through `parentId`. A page owns its workspace background. Frames are ordinary container layers on that page. Several frames and free objects render together. New projects start with an empty Page 1 and no composition.

`design/pages.ts` resolves page membership and frame ancestry. `design/geometry.ts` composes parent transforms and derives world bounds, parent-space drag deltas and selection roots. The DOM renderer nests local-coordinate layers; selection overlays use world matrices. Moving a frame preserves its children's local coordinates and source IDs. Fit page and fit selection use world bounds. Zoom is absolute; the workspace caches camera state per page for the mounted editor. Active page is a route parameter. Returning from Motion resolves its source frame's page, while an explicit page parameter has priority on reload.

Older v2 envelopes missing Pages are normalized once. Every legacy root receives Page 1 membership. Overlapping root frames are spaced horizontally; child coordinates and animation tracks are unchanged. Before overwriting an existing legacy envelope, persistence saves the exact original value to `unwritten.projects.v2.before-pages`. If that backup cannot be saved, the original stored envelope is retained and the editor reports Session only. The optional page-less input is still accepted for project imports. Backward compatibility is handled within the existing v2 envelope.

Compositions remain linked by sourceFrameId/sourceLayerId. Page and frame world placement have no effect on composition-local animation or frame export. The domain regression script checks unchanged SVG, animation tracks and synchronization after document migration/frame movement. The page/document migration is independent of the Vite application-shell migration.

## Web canvas

`DesignCanvas.web.tsx` handles browser pointer capture, selection, drawing, drag, resize, viewport pan/zoom and inline text editing. Document mutations still flow through DesignWorkspace into the existing project store. The browser viewport and gestures are temporary state. Geometry, text and frame links remain persistent document data. A gesture contributes one undo snapshot. Remaining fallback components are transition code, not a supported native runtime.

The active delivery target is the web editor. The notes below include earlier architectural decisions and their historical context.

## Document model (persistent, versioned `schemaVersion: 2`)

```
Project ─┬─ DesignDocument ─┬─ DesignPage[] (separate canvases)
         │                     └─ DesignLayer[] (root pageId; parentId tree)
         └─ Composition[] ─── MotionLayer[] ── AnimatedProperty[] ── Keyframe[]
                              (sourceLayerId → DesignLayer, parentId → MotionLayer)
```

Entities from directive §8 map: Project ✓, Frame ✓ (as layer), Layer ✓,
Composition ✓, Keyframe ✓ (+Bezier), Timeline ✓ (timebase helpers),
Asset/MediaReference — **not modeled** (no media pipeline), Page — persistent
separate canvases, Effect — **not modeled** (honest empty state), Track —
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

## Historical dependency decisions — Expo SDK 58, 2026-12-04

This section preserves earlier decisions for context. Its Expo installation rules, deferred routing work, and native delivery plans are superseded by the current web runtime above. It is not the current dependency or build guide.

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

## Historical performance notes

The renderer direction below records the earlier mobile-oriented plan. A new renderer is not part of the Vite migration.

Bounded histories (40/50), evaluator is allocation-light and pure, timeline
uses fixed px-per-second geometry, value graph samples 28 points memoized per
layer/property. Known ceiling: `View`-based rendering for many-layer comps;
Skia is the planned renderer behind the same evaluator.
