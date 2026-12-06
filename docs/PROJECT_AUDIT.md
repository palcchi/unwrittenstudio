# Project Audit (Phase 0)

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
