# Design decisions

- **One Node 24 LTS application.** Filesystem, streams, child processes, HTTP, test runner, cryptographic randomness and SQLite ship in the runtime. No postinstall code, npm dependencies or model proxy. A browser application window uses the system Chromium installation. This trades a bundled browser and native menus for a small auditable distribution. An ordinary local browser works independently.
- **Evidence before advice.** No inferred invoices. Preserve unknowns. Keep tool fingerprints inside the process. Quota readings and logged token use describe different systems. Show assumptions for every comparison.
- **Local by default.** Do not contact vendors or discover credentials. Use the same adapters for CLI and UI. Keep state minimal and disposable. Community runs separately.
- **Bounded evaluation.** Standard tasks use data-only answers or read-only SQL with an allowlist and separate process. No shell, generated scripts, plugins or paid inference executed.
- **Release gating.** Verify offline first. Verify name, upstream origin, security contacts and supported systems again at publication.
