# Troubleshooting

| Symptom | Next check |
| --- | --- |
| Nothing found | Run `node bin/quotatruth.js doctor --root PATH` on a dedicated export. Verify [formats](providers.md), local permissions and the agent's logging settings. Files on shared drives or behind links may be refused. |
| Browser shows an expired session | Copy the entire local URL from the current terminal, including the fragment. Keep it private. Stop the previous process with Ctrl+C before reusing a fixed port. |
| Desktop opens a tab | An installed Chromium app window is optional. Use `dashboard` and a modern local browser. Linux installations without a graphical session can use the CLI. |
| Slow refresh | Each refresh reads local sources again. Select a smaller root containing complete sessions. Inspect skipped and malformed counts, especially during active writes. |
| Totals look different | Check coverage, UTC boundaries, subagents, incomplete exports and cached-input conventions. Shared plan usage outside these logs is invisible. |
| Radar abstains | Inspect the reason and compare one account, one meter and like workloads. Never fill gaps with synthetic readings. |
| SQL checker fails | Check `node --version` and the [restricted query syntax](benchmarks.md). Native SQLite may print an experimental warning on some Node releases. |
| Cannot write state | Point QUOTATRUTH_HOME at a dedicated empty local directory. Close other instances before clearing. If a crash left a .lock file, back up the directory and remove that stale lock only after all writers have stopped. |
| Undo refused | A file changed since confirmation. Keep both versions and compare the backup JSON original field manually. No automatic overwrite will occur. |
| No community preview | Grade a supported workflow with a measured or entered count from 1 to 100,000. Demo and manual-only workflows are excluded. |

For a public bug report include OS, Node version, command with aliases, format and a minimal **invented** example. Omit actual transcripts, local URLs, home directories, account details and private project names.
