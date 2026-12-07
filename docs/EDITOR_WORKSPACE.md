# Editing in Design and Motion

A page is the shared workspace. Frames keep their page positions in both Design and Motion. A Motion composition references its source Design frame, and its tracks reference source layers by stable ID.

## Workspace and navigation

The header contains project navigation, menus, undo/redo, and export. The centered bottom toolbar uses icons throughout and starts with creation tools. Design orders Select/Hand, Frame, Shape, and Text from left to right. Motion starts with Select and Pan. A divider separates those tools from the Design/Motion mode group at the right end. A ruler/pointer opens Design and a diamond with a motion trail opens Motion. These workspace buttons share an inset neutral group with a raised white active surface; the active editing tool uses a blue square with a white icon. Hover a control to see its name, and use Tab/Enter/Space to operate it with the keyboard. Workspace and inspector tabs also support arrow-key focus navigation.

The Design sidebar contains pages and layers; drawing tools and frame presets live in the bottom toolbar. Each command keeps its dropdown immediately beside it. Both workspaces place a compact percentage/zoom menu at the right side of the inspector header, separate from creation tools. Below 1024 pixels it moves to the application header so it stays accessible while sidebars are closed; only one zoom control is rendered. Motion keeps Select and Pan directly available, with Fit all frames and Fit active frame in its zoom menu. Sidebars meet the canvas directly and become overlays below 1024 pixels so the canvas and toolbar retain room. New pages have a plain white background; existing page colors and artwork fills are retained.

The toolbar uses 20-pixel icons in 40-pixel desktop tool buttons; its workspace segments use 36-pixel buttons inside their own group. Shared inspector commands use 18-pixel icons and 36-pixel buttons and fields. The white toolbar tray has a 16-pixel corner radius, a fine edge, and restrained elevation; field corners are 8 pixels. A 4/8/12/16-pixel spacing rhythm, white active mode surfaces over soft neutral groups, and charcoal primary actions follow the supplied visual references. These measurements are choices for this editor. Command labels appear in tooltips and remain available to assistive technology. Property values, sizing modes, layer names, easing choices, and timecodes stay visible. Both canvas toolbars sit 18 pixels above the viewport edge and keep command/dropdown pairs together on narrow screens. The layout comparison and remaining functional gaps are recorded in [FIGMA_GAP_AUDIT.md](./FIGMA_GAP_AUDIT.md).

The header's check icon reports **Saved on device** on hover; a clock marks a session-only save. Export uses a single icon in the header. Inspector commands such as add/remove animation, create/reset/detach component, and layout actions use compact icon buttons with full action names on hover. Advanced Motion sections remain collapsible. Timeline Auto-key, Snap, and Loop are icon toggles; the pressed appearance and tooltip report their current state. The export dialog groups still-image formats separately from animation and shows output dimensions and rate beside those choices.

Panning moves the page within the viewport without changing layer geometry. Wheel pan, Space-drag, pointer-centered zoom, Fit page, and Fit selection keep surrounding frames accessible. Motion shows neighboring frames in their Design state while the active frame supplies the composition, playhead, inspector, and timeline. Opening an unanimated frame creates its composition once.

The active frame evaluates its animation at the playhead. Static children remain visible. Text, fills, hierarchy, clipping, and ordering use the same source artwork as Design; saved Motion overrides remain in effect.

## Selecting and arranging artwork

Shift-click layers to extend or reduce a selection. Shared inspector fields show **Mixed** when selected values differ. Changing a shared field applies it to editable selected layers; inherited locks are respected. A heterogeneous selection does not expose one layer's text content as the entire selection's content. Shared fill edits preserve each layer's text and typography.

Dragging and resizing show alignment guides near other visible objects. Snapping uses a screen-space threshold so its sensitivity follows zoom. Hold Alt/Option to move or resize freely. Escape or pointer cancellation restores the gesture's starting geometry. Moving selected ancestors carries their descendants without moving them twice.

### Auto layout

Group/Ungroup, Frame selection, and Auto Layout wrapping are available in Arrange and in the selection's Structure section. Use Ctrl/Cmd+G, Ctrl/Cmd+Shift+G, Ctrl/Cmd+Alt+G, and Shift+A respectively. Drag a layer row between rows to reorder, or onto the center of a frame/group to reparent. The Parent selector provides a keyboard-accessible alternative. These operations preserve layer identities, world geometry, and linked Motion keyframes where the transform is representable. Unsupported animated transfers report a reason instead of changing the artwork. See [Content workflows](./CONTENT_WORKFLOWS.md).

