# Geometrix — Design Specification

**Date:** 2026-12-05
**Status:** Approved for implementation
**License:** MIT

## 1. Summary

Geometrix is an open-source, browser-native mathematics workspace inspired by the
strengths of Desmos (instant, expressive 2D graphing) and GeoGebra (linked algebra
and dynamic geometry). It runs entirely client-side, works offline after first load,
and ships as a static site with no account or backend required.

The first release is a single-page application with four connected workspaces:

1. **Graph** — explicit, implicit, polar, parametric, point, and inequality plots,
   sliders, animation, analysis, data tables, and regression.
2. **Geometry** — dynamic constructions with a dependency graph, measurements,
   construction protocol, and drag interactions.
3. **3D** — surfaces `z = f(x, y)`, parametric space curves, orbit controls, and export.
4. **CAS** — simplify, expand, factor, differentiate, integrate, solve, and typeset
   results with KaTeX.

All workspaces share one document, one design system, persistence, sharing, export,
themes, and bilingual UI (English / Simplified Chinese).

## 2. Goals

- Make the first interaction feel immediate: type an expression, see a correct plot.
- Go beyond a toy: implicit curves, inequalities, discontinuities, parameter sliders,
  regression, and linked geometry must be genuinely usable.
- Present a distinctive, crafted interface rather than a generic dashboard.
- Keep the core engine framework-free, deterministic, and unit-testable.
- Deliver a polished open-source repository: docs, tests, CI, live demo, roadmap.

### Non-goals for v1

- Full GeoGebra command language, scripting, or macro recording.
- Spreadsheet, probability calculator, AR, exam mode, or account/cloud sync.
- Arbitrary-depth symbolic integration or a full computer algebra system.
- Exact reproduction of Desmos or GeoGebra visuals, assets, or code.

## 3. Target users and scenarios

- **Student:** plot a function, add a slider, find a root, and check a derivative.
- **Teacher:** demonstrate an inequality or a dynamic geometry theorem in class.
- **Explorer:** paste tabular data, fit a model, and inspect a 3D surface.
- **Developer:** read a clean math-engine implementation and extend it.

## 4. Product requirements

### 4.1 Graph workspace

**Expression input**

- Add, duplicate, reorder, hide, and delete expressions; each has an editable color.
- Accept optional `y =` or `f(x) =`; detect expression kinds automatically:
  - explicit cartesian: `sin(x)`, `y = x^2 - 1`
  - vertical: `x = 2`
  - implicit: `x^2 + y^2 = 9`, `sin(x) = cos(y)`
  - inequalities: `y < x^2`, `x^2 + y^2 <= 4`, `y >= sin(x)`
  - polar: `r = 2 + cos(theta)` (also `θ`)
  - parametric: `(cos(t), sin(t))`
  - point: `(1, 2)`, `(-3, 0.5)`
  - slider definition: `a = 2` where `a` is a single free variable
- Support a domain restriction suffix: `{x > 0}`, `{0 < t < 2pi}`.
- Parse errors appear inline with a human-readable message and caret position.
- Implicit multiplication: `2x`, `3(x+1)`, `x sin(x)`, `2pi`.
- Constants: `pi`, `π`, `e`, `tau`, `τ`, `phi`, `φ`.
- Functions: trigonometric and inverses, hyperbolic, `ln`, `log`, `log_b`, `sqrt`,
  `abs`, `exp`, `floor`, `ceil`, `round`, `sign`, `min`, `max`, `mod`, `gcd`, `lcm`,
  `nCr`, `nPr`, `clamp`.
- Angle unit toggle: radians / degrees (affects trig input and polar).

**Rendering**

- Adaptive sampling with pixel-aware density and recursive refinement.
- Detect NaN/Infinity and asymptote jumps; never draw a false vertical connector.
- Implicit curves via marching squares on a screen-space grid; inequalities via
  region sampling with boundary emphasis.
- Polar and parametric sampling with adjustable parameter range.
- Points, open/closed endpoints, labels, and hover highlighting.
- Crisp device-pixel-ratio canvas; labels avoid the axes; grid adapts to zoom.
- Smooth pan, wheel zoom around the cursor, pinch zoom, and animated reset.

**Interaction**

