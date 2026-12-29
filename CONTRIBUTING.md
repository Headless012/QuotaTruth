# Contributing to QuotaTruth

Use Node 24.15+ and a recent Chromium browser. No npm dependencies are needed.

1. Reproduce the issue with invented data. Never submit production logs or even partially redacted conversations.
2. Run `npm test` and `npm run check`. Set QT_BROWSER to a local Chromium executable and run `npm run ui` for changes to the dashboard. The test creates a fresh browser profile, serves synthetic data and cleans up after itself.
3. For a provider, add a small fixture, tests for missing fields, duplicates, malformed input, privacy and precise count semantics. Explain the source, units, version and unknowns in [the matrix](docs/providers.md).
4. For analytics, include a counterexample where the rule should abstain. Document thresholds and what would invalidate an inference. Never convert token counts into a guaranteed quota or financial saving.
5. Keep changes scoped. Update the changelog and tests. Include keyboard and small-screen checks for new controls. Reviewers verify the boundaries in [architecture](ARCHITECTURE.md).

Changes are contributed under the project MIT license. Disclose third-party materials and their licenses. Please read the [code of conduct](CODE_OF_CONDUCT.md) and [security policy](SECURITY.md).
