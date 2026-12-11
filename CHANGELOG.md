# Changelog

All notable changes to Geometrix are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Geometry conic constructions: ellipse and hyperbola from a center plus two axis
  points, and a parabola from its vertex and focus, with sampled rendering, hit testing,
  object descriptions, persistence, keyboard-free tools, and bilingual hints.
- Circular segment construction from three arc points, including chord closure,
  filled-region hit testing, area in the object description, and persistence.
- Vector objects from two points with arrow rendering, component/magnitude details, and
  a translate tool that moves any object by a vector.
- 3D parametric surfaces: `(x(u,v), y(u,v), z(u,v))` triples with editable u/v
  ranges, per-surface color, visibility, and deletion, rendered as double-sided meshes
  that join the shared z-range and z-scale pipeline.
- 3D animation timeline: a global `time` parameter available to explicit,
  parametric, implicit, and space-curve expressions; play/pause, scrub, reset,
  duration, speed, loop, and fading curve-trail layers. Export uses the current frame.
- 3D STL/OBJ export: visible explicit, parametric, and implicit meshes plus filled
  polygons serialize to ASCII STL with facet normals or Wavefront OBJ with named groups,
  with triangle counts in the confirmation toast.
- 3D implicit surfaces: `F(x,y,z)=0` extracted with marching tetrahedra over editable
  x/y/z domains, with color, visibility, deletion, and unit tests for spheres, planes,
  empty intersections, and non-finite samples.
- 3D geometry objects: editable points, segments, lines, vectors, and polygons with
  labels, colors, visibility, deletion, and a shared translate/rotate/scale transform.
- Graph SVG export: standalone vector output with grid, axes, curves, implicit contours,
  inequality fills, data points, and regression fits. Available from the top bar and
  command palette.
- Graph PDF and TikZ export: dependency-free vector PDF output and a standalone TikZ
  document generated from the same SVG scene, plus print styles that hide the app shell.
  All export actions are in the top bar and command palette.
- Graph data CSV export: UTF-8 with a byte-order mark, `x,y` headers, RFC-style quote
  escaping, and a download action in the data panel.
- Presentation and embedding: a persisted presenter mode with larger canvas labels and
  a chrome-free workspace, high-contrast UI and plot palettes, an iframe embed dialog
  with copy support, and a Tab focus trap in dialogs.
- Accessibility audit: axe-core WCAG A/AA scans across all four workspaces in light and
  dark themes and the settings/embed dialogs, with fixes for tablist structure, button
  names, visible-label mismatches, muted-text contrast, segmented controls, keyboard
  hints, and primary-button contrast in both themes.
- Vector operations: dot product, 2D cross product, magnitude, and scalar multiplication
  with a configurable factor. Scalar results render as measurement labels and persist.
- CAS matrix operations: `det`, `inv`, `transpose`, and `rref` accept `[[...], [...]]`
  literals under Evaluate, with LaTeX matrix output, step lists, singular-matrix errors,
  and a pure matrix core covered by unit tests.
- CAS complex, unit, and list evaluation: `(3 + 4i) * (1 - 2i)`, `abs(3 + 4i)`,
  `arg`, `conj`, `polar`, `convert(5 m, cm)`, natural `5 ft to in`, temperature
  conversion, list literals, summaries, sorting, and elementwise/scalar arithmetic.
- CAS equation system solving, polynomial/rational inequality solving with interval
  unions, and persistent step-by-step explanations for every CAS operation.
- Statistics inference panel: one-sample t and z tests with two-tailed p-values,
  confidence intervals, configurable null mean, known σ, confidence level, and alpha.
- Probability panel for normal, binomial, and uniform distributions: PDF/PMF, CDF,
  histogram model overlay, parameter editing, sample generation, and sample statistics.
- Graph statistics panel: sample count, mean, median, sample standard deviation,
  Tukey quartiles, min/max, an auto-binned SVG histogram, and a box plot with X/Y
  column switching.
- Geometry text annotations: free draggable labels with editable content and font size,
  plus live labels bound to an object that show its current measurement or description.