- Click/tap a curve to trace it: show coordinates and nearest special points.
- Analysis at a click: roots, local extrema, and intersections of visible curves.
- Hover coordinate readout in the status bar.
- Sliders: draggable thumb, numeric input, play/pause, loop, speed, min/max/step.
- Parameter animation updates all dependent plots in real time.
- Keyboard: arrow-key pan, `+`/`-` zoom, `0` reset, `Esc` clear selection.

**Data and regression**

- Data panel accepts pasted CSV/TSV or manual `x, y` rows.
- Regression models: linear, quadratic, cubic, exponential, logarithmic, power,
  and sinusoidal.
- Show fitted equation, coefficients, and R²; insert fit as a graph expression.
- Toggle scatter points and residuals.

**Export:** PNG of the graph at 2× resolution.

### 4.2 Geometry workspace

**Tools:** move/select, point, segment, line, ray, circle, polygon, midpoint,
intersection, perpendicular line, parallel line, angle, distance, area, delete.

**Behavior**

- Objects are built from parents and recomputed through a dependency DAG.
- Free points are draggable; derived objects update immediately.
- Snap to grid and existing points while constructing.
- Hit testing prioritizes points > curves > regions.
- Object list shows name, definition, coordinates/equation, and measurements.
- Construction protocol lists every step in creation order.
- Undo/redo for all construction and drag operations.
- Angle unit follows the global settings.

**Measurements:** segment length, polygon perimeter/area, angle in degrees/radians,
displayed as labels and in the inspector.

### 4.3 3D workspace

- Add multiple surfaces `z = f(x, y)` with editable color and visibility.
- Parametric space curves `(x(t), y(t), z(t))` with a `t` range.
- Orbit, pan, zoom; reset camera; perspective/orthographic toggle.
- Adjustable mesh resolution, opacity, wireframe, and z-scale.
- Axes with ticks, ground grid, bounding box, and height-based color ramp.
- Auto z-range with manual override.
- Export PNG.

### 4.4 CAS workspace

- Operations: simplify, expand, factor, derivative (order), indefinite integral,
  definite integral, solve for a variable, and numeric evaluate.
- Typeset input and output with KaTeX; plain-text fallback.
- History of operations with timestamps; reuse or delete entries.
- "Plot result" sends a valid expression to the Graph workspace.
- Friendly errors for unsupported forms; no silent wrong answers.

### 4.5 Shared capabilities

- **Document model:** one versioned JSON document with graph, geometry, 3D, CAS, and
  settings; schema migration on load.
- **Persistence:** debounced localStorage autosave; new/open/save-as; recent documents.
- **Share:** URL hash contains compressed document; loading a share link restores it.
- **Export/import:** `.geometrix.json` file; PNG export.
- **Theme:** light "paper" and dark "ink" themes; system preference + manual toggle.
- **i18n:** English and Simplified Chinese; persisted choice; complete UI coverage.
- **Command palette:** `Ctrl/Cmd+K` with actions and workspace switching.
- **Shortcuts:** undo/redo, save, share, delete, workspace switching, help.
- **Responsive:** desktop split view; tablet collapsible panel; mobile bottom sheet.
- **Accessibility:** keyboard-operable controls, visible focus, ARIA labels, AA contrast,
  reduced-motion support.
- **Onboarding:** example gallery (parabola, polar rose, implicit heart, geometry demo,
  3D ripple, CAS derivative) and a compact help dialog.

## 5. Visual design

**Concept:** a scientific atelier — warm paper, ink, and a single vermilion accent.
The graph canvas is the hero; chrome recedes. No generic gradients or glassmorphism.

**Palette (light):** paper `#F6F1E7`, panel `#FBF8F1`, ink `#1D1C19`,
muted `#6E6A5F`, line `#D9D2C2`, accent `#D24A2B`, blue `#2D5DA8`,
olive `#6F7F3F`, gold `#B8892B`.

**Palette (dark):** ink `#12110F`, panel `#1A1916`, text `#F2EDE2`,
muted `#A29B8C`, line `#33302A`, accent `#F06A45`.

**Typography:** Fraunces (display), Inter (UI), JetBrains Mono (expressions),
self-hosted via Fontsource.

**Motion:** 120–200 ms ease-out for panels and selection; animated zoom; respect
`prefers-reduced-motion`. No perpetual decorative animation.

