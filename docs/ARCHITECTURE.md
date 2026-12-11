# Geometrix architecture

## 1. Shape of the application

Geometrix is a static React single-page application. There is no server, account, or
network API. One versioned JSON document holds every workspace, and the UI is a thin
shell around a framework-free math core.

```text
                ┌─────────────────────────────────────────────┐
                │                App shell                    │
                │ rail · top bar · dialogs · command palette  │
                └───────────────┬─────────────────────────────┘
                                │
        ┌───────────────────────┼────────────────────────────┐
        │                       │                            │
   Graph workspace       Geometry workspace          3D + CAS (lazy)
        │                       │                            │
   expression UI          construction UI             Three.js / Nerdamer
        │                       │                            │
        └───────────────┬───────┴──────────────┬─────────────┘
                        │                      │
                ┌───────▼────────┐    ┌────────▼─────────┐
                │  Graph engine  │    │ Geometry engine  │
                │ parser/sampler │    │ dependency DAG   │
                └───────┬────────┘    └────────┬─────────┘
                        │                      │
                ┌───────▼──────────────────────▼─────────┐
                │       Document schema + share codec     │
                └───────────────────┬────────────────────┘
                                    │
                        Canvas 2D / Three.js / KaTeX
```

## 2. Math core (`src/core/math`)

The parser is a small recursive-descent parser over a lexer that understands implicit
multiplication, comparisons, postfix factorial/percent, function calls, lists, and
Unicode operators (`≤`, `≥`, `≠`, `π`, `θ`, `τ`, `φ`).

- `lexer.ts` — tokenization with source positions.
- `parser.ts` — precedence climbing:
  `logical → comparison → additive → multiplicative → unary → power → postfix → primary`.
- `ast.ts` — the node union and public result types.
- `evaluator.ts` — compiles an AST into a tree of closures over a fixed variable slot
  array. No `eval`, no `new Function`, no globals.
- `builtins.ts` — pure numeric implementations of the supported functions and constants.
- `format.ts` — display formatting for labels and measurements.

Comparisons produce `1` or `0`; chained comparisons (`0 < x < 2`) evaluate every
adjacent pair. Division by zero and invalid domains produce `Infinity` or `NaN` rather
than throwing, which the samplers treat as gaps.

## 3. Graph engine (`src/core/graph`)

`detectExpression` classifies input before compiling anything:

| Form | Detection |
|---|---|
| `y = …`, bare `f(x)` | explicit |
| `f(x) = …` / `g(x, y) = …` | function definition |
| `f(2)` / expressions calling a defined function | value or plot, depending on plot variables |
| `x = …` with no `y` on the right | vertical |
| `F(x,y) = G(x,y)` | implicit |
| `<`, `<=`, `>`, `>=` | inequality |
| `r = …` / `r(θ) = …` | polar |
| `(x(t), y(t))` with `t` | parametric |
| `(a, b)` without `t` | point |
| single letter not `x/y/r/t/theta`, constant right side | slider |
| expression with no plot variable | value |

The detector strips a trailing domain block `{ … }`, compiles it separately, and stores
it on the detected expression. A slider definition becomes a parameter map used by every
plot. Free parameters that are used but not defined are promoted to sliders by the graph
workspace.

User-defined functions are collected from `f(x) = …` rows and passed to the parser
(`ParseOptions.functions`, name → arity) and compiler (`CompileOptions.functions`).
Compiled calls are closures with arity checks, lazy resolution for recursion and mutual
recursion, and a depth guard. Free variables in a function body, such as `a` in
`f(x) = a x`, are added to the compiled slot list so live slider values reach the body.
Function definition rows render with a `function` kind chip and are not plotted.

Sampling:

- **Explicit / vertical** — 1.6 samples per CSS pixel, capped at 2400. Segments break
  on non-finite values, domain failure, huge jumps, and jumps that cross the viewport
  from one side to the other (asymptotes).
- **Polar** — 1440 samples over `0…2π` (or `0…360` in degree mode).
- **Parametric** — 1600 samples over the detected `t` range; a domain of the form
  `0 < t < 2pi` sets the range.