- Geometry custom tools: record a selected object and its ancestor construction into a
  persisted macro, then insert remapped, translated copies with use counts and deletion.
- Geometry SVG export: standalone vector output with the cartesian grid, axis labels,
  background image, points, lines, vectors, circles, arcs/sectors, polygons, conics,
  loci/traces, text, fills, and measurement pills. Available from the top bar export
  action in the geometry workspace.
- Geometry background images: import PNG/JPEG/WebP files with downscaling and WebP
  re-encoding, place them in world coordinates with X/Y/width/height controls, opacity,
  fit-to-view, replace/remove actions, canvas rendering, and document persistence.
- Desmos graph-state import: validate `expressions.list`, normalize LaTeX expressions,
  preserve colors and hidden state, import two-column tables as data points, apply
  `graph.viewport`, deduplicate expressions, and report unsupported text/folders/images
  or invalid expressions with item indexes.
- GeoGebra `.ggb` import: read the ZIP's `geogebra.xml` with bounded decompression and
  XML validation, map points, segments, lines, rays, vectors, circles, polygons, text,
  functions, and numeric values, preserve labels/colors/visibility, skip unsupported
  elements, and append unique names plus graph expressions.
- Function audio: sample a selected explicit `y = f(x)` curve across the viewport,
  map values logarithmically to a 220–880 Hz Web Audio oscillator, apply fade-in/out
  gain, silence undefined/domain gaps, and expose play/stop controls with a selector.
- Geometer's Sketchpad `.gsp` import: parse the native GSP4 record stream with bounded
  record/group/object counts, map object-group kinds, indexed paths, labels, rich text,
  colors, hidden state, and supported points, segments, lines, rays, circles, polygons,
  arcs, angles, midpoints, perpendiculars, parallels, and angle bisectors. Screen
  coordinates are fitted to a world viewport, names are deduplicated, and unsupported
  constructions are reported as skipped.
- Sandboxed plugins: JSON manifests with versioned ids, explicit permissions, up to 20
  commands, read-only document conditions, and an allow-list of declarative actions
  (expressions, data, geometry points, title, theme, angle mode, viewport, grid). Commands
  appear in the palette; installed plugins persist in localStorage and can be removed.
- Graph expression import: paste Desmos/LaTeX or GeoGebra expressions one per line,
  normalize `\sin`, `\frac`, `\sqrt`, `\pi`, unicode operators, and `g:` labels, validate
  each line, deduplicate existing rows, and report skipped lines with line numbers.
- Geometry GeoJSON: RFC 7946 FeatureCollection export for visible points, lines,
  circles (with radius metadata), arcs, conics, loci/traces, and polygons, including
  style properties; import supports Point, MultiPoint, LineString, MultiLineString,
  Polygon, MultiPolygon, GeometryCollection, text metadata, and transactional validation.
- Geometry command scripts: a documented, transaction-safe DSL for `clear`, `point`,
  `segment`, `line`, `ray`, `circle`, `midpoint`, `polygon`, `vector`, `text`, `move`,
  `color`, `hide`/`show`, `rename`, `delete`, `title`, and `graph`, with quoted text,
  comments, syntax reference, and exact error line numbers. Invalid scripts leave the
  document untouched.
- Geometry workbooks: copy a versioned JSON workbook containing objects, custom tools,
  and a title; validate and import it into another document with fresh object/macro ids,
  remapped parent references, unique names, and merge limits.
- Geometry construction replay: copy the full object graph as a JSON script and replay
  the protocol step by step with a visible progress count and stop control.
- Statistics chart selection: switch the data panel between the histogram, box plot, or
  both without losing the X/Y series selection.
- Graph numeric lists: `[1, 2, 3]` renders as a list value and can be appended to the
  data table as `(index, value)` points, with square-bracket LaTeX previews.
- Object style editor for color, line width, fill and label visibility on the selected
  geometry object.
- Locus objects that sample a glider-driven dependent point, and drag traces that keep
  the recorded path while moving points or gliders. Both render as paths, support hit
  testing, and persist with the document.
- Whole-object transformations: reflection across a line, translation by a vector,
  rotation by an entered angle, and dilation by an entered factor. Transforms compose,
  map measurements and conic parameters, and reuse the source shape for rendering and
  hit testing.
