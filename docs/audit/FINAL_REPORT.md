# Unwritten Studio — Final Report

Date: 2026-12-04 · Session: `01a2425d-d64e-7ef2-92c0-b78280616959` · Repo: `/workspaces/unwrittenstudio`

## Overall project status

**Not fully complete.** The application is a working, verifiable creative editor —
Design + Motion + Classic 3D foundation in one local-first project — and it is
**not production-ready**. This session closed the largest functional gaps that
remained after the foundation pass (dead controls, uneditable keyframes, a
transform inspector that disagreed with the canvas, no export, unconfirmed
deletes, hidden mobile panels). Everything claimed below is split into
implemented / tested / visually verified in `QA_REPORT.md`; UI interaction was
verified at bundle + HTTP level only, never by screenshot.

## What was implemented this session

- **Home / Project management** — delete now requires an explicit confirmation
  banner (design frames + keyframes are named in the warning); real **Import
  Project** (web file picker, validated, existing projects kept, ID collisions
  re-minted) and **Export JSON** (versioned envelope, re-importable); Shared
  Projects nav with an honest empty state; neutral grayscale card previews
  matching Figma `4:10`.
- **Design workspace** — web keyboard shortcuts (undo/redo, delete, duplicate,
  copy/paste, arrow nudge, Escape); hand-tool canvas pan + Fit/Reset view;
  corner-drag resize; functional contextual Align/Duplicate/Lock bar;
  multi-select (Shift-click, bulk delete/duplicate/nudge); layer search and
  lock toggles; inspector completed (scale X/Y, flip H/V, stroke + width, fill
  hex editing, font-weight and text-align controls); drag/typing now record
  single undo steps via transient snapshots; mobile Layers/Inspector overlays
  instead of hidden panels; honest “Saved on this device · Local draft” status;
  **Export frame as SVG**.
- **Motion workspace** — transform inspector now reads the preview evaluator
  (the old code forced `hold` easing and invented 120/84 fallbacks); keyframe
  selection with per-keyframe value/easing edit, ±1-frame retiming and delete;
  frame-step, Loop and Snap toggles; timeline zoom is now real pixels-per-second
  with horizontal lane scrolling, per-second ruler and per-property current
  values (`7 tracks · 12 keyframes`-style counts); composition rename that also
  renames the Design frame so sync cannot revert it; FPS/duration notes;
  preview click-to-select, preview zoom, safe-area guides; Properties/Effects
  tabs (Effects is an honest empty state); full camera fields and editable
  light data under Classic 3D; **Export frame as SVG** at the playhead; web
  shortcuts (Space, arrows, Home/End, undo/redo, Delete).
- **Domain** — `updateKeyframe` / `retimeKeyframe` / `findKeyframe`
  ([composition.ts](../../src/domain/motion/composition.ts)); separated export
  pipeline ([svg.ts](../../src/domain/export/svg.ts)) generating standalone SVG
  from the same evaluator as the preview, plus project JSON; persistence now
  sanitizes malformed saves and reports whether the durable write landed
  ([persistence.ts](../../src/storage/persistence.ts)).

## What was improved

- Motion timeline scrubbing geometry (pixels-per-second instead of measured
  percentage lanes), playback loop semantics (pauses at end when Loop is off),
  save-status honesty, Figma-neutral Home previews, removal of fake tools
  (Comment/Pen mislabels) and dead buttons (Motion Share, Fit).

## What remains incomplete

- Native (iOS/Android) durable persistence — still in-memory only.
- PNG/JPEG/GIF/MP4 export — no rasterizer/encoder in this bundle (see
  `EXPORT_SUPPORT`); SVG + JSON only.
- Full 3D renderer, light shading, graph-editor curve editing, effects stack,
  grouping, components, prototyping, starred projects, sharing/community.
- Pixel-level Figma comparison and hands-on browser playthrough were **not**
  performed (no browser automation in this environment).

## Current architecture

Expo SDK 58 / React 19.3 / RN 0.88.1, single `App.tsx` shell (`home|design|motion`,
no Expo Router despite `AGENTS.md`). Pure domain (`design`, `motion`,
`animation/evaluate`, `project` sync, `timeline`, `commands`, new `export`)
under three feature workspaces; versioned localStorage envelope (`v2`) on web.
Design owns source geometry; Motion owns keyframed overrides by stable
`sourceLayerId`; sync orphans — never deletes — animation data.

## Product readiness assessment

Suitable for continued development and web-preview evaluation. Not suitable
for release: no native persistence, no raster/video export, no automated UI
test suite, no device testing.

## Known limitations

See [TECHNICAL_DEBT.md](./TECHNICAL_DEBT.md). Load-bearing ones: native saves
do not survive restart; light data does not shade the preview; the easing
graph is the Figma reference SVG, not a live curve editor.

## Recommended next steps

1. Browser playthrough + screenshot comparison against Figma `4:10`, `6:2`, `6:75`.
2. Native persistence (AsyncStorage/SQLite) behind the existing envelope.
3. Raster export proof-of-concept (canvas/Skia) before advertising PNG.
4. Grouping + components in Design; Bezier easing handles in Motion.

## Visual-fidelity correction pass (2026-12-04, later session)

The “UI beda ga kek figma” mismatch was addressed with a coherent first
visual pass over all three screens, driven by fresh Figma MCP inspection
of `4:10`, `6:2` and `6:75` (not prior audit summaries):

- Shared tokens converged from purple/blue/coral to the rendered Figma
  grayscale system; `docs/VISUAL_DIRECTION.md` updated to match, ending
  the two-authorities conflict noted previously.
- Home lost the editorial hero and now follows the `4:10` rail, toolbar,
  compact card and details-panel hierarchy.
- Design and Motion were restructured from floating rounded panels to
  flat 56px header + 32px menu + 240/272px panel layouts with Figma
  dimensions for artboard (672px), viewer (560px), toolbars, timeline
  tracks, keyframes and playhead.
- All functionality (editing, sync, keyframes, playback, undo/redo,
  import/export, persistence) is preserved; `tsc`, `lint` and web
  `export` pass and the preview serves HTTP 200.

Still not production-ready, and visual parity is **not** screenshot-
verified: no browser automation exists in this environment, so the
1440×900 screenshot diff remains the top remaining QA step. Remaining
deltas are itemized in `FIGMA_FIDELITY_AUDIT.md`.