Select one frame or group and choose **Add auto layout**. Set Horizontal or Vertical, gap, padding on each side, and Start/Center/End cross-axis alignment. Visible children flow in document order. Hidden children leave no space; locked children still follow changes to their parent's layout.

| Sizing | Behavior |
|---|---|
| Fixed | Keep the current explicit dimension; edit its size field. |
| Hug contents | Compute a container dimension from its visible children, gaps, and padding. |
| Fill container | Allocate a child's dimension from a fixed parent axis. Multiple children filling the flow axis share the available space. |

Hug and Fill cannot depend on each other on the same axis. Changing a parent axis to Hug converts incompatible child Fill settings to Fixed. A nested auto-layout container using Fill has its own corresponding axis set to Fixed. Managed position and size fields are read-only, and unavailable resize handles are hidden.

Nested containers are measured from their children before Fill space is allocated. **Remove auto layout** preserves the resulting positions and dimensions. Reflow is saved as ordinary Design geometry, so Motion and export use the same positions and frame sizes.

This implementation supports horizontal/vertical stacks and wrapping with measured text. Auto width sizes text to its content; Auto height wraps to its current, Fill, or constrained width. Nested Hug containers resize in the same transaction. Min/max bounds apply to Fixed/Hug/Fill; capped Fill items redistribute unused space. Start/Center/End/Between controls main-axis spacing, and Line gap separates wrapped rows/columns. Wrapping requires a definite main axis; grid remains unavailable.

Position controls expose Absolute for children of Auto Layout. Absolute children are excluded from flow/Hug and can be pinned using constraints, as can children of free frames/groups. Constraints preserve leading/trailing/center offsets or stretch between both edges, with min/max taking precedence. Hidden layers leave no flow space and locked children can still follow their parent's layout. Layout uses local boxes and preserves rotation/scale. Content can overflow when its minimum sizes cannot fit; Clip content controls visibility. See [Responsive layout](./RESPONSIVE_LAYOUT.md) for behavior, component integration, and limits.

### Images, text, and prototype

Place image is available in File and the Shape dropdown (Ctrl/Cmd+Shift+K). Images are embedded in the project, including JSON backups. The Image inspector supports replacement, Crop to fill, Fit image, and focal X/Y. Static SVG is imported as an image. GIF/APNG/animated WebP use their default/first frame. Inputs are limited to 2 MiB; large decoded images and unsupported active/external SVG content are rejected with a useful message.

Typography offers Inter, Arial, Georgia, and Courier New, line height, letter spacing, and Fixed/Auto width/Auto height sizing. Inter is bundled; system choices use explicit fallback stacks. Design, Motion, recursive prototype preview, and SVG use shared line breaks and image placement. Downloaded SVG and raster exports embed the used bundled Inter faces. Prototype clicks and keyboard activation work inside nested groups/components, respecting each ancestor's transform, visibility, opacity, and clipping.

### Reusable components

Select artwork and choose **Make component**, then **Insert instance**. A main component supplies its linked instances within the same file. Existing instance layers keep stable IDs as the main changes.

Edit an instance field, such as text, fill, or size, to retain a local override. Other fields continue to follow the main. **Go to main component** selects the source. **Reset overrides** resets the selected instance's overrides, including when a child is selected, while keeping its canvas placement. **Detach instance** keeps its current artwork and IDs and removes that instance's source link; nested instances retain their own links.

The instance's structure follows the main. Adding, deleting, reparenting, or reordering its internal layers detaches the affected instance to preserve the structural edit. Deleting a main detaches its instances without deleting their artwork. This is a local main/instance model; variants, component properties, and shared libraries are not implemented.

## Setting values and animating

With **Auto-key off**, editing a property with no keyframes saves a static Motion value. It leaves the Design source unchanged and applies at every time. **Use Design value** removes that static override.

Use a property's diamond or **Add keyframe** to record a value at the playhead. Once that property has keys, later value edits update or add a key at the playhead, even when Auto-key is off. **Auto-key on** also starts animation for previously static properties. Existing keys retain their IDs and easing when their values change.