- **Implicit / inequality** — a marching-squares grid at roughly 6 CSS pixels per cell.
  Corner values are evaluated once and cached; zero crossings are linearly interpolated.
  Inequality cells whose center satisfies the comparison are emitted as rectangles for
  translucent fill. Non-finite/domain-failed cells are skipped.
- **Analysis** — 1400 samples per explicit function, sign-change bisection for roots,
  derivative sign changes plus golden-section refinement for extrema, and pairwise
  difference bisection for intersections. Poles are rejected by checking the residual at
  the candidate root.
- **Function audio** — `audio.ts` samples an explicit `y = f(x)` curve into a bounded
  tone schedule, maps finite values logarithmically to 220–880 Hz, and silences domain
  gaps; `AudioPlayer` schedules a Web Audio sine oscillator with fade-in/out gain.
- **Regression** — normal equations with partial-pivot Gaussian elimination for
  polynomial fits; log transforms for exponential, logarithmic, and power models; a
  frequency search plus linear least squares for sinusoidal fits. Results carry an
  expression string, coefficients, `R²`, and a predictor.
- `statistics.ts` summarizes a data column (sample standard deviation and Tukey
  quartiles) and builds auto-binned histograms for the statistics panel. The panel
  renders SVG histogram and box-plot views and can switch between X and Y values.
- `probability.ts` provides normal, binomial, and uniform PDF/PMF, CDF, expected bin
  counts for the histogram overlay, and sampling with an injectable RNG for tests. The
  probability panel edits parameters and displays generated-sample statistics.
- `inference.ts` implements one-sample t/z tests, normal and Student-t CDF/quantile
  functions (regularized incomplete beta), two-tailed p-values, and confidence intervals.
  The inference panel exposes the null mean, known σ for z-tests, confidence level, and
  significance level.

## 4. Geometry engine (`src/core/geometry`)

Objects are declarative: `{ id, type, name, parents, attrs, style }`. `recompute`
resolves each object recursively, memoizes results, and uses a visiting set to reject
cycles. Supported types:

`point`, `segment`, `line`, `ray`, `circle`, `circumcircle`, `arc`, `sector`,
`circularSegment`, `ellipse`, `parabola`, `hyperbola`, `vector`, `locus`, `trace`,
`text`, `polygon`, `midpoint`, `intersection`, `glider`, `reflection`, `translation`,
`rotation`, `dilation`, `perpendicular`, `parallel`, `perpendicularBisector`,
`angleBisector`, `angle`, `distance`, `area`.

Gliders store a parameter (`t` on line-like parents, `angle` on circles) and are
reprojected while dragging, so they stay constrained without adding a new solver.
Reflections mirror a point across the infinite line supporting a segment, ray, or line.

Vectors are defined by a start and end point and expose their delta and magnitude.
The renderer draws the shaft plus an arrowhead, and vector hit testing uses the same
segment distance as a segment. `vectorOperation` objects cover dot and cross products
(scalar measurements), magnitude labels, and scalar multiplication (a rendered vector
with a configurable factor).

Text objects are either free labels (`attrs.x`, `attrs.y`, `attrs.text`, `attrs.size`) or
live labels with a parent and `attrs.dynamic`. Live labels resolve their position from the
parent's measurement anchor or representative point and rebuild the content from the
parent's current description on every recompute.

Loci sample a glider's parameter over its parent's range (or the visible span of an
infinite line), recompute the driving point, and collect the dependent point into paths.
This is the only geometry computation that recursively calls `recompute`; the nested
scene excludes other loci to avoid recursion. Traces store their path as a compact
`x,y;...` string in `attrs`, which the drag handler appends to after each constrained
update and which persists through serialization.

Whole-object transforms (`reflection`, `translation`, `rotation`, `dilation`) store an
affine matrix and map the source computation through `mapComputed` in
`src/core/geometry/transform.ts`. Points, lines, circles, vectors, conics, arcs, polygon
vertices, and measurements are all mapped, so transforms compose and the renderer and
hit tester can reuse the source shape type through `GeometryComputed.shapeType`.
Rotation angles and dilation factors live in object `attrs`; the geometry hint bar
provides numeric inputs for both.

Conics are stored in a local frame (`src/core/geometry/conic.ts`): ellipses and
hyperbolas keep a center, semi-axes, and rotation angle, while parabolas keep a vertex,
focal length, and axis direction. The renderer samples world-space polylines from the
visible viewport; hit testing uses local-coordinate candidates plus a short parameter
sweep so large hyperbolas remain cheap to select.

