# Project Audit (Phase 0)

## Current web audit — Pages and frame semantics, December 6

The original inventory below is historical. The app now enters through Expo Router. This milestone inspected DesignWorkspace, the DOM canvas/sidebar, frame-local exports, project synchronization and saved v2 documents.

The principal mismatch was structural: choosing a frame replaced the visible canvas, and frames occupied the Pages position in the sidebar. Design now has persistent Pages, root frame/object membership, a shared world viewport per page and a Layers tree. Selecting a frame keeps other frames visible. The inspector edits child coordinates relative to their parent.

Two regressions found during actual testing were corrected: deferred history updates captured the new document instead of its predecessor, and a returning Motion frame could take precedence over the selected page on reload. Legacy saves are backed up before adding page membership and separating overlapping root frames.

Current scope remains web. Snapping/guides, drag reparenting, Auto Layout, component instances, complete group/media workflows and advanced Motion remain incomplete. Detailed evidence and limits are in QA_REPORT.md. Next task is smart alignment guides and snapping in the shared canvas.

Date: 2026-12-04 · Repo `/workspaces/unwrittenstudio` · Git: single commit
`9dc7c10 Initial commit`; working tree uncommitted (all app files untracked,
`README.md` modified pre-existing). Backup:
`/workspaces/_backups/unwritten-studio-before-work-20261204-184301.tar.gz`.

## Implementation inventory

| Area | Files | State |
|---|---|---|
| Shell/navigation | `App.tsx`, `index.ts` | `useState` modes home/design/motion; **no Expo Router** despite directive; autosave effect |
| Home | `src/features/home/HomeScreen.tsx` | Real CRUD, search/sort/grid-list, confirm delete, JSON import/export |
| Design | `src/features/design/DesignWorkspace.tsx` | Canvas drag/resize/pan/zoom, multi-select, align/distribute, full inspector, undo, SVG export |
| Motion | `src/features/motion/MotionWorkspace.tsx` | Evaluator preview, zoomable timeline, keyframe CRUD + retime, Bezier, anchor, parenting, Classic 3D data, SVG export |
| Domain | `design/`, `motion/`, `animation/`, `project/`, `timeline/`, `commands/`, `export/` | Pure TS; deterministic evaluator; sync orphans never drop keyframes |
| Storage | `src/storage/persistence.ts` | v2 envelope; web localStorage durable; native in-memory; sanitize on load |
| Theme | `src/theme/{tokens,icons,figmaAssets,typography}` | Grayscale tokens reconciled to Figma; local Figma SVGs |

## Dependencies (actual)

Expo ~58.1.1, React 19.3, RN 0.88.1, react-native-svg, Inter fonts. **Absent**
vs directive §6: Expo Router, NativeWind, Zustand, Reanimated, Gesture
Handler, SQLite, FileSystem, Skia, FFmpeg. Verdicts and evidence in
[ARCHITECTURE.md](./ARCHITECTURE.md) — FFmpegKit is retired (binaries removed
Jan–Apr 2025) and the native stack requires development builds that cannot be
verified in this web-preview environment, so none were installed silently.

## Broken / incomplete found this audit

- Fixed: stale purple/blue accent literals in `figmaAssets` icon selection.
- Fixed previously: Motion transform forced `hold` + invented values; Design
  drags invisible to undo; one-tap project delete.
- Open: native persistence, raster/video export, effects/masks, grouping,
  pre-compositions, audio/video layers (see [FEATURE_COMPARISON.md](./FEATURE_COMPARISON.md)).

## Tests

No test runner committed. Verification = `tsc`, `expo lint`, web export, and
Node domain oracles (`/tmp/verify-domain.cjs`, 22 checks). No duplicate
implementations found; `docs/AUDIT.md` is the superseded Phase-0 note from
the foundation pass.