**Layout:** left utility rail (workspace switcher), top command bar, left working panel
(320–380 px), canvas, bottom status bar. Mobile: canvas first, panel as a sheet.

## 6. Architecture

### 6.1 Stack

- React 19 + TypeScript (strict) + Vite 7
- Canvas 2D renderer; Three.js for 3D
- Zustand for document and UI state
- Nerdamer for symbolic CAS; KaTeX for typesetting
- LZ-string for share URLs
- Vitest for unit tests; Playwright for smoke tests
- ESLint + Prettier; GitHub Actions; GitHub Pages

### 6.2 Module layout

```
src/
  core/
    math/        lexer, parser, AST, evaluator, functions, formatting
    graph/       expression detection, sampling, implicit, analysis, regression
    geometry/    object model, dependency engine, tools, measurement
    three/       surface mesh, curves, scene helpers
    cas/         Nerdamer adapter, operation result model
    document/    schema, defaults, serialization, share encoding
  state/         Zustand store, history, persistence
  render/        2D canvas scene renderer, viewport math, hit testing
  workspaces/    graph, geometry, three, cas
  components/    shell, inputs, dialogs, palette, settings, toast
  i18n/          en, zh-CN dictionaries
  styles/        tokens, base, components
  App.tsx, main.tsx
```

### 6.3 Engine contracts

- `parse(input: string): ParseResult` — AST or error with position.
- `compile(ast: Ast, variables: string[]): CompiledExpression` — closure evaluator.
- `detectExpression(input: string): DetectedExpression` — kind, ASTs, params, domain.
- `sampleExplicit(compiled, viewport, options): Segment[]` — polyline segments.
- `sampleImplicit(compiled, viewport, options): ContourSegment[]`.
- `analyze(expressions, viewport): AnalysisResult` — roots, extrema, intersections.
- `tickGeometry(doc): GeometryObject[]` — topologically recomputed objects.
- `serializeDocument(doc): string` / `deserializeDocument(json): Document`.
- `encodeShare(doc): string` / `decodeShare(hash): Document | null`.

### 6.4 Data flow

Expression text → detect/parse → compiled evaluator → sampler → renderer.
Any document change updates the store, triggers an autosave debounce, and re-renders
only affected layers. Geometry edits run through the DAG solver on each frame while
dragging, then commit one history entry on pointer-up.

### 6.5 Security and privacy

- No backend, no telemetry, no third-party requests at runtime (fonts self-hosted).
- No `eval`/`new Function` in the graphing engine.
- Shared documents are parsed as JSON with schema validation; unknown fields ignored.
- CAS library is local and sandboxed to string input/output.

## 7. Quality requirements

- TypeScript strict; no `any` in `core`.
- Unit tests for parser precedence/implicit multiplication/errors, evaluator,
  sampling discontinuity handling, implicit contouring, regression, geometry DAG,
  serialization round-trip, and share encoding.
- Playwright smoke: loads, plots `sin(x)`, switches workspaces, opens palette,
  no uncaught console errors.
- CI: install, lint, typecheck, test, build.
- Performance: pan/zoom with 10 visible expressions remains interactive on a
  mid-range laptop; no per-frame React re-render of the canvas.
- Accessibility: axe-free critical path by manual audit; keyboard reachable controls.

## 8. Deployment and repository

- MIT license; original code and visuals.
- README with hero screenshot, features, quick start, shortcuts, architecture,
  comparison, roadmap, and attribution ("inspired by Desmos and GeoGebra; not
  affiliated").
- CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, CHANGELOG, issue templates.
- GitHub Actions: CI on push/PR; deploy `dist` to GitHub Pages on `main`.
- Live URL: https://jackpeng-coder.github.io/geometrix/

## 9. Success criteria

- A new visitor can plot a function, drag a slider, and switch to geometry in under
  one minute without instructions.
- All four workspaces perform their core tasks without console errors.
- `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` pass.
- Repository is public, documented, licensed, and has a working online demo.
- Known limitations are documented honestly in README/roadmap.

## 10. Roadmap after v1

Conics and loci, point-on-object constraints, spreadsheet, probability distributions,
scripting/commands, SVG/TikZ export, WebGL implicit surfaces, exact rational CAS,
collaboration, and PWA offline packaging.
