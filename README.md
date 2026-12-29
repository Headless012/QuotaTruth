<p align="center"><img width="100%" src="docs/quotatruth.svg" alt="QuotaTruth — Where did your AI quota go?"></p>

<p align="center"><strong>Find expensive sessions. Spot repeated work. See what each quota point bought you.</strong></p>
<p align="center">Local dashboard &nbsp; · &nbsp; Command line &nbsp; · &nbsp; Zero npm dependencies &nbsp; · &nbsp; MIT</p>
<p align="center"><a href="https://github.com/Headless012/QuotaTruth/releases/download/v1.0.0-rc.2/QuotaTruth-1.0.0-rc.2.zip"><strong>Download RC2</strong></a> &nbsp; / &nbsp; <a href="#quick-start">Quick start</a> &nbsp; / &nbsp; <a href="docs/tour.webm">Watch the tour</a> &nbsp; / &nbsp; <a href="docs/providers.md">Supported formats</a> &nbsp; / &nbsp; <a href="docs/methodology.md">Methodology</a></p>

![Dark dashboard with daily token counts and the remaining five-hour Codex quota. Synthetic demo data.](docs/overview.png)

QuotaTruth reads coding-agent logs on your machine. Pick a spike in the chart, find the sessions behind it, then check whether the agent repeated a search, lost cache reuse or pulled in a large tool result. No API key, account connection or paid inference is needed.

