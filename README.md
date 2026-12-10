# Unwritten Studio

Unwritten Studio is a local-first design and motion editor focused on desktop web browsers. A project contains design frames. Each frame can open as a composition in Motion.

## Make your first animation

1. Choose **New project**. It starts with an empty Page 1. Choose **Frame** to draw a frame, or use **File → New frame**. The example project on the home screen is also available to explore.
2. In **Design**, open **Shape tools** and choose Rectangle, Ellipse or Line, or choose **Add Text**, then drag on the canvas to draw it inside the frame. Select the layer and use the inspector to set its size and position. On a phone, the layer and inspector buttons are in the top toolbar.
3. Choose **Motion**. The same page stays visible, including neighboring frames. The active frame supplies the composition and timeline; click another frame to work on its animation. In the inspector, enable **Auto-key** and edit the selected layer’s **Position X** value at the playhead. Move forward in the timeline and enter a different value. Press **Play** to see the movement.
4. Use **Export** for the current frame. Web supports SVG, PNG, JPEG, animated GIF, and MP4 or WebM video on browsers with compatible video encoders. Video export uses a white background for transparent areas and fits within 1280 pixels on its longest edge. The projects screen can export a JSON backup that can be imported later.

To make a tap-through prototype, add a second frame in Design. Select a layer on the first frame, open **Prototype**, choose a destination, then select **Preview prototype**.

The flat left sidebar contains pages and layers. Drawing tools and frame presets live in the bottom toolbar; the zoom dropdown provides Fit page and Fit selection. The top menus expose File, Edit, View and Arrange operations. Editor panels use a plain white surface and thin separators.

Hold **Space** to pan. Use **Ctrl/Cmd + wheel** to zoom around the pointer, **Shift-click** to extend selection, and **Shift+1 / Shift+2** to fit the page or selection. Double-click text to edit it on the Design canvas. Design and Motion retain the page viewport and selected source layer during a mode switch, and Motion retains each composition's playhead during the current browser session.

See [Working with frames in Design and Motion](./docs/EDITOR_WORKSPACE.md) for the page canvas and navigation behavior.

For grouping, image import, text that resizes its container, reusable cards, and nested prototype previews, see [Content workflows](./docs/CONTENT_WORKFLOWS.md).

For responsive cards, bounded Fill, wrapping, pinned elements, and absolute positioning, see [Responsive layout](./docs/RESPONSIVE_LAYOUT.md).

## Development

The application uses **React, TypeScript, React Router, and Vite**. React Native Web remains a compatibility layer for existing editor controls while browser UI is migrated incrementally. Expo is no longer required.

Use Node.js 24 and npm:

```bash
npm ci
npm run dev
```

Open `http://localhost:8081`. In Codespaces, open the forwarded port 8081. Vite updates the browser as source files change.

| Command | Purpose |
|---|---|
| `npm run lint` | Check source conventions and hooks usage |
| `npm run typecheck` | Check TypeScript types |
| `npm run test:domain` | Check project documents, geometry, animation, and synchronization |
| `npm run test:web` | Run browser regression checks |
| `npm run test:preview` | Start a temporary preview and check the built bundle in Chromium |
| `npm run build` | Generate production files in `dist/` |
| `npm run preview` | Serve the production build locally |

See [Web migration and deployment](./docs/WEB_MIGRATION.md) for browser-test setup, routing, and deployment details.

## Web preview and deployment

**GitHub Pages URL:** https://palcchi.github.io/unwrittenstudio/

GitHub Actions validates, builds, and checks the production editor in Chromium before publishing changes on `main`. Pull requests and manual workflow runs perform the same checks without publishing. The repository's Pages source must be set to **GitHub Actions**.

To preview the production output locally:

```bash
npm run build
npm run preview
```

For an automated check of that build, run `npm run test:preview` instead of starting the preview server manually. Playwright's Chromium must be installed; see the migration guide for setup.

The app uses hash URLs, such as `/unwrittenstudio/#/project/<id>/design`, so refreshing an editor route works on static hosting. A project URL identifies a project stored in that browser; it does not share the project with another person.

## Project storage and support

Projects are saved in the browser's localStorage. The existing project format and storage keys are preserved by the migration. Storage belongs to a browser origin: projects on localhost, a Codespaces preview, and GitHub Pages are separate. Export a JSON backup on the old address and import it on the new address to move a project.

The supported delivery target is the web editor. This migration does not produce Android or iOS applications. The browser handles still image, GIF, video, and project JSON export locally.

See the [architecture](./docs/ARCHITECTURE.md), [migration notes](./docs/WEB_MIGRATION.md), [roadmap](./docs/ROADMAP.md), and [Figma feature and workflow audit](./docs/FIGMA_GAP_AUDIT.md). The [QA report](./docs/QA_REPORT.md) also contains historical checks from earlier versions.
