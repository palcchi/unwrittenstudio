# Unwritten Studio

A landscape-first creative workspace for Design, Motion Graphics, and Video Editing.

## Workspaces
- **Design** — Figma-inspired canvas, frames, vectors, typography, components, and prototyping foundations.
- **Motion** — keyframes, graph editor, compositing, effects, and After Effects-inspired Classic 3D layers, cameras, and lights.
- **Video** — multi-track video/audio editing, titles, transitions, color, and export.

All workspaces are designed to share projects and assets while keeping focused editing tools.

## Product and engineering direction
- [Product scope](./docs/PRODUCT_SCOPE.md)
- [Technical architecture](./docs/TECHNICAL_ARCHITECTURE.md)

## Development
This project uses Expo, React Native, and TypeScript. It is currently a foundation prototype; editing, persistence, rendering, and export capabilities will be implemented incrementally.

```bash
npm install
npx expo start

# Browser preview (Codespaces forwards port 8081)
npx expo start --web --host lan --port 8081
```

The app is configured landscape-first. Native modules will be validated in Expo development builds rather than assuming Expo Go support.

The current Design canvas prototype can be previewed in a browser on forwarded port 8081. The Expo development server should remain running while previewing.
