# Technical Debt

## Incomplete features

- **Native persistence**: web uses durable localStorage; iOS/Android keep an
  in-memory copy only (`src/storage/persistence.ts`). Projects do not survive
  a native restart. Fix behind the existing v2 envelope (AsyncStorage/SQLite).
- **Raster/video export**: SVG + JSON only. PNG/JPEG need a rasterizer
  (canvas/Skia) and GIF/MP4 an encoder; `EXPORT_SUPPORT` in
  `src/domain/export/svg.ts` is the capability contract — keep it honest.
- **Effects, masks, blend modes, graph editor**: absent. Effects tab is an
  explicit empty state; the easing graphic is a static Figma SVG, not a live
  Bezier editor.
- **Design**: no grouping/nesting on canvas, no components, no image asset
  import (image layers are styled placeholders), single-corner resize, no
  rotation-handle drag, multi-select excludes canvas marquee/shift-drag.
- **Motion**: no keyframe drag on lanes (retime via ±frame buttons), no
  multi-keyframe selection, no spatial paths, camera/lights are not
  keyframable, light intensity does not shade the preview.
- **Product**: no starring, sharing, community, cloud sync, or accounts —
  intentionally honest empty states in a local-first build.

## Architectural risks

- `App.tsx` is a hand-rolled store (`useState` + autosave effect); no Expo
  Router despite `AGENTS.md`. Route deep-linking and per-project URLs will
  need a router migration that preserves the `home|design|motion` contract.
- History is snapshot-based (Design 40, Motion 50 full-project copies). Fine
  at this scale; large documents will need command-based history.
- Composition rename writes through to the Design frame inside Motion —
  correct for sync, but couples the workspaces; a future comp-specific name
  needs a schema decision (schema v3) instead of an exception.
- Timeline zoom keeps heads fixed and scrolls lanes in a nested horizontal
  `ScrollView`; very long compositions rely on that scroll on all platforms.

## Performance risks

- Playback uses a 33 ms interval and re-renders evaluated layers each tick;
  untested on low-end devices. No frame-drop instrumentation exists.
- Web bundle is 669 KB (export) / ~3.0 MB (dev bundle) — no code-splitting.
- Rendering is plain `View`s; many-layer compositions will cap out before a
  Skia renderer becomes necessary (deliberately deferred, see `docs/AUDIT.md`).

## Persistence limitations

- Single-key localStorage envelope; quota failures surface only as
  `{ durable: false }` (UI wording) — no retry/compaction.
- `sanitizeProjects` drops unusable entries silently on load; acceptable for
  corruption safety, but a future import should report per-file drops (Home
  import already counts accepted projects).

## Rendering limitations

- 3D is 2.5D: perspective scale + `rotateX/Y` transforms + Z sort. No mesh,
  no true camera projection (camera X/Y/Z/FOV stored; FOV drives perspective
  scale only), no shadow/lighting model.
- SVG export flattens text runs to plain lines and approximates 3D rotation
  with perspective scale; it is frame-accurate for 2D transforms/opacity.

## Security considerations

- Import accepts arbitrary JSON files: mitigated by structural sanitization
  (no code execution, unknown fields inert, duplicate IDs dropped). File
  contents are never rendered as HTML; SVG export escapes text.
- No secrets, accounts, or network calls exist in the app. Keep it that way
  until an auth model is designed.

## Future refactoring requirements

1. Extract shared inspector/field components (Design and Motion duplicate
   `fieldBox`/`chip` styling).
2. ~~Resolve the palette authority conflict~~ — done 2026-12-04: tokens and `VISUAL_DIRECTION.md` both record the Figma grayscale system; legacy token names are aliases. Remaining: extract shared inspector/field components.
3. Introduce a test runner (domain is pure and ready) and commit the
   `/tmp/verify-domain.cjs` oracles as a real suite.
4. Router + native persistence migration as one planned change.

## Visual debt after the correction pass (2026-12-04)

- No screenshot-diff harness exists; Figma parity is matched from node
  data (fills/geometry/type), not rendered pixels. Add a Playwright (or
  equivalent) capture of Home/Design/Motion at 1440×900 and diff against
  Figma exports before claiming pixel parity.
- Menu rows (File/Edit/… in both editors) are visual labels without
  dropdowns; either implement menus or keep them explicitly decorative.
- Header button label sets differ from Figma (functional substitutes:
  Open in Motion / Design / Preview instead of Preview/Save copies).
- Easing graph remains the static Figma SVG, not a data-driven curve.
