# Changelog

All notable changes to Geometrix are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Geometry construction tools for perpendicular bisectors, angle bisectors,
  circumcircles, points constrained to lines and circles (gliders), and reflections of
  points across lines.
- "Sketchpad constructions" geometry example demonstrating the new linked objects.
- KaTeX previews in graph expression rows, with a lazily loaded MathLive editor that
  keeps a real caret inside the rendered formula while typing.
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
