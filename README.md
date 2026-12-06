# Unwritten Studio

Unwritten Studio is a local-first design and motion editor focused on desktop web browsers. A project contains design frames. Each frame can open as a composition in Motion.

## Make your first animation

1. Choose **New project**. The first frame is empty. The example project on the home screen is available to explore.
2. In **Design**, open **Shape tools** and choose Rectangle, Ellipse or Line, or choose **Add Text**, then drag on the canvas to draw it. Select the layer and use the inspector to set its size and position. On a phone, the layer and inspector buttons are in the top toolbar.
3. Choose **Motion**. In the inspector, edit the selected layer’s **Position X** value at the playhead. Move forward in the timeline and enter a different value. Press **Play** to see the movement.
4. Use **Export** for the current frame. Web supports SVG, PNG, JPEG and animated GIF. The projects screen can export a JSON backup that can be imported later.

To make a tap-through prototype, add a second frame in Design. Select a layer on the first frame, open **Prototype**, choose a destination, then select **Preview prototype**.

The bottom toolbar groups Select/Pan and the shape tools. Its zoom dropdown provides Fit frame and Fit selection. The top menus expose File, Edit, View and Arrange operations.

Hold **Space** to pan. Use **Ctrl/Cmd + wheel** to zoom around the pointer, **Shift-click** to extend selection, and **Shift+1 / Shift+2** to fit the frame or selection. Double-click text to edit it on the canvas.

## Development

The project uses Expo SDK 58, Expo Router, React Native and TypeScript.

```bash
npm ci
npx expo start --web --host lan --port 8081
```

The native app uses SQLite for project storage and the system file picker and share sheet for project transfer. Native runtime verification requires a development build. For current coverage and upcoming work, see the [QA report](./docs/QA_REPORT.md) and [roadmap](./docs/ROADMAP.md).
