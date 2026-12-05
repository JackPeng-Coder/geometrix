# Geometrix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a polished, open-source, browser-native math workspace with graphing, dynamic geometry, 3D surfaces, and a CAS, deployed to GitHub Pages.

**Architecture:** One React/TypeScript SPA. A framework-free `src/core` owns parsing, sampling, geometry solving, CAS adapters, and document serialization. Canvas 2D renders graph and geometry; Three.js renders 3D. Zustand holds one serializable document plus ephemeral UI state.

**Tech Stack:** React 19, TypeScript strict, Vite 7, Zustand 5, Three.js, Nerdamer, KaTeX, LZ-string, Vitest, Playwright, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-05-geometrix-design.md`

## Global Constraints

- License MIT; original visuals and code; no Desmos/GeoGebra assets.
- No backend, telemetry, runtime third-party requests, or `eval` in the graph engine.
- TypeScript `strict: true`; no `any` in `src/core`.
- Bilingual UI: English and Simplified Chinese, all user-facing strings in dictionaries.
- Both light and dark themes; respect `prefers-reduced-motion`.
- Every workspace must be usable at 1280×800 and at 390×844.
- All commands must pass: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## Review Focus

- Malformed or adversarial expressions (unbalanced parens, `1/0`, `sqrt(-1)`, huge
  exponents) must show errors or gaps, never crash or hang the render loop.
- Zooming far in/out must keep grid labels, sampling, and hit testing consistent.
- Dragging a geometry parent must update all descendants without cycles or stale data.
- Loading an old/hostile share URL must validate the schema and fall back safely.
- Switching workspaces mid-edit must not lose edits or leak animation timers.

---

### Task 1: Scaffold, tokens, shell, and document store

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig*.json`, `.eslintrc.cjs` or
  `eslint.config.js`, `.prettierrc`, `index.html`, `.gitignore`
- Create: `src/main.tsx`, `src/App.tsx`, `src/styles/tokens.css`, `src/styles/base.css`
- Create: `src/core/document/{types,defaults,serialize}.ts`
- Create: `src/state/{store,useDocument}.ts`
- Test: `src/core/document/serialize.test.ts`

**Interfaces:**
- Produces: `GeometrixDocument`, `createDefaultDocument(): GeometrixDocument`,
  `serializeDocument(doc): string`, `deserializeDocument(json): GeometrixDocument`,
  `useAppStore` with `doc`, `setDoc`, `activeWorkspace`, `setWorkspace`, `theme`.

- [ ] Create Vite/React/TS scaffold; install runtime and dev dependencies.
- [ ] Add design tokens (paper/ink palette, fonts, spacing, radii, shadows).
- [ ] Build app shell: rail, top bar, panel slot, canvas slot, status bar.
- [ ] Add unit test for document round-trip and unknown-field rejection.
- [ ] Run `npm test`, `npm run typecheck`, `npm run build`; commit.

### Task 2: Math engine

**Files:**
- Create: `src/core/math/{lexer,parser,ast,evaluator,builtins,format,index}.ts`
- Test: `src/core/math/parser.test.ts`, `src/core/math/evaluator.test.ts`

**Interfaces:**
- Produces: `parse(source: string): ParseResult` (AST + positioned error);
  `compile(ast: Ast, slots: string[]): (env: Record<string, number>) => number`;
  `evaluate(source, env): number`; `BUILTIN_NAMES`.
- Grammar: comparisons, additive, multiplicative (incl. implicit), unary, power
  (right-assoc), postfix factorial/percent, calls, grouped expressions, lists.

- [ ] Write failing tests for precedence (`2^3^2`), unary minus, implicit
  multiplication, function calls, constants, comparisons, and error positions.
- [ ] Implement lexer and Pratt/recursive-descent parser.
- [ ] Implement compiled closure evaluator and built-in functions.
- [ ] Make all parser/evaluator tests pass; commit.

### Task 3: Graph detection, sampling, analysis, regression

**Files:**
- Create: `src/core/graph/{types,detect,sample,implicit,analysis,regression}.ts`
- Test: `src/core/graph/{detect,sample,analysis,regression}.test.ts`

**Interfaces:**
- Produces: `detectExpression(source): DetectedExpression` with `kind` of
  `explicit|vertical|implicit|inequality|polar|parametric|point|slider`;
  `sampleExplicit`, `samplePolar`, `sampleParametric`, `sampleImplicit`,
  `analyzeExpressions`, `regress(points, model)`.
- Sampling returns `Segment[]` with breaks at NaN/asymptotes.

- [ ] Write failing tests for detection of all kinds, domain restrictions, and syntax errors.
- [ ] Test `1/x` produces a gap near 0; test `sin(x)` matches known samples.
- [ ] Implement detection, sampling, marching squares, analysis, regression.
- [ ] Make tests pass; commit.

### Task 4: Graph workspace and canvas interaction

