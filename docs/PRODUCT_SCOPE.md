# Current delivery target

The latest user direction is web first. Current work focuses on desktop browser editing, canvas reliability and familiar Figma-style controls. Earlier mobile and desktop packaging proposals are historical context.

# Unwritten Studio — Product Scope

> Product vision: professional motion-graphics capabilities with a modern, approachable, touch-first interface.

## 1. Product identity

Unwritten Studio is a native mobile motion-graphics, compositing, and animation application for Android and iOS. Its feature ambition is inspired by the depth of desktop tools such as After Effects; its interface philosophy is inspired by the clarity and approachability of Alight Motion. The product must retain its own visual identity, workflows, and implementation.

**Core promise:** create, animate, composite, and export layered visual compositions on a mobile device without forcing users to navigate a crowded desktop-style interface.

## 2. Experience principles

- **Simple by default, powerful on demand:** expose common controls directly; place advanced controls in contextual panels, expandable sections, and focused editors.
- **Canvas-first:** the composition is the visual center of the workspace.
- **Timeline is always understandable:** clear layer rows, readable timing, visible selection, and predictable gestures.
- **Contextual inspector:** show only properties relevant to the selected layer or tool.
- **Progressive disclosure:** beginner-friendly defaults, with advanced controls available without hiding capability permanently.
- **Touch-first precision:** handles, snapping, gestures, numeric entry, and undo/redo must work well on phones.
- **Non-destructive workflow:** preserve source assets and allow reversible edits wherever possible.
- **Performance transparency:** show progress and explain limitations during caching, preview, and export.

## 3. Product architecture and navigation

Primary destinations:
1. **Home** — recent projects, create project, templates, import.
2. **Editor** — composition viewer, compact tool rail, timeline, contextual inspector.
3. **Assets** — imported media, project assets, reusable elements.
4. **Effects & Presets** — searchable effects, animation presets, user favorites.
5. **Export** — format, resolution, frame rate, quality, destination, render progress.
6. **Settings** — workspace preferences, cache/storage, performance, project defaults.

Editor workspace regions:
- Top bar: back, project name, undo, redo, playback/preview, export.
- Composition viewer: canvas, fit/zoom, safe areas, guides, selection bounds and transform handles.
- Compact tool rail: select, move, shape, text, pen/mask, hand/zoom.
- Timeline dock: time ruler, playhead, layer stack, keyframe indicators, track controls.
- Contextual inspector: transform, appearance, typography, effects, audio, and layer-specific settings.
- Panels should be collapsible or switchable to preserve canvas space on phones. Tablet layout may show more panels simultaneously.

## 4. Editing model

A project contains one or more compositions. A composition contains ordered layers. Layers reference media or generated content and contain time ranges, transforms, appearance settings, effects, and animated properties.

Supported layer families:
- Text layer
- Shape layer (rectangle, ellipse, polygon, star, line)
- Image layer
- Video layer
- Audio layer
- Solid/background layer
- Null/controller layer (advanced)
- Camera/light/3D layer only after a dedicated technical feasibility phase

Layer operations:
- Select, rename, duplicate, delete, reorder
- Show/hide, solo, lock, mute audio
- Group/ungroup and parent/child relationships
- Trim in/out points, split where supported, adjust layer duration
- Copy/paste, copy/paste style, align, distribute, snap
- Pre-compose / nested composition as a later advanced workflow

## 5. Feature catalogue — core editor

### 5.1 Composition and canvas
- Custom width and height
- Common aspect-ratio presets: 16:9, 9:16, 1:1, 4:5, 3:4
- Frame-rate presets and custom duration
- Background color and transparency preview
- Canvas fit, zoom, pan, center, and reset
- Grid, rulers, guides, safe margins, snapping
- Preview quality settings and draft/full-resolution preview
- Composition duplication and settings changes

### 5.2 Transform and layout
- Position X/Y
- Scale X/Y, uniform scale lock
- Rotation
- Opacity
- Anchor point / pivot
- Skew where feasible
- Bounding-box handles and direct manipulation
- Numeric input for precision
- Align to canvas, center, edge, and distribute
- Snapping and alignment guides

### 5.3 Timeline and layer management
- Multi-track layer timeline
- Time ruler, playhead, current-time display
- Scrub, zoom timeline, horizontal scroll
- Track height and compact/expanded layer rows
- In/out points and duration
- Keyframe markers and selected-keyframe state
- Layer visibility, lock, solo, mute
- Drag reorder and snapping
- Range/work-area selection
- Undo/redo history
- Timeline navigation to selected layer or keyframe

### 5.4 Keyframe animation
- Keyframe any supported animatable property
- Add, select, move, duplicate, and delete keyframes
- Auto-keyframe mode with clear visual state
- Linear, hold, ease-in, ease-out, ease-in-out interpolation
- Per-keyframe temporal interpolation settings
- Spatial interpolation for position where supported
- Keyframe copy/paste
- Multi-keyframe selection and time shifting
- Animated properties expanded under each layer

