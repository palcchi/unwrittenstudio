# QA Report

Date: 2026-12-04 · Environment: Codespace, Node 24, Expo SDK 58.

## Exact commands executed and results

| Command | Result |
|---|---|
| `npx tsc --noEmit` (baseline) | Pass (exit 0) |
| `npx expo lint` (baseline) | Pass (exit 0) |
| `npx expo-doctor` (baseline) | 19/20 pass; 1 pre-existing failure: `@expo/metro-config` should not be installed directly (untouched, unrelated) |
| `npx tsc` (domain → `/tmp/verify-out`) + `node /tmp/verify-domain.cjs` | **17/17 oracle checks passed** (see below) |
| `npx tsc --noEmit` (after Design edits) | Pass |
| `npx tsc --noEmit` (after Motion edits) | Pass |
| `npx expo lint` (first full run) | **Fail**: 1 error (`react-hooks/refs` — Design stage pan created in `useState` initializer) + 2 warnings (unused `rulerW`). Fixed by creating the responder in an effect (Motion pattern) and removing the dead state |
| `npx expo lint` (final) | Pass (exit 0) |
| `npx tsc --noEmit` (final) | Pass (exit 0) |
| `npx expo export --platform web` | Pass — `dist/` exported, web bundle 669 KB (`index-d4c64218….js`) |
| `grep` exported bundle for `Export frame as SVG` / `SELECTED KEYFRAME` / `Import Project` / `Delete project` | All present |
| Live server: `curl http://localhost:8081/` | HTTP 200 (`<title>Unwritten Studio</title>`). Port 8081 was already held by the user's pre-existing dev server — it was **not** stopped or replaced; it serves current code via Metro |
| `curl …/index.bundle?platform=web&dev=true` (3,005,271 bytes) | HTTP 200; contains `Export frame as SVG` ×3, `SELECTED KEYFRAME` ×1 |

## Runtime test results (domain oracles, independent expected values)

All in `/tmp/verify-domain.cjs` (kept outside the repo; re-runnable):

- Interpolation: linear midpoint 50; hold keeps 7; ease-in midpoint 25;
  clamping before/after keyframes; empty track returns base value.
- Timecode: `secondsToFrame(3.6, 30)=108`, `formatTimecode(3.6, 30)="00:03:18"`.
- Project: starter seeds 1 composition on `frame-main`; `syncProject`
  idempotent (same reference); deleting `layer-headline` orphans the motion
  layer with identical keyframe count; `ensureComposition` never duplicates.
- Keyframes: same-frame upsert replaces (value 900 wins); `updateKeyframe`
  patches value/easing without moving time; `retimeKeyframe` moves onto a
  frame and replaces its occupant (no duplicate times); deleting the only
  keyframe drops the track.
- Export: Design SVG contains `width="1920"` and `Make ideas`; composition
  SVG starts `<svg`; `EXPORT_SUPPORT.mp4.supported === false`.
- Evaluator visibility: hidden layers evaluate to zero rows.
- Persistence: `sanitizeProjects` keeps 1 of `[project, project, garbage,
  null, "nope"]`; non-arrays → `[]`.

## Browser test results

**Not performed — NOT VERIFIED.** No browser-automation tool is configured in
this environment. The app was verified at HTTP + bundle level only (above).
No screenshots were taken; none are claimed. A manual playthrough (project
create → Design edit → Motion keyframes → playback → reload persistence) in a
real browser remains the top QA gap.

## Responsive test results

**Not performed on devices — NOT VERIFIED.** Layouts use `useWindowDimensions`
breakpoints (<760 Design, <900 Motion, <1100 compact) with overlay panels on
small screens; correctness was established by code inspection only.

## Known errors

- `npx expo-doctor`: `@expo/metro-config` direct dependency (pre-existing).
  Repro: run `npx expo-doctor` on the untouched tree — same failure.
- No other failing checks. No unresolved runtime errors observed (no browser
  session was run, so runtime UI errors cannot be ruled out).

## Reproduction steps for unresolved bugs

None known. To hunt for UI regressions: `npx expo start --web --port 8081`,
open the preview, then exercise: delete-project cancel path, Shift-click
multi-delete, keyframe retime onto an occupied frame, Loop-off playback end,
SVG export download, and reload persistence.

## Visual-fidelity correction pass (2026-12-04, later session)

| Command | Result |
|---|---|
| Figma MCP `get_figma_data` for `4:10`, `6:2`, `6:75` | Inspected (node trees, fills, type, geometry) |
| `npx tsc --noEmit` (after Home / Design / Motion edits, final) | Pass (exit 0). One transient error seen while `expo export` ran concurrently did not reproduce on re-run |
| `npx expo lint` (final) | Pass (0 errors, 0 warnings after removing dead share state) |
| `npx expo export --platform web` (final) | Pass — 672 KB web bundle, `dist/` exported |
| `curl http://localhost:8081/` | HTTP 200 (pre-existing dev server, not stopped) |
| Dev bundle string checks (`Search projects`, `Design workspace`, `Motion workspace`) | Present in the 3.0 MB dev bundle |
| Concurrent workspace activity | Another session landed Bezier easing work in `MotionWorkspace.tsx`/`evaluate.ts`/`composition.ts` during this pass; files were left as-is once settled and all gates re-run green on the settled snapshot |
| Browser screenshots at 1440×900 (Home/Design/Motion) | **NOT VERIFIED** — no browser-automation tool (no Playwright/Puppeteer/Chromium) exists in this environment; no screenshots taken or claimed |

Functionality was preserved by construction (handlers, domain, sync,
history and persistence untouched except starter-document colors) and the
full gates above pass; hands-on browser playthrough remains unverified.