> **[Release candidate 1.0.0-rc.2](https://github.com/Headless012/QuotaTruth/releases/tag/v1.0.0-rc.2)** · [32 tests passed on Windows, macOS and Linux](https://github.com/Headless012/QuotaTruth/actions/runs/52588541431) with synthetic data. Live logs and native launchers still need validation. [Test report](TEST_REPORT.md) · [Known limits](ROADMAP.md)

## Quick start

With [Node.js 24.15+](https://nodejs.org/) installed, try the dashboard with synthetic activity first.

```sh
git clone --branch v1.0.0-rc.2 https://github.com/Headless012/QuotaTruth.git
cd QuotaTruth
node bin/quotatruth.js desktop --demo
```

**Prefer a ZIP?** [Download RC2](https://github.com/Headless012/QuotaTruth/releases/download/v1.0.0-rc.2/QuotaTruth-1.0.0-rc.2.zip), extract it and open **Demo.cmd** on Windows. The demo leaves your logs untouched. [Light theme](docs/light.png) · [Mobile layout](docs/mobile.png)

### Run your first local audit

```sh
node bin/quotatruth.js scan
node bin/quotatruth.js desktop
```

Windows users can open **QuotaTruth.cmd**. On macOS run `sh QuotaTruth.command`. On Linux run `sh quotatruth.desktop.sh`. Keep the terminal open and stop with Ctrl+C. Desktop uses an installed Chromium app window or your default browser. To print a private local URL instead, run `node bin/quotatruth.js dashboard`.

## What can you measure?

| Source | Data you can inspect | How to start |
| --- | --- | --- |
| Codex | Tokens, cache, reasoning, tools and recorded quota windows | Local session files |
| Claude Code | Input, cache writes and reads, output, tools and subagents | Local project transcripts |
| Gemini CLI | Usage and available tool events | Chat history |
| OpenCode | Tokens and cache splits | Legacy files or a session export |
| GitHub Copilot SDK | Recorded usage events | Import a JSONL capture |
| Cursor | Per-row token breakdowns | Import a dashboard CSV |

Use `node bin/quotatruth.js doctor --root PATH` to check a single export. [See the exact fields and limitations](docs/providers.md).

### A result you can reproduce

Run `node bin/quotatruth.js scan --root fixtures/providers` on the six tiny files included here.

```text
6 sessions · 1,860 tokens · 0 findings
7/7 complete turns · 0 skipped · 0 malformed · 2 duplicates
Quota Radar · Insufficient evidence · Need separate reset windows. Repeated readings in one window are correlated.
```

The scanner can count the tokens in this sample. It cannot tell whether your plan changed from one quota window. Radar needs at least 12 qualifying windows with similar workloads before it estimates a change. [Read the comparison rules](docs/methodology.md#quota-radar).

<details>
<summary><strong>Install the optional CLI and browse commands</strong></summary>

### Install the CLI from a release archive

From a source checkout, build the local package with `npm pack --offline`, or use the supplied tarball. In the directory containing the tarball run:

```sh
npm install --global --offline --ignore-scripts ./quotatruth-1.0.0-rc.2.tgz
quotatruth doctor
quotatruth audit
```

In Windows PowerShell, use `npm.cmd` and `quotatruth.cmd` if script execution is restricted. No registry package is required. All commands below also work with `node bin/quotatruth.js` in place of `quotatruth`.

## Start with a question

| Question | Command | What to check |
| --- | --- | --- |
| Where did this week's work go? | `quotatruth scan --json` | Daily UTC counts, project and session aliases, models, coverage and tool activity. Summary covers all available history. |
| Why does a session keep growing? | `quotatruth audit` | Inspect repeated operations, failures, context growth, cache shifts and large outputs. One example per rule in text, all findings with `--json`. |
| What can I change? | `quotatruth optimize --json` | Review each suggestion and its limitations before changing a workflow. |
| Did the meter move differently? | `quotatruth compare --provider codex --window 300` | Paired windows and uncertainty. Use `--confounder` for outside usage, a promotion or a known change. |
| What's happening now? | `quotatruth watch --interval 30` | Fresh scans, latest readings and timestamps. Add `--json` for newline-delimited objects. |
| What can I share? | `quotatruth report > audit.md` | Review the Markdown report locally. It includes pseudonyms, dates, usage and diagnostic details. |
| What's missing? | `quotatruth doctor --root ./exports` | Isolate one file or directory. Check skipped files, errors and provider coverage. |

</details>

## From a finding to an experiment

![An expanded finding displays bytes, suggested action and possible confounders.](docs/findings.png)

A large response tells you how many bytes appeared in a result. It cannot prove how many tokens the agent saw. Inspect the affected session. Try filtering a single command's output, then run the same [offline task](docs/benchmarks.md) with the same model and budget. Keep failed attempts. Compare successful work per thousand tokens across multiple attempts.

```sh
node bin/quotatruth.js benchmark --task fix --budget 5000
```

The command creates a new task directory and prints an attempt ID. Solve it yourself or authorize an agent separately in a restricted environment. Set the agent's spending limit there. Grade the answer with `quotatruth benchmark --grade ATTEMPT --log PATH` using one dedicated session log. No agents or paid requests start automatically.

### Optional instruction changes

Use `quotatruth optimize --rules ./AGENTS.md` to preview a proposed addition to an existing UTF-8 AGENTS.md or CLAUDE.md. Read the change and benefit. Run the same command with `--confirm DIGEST` only if you approve. A neighboring .quotatruth.bak holds a copy of the previous contents. Keep it private. Preview restoration with `quotatruth optimize --rollback ./AGENTS.md`, then repeat with the new confirmation digest. Restoration refuses to overwrite subsequent edits. Avoid concurrent editors during either operation.

## What the evidence can support

- **Codex and Claude Code** have the richest local history support. Codex default-limit snapshots can feed Radar. Claude message tokens alone cannot reveal subscription percentages.
- **Gemini CLI, OpenCode, Copilot SDK and Cursor** support specific files or exports. Coverage varies. [Check the matrix](docs/providers.md) before comparing sources.
- **Quota Radar** measures change in logged tokens per percentage point under matched conditions. It needs at least 12 qualifying reset windows. A shared account, meter lag, changes in work or missing logs can invalidate an estimate. It does not measure a provider's hidden allowance.
- **No account access.** No credentials, traffic interception, remote prices or automatic uploads. Running the local service contacts loopback. Your browser may have its own network services and extensions. The [optional observatory](community/README.md) runs separately. Only the explicit CLI submission command contacts a chosen host.

## Your data

Scanning is read-only. Add `--save` to `scan` to save a snapshot of aggregate counts. Use `quotatruth history` to list snapshots. Do not sum overlapping snapshots. QuotaTruth stores up to 2,000 snapshots and 2,000 graded records under `~/.quotatruth` or an empty directory selected by QUOTATRUTH_HOME. Benchmark workspaces remain until cleared. Session aliases rotate on restart.

To erase saved data, export any task answers you want to keep, then use Settings or `quotatruth clear --yes`. Original provider files, downloaded reports, browser preferences, project backups and remote contributions are separate. Uninstall with `npm uninstall --global quotatruth` or remove the extracted source folder.

## Project

[Interface guide](docs/interface.md) · [Troubleshooting](docs/troubleshooting.md) · [Architecture](ARCHITECTURE.md) · [Prior work](COMPETITORS.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Release notes](CHANGELOG.md)

MIT licensed. The most useful contributions right now are small invented fixtures for changing log formats, accessibility reports and independent checks of the statistical assumptions. Sponsorship is voluntary. Every local feature is available without payment.