Intersections are solved analytically for line–line, line–circle, and circle–circle.
Bounded objects (segments and rays) filter candidate parameters against their `minT` /
`maxT` range. Derived objects are recomputed on every drag frame; the drag begins one
history transaction and updates without creating a history entry per pixel.

`hitTest` gives points priority over curves and filled regions. The geometry canvas uses
a world-space tolerance derived from a 10-pixel screen tolerance, so selection remains
consistent at any zoom. Snapping uses the minor grid step when the grid is visible.

## 5. 3D engine (`src/core/three` + `src/workspaces/three`)

`ThreeDocument` also stores parametric surfaces (`source` plus u/v ranges), declarative
`objects` (point, segment, line, vector, polygon), and a shared `transform` (translate,
XYZ rotation in degrees, uniform scale).
`core/three/objects.ts` owns normalization, naming, fan triangulation, and point
transform math; `ThreeCanvas` builds Three.js spheres, lines, arrow helpers, and
polygon meshes from the transformed points.

`buildSurface` samples `z = f(x, y)` on a square grid and produces:

- positions in Three.js coordinates (`x`, `z`, `y`) so Y is up,
- per-vertex colors from a five-stop height ramp,
- indices only for cells whose four corners are finite,
- the finite z range and a count of valid cells.

`buildParametricSurface` samples three `u`/`v` expressions over their ranges into the
same `SurfaceMesh` shape, skipping quads with any non-finite sample. It shares the
z-range, z-scale, resolution, opacity, and wireframe controls with explicit surfaces.
`export.ts` serializes indexed triangle meshes as ASCII STL (with computed facet
normals) or Wavefront OBJ (named groups and 1-based vertex offsets). The workspace
rebuilds only visible explicit, parametric, and implicit meshes plus filled polygons, so
curves and point markers are intentionally excluded from printable output.
`implicit.ts` uses marching tetrahedra over a sampled `F(x,y,z)` lattice: six
tetrahedra per cell, sign-change triangles or quads, vertex deduplication by rounded
position, and indexed normals. The resolution is capped lower than explicit surfaces
because the sampler is three-dimensional.

The Three.js scene adds a filtered ground grid, colored axes, sprite labels,
hemisphere/key/fill lighting, orbit controls with damping, and a camera reset. Surface
materials are transparent only when opacity is below 1. A manual z-range remaps each
surface’s z values into the requested interval; auto range uses the sampled extrema.

Space curves are parsed as `(x(t), y(t), z(t))` triples and sampled into a line geometry.

## 6. CAS adapter (`src/core/cas`)

Nerdamer is used only inside the CAS workspace, which is lazily loaded. The adapter
validates input length and variable names, builds a fixed command string, and maps
Nerdamer's `text()` / `toTeX()` output into a typed `CasResult`. Solve results are
converted from Nerdamer's set syntax into a KaTeX set. Limits use `limit`, Taylor
series use `taylor`. Equation systems use `solveEquations` with variables inferred from
the input. `inequality.ts` rewrites comparisons as `f(x) = 0`, finds roots and rational
poles, tests interval signs, and emits interval unions with open/closed endpoints.
Every CAS operation returns a step list that is shown in the result panel and persisted
in history. The result panel can send a plain expression back to the graph workspace.

## 7. Document and persistence

`GeometrixDocument` contains:

```ts
{
  version: 1,
  id, title, createdAt, updatedAt,
  graph:    { expressions, viewport, grid, data, regression },
  geometry: { objects, viewport, showGrid },
  three:    { surfaces, curves, resolution, opacity, wireframe, zScale, zRange },
  cas:      { history },
  settings: { theme, angleMode, language }
}
```

`normalizeDocument` is an allow-list rebuilder: it ignores unknown fields, caps array
lengths, clamps numeric ranges, validates color strings, rejects unknown versions, and
prunes geometry parents that do not exist. This is the only entry point for imported
files and share links.

Persistence layers:

- `localStorage` autosave of the current document (debounced 650 ms).
- A small recent-document library, capped at 12 entries.
- `.geometrix.json` export/import.
- Share links: `#d=` + LZ-string compressed URI component, capped at 240 KB.