### 5.5 Graph editor and motion curves
- Value graph and speed graph
- Bezier handles and curve shaping
- Preset easing curves
- Per-keyframe influence/velocity controls where appropriate
- Fit graph, zoom, pan, reset
- Preview motion curve changes
- Graph editor is an advanced focused mode, not permanently occupying the main workspace

### 5.6 Text and typography
- Add editable text layers
- Font family, size, weight, style
- Fill, stroke, shadow
- Alignment, line spacing, letter spacing
- Paragraph layout and text box
- Text on path as a later feature
- Per-character/word animation as an advanced feature
- Text animation presets and editable keyframes

### 5.7 Shape and vector tools
- Rectangle, rounded rectangle, ellipse, line, polygon, star
- Fill and stroke
- Stroke width, cap, join, dash
- Gradient fill where supported
- Rounded corners and path controls
- Pen tool and editable bezier paths as an advanced phase
- Shape groups and path operations as later capabilities

### 5.8 Effects and appearance
- Effect stack per layer
- Enable/disable, reorder, duplicate, remove effects
- Effect parameters exposed in contextual inspector
- Blur, Gaussian blur, shadow, glow, color adjustment, hue/saturation, brightness/contrast
- Tint, opacity, vignette, sharpen where performant
- Masks and blend modes in a later compositing phase
- Effects must be previewable and export consistently; do not show unsupported effects as functional

### 5.9 Masks and compositing
- Rectangle and ellipse masks
- Mask path and feather
- Mask expansion/contraction
- Add, subtract, intersect, difference modes where supported
- Multiple masks per layer
- Alpha/luma matte and track matte as advanced features
- Blend modes such as multiply, screen, overlay, add, and difference after renderer validation

### 5.10 Media and asset management
- Import images, video, and audio from device
- Project asset browser with thumbnails and metadata
- Replace footage while preserving layer settings
- Relink missing media
- Duplicate asset references without duplicating files unnecessarily
- Basic crop, fit, fill, and contain
- Audio waveform and volume controls
- Video/audio trimming and playback synchronization
- Proxy/optimized preview media as a later performance feature

### 5.11 Audio
- Audio tracks and waveform display
- Volume and mute
- Fade in/out
- Start offset and trim
- Basic audio preview synchronized to timeline
- Audio keyframes
- Multiple audio tracks and advanced mixing later

### 5.12 Playback and preview
- Play, pause, frame step, jump to start/end
- Scrub and loop work area
- Preview at reduced resolution when needed
- Cache rendered frames where practical
- Show dropped-frame/performance indicators only when useful
- Preview should use the same composition semantics as final export

### 5.13 Export and sharing
- Export video with selected composition range
- Resolution, frame rate, quality/bitrate presets
- Progress, cancel, and error recovery
- Save to device and share through native share sheet
- Export still frame
- Transparent video or image sequences only if pipeline supports them
- Codec/container choices limited to tested combinations
- Render queue and batch export as later features

## 6. Advanced motion-graphics roadmap

These are long-term capability goals, not promises for the first milestone:
- Parenting, null controllers, expressions or a constrained expression system
- Nested compositions / pre-compositions
- Motion paths and path animation
- Motion blur
- Time remapping and reverse playback
- Track mattes and advanced masking
- 2D camera rigs and parallax
- 3D transforms, camera, and lighting only if mobile performance allows
- Particle systems
- Audio-reactive animation
- Motion tracking and stabilization
- Rotoscoping assistance
- Plugin/effect extension system
- Template and preset packages
- Lottie/SVG import-export where technically feasible
- Collaborative/cloud workflows only after local editing is robust

## 7. MVP and delivery phases

### Phase 0 — Technical proof of concept
- Expo + React Native + TypeScript app shell
- Confirm native development build on Android and iOS
- Prototype Skia rendering for text, shapes, and images
- Prototype gesture/transform interaction
- Prototype timeline scrubbing and deterministic property evaluation
- Test video export pipeline on real devices
- Record performance, compatibility, and known limitations

### Phase 1 — First complete editing loop
- Home and local project creation
- Composition settings and canvas
- Text, shape, and image layers
- Select, move, scale, rotate, opacity
- Layer ordering and visibility/lock
- Timeline and playhead
- Basic keyframes and interpolation
- Preview playback/scrubbing
- Save, close, and reopen projects
- Export one tested video profile

### Phase 2 — Creator-ready motion tools
- Graph editor and easing presets
- Typography improvements
- Shape styling and gradients
- Basic effects stack
- Audio layer, waveform, volume, fades
- More export presets
- Undo/redo history improvements

### Phase 3 — Compositing and advanced timeline
- Masks, blend modes, mattes
- Grouping, parenting, nested compositions
- Time remapping and motion blur
- Better caching/proxy workflow
- Render queue and richer media controls

### Phase 4 — Advanced studio capabilities
- Vector path animation
- Particles and audio-reactive tools
- 3D experiments, tracking, stabilization
- Templates, presets, extensibility

