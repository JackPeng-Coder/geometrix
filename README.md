# Geometrix

**An open-source mathematical workspace for graphing, dynamic geometry, 3D surfaces, and symbolic algebra.**

[![CI](https://github.com/JackPeng-Coder/geometrix/actions/workflows/ci.yml/badge.svg)](https://github.com/JackPeng-Coder/geometrix/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-d24a2b.svg)](./LICENSE)
[![Live demo](https://img.shields.io/badge/demo-live-2d5da8.svg)](https://jackpeng-coder.github.io/geometrix/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6.svg)](./tsconfig.json)

Geometrix is a local-first, browser-native math studio inspired by the immediacy of
Desmos and the linked algebra + geometry of GeoGebra. It runs as a static site, needs
no account or server, and keeps working offline after the first visit.

[![Geometrix graph workspace](docs/screenshots/graph-polar-light.png)](https://jackpeng-coder.github.io/geometrix/)

## Why Geometrix

- **Write math, not menus.** Type `y = sin(x)`, `x^2 + y^2 = 9`, `y < x^2`,
  `r = cos(4θ)`, or `(cos(t), sin(t))` and see a correct plot immediately.
- **One document, four ways to think.** Graph, construct, orbit a surface, and compute
  symbolically without losing state or switching tools.
- **Open and inspectable.** The parser, sampler, geometry solver, and serialization
  format are small, typed, documented modules with tests — not a black box.
- **Local-first.** Autosave, file import/export, compressed share links, and an offline
  PWA. No telemetry, no accounts, no runtime third-party requests.
- **Designed, not templated.** A warm-paper canvas, an ink instrument rail, and a
  vermilion signal color; light “Paper” and dark “Ink night” themes.
- **Presentation-ready.** A presenter mode enlarges canvas labels and hides the app
  shell, high contrast strengthens UI and plot colors, and an embed dialog copies a
  share-link iframe for notes or an LMS.

## Workspaces

| Workspace | What it does |
|---|---|
| **Graph** | Explicit, implicit, polar, parametric, point, and inequality plots; user-defined functions with cross-row calls, composition, recursion, and closed-over sliders; validated Desmos graph-state JSON import (expressions, colors, hidden state, viewport, tables) and Desmos/GeoGebra expression import with LaTeX cleanup and per-line errors; sliders and animation; domain restrictions; roots, extrema, and intersections; numeric list expressions that can feed the data table, data tables with sample statistics, histograms, box plots, normal/binomial/uniform probability overlays and sampling, one-sample t/z hypothesis tests with confidence intervals, toggleable histogram and box-plot views, and seven regression models; function sonification that samples a selected explicit curve into a 220–880 Hz Web Audio tone with play/stop controls; CSV data export; PNG, vector SVG, standalone vector PDF, TikZ, and print output. |
| **Geometry** | Points, segments, lines, rays, circles, circumcircles, arcs, sectors, circular segments, ellipses, parabolas, hyperbolas, vectors, polygons, loci, drag traces, free text and live measurement labels; midpoints, intersections, perpendiculars, parallels, perpendicular and angle bisectors, gliders, whole-object reflections, vector translations, rotations and dilations, dot/cross products, vector magnitude and scaling, angles, distances, areas; a dependency graph that updates descendants while dragging; object style editor for color, width, fill, labels and text size; construction protocol; object list; custom tools that record an object's construction and stamp translated copies; sandboxed declarative plugins with validated manifests, read-only document snapshots, registered commands, allow-listed actions, and local persistence; native GeoGebra `.ggb` import from `geogebra.xml` (points, lines, circles, polygons, vectors, text, functions, numerics); native Geometer's Sketchpad `.gsp` import (points, segments, lines, rays, circles, polygons, arcs, angles, midpoints, perpendiculars, parallels, angle bisectors, text, labels, colors, hidden state, fitted viewport); GeoJSON import/export for points, lines, circles, conics, loci, and polygons; a documented transactional geometry command script (points, lines, circles, polygons, text, styles, graph expressions) with error line numbers; versioned geometry workbook copy/import with id remapping and step-by-step protocol replay; compressed PNG/JPEG/WebP background images with world-space position, size, and opacity; standalone vector SVG export with backgrounds, shapes, fills, and labels. |
| **3D** | Multiple `z = f(x, y)` surfaces; parametric surfaces `(x(u,v), y(u,v), z(u,v))` with editable u/v ranges; implicit surfaces `F(x,y,z)=0` with editable x/y/z domains; parametric space curves; 3D points, segments, lines, vectors, and polygons with coordinate editing and translation/rotation/scale transforms; orbit/pan/zoom; a `time` parameter with a play/pause timeline, duration, speed, loop, and fading curve trails; mesh resolution, opacity, wireframe, z-scale, auto or manual z-range; height color ramp; STL and OBJ export of visible meshes and filled polygons. |
| **CAS** | Simplify, expand, factor, differentiate, integrate, definite integrals, limits, Taylor series, solve equations, equation systems, polynomial/rational inequalities, numeric evaluation, matrix determinants/inverses/transposes/RREF, complex arithmetic, unit conversion, list summaries and arithmetic; step-by-step explanations; KaTeX typesetting; history; send any expression to the graph. |

### Screenshots

| Implicit curves | Regression |
|---|---|
| ![Implicit heart](docs/screenshots/graph-heart-light.png) | ![Regression lab](docs/screenshots/graph-regression-light.png) |

| Dynamic geometry | 3D surfaces |
|---|---|
| ![Geometry](docs/screenshots/geometry-light.png) | ![3D](docs/screenshots/three-light.png) |

| Symbolic algebra | Ink night |
|---|---|
| ![CAS](docs/screenshots/cas-light.png) | ![Dark graph](docs/screenshots/graph-dark.png) |

The same document on a phone, with the working panel as a bottom sheet:

![Mobile panel](docs/screenshots/mobile-panel.png)

## Quick start

```bash
git clone https://github.com/JackPeng-Coder/geometrix.git
cd geometrix
npm install
npm run dev
```

Open http://localhost:5173.

Production build:

```bash
npm run build
npm run preview
```

The production build is served under `/geometrix/` so it can deploy directly to
GitHub Pages. Set `base` in `vite.config.ts` if you host it elsewhere.

## Syntax cheat sheet

| Input | Result |
|---|---|
| `y = sin(x)` | Explicit function |
| `sin(x)` | Explicit function (`y =` implied) |
| `x^2 + y^2 = 9` | Implicit curve |
| `y < x^2` | Shaded inequality |
| `x = 3` | Vertical line |
| `r = 2 + cos(theta)` | Polar curve (`θ` also works) |
| `(cos(t), sin(t))` | Parametric curve |
| `(1, 2)` | Point |
| `a = 2` | Slider definition |
| `y = a sin(b x)` | Missing parameters automatically create sliders |
| `sqrt(x) {x >= 0}` | Domain restriction |
| `(cos(t), sin(t), t)` | Space curve in the 3D workspace |

Supported functions include trig/inverse trig, hyperbolic, `ln`, `log`, `sqrt`, `abs`,
`exp`, `floor`, `ceil`, `round`, `sign`, `min`, `max`, `mod`, `gcd`, `lcm`, `nCr`,
`nPr`, `clamp`, and `if`. Constants: `pi`, `π`, `e`, `tau`, `τ`, `phi`, `φ`.

## Keyboard shortcuts

| Action | Shortcut |
|---|---|
| Command palette | `Ctrl/Cmd + K` |
| Undo / redo | `Ctrl/Cmd + Z` / `Ctrl/Cmd + Shift + Z` |
| Save | `Ctrl/Cmd + S` |
| Copy share link | `Ctrl/Cmd + Shift + S` |
| Switch workspace | `Alt + 1…4` |
| Cancel tool / close dialog | `Esc` |
| Zoom graph | Scroll or `+` / `-` |
| Pan graph | Drag |

## Architecture

```text
src/
  core/
    math/       lexer → parser → AST → compiled closure evaluator
    graph/      expression detection, sampling, marching squares, analysis, regression
    geometry/   object model, dependency DAG, intersections, measurements
    three/      mesh builders for surfaces and space curves
    cas/        Nerdamer adapter with a typed result model
    document/   versioned schema, defaults, allow-list normalization, share codec
  render/       Canvas 2D scenes, grid, viewport transforms, themes
  workspaces/   Graph, Geometry, 3D, CAS UI
  components/   shell, dialogs, palette, toast, controls
  state/        Zustand document store, history, persistence
  i18n/         English and Simplified Chinese dictionaries
```

The math core is framework-free and deterministic. Expressions are parsed with a
hand-written lexer and recursive-descent parser; compilation produces closure trees
(no `eval` or `new Function`). Explicit curves use pixel-aware sampling with
discontinuity detection. Implicit curves and inequalities use marching squares on a
screen-space grid. Geometry objects are recomputed through a cycle-safe dependency
graph. Documents are allow-list normalized before loading, so a hostile share link
cannot inject unknown structure.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for a deeper tour.

## Quality

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run e2e
```

- 242 unit tests across the parser, evaluator, Desmos graph-state/expression, `.ggb`,
  and `.gsp` import, function-audio scheduling, plugin manifests and sandbox actions, graph and geometry SVG writers, geometry
  engine, GeoJSON, command scripts, image backgrounds, macros, and workbooks, 3D
  explicit/parametric/implicit mesh
  builders, animation expression slots, STL/OBJ writers, CAS adapter,
  matrix/complex/unit/list cores, export scene/PDF/TikZ/CSV writers, embed codec,
  themes, share codec, and viewport math.
- Playwright smoke, feature, responsive, and axe WCAG A/AA accessibility tests run in
  Chromium against every workspace, both themes, and the main dialogs.
- CI runs lint, typecheck, tests, build, and e2e on every push and pull request.
- The production build precaches its assets with Workbox for offline use.

## How Geometrix compares

| | Desmos | GeoGebra | Geometrix |
|---|---|---|---|
| License | Proprietary | GPL with restrictions | **MIT** |
| 2D function + implicit graphing | Excellent | Strong | Strong |
| Dynamic geometry | Basic | Excellent | Solid subset |
| 3D surfaces | Basic | Strong | Solid subset |
| CAS | No | Yes | Lightweight |
| Offline / no account | Partial | Yes | **Yes** |
| Source inspectable | No | Yes | **Yes** |

Geometrix is an independent project. It is **not affiliated with, endorsed by, or
sponsored by Desmos Studio or GeoGebra GmbH**. No proprietary code or assets are used.

## Known limitations

- User-defined functions (`f(x) = …` then `f(2)`) are not evaluated yet.
- The CAS is a focused symbolic assistant, not a replacement for SymPy or Mathematica.
- 3D implicit surfaces, conics/loci, spreadsheet, probability calculator, scripting,
  accounts, cloud sync, and collaboration are roadmap items.
- The geometry engine supports the listed constructions, not GeoGebra’s full command
  language or macros.

## Roadmap

For the full capability matrix against Desmos, GeoGebra, and Geometer's Sketchpad, see
[`docs/FEATURE_PARITY.md`](docs/FEATURE_PARITY.md).

- Custom construction tools, macros, and construct scripts
- Lists, matrices, complex numbers, and units
- Parametric and implicit surfaces
- CSV export and a spreadsheet view
- WebGL implicit surfaces and contour slicing
- Exam mode, classroom sharing, and optional accounts

## Contributing

Read [`CONTRIBUTING.md`](CONTRIBUTING.md). Issues and pull requests are welcome.
For security reports, follow [`SECURITY.md`](SECURITY.md).

## License

MIT © Geometrix contributors. Third-party notices are in
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

---

## 中文简介

Geometrix 是一个开源、纯浏览器、可离线使用的数学工作台，融合了 Desmos 式的即时绘图与
GeoGebra 式的代数-几何联动。它包含四个工作区：绘图、动态几何、3D 曲面与 CAS 符号计算；
支持滑块动画、隐函数与不等式、回归拟合、交点/零点/极值分析、JSON 导入导出、压缩分享链接、
中英双语以及深浅主题。无需账号、无后端、无遥测。

```bash
npm install
npm run dev
```

在线演示：https://jackpeng-coder.github.io/geometrix/
