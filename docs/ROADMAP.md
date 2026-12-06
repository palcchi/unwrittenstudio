# Roadmap

Statuses: NOT STARTED · IN PROGRESS · IMPLEMENTED · VERIFIED · BLOCKED.
Phases follow directive §9 in order; a phase never leapfrogs unverified work.

## Phase 0 — Full audit · VERIFIED

`docs/PROJECT_AUDIT.md` + `docs/audit/` inventory; git/backup preserved.

## Phase 1 — Figma-first UI (Home + Design) · IMPLEMENTED

Home browser, creation, persistence, Design canvas/layers/inspector,
selection/transforms, undo, autosave, reopening — all functional against
Figma `4:10`/`6:2`. Browser screenshot diff still outstanding → not VERIFIED.

## Phase 2 — Document engine · VERIFIED

Versioned schema, stable IDs, layer relationships, mutations, bounded
snapshot history, autosave, sanitize/recovery, integrity oracles (22 checks).

## Phase 3 — Design/Motion linking · VERIFIED

`syncProject` contract tested: rename/resize propagation, orphan-with-
keyframes on deletion, relink on restore, idempotence, reopen persistence
(web). Native reopen persistence waits on Phase 6 storage.

## Phase 4 — Motion engine · IMPLEMENTED

Composition/timeline/tracks/playhead (frame-step, loop, snap), keyframes,
interpolation incl. Bezier, transform animation, deterministic playback,
evaluator-true preview. Playback smoothness on device unverified.

## Phase 5 — Advanced editing · IN PROGRESS

Done: Bezier easing + live value graph (VERIFIED), anchor points (VERIFIED),
position parenting (VERIFIED), Classic 3D foundation (2.5D, IN PROGRESS).
Open: graph handle dragging, parenting rotation/scale inheritance, effects
stack, masks, pre-compositions, audio/video tracks — NOT STARTED.

## Phase 6 — Export + native platform · IN PROGRESS (native validation pending)

SVG/JSON export VERIFIED. Remaining, in order:
1. Development-build phase: SQLite-backed local persistence is implemented
   with Expo's `localStorage` adapter; web continues to use browser storage.
   Still required: add Expo Router, FileSystem, Skia, Reanimated, and Gesture
   Handler at SDK-58-compatible versions; migrate routes; create a development
   build; verify save/reopen and rendering on Android and iOS. Keep CNG native
   projects generated with `expo prebuild` rather than editing them by hand.
2. Frame-sequence MP4 via an `expo-video-encoder`-class module (FFmpegKit
   is retired — do not install it) behind `src/domain/export`, with
   progress/cancel/error states. No fake success messages, ever.

## Phase 7 — Final QA · IN PROGRESS

Checklist in [QA_REPORT.md](./QA_REPORT.md). Blocked on browser automation
and devices; everything runnable in this environment is green.

## Exact next task

Manual/agent browser playthrough at 1440×900 (Home → Design edit → Motion
keyframes → playback → reload), screenshots vs Figma `4:10`/`6:2`/`6:75`,
then start Phase 6.1 on a development build.
