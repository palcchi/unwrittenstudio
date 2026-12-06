# Working on Unwritten Studio

Unwritten Studio is a React and TypeScript design/motion editor for desktop web browsers. Vite serves and builds the application. React DOM mounts it, and React Router handles navigation through a hash router so project URLs work on GitHub Pages.

Some editor UI components still use React Native Web as a transition layer. The project no longer uses Expo, Expo Router, Metro, or a supported Android/iOS runtime. Preserve working editor behavior while moving UI components toward browser APIs; do not treat the remaining React Native-style components as a requirement to restore a native build.

## Check current documentation

Before changing a framework or library API, inspect its installed version in `package.json` and `package-lock.json`, then check the matching official documentation. Do not assume APIs from another major version are compatible.

- Vite: https://vite.dev/guide/
- React: https://react.dev/
- React Router: https://reactrouter.com/
- React Native Web: https://necolas.github.io/react-native-web/docs/
- GitHub Pages: https://docs.github.com/en/pages

Use npm and preserve the lockfile. Install packages with npm; the former `expo install` and EAS instructions no longer apply. Check existing dependencies before adding another library that solves the same problem.

## Commands

```bash
npm ci                   # install the locked dependencies
npm run dev              # Vite development server on port 8081
npm run lint             # lint
npm run typecheck        # TypeScript validation
npm run test:domain      # document, geometry, animation, and synchronization checks
npm run test:web         # browser regression checks; see the migration guide
npm run test:preview     # browser checks against a temporary production preview
npm run build            # production files in dist/
npm run preview          # preview the production build locally
```

Run lint and typecheck before declaring a task done. For changes to persistence, geometry, routing, or export, run the relevant existing domain/browser checks. Validate the production build when changing dependencies or build configuration. Report checks that could not run and why.

## Navigation and browser behavior

- `src/main.tsx` is the browser entry; `src/App.tsx` owns the providers and routes.
- Page components live in `src/app/`. Shared components and domain logic belong outside that directory.
- Use React Router for navigation and route parameters. Keep project, page, frame, and composition identifiers stable across navigation and reloads.
- Keep route query parameters inside the hash URL. GitHub Pages serves the application beneath `/unwrittenstudio/`; assets must respect Vite's configured base path.
- Prefer semantic browser controls and accessible keyboard/pointer behavior for new browser UI. Preserve responsive layouts and existing shortcuts.

## Data and rendering

- Preserve the versioned project document format, stable layer IDs, Design-to-Motion links, and browser persistence keys unless a documented data migration is part of the task.
- Keep document state separate from transient selection, viewport, playhead, and playback state.
- Keep animation evaluation and document operations independent of UI/framework dependencies.
- Preserve the existing localStorage failure handling and project JSON backup/import path. Changing the host or browser origin does not move stored projects automatically.
- Keep rendering and export behavior consistent. Do not claim new media formats, native builds, cloud synchronization, or a new rendering engine unless they are implemented and verified.

## Delivery

GitHub Actions validates pull requests and builds/deploys `dist/` on pushes to `main`. Only the deployment job receives Pages and OIDC write permissions. Do not commit generated `dist/` output or credentials. See `docs/WEB_MIGRATION.md` for the hosting setup and migration boundaries.
