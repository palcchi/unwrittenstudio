# Unwritten Studio — Repository Audit (Phase 0)

Date: audit of checkout at Expo SDK 58 (`expo ~58.1.1`, React 19.3, RN 0.88.1, TypeScript strict).

## 1. Current architecture summary
- Entry: `index.ts` → `App.tsx` (single-file shell, `useState` mode `home|design|motion`). No Expo Router (`src/app/` absent despite AGENTS.md), no state library, no persistence.
- Domain: `src/domain/design/document.ts` — flat `DesignDocument { width, height, background, layers: LayerBase[] }`, `LayerKind = frame|rectangle|ellipse|text` (no rectangle creation in UI), stable string IDs via `createId()`, schemaVersion 1.
- Features: `src/features/design/DesignWorkspace.tsx`, `src/features/motion/MotionWorkspace.tsx` (compressed single-line components).
- Docs: `docs/PRODUCT_SCOPE.md`, `docs/TECHNICAL_ARCHITECTURE.md` describe a larger vision (Skia, SQLite, video workspace) not yet in code. This brief supersedes the Video workspace: scope is Design + Motion + Classic 3D in one project.

## 2. What actually works
- Home shell renders, New Project / project card navigate to Design.
- Design: add frame/ellipse/text, select, rename, numeric X/Y/W/H, fill palette, delete, crude zoom. Canvas renders layers as scaled absolute `View`s.
- Motion: composition list derived from `type==='frame'` layers, Classic 3D toggle (visual only).

## 3. UI prototypes only (not functional)
- Motion viewer is a static illustration ("Ideas in motion"), not the document. Timeline tracks are hardcoded strings; Play toggles a boolean but time only advances via step button; no keyframes, no evaluator.
- Classic 3D shows an axis doodle; no 3D transform model.
- Home shows one hardcoded project card; search/folders/menus absent.
- Design: no drag/resize/rotate handles, multi-select, grouping, lock/visibility UI (fields exist, unwired), undo/redo, frame nesting/clipping, rectangle/line/pen/image tools.

## 4. Load-bearing bugs
- `App.createProject` builds a doc, but `DesignWorkspace` ignores props and re-initializes from `starterDocument`; returning from Motion remounts Design and loses edits. Design→Motion passes the doc, Motion→Design does not.
- Frames are ordinary flat layers: no children, so a frame cannot become a composition of its contents.
- `app.json` `userInterfaceStyle: "dark"` contradicts the light-theme brief.

## 5. Technical risks
- Rendering: plain `View`s suffice for the foundation (web + native) but will cap out for vectors/effects; Skia/Gesture Handler/Reanimated not installed — defer until a benchmark justifies native deps (keeps browser preview working).
- 3D: no engine; foundation uses perspective transforms on 2D planes (honest 2.5D), camera/light as data, behind the composition model so a real renderer can replace the viewer.
- Persistence: web `localStorage`, native in-memory fallback until AsyncStorage/SQLite is added; versioned format with migration hook from day one.
- No tests exist; quality gates are `tsc --noEmit`, `expo-doctor`, web export.

## 6. Recommended architecture (implemented in this pass)
```
src/domain/design/document.ts    DesignDocument, DesignLayer (parentId→frame), presets
src/domain/motion/composition.ts Composition, MotionLayer (sourceLayerId), Keyframe, 3D
src/domain/animation/evaluate.ts Pure interpolation/easing + composition evaluator
src/domain/project/project.ts    Project aggregate, create/sync (sync.ts logic inside)
src/storage/persistence.ts       Versioned local-first save/load + migration
src/features/home|design|motion  UI only; all mutations via domain helpers
App.tsx                          Project store (reducer-less useState + autosave)
```
Key rule: Design owns source geometry/fill/text; Motion owns animated overrides keyed by `sourceLayerId`. Sync adds new layers, renames, resizes; deleted sources become orphaned (keyframes preserved), never silently dropped.

## 7. Prioritized plan / files
1. Domain + evaluator + sync (new files above) — done this pass.
2. Home browser (search, create/open/duplicate/delete, persistence) — `src/features/home/HomeScreen.tsx`.
3. Design editor rewrite (frames+presets, drag, inspector, hierarchy, undo) — `DesignWorkspace.tsx`.
4. Motion rewrite (frame→composition, real viewer, timeline/keyframes/playback, Classic 3D toggle + camera) — `MotionWorkspace.tsx`.
5. Wire `App.tsx`, fix `app.json` to light, verify gates.
Later: Skia renderer, graph editor, effects/masks, nested comps, video export, native persistence.
