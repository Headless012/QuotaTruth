# Verification log

Tested 29 December 2026 on Windows x64 with Node 24.18.0 and Git 2.55.0. All data was generated locally or supplied as invented fixtures. No live provider account or subscription was queried. No paid benchmark was run.

| Check | Result and scope |
| --- | --- |
| `node --test --test-reporter=spec` | 32 passed, 0 failed, 0 skipped. The recorded full run took 11.75 seconds. |
| Provider input | Six formats, malformed records, duplicate counters, fork replay, private fields, oversize lines and isolated default discovery. Combined fixture scan produced 6 sessions, 7 complete token events, 1,860 tokens and 2 duplicates. |
| Statistical and performance checks | Paired windows, mismatches, reset overlap, delayed readings, insufficient data, coverage and confidence. One synthetic 25,000-event aggregation took 578 ms. The 20,000-event parser test including fixture construction took 3.87 s. Single observations with concurrent tests, no throughput guarantee. |
| CLI | Temporary-directory scans, export, comparisons, diagnostics, opt-in history, deletion and two consecutive watch updates. |
| Local API | Authentication, foreign origins, unsupported paths, isolated demo state, security headers and report generation. |
| Benchmark | Seven reference answers accepted, wrong answers rejected, invalid SQL, overrun and duplicate grading checks. Single-session token import and manual rate formula verified. |
| Recovery | Corrupt state handling, preservation of unknown files, exact UTF-8 instruction rollback and refusal after a conflicting edit. |
| Community | Loopback database and HTTP tests, extra field rejection, duplicate and rate limits, suppression at 19 network tags and Wilson interval at 20. Simulated addresses, no public submission. |
| Browser | Chromium 150 headless shell, synthetic 1366×900 and 390×844 layouts. All 11 views navigated, chart period, theme, search, session drill-down, refresh, export and confirmation tested. The screenshot tour decoded in-browser to the end at 1366×988, approximately 13 seconds. |
| Package | Built with npm pack offline. Installed under a temporary global prefix, ran the Windows command shim on synthetic fixtures, exported a demo report and uninstalled. Verified removal of the package and shim. |
| Dependency inventory | `node scripts/check.mjs` passed. No third-party packages declared or locked. No online vulnerability feed or native runtime audit was available. |

## Reproduce from a source checkout

Run `npm run check`, `npm test` and `npm run ui`. Set QT_BROWSER to the full path of a Chromium browser if discovery fails. Run `node scripts/browser.mjs --capture` to regenerate the demo assets from the UI. The test needs a working browser with WebM/VP8 recording for capture. Do not mix in real accounts or upload logs.

## Remaining verification

The Windows test environment denied creation of a junction, so the link test simulated its file attribute. Browser startup with normal child-process isolation failed in this environment. A temporary test-only invocation used a fresh headless shell inside the host sandbox with its own sandbox disabled and external hostname resolution blocked. The shipped scripts do not disable the browser sandbox. Native window launching and OS integration, a real junction, production exports, and a public TLS proxy remain unverified. Registry DNS was unavailable. No claim is made about npm ownership or availability.

## RC2 interface checks

Repeated the isolated browser run with a fresh profile. Verified dark default, light switch and return to dark, output filter, 30-day range, quota window selection, mobile chart scale and unbroken gauge label, plus all 11 views and the existing interaction checks. Only the demo and test fixtures were used. The runtime figures above are the original RC1 measurements.

## RC2 on GitHub Actions

[Windows, macOS and Ubuntu](https://github.com/Headless012/QuotaTruth/actions/runs/52588541431) each passed all 32 automated tests with zero skips. This run used the RC2 source plus the publishing workflow. The tests use synthetic data. Live provider exports and native launcher behavior still need hands-on validation.