## 8. Accessibility

`e2e/a11y.spec.ts` runs axe-core's WCAG A/AA rules against the graph, geometry, 3D, and
CAS workspaces in both themes, plus the settings and embed dialogs. Dialogs trap Tab and
restore focus, icon-only controls carry labels, math previews expose screen-reader text,
and the muted/primary color tokens are pinned to passing contrast ratios.

## 9. Rendering

- `src/render/viewport.ts` — equal-aspect transforms, zoom-at-cursor, content-drag pan,
  nice grid steps, and portrait-aware normalization.
- `src/render/grid.ts` — Cartesian and polar grids, adaptive labels, axes.
- `src/render/graphScene.ts` — grid, curves, implicit fills, points, regression fit and
  residuals, analysis markers, inspection badges, crosshair; returns screen-space hit
  polylines.
- `src/render/geometrySvg.ts` — standalone SVG serialization of the geometry scene. It
  reuses the same computed objects, viewport transform, scroll clipping, conic sampling,
  and theme as the canvas, and writes grid/axes, optional background image, shapes,
  fills, arrowheads, text, and measurement pills.
- `core/plugins` validates declarative manifests, builds a frozen read-only document
  view, evaluates command conditions, and applies allow-listed actions to a cloned
  document. There is no arbitrary code execution or network/DOM capability; the Zustand
  store persists validated manifests in localStorage and registers commands in the
  palette.
- `core/graph/desmos.ts` validates Desmos graph-state JSON, normalizes expression LaTeX,
  reads two-column tables with numeric/constant evaluation, validates the graph viewport,
  and returns expression/data additions plus a skipped-item report. The import dialog
  previews counts and warnings before applying the state.
- `core/graph/import.ts` normalizes Desmos/LaTeX and GeoGebra expression lines, strips
  labels/comments, validates each candidate through `detectExpression`, deduplicates, and
  returns valid sources plus per-line errors for the import dialog.
- `src/render/graphSvg.ts` — standalone vector SVG serialization of the graph view. It
  samples the same expression/sampler pipeline as the canvas and writes grid lines,
  axes, curves, implicit contours, inequality cells, data points, and regression fits.
- `workspaces/geometry/imageImport.ts` decodes user images with `createImageBitmap`,
  downscales to at most 1024 px, re-encodes WebP with quality fallbacks, and caps the
  embedded data URL. `geometry.backgroundImage` stores the data URL plus world-space
  center/size/opacity; `geometryScene` draws it between the canvas fill and the grid.
- `core/import/ggb.ts` reads `.ggb` ZIPs with a filtered, size-bounded `unzipSync`, selects
  `geogebra.xml`, validates it with `fast-xml-parser`, and maps supported construction
  elements into geometry additions and validated graph sources. The parser is loaded
  dynamically from the geometry workspace so ZIP/XML dependencies stay out of the initial
  bundle.
- `core/import/gsp.ts` parses the native GSP4 record stream without executing code,
  bounds record/group/object counts, validates indexed paths, maps object-group headers,
  styles, labels, rich text, and supported geometry, then fits the imported screen
  coordinates into a world viewport. The parser is dynamically imported from the geometry
  workspace and reports unsupported constructions as skipped objects.
- `core/geometry/geojson.ts` exports visible computed geometry as RFC 7946 features,
  clipping infinite lines to the viewport, approximating circles/arcs/conics, and
  attaching style and circle metadata. Import validates every coordinate/feature before
  appending points, segments, and polygons, so malformed files are transactional no-ops.
- `core/geometry/script.ts` is a transaction-safe command interpreter. It tokenizes
  quoted strings and color literals, resolves object names case-insensitively, validates
  parent types, cascades deletes, and returns either a complete new object list plus graph
  sources or an error with a line number. The dialog only applies successful results.
- `core/document/workbook.ts` defines the versioned geometry workbook, validates imports
  through `normalizeDocument`, and merges objects/macros with fresh ids, remapped parents
  and inputs, unique names, and document limits.
- `core/geometry/macros.ts` records an object plus its ancestor subgraph, marks free
  points as macro inputs, and stamps copies with fresh ids, remapped parents, unique
  names, and a translation offset. Macros persist inside `geometry.macros`.
