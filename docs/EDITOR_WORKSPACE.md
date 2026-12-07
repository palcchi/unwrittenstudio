# Working with frames in Design and Motion

A page is the shared workspace. Frames keep their positions on that page in both Design and Motion. A Motion composition references its source Design frame; it does not create a detached copy of the artwork.

## Editor layout

- A flat header contains project navigation, menus, Design/Motion tabs, and the primary export action.
- The Design sidebar contains pages and layers. Drawing tools and frame presets are available in the bottom toolbar, with no second Tools panel.
- The canvas uses a plain surface and new pages default to white. Existing page colors and artwork fills are retained; the canvas color field always shows the saved value.
- Sidebars meet the canvas directly, without floating card margins. Panning moves the page beneath the viewport; content outside the visible viewport is naturally hidden, and reappears when panned back. Panning does not modify layer geometry.

## Motion on the same page

Motion shows the other frames on the current page while the selected frame supplies the active composition and timeline. Other frames remain visible in their Design state. Clicking a frame selects its composition; a composition is created once if the frame has not been animated before.

The active frame is outlined and named. Its tracked layers use the animation evaluator at the playhead. Source content without an animation track remains part of the frame. Frame fills, source text sizing, ordering, and static children are kept consistent with Design. Explicit saved animation overrides are retained.

Use the frame or layer list to select content, and the timeline to change the playhead. Fit page shows the surrounding work; fit active frame provides a closer view without changing the document. Wheel pan, Space-drag, and pointer-centered zoom work on the page canvas.

## Working position and saved data

The current page viewport and source-layer selection are shared between Design and Motion. Each composition's playhead is remembered while the application remains open. These are transient editor settings, kept separately from project backups and the saved document schema. A full reload restores the page/frame route and saved document, then fits the canvas again.

Design and Motion still have their own editing history. This change does not introduce a shared cross-workspace undo stack, collaboration, a new renderer, or new export formats.

Projects continue to save locally in the browser with JSON backup/import. A GitHub Pages link opens the editor; it does not upload or share a user's saved projects.