**Files:**
- Create: `src/render/{viewport,scene,graphScene}.ts`
- Create: `src/workspaces/graph/{GraphWorkspace,ExpressionList,ExpressionRow,SliderControl,DataPanel,AnalysisCard}.tsx`
- Create: `src/components/{Icons,Button,Panel,CanvasHost}.tsx`
- Test: `src/render/viewport.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: `Viewport` transforms (`toScreen`, `toWorld`, `zoomAt`, `panBy`),
  `drawGraphScene(ctx, doc, viewport, options)`, expression CRUD actions.

- [ ] Test viewport coordinate round-trips and zoom-at-cursor invariants.
- [ ] Build expression list with add/delete/hide/color/drag reorder and inline errors.
- [ ] Build canvas renderer: grid, axes, curves, implicit fills, points, labels.
- [ ] Add pan/zoom/pinch, trace, roots/extrema/intersections card.
- [ ] Add sliders with animation and parameter substitution.
- [ ] Add data table, CSV paste, regression fit, insert-to-graph.
- [ ] Verify in browser, run tests/build; commit.

### Task 5: Geometry workspace

**Files:**
- Create: `src/core/geometry/{types,engine,tools,measure,index}.ts`
- Create: `src/render/geometryScene.ts`
- Create: `src/workspaces/geometry/{GeometryWorkspace,ToolRail,ObjectList,ConstructionProtocol}.tsx`
- Test: `src/core/geometry/engine.test.ts`

**Interfaces:**
- Produces: `recompute(objects): GeometryObject[]`;
  `createObject(type, parents, attrs)`, `hitTest(objects, point, viewport)`,
  `measureObject(object)`, `constructionSteps(objects)`.

- [ ] Write failing tests for midpoint, intersection, perpendicular, circle,
  polygon area, and dependency updates after moving a parent.
- [ ] Implement object model and topological recompute with cycle rejection.
- [ ] Implement canvas renderer, tool interactions, snapping, selection, dragging.
- [ ] Build object list and construction protocol; undo/redo integration.
- [ ] Verify, run tests/build; commit.

### Task 6: 3D and CAS workspaces

**Files:**
- Create: `src/core/three/{surface,curves}.ts`
- Create: `src/workspaces/three/{ThreeWorkspace,SurfaceList}.tsx`
- Create: `src/core/cas/{engine,types}.ts`, `src/workspaces/cas/{CasWorkspace,CasHistory}.tsx`
- Test: `src/core/three/surface.test.ts`, `src/core/cas/engine.test.ts`

**Interfaces:**
- Produces: `buildSurface(compiled, domain, resolution): SurfaceMesh`;
  `runCasOperation(op, input, options): CasResult` with `ok`, `text`, `latex`, `error`.

- [ ] Test surface vertex/index counts, z-range, and non-finite handling.
- [ ] Implement Three.js scene with orbit controls, axes, grid, color ramp, export.
- [ ] Test CAS derivative/integral/solve adapters on fixed inputs.
- [ ] Implement CAS UI, history, KaTeX rendering, insert-to-graph.
- [ ] Verify, run tests/build; commit.

### Task 7: Persistence, sharing, export, i18n, palette, docs data

**Files:**
- Create: `src/core/document/share.ts`, `src/core/export/png.ts`
- Create: `src/i18n/{index,en,zh}.ts`
- Create: `src/components/{CommandPalette,SettingsDialog,HelpDialog,DocumentLibrary,Toast}.tsx`
- Create: `src/core/document/examples.ts`
- Test: `src/core/document/share.test.ts`

**Interfaces:**
- Consumes: document schema.
- Produces: `encodeShare(doc): string`, `decodeShare(value): GeometrixDocument | null`,
  `downloadPng(canvas, name)`, `t(key, vars)`.

- [ ] Test share encode/decode round-trip and rejection of corrupt input.
- [ ] Implement autosave, document library, file import/export, URL share.
- [ ] Implement PNG export for graph/geometry/3D.
- [ ] Implement en/zh dictionaries and language switch; verify no missing keys.
- [ ] Implement command palette, settings, help, examples, toasts, shortcuts.
- [ ] Run tests/build; commit.

### Task 8: Polish, tests, docs, CI, deployment, push

**Files:**
- Create: `README.md`, `LICENSE`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`,
  `SECURITY.md`, `CHANGELOG.md`, `docs/ARCHITECTURE.md`, `docs/screenshots/*`
- Create: `.github/workflows/{ci,deploy}.yml`, issue templates, `public/` assets
- Modify: `vite.config.ts` base path, `package.json` scripts

- [ ] Run lint/typecheck/tests; fix all failures.
- [ ] Build and run Playwright smoke; capture light/dark screenshots.
- [ ] Write README with hero image, feature matrix, shortcuts, architecture, roadmap.
- [ ] Add CI and Pages deploy workflows.
- [ ] Commit, push `main` to `origin`; verify remote tree.
- [ ] Enable/verify GitHub Pages; confirm live URL responds.
- [ ] Create a release tag `v1.0.0`; verify repo metadata.

## Self-Review

- Spec coverage: graphing (Tasks 2–4), geometry (5), 3D/CAS (6), sharing/i18n (7),
  quality/deploy (8). Visual system in Task 1 and polished in Task 8.
- Types/interfaces named consistently across tasks.
- Review-focus tests assigned: malformed input (Task 2), zoom invariants (Task 4),
  geometry dependency updates (Task 5), share corruption (Task 7), workspace/timer
  leaks (Task 8 smoke + explicit cleanup in animation hooks).
- No placeholder tasks; each ends with a runnable verification.