- User-defined graph functions: `f(x) = ...` definitions can be called from other rows
  (`f(2)`, `y = f(x)`), composed and recursed, and may close over slider parameters.
  Function calls render as proper KaTeX rather than implicit multiplication.
- Geometry construction tools for perpendicular bisectors, angle bisectors,
  circumcircles, arcs, sectors, points constrained to lines and circles (gliders), and
  reflections of points across lines.
- "Sketchpad constructions" geometry example demonstrating the new linked objects.
- KaTeX previews in graph expression rows, with a lazily loaded MathLive editor that
  keeps a real caret inside the rendered formula while typing.
- Rendered formula fields for 3D surfaces and curves, the CAS expression box, and
  KaTeX-rendered geometry details, construction protocol, regression fits, domain
  chips, 3D hints, and CAS examples.
- CAS limits and Taylor series: choose a variable, limit/expansion point, and series
  order; results render with KaTeX and collect in history.
- Click-to-inspect graph points: clicking a curve or near a root/extremum shows a
  coordinate badge on the canvas.
- `docs/FEATURE_PARITY.md`, a Desmos / GeoGebra / Geometer's Sketchpad capability matrix
  with priorities.

### Changed

- Graph expression rows are larger and use a 20px live editor; MathLive's gray
  selection/contains highlights and built-in toggle buttons are disabled.

### Fixed

- Typing partial expressions such as `sin` no longer creates spurious sliders for
  `s`, `si`, or `sin`; undefined parameters become sliders only for committed
  single-letter parameters.
- CAS solve results no longer render decimal approximations as enormous fractions;
  approximate roots are shown with readable decimal precision.
- Geometry circle equations now use `(x + a)²` / `(y − b)²` correctly instead of double
  signs and nested parentheses; line equations omit `0x` and `1x` coefficients.
- Grid tick labels at the canvas edges stay fully visible.
- Infinite lines and rays are now clipped against the viewport correctly, so the Line
  tool and perpendicular/parallel lines render on the canvas.
- The intersection and glider tools can hit a line or circle even when a point is near
  the click, and the first intersection selection is highlighted.
- Distance objects draw their measurement pill; segment pills no longer collide with
  point labels.

## [1.0.0] — 2026-12-05

### Added

- Graph workspace with explicit, vertical, implicit, inequality, polar, parametric,
  point, slider, and value expressions.
- Hand-written lexer, recursive-descent parser, AST, compiled closure evaluator, and
  positioned error messages.
- Adaptive explicit sampling with discontinuity detection; marching-squares implicit
  curves; inequality region shading.
- Slider creation, animation, min/max/step/speed/loop controls, and automatic sliders
  for undefined parameters.
- Roots, extrema, intersections, and click-to-focus analysis.
- Data tables, CSV/TSV paste, residual display, and linear, quadratic, cubic,
  exponential, logarithmic, power, and sinusoidal regression.
- Dynamic geometry with points, segments, lines, rays, circles, polygons, midpoints,
  intersections, perpendiculars, parallels, angles, distances, and areas.
- Cycle-safe geometry dependency graph, drag updates, construction protocol, object
  list, measurements, grid snapping, and SVG-quality canvas rendering.
- Three.js 3D workspace with multiple surfaces, space curves, orbit controls, mesh
  resolution, opacity, wireframe, z-scale, auto/manual z-range, and height coloring.
- CAS workspace with simplify, expand, factor, derivative, integral, definite integral,
  solve, and evaluate; KaTeX output; history; plot-to-graph.
- Versioned document schema, allow-list normalization, autosave, document library,
  JSON import/export, compressed share links, and PNG export.
- English/Simplified Chinese UI, Paper/Ink night themes, command palette, keyboard
  shortcuts, help and settings dialogs, example gallery, and responsive mobile layout.
- Offline PWA build with Workbox precaching.
- 72 unit tests, Playwright browser tests, GitHub Actions CI, and GitHub Pages deploy.
- MIT license, contribution guide, code of conduct, security policy, architecture
  guide, changelog, and third-party notices.
