# Web runtime migration

Unwritten Studio now runs as a React and TypeScript browser application built with Vite. The migration removes the Expo runtime and build dependencies while preserving the design/motion domain and existing browser editor behavior. React Native Web remains a transition layer for existing UI controls.

## What changed

| Area | Previous implementation | Current implementation |
|---|---|---|
| Browser entry | `expo-router/entry` | `index.html` → `src/main.tsx` → `src/App.tsx` |
| Routing | Expo Router file routes | React Router `HashRouter` and page components in `src/app/` |
| Development and build | Expo CLI and Metro | Vite development server and production build |
| Fonts | Expo font loader | Browser font loading |
| UI compatibility | React Native components under Expo | React Native Web for existing controls; React DOM for browser components |
| Project persistence | Browser localStorage, plus a separate native SQLite path | Browser localStorage with the existing keys and document format |
| File transfer | Browser adapters and native picker/share adapters | Browser JSON import/download and image exports |
| Hosting | Repository-root Pages/Jekyll publishing | GitHub Actions builds and deploys `dist/` |

This work does not replace the canvas renderer, add a video encoder, or produce Android/iOS binaries. Existing compatibility/fallback component code may remain while the UI is moved incrementally to browser components.

## Development and production preview

Use Node.js 24 with the committed npm lockfile.

```bash
npm ci
npm run dev
```

The development server listens on port 8081. Open `http://localhost:8081`, or open that forwarded port in Codespaces. This is the fast preview loop while editing source files.

To inspect the actual production output:

```bash
npm run build
npm run preview
```

Use the address printed by Vite. The preview server is for local inspection; GitHub Pages serves the generated static files in production.

To build with the same asset prefix as this repository's Pages deployment:

```bash
VITE_BASE_PATH=/unwrittenstudio/ npm run build
VITE_BASE_PATH=/unwrittenstudio/ npm run preview
```

Open the preview at `/unwrittenstudio/`. To deploy under a custom domain or another subdirectory, set `VITE_BASE_PATH` to the corresponding base path at build time.

## Routes and reloads

The hash router keeps application navigation separate from the path GitHub Pages serves:

```text
/unwrittenstudio/#/
/unwrittenstudio/#/project/<project-id>/design
/unwrittenstudio/#/project/<project-id>/design?page=<page-id>&frame=<frame-id>
/unwrittenstudio/#/project/<project-id>/motion?frame=<frame-id>&page=<page-id>
```

Query parameters that identify the current editor selection belong inside the hash. Motion resolves its composition from the source-frame identifier. Browser back/forward and refresh must preserve the relevant page, frame, and composition. No server-side SPA rewrite is required.

These URLs identify projects saved in the current browser. They are not collaborative sharing links and do not upload document contents.

## Existing project data

The migration preserves the project JSON schema, stable IDs, Design-to-Motion links, persistence keys, and existing legacy document normalization. It does not clear saved projects or introduce a new storage format.

Browser storage is scoped to the origin. A Vite server on the same scheme, host, and port can read that origin's existing localStorage; a different port, Codespaces hostname, custom domain, or GitHub Pages hostname has different storage. Export a project JSON backup from the old origin and import it into the new one when moving between addresses. The URL subdirectory by itself does not create a separate storage origin.

Keep the existing storage-failure behavior: if localStorage cannot persist changes, the application must report that the session is not durable instead of implying that a project was saved.

## Validation

```bash
npm run lint
npm run typecheck
npm run test:domain
npm run test:web
npm run build
```

Keep `npm run dev` running in another terminal before running `npm run test:web`; the browser checks use `http://localhost:8081` by default. To check the production preview instead, pass its address:

```bash
URL=http://localhost:4173/unwrittenstudio/ npm run test:web
```

The browser checks require Playwright's Chromium browser. Install it once in a development environment if it is missing:

```bash
npx playwright install chromium
```

On a Linux machine without the browser's system dependencies, use Playwright's documented environment setup. Browser checks cover the editor and navigation behavior; domain checks cover document and animation behavior without depending on the UI.

For an automated production-bundle check, `test:preview` starts a temporary Vite preview server, runs the browser regression checks against it, and stops the server afterward:

```bash
VITE_BASE_PATH=/unwrittenstudio/ npm run build
VITE_BASE_PATH=/unwrittenstudio/ npm run test:preview
```

The deployment workflow runs lint, typecheck, domain checks, the production build, and this Chromium check before uploading or deploying the artifact. It installs Chromium and its Linux dependencies with `npx playwright install --with-deps chromium`. A failed browser check blocks deployment.

## GitHub Pages deployment

Repository: `palcchi/unwrittenstudio`  
Pages address: https://palcchi.github.io/unwrittenstudio/

In the repository's **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**. The earlier repository-root/Jekyll publishing setting does not build a Vite application.

`.github/workflows/deploy.yml` has three paths:

1. A pull request targeting `main` installs the locked dependencies, validates the app, builds the production bundle, and checks it in Chromium. It does not publish.
2. A push to `main` performs the same checks, uploads `dist/` as the Pages artifact, and deploys it to the `github-pages` environment.
3. A manual workflow run performs validation, build, and browser checks for the selected branch without publishing. To retry an existing deployment run, rerun that push-triggered workflow.

The build job has read access to repository contents. The deployment job has only the Pages and OIDC write permissions needed for deployment. Actions are pinned to commit SHAs. Built files remain workflow artifacts and are not committed to the source branch.

After a deployment, check the workflow's reported URL and verify that the editor loads, a saved project opens, and refreshing a Design/Motion route still works. A successful upload alone is not proof that browser routing and asset paths work.

## Official references

- [Vite static deployment and GitHub Pages](https://vite.dev/guide/static-deploy.html#github-pages)
- [Configuring a GitHub Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [Using custom workflows with GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