**Make property static** evaluates the selected property at the current time, removes its track, and retains that visible value as a static override. Undo restores the removed track. It affects that property only.

### Timeline selection and timing

Expand a layer to reveal its animated properties; a collapsed layer groups keys at the same time. Click a key to select it and move the playhead. Shift-click toggles selection, and dragging a box through lanes selects multiple keys. Dragging selected keys preserves their relative timing and stays within the composition duration.

**Snap on** quantizes the dragged anchor to the composition frame rate and offers nearby keys, the playhead, and duration boundaries as targets. **Snap off** allows fractional times. Dropping or pasting keys onto occupied times replaces the existing keys on those same properties; undo restores the previous state.

These shortcuts apply while the timeline has focus:

| Shortcut | Action |
|---|---|
| Ctrl/Cmd+A | Select all timeline keys. |
| Ctrl/Cmd+C, X, V | Copy, cut, or paste keys at the playhead. |
| Ctrl/Cmd+D | Duplicate the selection one frame later, within the available duration. |
| Delete/Backspace | Delete selected editable keys. |
| Left/Right | Move the playhead one frame; Shift changes the step to ten frames. |
| Alt/Option+Left/Right | Move selected keys one frame; add Shift for ten frames. |
| F9 | Apply ease-in-out to selected keys. |
| Escape | Cancel an active drag, or clear the key selection. |

The keyframe clipboard is internal to the running editor. A selection from one layer can paste onto the selected destination layer. A selection spanning layers retains its matching destinations; missing or locked destinations are skipped. Copies keep their relative timing, values, and easing and receive new key IDs. A selection longer than the destination composition is rejected.

### Animation curves

Select one key and open **Animation curve**. The value graph samples the same evaluator used by playback and export, including Hold jumps and Bézier overshoot. **Segment easing** controls the transition from the selected key to the next key. The final key has no outgoing segment; use **Edit previous transition** to edit its incoming transition.

Choose Bézier to use a preset, drag its two handles, or edit their numeric values. Focused handles support arrow-key adjustment; Shift makes a larger adjustment. X handles stay within 0–1, and Y handles permit bounded overshoot. Escape cancels the active curve gesture. For several selected keys, the inspector offers a shared easing change.

## Undo, saved projects, and session state

Each project has **one editing history across Design and Motion** for the current application session. Switching workspaces does not clear it. A completed canvas drag, timeline drag, curve gesture, or numeric editing session produces one undo step. Layout reflow, component propagation, and Design-to-Motion synchronization belong to the same source edit. Merely opening a composition, selecting content, scrubbing, or moving the viewport does not add an undo step.

Projects save locally in browser storage. Version-2 JSON backups retain layer/frame IDs, Motion source links, keyframes, static Motion values, and the optional `autoLayout`, `layoutSizing`, and `component` metadata. Existing documents without these fields remain valid. Replacing an imported project clears its previous editing history.

Undo/redo stacks, viewport, selections, per-composition playheads, Auto-key state, and the internal keyframe clipboard are session state. They are absent from saved project JSON. A full reload restores the saved document and page/frame route, fits the canvas, and starts fresh editing history. A GitHub Pages URL opens the editor; saved projects remain local to the browser origin. Use JSON backup/import when moving work between origins or devices.

## Export and backup

The export dialog distinguishes three outputs:

| Output | What it contains |
|---|---|
| Still image: SVG, PNG, JPEG | The selected Design frame, or the active Motion frame evaluated at the displayed playhead, at its full dimensions. |
| Animation: Animated GIF | The composition duration, limited to 15 FPS and a maximum longest side of 640 pixels. The dialog shows the actual output size and rate. |
| Backup in Projects | Editable project JSON for local backup and import, including optional layout/component metadata and animation data. |

Video encoding, audio/video tracks, masks, production 3D shading, and collaborative editing are not provided by these workflows. Saved camera/light controls do not imply a complete 3D renderer.

Implementation contracts are in the [shared history store](../src/domain/commands/projectHistory.ts), [layout normalizer](../src/domain/design/layout.ts), [component synchronization](../src/domain/design/components.ts), [timeline operations](../src/domain/timeline/keyframes.ts), and [animation evaluator](../src/domain/animation/evaluate.ts). See [ROADMAP.md](./ROADMAP.md) for current scope and [WEB_MIGRATION.md](./WEB_MIGRATION.md) for hosting and storage details.
