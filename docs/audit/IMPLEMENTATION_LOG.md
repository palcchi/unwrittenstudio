# Implementation Log

All entries 2026-12-04 (UTC, Codespace session `01a2425d…`). Repo was almost
entirely untracked at start (single `Initial commit`), so `git diff` only
covers `README.md`; file lists below are the record.

## Baseline audit

- Read `package.json` (Expo ~58.1.1), `app.json`, `AGENTS.md`, `README.md`,
  `docs/` (`AUDIT.md`, `PRODUCT_SCOPE.md`, `TECHNICAL_ARCHITECTURE.md`,
  `VISUAL_DIRECTION.md`) and all 16 source files (~2,300 lines).
- Figma inspected via MCP: node `23:556` (moderator guide — not a product
  screen), full file (1.5 MB payload), and the authoritative screens `4:10`
  (Home), `6:2` (Design), `6:75` (Motion). Finding: rendered Figma chrome is
  neutral grayscale (`#171717`/`#262626`/`#F0F0F0`); the purple/blue system in
  `src/theme/tokens.ts` is only partially grounded in the file.
- Baseline gates: `npx tsc --noEmit` pass; `npx expo lint` pass;
  `npx expo-doctor` 19/20 (pre-existing: `@expo/metro-config` installed
  directly — left untouched, unrelated to this work).

## Domain + persistence (P0)

| File | Change |
|---|---|
| [composition.ts](../../src/domain/motion/composition.ts) | Added `updateKeyframe`, `retimeKeyframe` (frame-snapped, replaces same-frame keyframe), `findKeyframe`. |
| [persistence.ts](../../src/storage/persistence.ts) | Added `isUsableProject`/`sanitizeProjects` (drops malformed entries + duplicate IDs, repairs stamps); `saveProjects` returns `{ durable }` and verifies the localStorage write; corrupt saves still yield `[]`, empty array still respected. |
| [svg.ts](../../src/domain/export/svg.ts) | **Created.** `designFrameToSvg`, `compositionFrameToSvg` (preview evaluator), `projectToJson`/`projectsToJson`, `EXPORT_SUPPORT` capability table. |
| [download.ts](../../src/features/export/download.ts) | **Created.** Web Blob download adapter returning `downloaded`/`unsupported`; `safeFilename`. |
| [App.tsx](../../App.tsx) | Import merging via `sanitizeProjects` with fresh IDs on collision; duplicate uses `createId` instead of timestamp-only IDs. |

## Home

- [HomeScreen.tsx](../../src/features/home/HomeScreen.tsx): `onImport` prop;
  delete confirmation banner (names frames/keyframes at risk, Cancel path);
  Import Project (file picker, parse/validate, honest notices) + Export JSON;
  `Shared Projects` nav + honest empty states; card tints → neutral `#EFEFEF`
  per Figma `4:10`; menus relabeled `Delete…`.

## Design workspace

- [DesignWorkspace.tsx](../../src/features/design/DesignWorkspace.tsx):
  keyboard shortcuts; transient-snapshot undo for drag/resize/typing
  (previously drags and inspector typing recorded **no** history); corner
  resize handle; hand-tool pan + Fit/Reset; contextual align bar; Shift-click
  multi-select with bulk delete/duplicate/nudge; layer search + lock toggles;
  inspector scale/flip/stroke/fill-hex/weight/align; mobile overlay panels;
  honest save label; Export SVG button; dock fixed to real tools
  (Rect/Ellipse/Line/Pan — fake Comment and Pen-as-line removed).

## Motion workspace

- [MotionWorkspace.tsx](../../src/features/motion/MotionWorkspace.tsx):
  `TransformFields` rewritten onto `evaluateMotionLayer` with chosen easing
  (bug fix: forced `hold` + 120/84 fallbacks); keyframe selection/editing
  (value, per-keyframe easing, ±1 frame, delete); frame-step/Loop/Snap;
  pixels-per-second timeline with horizontal scrolling, per-second ruler,
  current-value track heads, track/keyframe counts; composition rename synced
  to the Design frame; preview select/zoom/safe-areas; Properties/Effects
  tabs; full camera (X/Y/Z, Rot X/Y/Z, FOV) + editable lights (data-only,
  labeled as such); Export SVG at playhead; keyboard shortcuts; Share/Fit
  dead controls made functional or honestly labeled.

## Bugs fixed

1. Motion transform edits corrupted easing (always `hold`) and displayed
   stale/hard-coded values — now evaluator-true.
2. Design drags and text edits were invisible to undo — transient snapshots.
3. Project delete was one tap and irreversible — confirmation required.
4. Keyframes could be created/listed but never selected or retimed — full
   per-keyframe editing added.
5. Malformed persisted projects could crash the shell — sanitized on load.
6. “All changes saved” claimed more than local-first storage proves — honest
   local-draft wording in both editors.

## Dependencies

None added or removed. No native modules introduced; Expo Go compatibility
preserved. `@expo/metro-config` direct-dependency doctor warning pre-exists.

## Git

No commits made (not requested). Working tree remains uncommitted for review;
backup at `/workspaces/_backups/unwritten-studio-before-work-20261204-184301.tar.gz`
verified present (1,673,804 bytes) and untouched.

## Visual-fidelity correction pass (2026-12-04, later session)

User feedback: “UI beda ga kek figma”. Figma frames `4:10`, `6:2`, `6:75`
were re-inspected via MCP (node trees/fills/geometry), not from prior
summaries. Before: purple/blue/coral tokens, floating rounded panels,
Home editorial hero, blue/purple primary buttons. After: Figma grayscale.

| File | Change |
|---|---|
| `src/theme/tokens.ts` | Rewritten to Figma grayscale (`#171717` text, `#262626` primary/selected, `#F8F8F8` sidebar, `#F0F0F0` canvas, `#D4D4D4` borders, `#E5E5E5` selected), 4px radii, 56+32 header/menu, 240/272 panels; legacy names kept as aliases |
| `docs/VISUAL_DIRECTION.md` | Palette/layout authority updated to the same grayscale spec (was blessing purple/blue) |
| `src/domain/design/document.ts` | Starter artboard → Figma light `#E5E5E5` with dark headline/gray caption; new-layer defaults grayscale. Persisted user projects untouched |
| `src/theme/figmaAssets.tsx` | Icon-variant selectors updated from `#0D62DA`/`#9747FF` to the new dark tokens |
| `src/features/home/HomeScreen.tsx` | Hero + workflow panel removed; 240px rail restyled (UNWRITTEN/STUDIO, dark nav selection, bottom profile); main Search projects/filter/sort/grid-list toolbar added; cards 280×236 with 132px preview and one-line meta; Project details panel + Figma bottom copy added; all project actions preserved |
| `src/features/design/DesignWorkspace.tsx` | Flat 56px header + 32px menu row; 240px layers / 272px inspector with 1px dividers (no floating cards); artboard fit 760→672px; rotation stem/handle added; toolbars restyled (Select/Frame/Shape/Add Text/Image/Pan); inspector fields 32px bordered; grayscale swatch palette |
| `src/features/motion/MotionWorkspace.tsx` | Flat 56px header + 32px menu row; functional layer search in 240px panel; viewer fit 760→560px; timeline transport/tracks/playhead/keyframes to Figma grayscale (28px tracks, 1px playhead); inspector segmented tabs + dark +Keyframe/Export; all scrubbing/playback/undo/sync preserved |

No dependencies added. No interactions, sync, keyframe, undo/redo,
import/export or persistence behavior removed. Backup tarball untouched;
no git operations performed.
