# AGENTS.md

Repo-specific guidance for OpenCode sessions. Deeper context lives in `README.md`
(features, expression syntax), `docs/ARCHITECTURE.md` (engine internals), and
`CONTRIBUTING.md` (design rules, PR checklist).

## Commands

- Install and run: `npm install`, then `npm run dev` (http://localhost:5173).
- Full gate, in CI order: `npm run lint` → `npm run typecheck` → `npm test` →
  `npm run build` → e2e. CI (`.github/workflows/ci.yml`) runs e2e separately after
  the first four pass.
- `npm run build` already runs `tsc --noEmit`. Production builds use base `/geometrix/`
  for GitHub Pages (`npm run preview` serves that path); dev uses `/`.
- Single unit test: `npx vitest run src/core/graph/detect.test.ts`; filter by name
  with `-t "..."`.
- E2E setup: `npx playwright install chromium` once. Single spec:
  `npx playwright test e2e/app.spec.ts`; filter with `-g "..."`. Playwright starts its
  own dev server at `127.0.0.1:4173` and reuses an existing one.
- Normal e2e gate (matches CI):
  `npx playwright test e2e/app.spec.ts e2e/features.spec.ts`. Plain `npm run e2e` also
  runs `e2e/screenshots.spec.ts`, which overwrites committed PNGs in
  `docs/screenshots/`; run it only when intentionally regenerating docs images.
- Formatting: `npm run format` (Prettier: single quotes, semicolons, width 110).
- On Windows, if `vite build` fails with an esbuild `Access is denied` error while
  removing a temp file, set `TMP`/`TEMP` to a workspace-local `.tmp` directory for that
  command.

## Architecture

- Static React 19 + Vite SPA. No backend, accounts, telemetry, or runtime third-party
  requests (fonts are self-hosted). All four workspaces edit one versioned
  `GeometrixDocument` held in the Zustand store (`src/state/store.ts`).
- Keep `src/core` framework-free and deterministic: no React, DOM APIs, or UI/store
  imports. The one exception is `core/export`, which is intentionally browser-facing
  (downloads/clipboard). `core/math` parses to an AST and compiles closures;
  `core/graph` detects, samples, and analyzes expressions; `core/geometry` is a
  cycle-safe dependency DAG; `core/three` builds meshes; `core/cas` wraps Nerdamer;
  `core/document` owns schema, defaults, normalization, and share encoding.
- Never use `eval` or `new Function` for expressions.
- Adding a geometry object type touches `GeometryType`, `GEOMETRY_TYPES`, the tool
  union/list, the engine switch, workspace `POINT_LIKE`/`LINE_LIKE` sets, renderer
  branches, and both i18n dictionaries.
- 3D and CAS are lazy-loaded in `src/App.tsx`; graph previews lazy-load KaTeX via
  `src/components/KatexHtml.tsx`, and editing lazy-loads MathLive via
  `src/components/MathFieldEditor.tsx`. Keep `three`, `nerdamer`, KaTeX, and MathLive
  out of the initial graph bundle.
- Use `FormulaField` for standalone math inputs (3D, CAS); graph rows use the equivalent
  `ExpressionRow` + `MathFieldEditor` path. Use `StaticFormula`/`StaticLatex` for
  read-only formulas rather than plain text.
- Canvas drawing is imperative and outside React (`src/render` scenes and the
  `useCanvasSurface` hook in `src/components`); do not turn per-frame drawing into React
  renders.
- Imported files and share links decode through `deserializeDocument` →
  `normalizeDocument` (`src/core/document/serialize.ts`), an allow-list rebuild. A new
  document field needs type + default + normalizer branch + serialization + round-trip
  test, or it is silently dropped. The schema is pinned to `version: 1`; bumping it
  requires a migration because the normalizer rejects other versions.
- Undo history is capped at 60 documents. For continuous edits (typing, dragging), call
  `beginTransaction()` once and update with `{ history: false }`; do not push one entry
  per event.
- Every user-facing string needs keys in both `src/i18n/en.ts` and `src/i18n/zh.ts`.
  `zh` is typed as `Record<TranslationKey, string>`, so omissions fail typecheck.
- Styling is plain CSS with tokens in `src/styles/tokens.css`; no component library or
  second color system.

## Testing notes

- Vitest runs in a Node environment and includes only `src/**/*.test.ts`; there are no
  DOM/`.tsx` unit tests. Browser behavior belongs in `e2e/`.
- Put unit tests next to the module as `*.test.ts`.
- Playwright is Chromium-only and serial (`workers: 1`), default viewport 1440×900.
  The main specs assert zero console/page errors, so fix new runtime errors rather than
  ignoring them.
