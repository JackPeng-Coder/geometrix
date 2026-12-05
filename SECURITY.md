# Security Policy

## Supported versions

Security fixes are applied to the latest released version on `main`.

## Reporting a vulnerability

Please do not open a public issue for a vulnerability. Email
**jackpeng-coder@qq.com** with:

- A description of the issue and its impact.
- Steps to reproduce, or a minimal document/share link if safe to include.
- Browser and operating-system versions.
- Any suggested mitigation.

You can expect an acknowledgement within a few days. Please allow time for a fix and
release before disclosing the issue publicly.

## Threat model

Geometrix is a static client-side application with no server, accounts, telemetry, or
runtime third-party requests. The main untrusted inputs are:

- User expressions (parsed into an AST; the graph engine never executes strings).
- Imported `.geometrix.json` files and compressed share fragments.
- CAS input (passed to the bundled Nerdamer library as strings).
- Clipboard content used for sharing.

Documents are normalized through an allow-list schema before loading. Unknown fields
are dropped, numbers are clamped to safe ranges, invalid object references are pruned,
and share payloads are capped in size. The graphing engine does not use `eval` or
`new Function`.

If you find a way to escape these boundaries, execute script, cause unbounded resource
use, or corrupt persisted documents, please report it.
