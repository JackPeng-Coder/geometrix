# Contributing to Geometrix

Thanks for helping build an open mathematical workspace. This guide keeps changes
small, reviewable, and consistent with the engine's design.

## Setup

```bash
git clone https://github.com/JackPeng-Coder/geometrix.git
cd geometrix
npm install
npm run dev
```

For browser tests:

```bash
npx playwright install chromium
npm run e2e
```

## Before opening a pull request

Run the full gate:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run e2e
```

All five must pass. If a test is flaky, say so in the PR and include the failure output.

## Design rules

- `src/core` is framework-free, deterministic, and strictly typed. Do not import React,
  DOM APIs, or UI state into `core`.
- Prefer pure functions with explicit inputs and outputs. Add a unit test for every new
  parser, sampler, geometry, regression, serialization, or viewport behavior.
- The graphing engine must not use `eval` or `new Function`. Keep expressions as ASTs
  and compiled closures.
- New document fields require: a default, an allow-list entry in `normalizeDocument`,
  serialization coverage, and a round-trip test.
- Keep files focused. If a workspace component grows past roughly 400 lines, split the
  panel, canvas, and stateful interaction logic.
- All user-facing strings go in `src/i18n/en.ts` and `src/i18n/zh.ts`. The Chinese
  dictionary is type-checked against the English keys.
- Use the existing design tokens and class naming. Do not add a second color system or
  a component library.

## Testing style

Write the failing test first when changing behavior. Tests should assert real output:
a parsed AST shape, an evaluated number, a dependency update, a round-tripped document,
or a rendered point list. Avoid testing implementation details that a refactor can
change without changing behavior.

Browser tests live in `e2e/`. They should cover the user path, not pixel snapshots,
except for the curated documentation screenshots in `e2e/screenshots.spec.ts`.

## Commit style

Use short imperative subjects, optionally with a conventional prefix:

```text
feat: add polar inequality sampling
fix: keep slider value when the source is edited
docs: describe the geometry dependency graph
test: cover corrupt share links
```

## Pull request checklist

- [ ] The change has a clear user-visible or engine-level purpose.
- [ ] New behavior has a test that failed before the implementation.
- [ ] `lint`, `typecheck`, `test`, `build`, and `e2e` pass locally.
- [ ] New UI works at 1440×900 and 390×844.
- [ ] Both themes and both languages were checked.
- [ ] No proprietary Desmos/GeoGebra code, images, or fonts were added.
- [ ] Documentation and screenshots are updated when behavior changes.

## Reporting issues

Include the expression or document that triggered the problem, the workspace, browser
and OS versions, expected behavior, actual behavior, and a screenshot or console log.
For math errors, include a minimal expression rather than an entire lesson.