## 8. Interface direction

Visual direction:
- Modern, minimal, dark-first editor interface.
- Neutral graphite surfaces, clear contrast, restrained accent color.
- Compact but readable typography and icons; avoid excessive borders and decorative gradients.
- Large composition preview relative to available screen space.
- Bottom timeline dock with clear hierarchy and touch-friendly hit targets.
- Contextual bottom sheets or side panels for detailed settings.
- Simple icon-led tools with labels/tooltips where needed.
- Smooth, restrained transitions; no decorative animation that harms editing performance.

Interaction direction:
- Single tap selects; long press opens contextual actions; drag reorders or manipulates.
- Pinch zooms canvas or timeline according to gesture target.
- Numeric controls remain available for precision.
- Advanced editors open as focused screens/sheets with clear back navigation.
- Undo/redo always easy to reach.
- Empty states teach the next action without clutter.

## 9. Technical direction and constraints

- Expo + React Native + TypeScript as the app foundation.
- Use Expo development builds/prebuild for native modules; Expo Go is not the production runtime assumption.
- Expo Router for navigation after validating project setup.
- React Native Skia is the leading composition renderer candidate; benchmark before final commitment.
- Reanimated and Gesture Handler for gestures and UI motion.
- Zustand or equivalent for app/editor state, with a separate serializable project document model.
- SQLite for project metadata and structured records; FileSystem for imported assets and outputs.
- Video rendering/export is a major technical risk. Evaluate native rendering and FFmpeg-based options in Phase 0; verify current Expo compatibility, licensing, platform support, and maintenance before selecting.
- Keep timeline evaluation deterministic and independent from UI rendering.
- Version the project file schema and provide migrations.
- Never assume preview effects automatically work in export; maintain parity tests.
- Keep large media out of the database; store file references and metadata.

## 10. Non-goals and guardrails

- Do not attempt to reproduce the entire After Effects feature set in the first release.
- Do not sacrifice core editing responsiveness for a large number of effects.
- Do not add login, cloud sync, social feeds, or marketplace to the MVP.
- Do not claim support for a codec, effect, or device until tested.
- Do not copy proprietary UI assets, branding, presets, or implementation from reference apps.
- Keep all core project data local-first and recoverable.

## 11. First vertical-slice acceptance criteria

A user can:
1. Create a project and choose a portrait composition.
2. Add a shape and a text layer.
3. Move, scale, rotate, and change opacity for each layer.
4. Arrange and rename layers in the timeline.
5. Add at least two keyframes to position and opacity.
6. Scrub the playhead and see the correct interpolated composition.
7. Play and pause a short preview.
8. Save the project, leave the editor, reopen it, and continue editing.
9. Export a short video using a tested device-supported profile.

The vertical slice is complete only when this workflow works on a real device, not just in a static UI prototype.

## 12. Decisions to validate before implementation

- Minimum Android/iOS versions and target device performance class.
- Initial composition presets and supported frame rates.
- Video export implementation and licensing.
- Maximum supported layers, composition duration, and preview resolution for MVP.
- Whether tablet layout is included in the first release.
- Which effects are feasible in real-time preview and final render.


## 13. Unified creative workspace direction
Unwritten Studio is one application with three focused workspaces that share projects, assets, typography, colors, and reusable design elements:

- **Design** — Figma-inspired freeform canvas, pages/frames, vector shapes, text, image placement, reusable components, constraints/layout basics, and interactive prototyping foundations.
- **Motion** — animation and compositing workspace with keyframes, graph editor, effects, masks, parenting, nested compositions, and Classic 3D.
- **Video** — multi-track video/audio editing, trimming, transitions, titles, color adjustments, and export.

### Shared foundation
- One project can contain design documents, motion compositions, and video sequences.
- Shared asset library and consistent typography/color systems.
- Reusable layers/elements should be transferable between workspaces where their semantics are compatible.
- Each workspace has its own focused UI and toolset; do not force every feature into one overloaded inspector.
- Cross-workspace handoff should preserve source editability when possible and clearly identify rasterized/rendered handoffs when not.

### Classic 3D scope (Motion)
- 3D switch/depth for supported layers, X/Y/Z position, X/Y/Z rotation, scale, anchor point, and orientation.
- Camera layers with position, point of interest/target, focal length or field of view, and depth of field only after performance validation.
- Light layers with supported light types, intensity, color, falloff, and shadows where feasible.
- 2D/3D layer separation, z-order/depth sorting, camera preview, and animated camera/layer properties.
- Initial renderer target is a practical 2.5D scene model, not a full polygon modeling or sculpting tool.
- Full mesh modeling, UV editing, rigging, sculpting, and Blender-class workflows are not initial scope.

### Revised product navigation
Home opens a project hub and three clear creation paths: Design, Motion, and Video. Existing projects remember their last workspace but can expose compatible handoff actions to the other workspaces.
