# Session Handoff

## Current working directory

`/workspaces/unwrittenstudio` (Expo SDK 58, React 19.3, RN 0.88.1, TS strict).
Start every session with `AGENTS.md` — Expo APIs change per SDK; this repo
pins `expo ~58.1.1`. Use `npx` (no `bun.lock`).

## Current application architecture

- Entry: `index.ts` → `App.tsx` — single-file shell, `useState` mode
  `home|design|motion`, project list + autosave. **No Expo Router** (despite
  `AGENTS.md`); do not assume `src/app/` exists.
- Domain (pure, UI-free): `src/domain/design/document.ts` (frames/layers,
  stable IDs), `src/domain/motion/composition.ts` (compositions, keyframes,
  3D), `src/domain/animation/evaluate.ts` (deterministic evaluator — preview
  and SVG export share it), `src/domain/project/project.ts` (`syncProject`:
  renames/resizes propagate, deletions orphan, keyframes never dropped),
  `src/domain/timeline/time.ts` (frame snapping/timecode),
  `src/domain/commands/motionHistory.ts`, `src/domain/export/svg.ts`.
- Storage: `src/storage/persistence.ts` — v2 localStorage envelope on web,
  in-memory on native; `sanitizeProjects` guards every load/import.
- Features: `src/features/home/HomeScreen.tsx`,
  `src/features/design/DesignWorkspace.tsx`,
  `src/features/motion/MotionWorkspace.tsx`,
  `src/features/export/download.ts` (web download adapter).
- Theme: `src/theme/tokens.ts` (single token source), `figmaAssets.tsx`
  (local Figma SVGs in `assets/figma/`), `icons.tsx`, `typography.tsx`.

## Important source files

| File | Why it matters |
|---|---|
| `src/domain/project/project.ts` | Sync contract — never break orphan preservation |
| `src/domain/animation/evaluate.ts` | Preview/export parity — keep pure & deterministic |
| `src/domain/motion/composition.ts` | `upsertKeyframe`/`updateKeyframe`/`retimeKeyframe`/`deleteKeyframe` |
| `src/storage/persistence.ts` | Envelope v2; first-launch seed; empty array is valid |
| `App.tsx` | Project store, import merging, mode switching + sync on Motion entry |

## Completed work

Foundation (prior pass): domain models, sync, persistence, all three
workspaces. This session (2026-12-04): confirmed deletes, JSON import/export,
SVG export, Design keyboard/pan/resize/align/multi-select/search/mobile
panels, Motion evaluator-true transform, per-keyframe editing, frame-step/
loop/snap, zoomable timeline, composition rename, safe areas, full
camera/lights data, Effects honesty, persistence hardening. Details:
[IMPLEMENTATION_LOG.md](./IMPLEMENTATION_LOG.md), [FEATURE_MATRIX.md](./FEATURE_MATRIX.md).

## In-progress work

None left mid-edit. All files typecheck and lint clean.

## Last verified application state

2026-12-04 (correction pass): `npx tsc --noEmit` pass · `npx expo lint`
pass (0 warnings) · `npx expo export --platform web` pass (672 KB bundle) ·
pre-existing dev server on port 8081 returns HTTP 200 and serves the new
bundle. **No browser playthrough or screenshots** — visual QA is NOT
VERIFIED; layout was matched to Figma MCP node data. See
[QA_REPORT.md](./QA_REPORT.md).

## Build and test commands

```bash
npx tsc --noEmit
npx expo lint
npx expo export --platform web
npx expo start --web --host localhost --port 8081   # preview
# Domain oracles (recreate /tmp/verify-out if cleaned):
npx tsc --ignoreConfig src/domain/project/project.ts src/domain/animation/evaluate.ts src/domain/motion/composition.ts src/domain/export/svg.ts src/storage/persistence.ts src/domain/timeline/time.ts --module commonjs --target es2020 --moduleResolution node --skipLibCheck --outDir /tmp/verify-out
node /tmp/verify-domain.cjs
```

## Preview instructions

A dev server may already be running on port 8081 (it was during this
session — do not kill processes you did not start). Open
`http://localhost:8081/` in a browser. If it is down, start it with the
command above; in this sandbox nothing outlives the session unless started
detached, so treat the URL as “after starting”.

## Current blockers

- No browser-automation tool configured → visual QA blocked by environment,
  not by code. `npx expo-doctor` reports one pre-existing issue
  (`@expo/metro-config` direct dependency).

## Exact next implementation task

**Browser screenshot diff, then native persistence.** The palette decision
is settled (2026-12-04 correction pass: tokens + `VISUAL_DIRECTION.md`
converged to the Figma grayscale system; all three screens restructured —
see `IMPLEMENTATION_LOG.md`). Next: capture Home/Design/Motion at
1440×900 in a real browser, diff against Figma `4:10`/`6:2`/`6:75`, and
close the itemized deltas in `FIGMA_FIDELITY_AUDIT.md`. After that:
native persistence (AsyncStorage/SQLite) behind the v2 envelope.

## Warnings — do not modify blindly

- **Never** make `syncProject` delete orphaned layers/compositions or their
  keyframes; orphaning is the product contract (domain-tested).
- **Never** seed demo projects into an existing save; an empty project list
  is a valid user state (`persistence.ts`).
- Do not edit `ios/`/`android/` (generated; none exist) or hand-edit
  `dist/` (export output). Do not remove `assets/figma/` SVGs or the
  `react-native-svg-transformer` wiring in `metro.config.js`.
- Preserve the backup: `/workspaces/_backups/unwritten-studio-before-work-20261204-184301.tar.gz`.
- Do not claim PNG/GIF/MP4 export, 3D rendering, or native save durability
  until implemented and verified — `EXPORT_SUPPORT` is the honest contract.

## Git status and commit information

Single commit `9dc7c10 Initial commit`; the working tree (all app files) is
untracked/uncommitted by design and left for review — no commits, pushes, or
history rewrites were made. `git status` shows `M README.md` (pre-existing)
plus untracked project files.