- `src/core/export/svgScene.ts` parses that self-generated SVG into a small drawing
  scene; `pdf.ts` and `tikz.ts` convert the scene into a dependency-free vector PDF and
  a standalone TikZ document. Both exporters live in `core/export`, the intentional
  browser-facing exception noted above, and share the SVG as a single source of truth.
- `csv.ts` writes data-table points as UTF-8 CSV with `x,y` headers and quote escaping.
- `core/matrix` parses `[[...], [...]]` literals, computes determinants, inverses,
  transposes, and RREF with partial pivoting, and formats text/LaTeX. The CAS engine
  delegates matrix commands before invoking Nerdamer.
- `core/complex`, `core/units`, and `core/lists` are pure CAS extensions. Complex
  numbers use a small recursive-descent parser with implicit multiplication; units use
  category factors plus affine temperature conversion; lists cover summaries, sorting,
  and scalar/entrywise arithmetic. All return text, LaTeX, and steps for the shared CAS
  result panel.
- 3D expressions compile with a `time` slot in addition to their geometric
  parameters. `ThreeWorkspace` owns the timeline clock and passes `time` into every mesh
  builder; curves with `trace` sample previous times into fading line layers. Animation
  settings persist in `three.animation`, while the clock itself is runtime-only.
- `renderTheme(mode, options)` accepts `contrast` and `presentation` flags that feed the
  same canvas and SVG renderers. `document/embed.ts` escapes share URLs and titles into
  an iframe snippet; the embed dialog is opened from the command palette.
- `@media print` in `shell.css` hides the rail, top bar, status bar, panel, and overlays
  so the current canvas fills the printed page.
- `src/render/mathLatex.ts` — best-effort expression-to-KaTeX conversion for the graph
  row previews; accepts the graph's function arities so `f(x)` renders as a call rather
  than implicit multiplication. KaTeX itself is lazy-loaded by
  `src/components/KatexHtml.tsx`.
- `src/components/FormulaField.tsx` / `MathFieldEditor.tsx` — shared live formula field
  (KaTeX preview + lazily loaded MathLive editor) used by graph expressions, 3D
  surfaces/curves, and the CAS input. `StaticFormula` / `StaticLatex` render read-only
  formulas in panels.
- `src/render/geometryScene.ts` — shapes, clipped lines, angle arcs, measurement pills,
  point labels, selection halos, and construction previews.
- `src/workspaces/three/ThreeCanvas.tsx` — Three.js scene lifecycle, mesh rebuild,
  disposal, orbit, and export-ready canvas.

Canvas drawing happens outside React; `useCanvasSurface` sizes the backing store for the
device pixel ratio and redraws only when relevant props change. Pointer gestures are
handled with pointer capture; two-pointer pinch zooms around the gesture centroid.

## 10. State

`zustand` stores one document plus ephemeral UI state. `updateDoc` is immutable and
optionally pushes the previous document onto a 60-entry undo stack. Text edits and
slider drags call `beginTransaction` on focus/pointer-down and then update with
`history: false`, so undo works at interaction granularity rather than per keystroke.
Autosave subscribes only to document changes.

## 11. Testing strategy

- Unit tests (`vitest`) cover the parser, evaluator, detector, samplers, implicit
  contouring, analysis, regression, geometry DAG, CAS adapter, document normalization,
  sharing, and viewport math.
- Playwright covers the end-to-end graph flow, workspace tour, command palette, mobile
  panel, slider animation, regression insertion, geometry construction, share links,
  and console-error cleanliness.
- Curated screenshots are generated by `e2e/screenshots.spec.ts` after waiting for
  autosave and toast dismissal, so documentation images reflect stable states.

## 12. Extension points

- Add a builtin in `builtins.ts` and a parser test; no other layer changes.
- Add an expression kind by extending `detectExpression` and `sampleExpression`, then
  teach the renderer how to draw it.
- Add a geometry tool by adding a `GeometryTool`, a tool spec, and a branch in the
  workspace click handler; the engine only needs a new object type if the computation is
  new.
- Add a document field with a default, a normalizer branch, and a round-trip test.
- Add a CAS operation by extending the operation union, mapping it to a Nerdamer
  command, and adding a UI button.
