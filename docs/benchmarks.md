# Offline benchmark protocol · suite 1

The runner provisions each attempt in a dedicated directory and grades a single answer. It never starts a model or runs arbitrary agent-generated programs. Never give an external agent permission to read unrelated workspaces. Copy TASK.md and the empty answer into an isolated environment if your agent cannot be restricted to the task. Bring only the answer back. A directory alone provides no operating system isolation for a separately launched agent.

1. Choose one task ID. Fix the model, reasoning level, agent version, budget, context, tools, network policy and allowed time. Record environment details in your private experiment log.
2. Run `quotatruth benchmark --task feature --budget 5000`. Use a fresh session per attempt. Approve credit use and enforce the budget at the provider or in the agent. This runner cannot interrupt a separately launched process.
3. Solve only the supplied prompt. Use the same instructions on every run. Never include the reference solutions in the agent's workspace. The tasks and tests are public, so familiarity and contamination can bias results.
4. Grade once. Run `quotatruth benchmark --grade ATTEMPT --log PATH` where PATH is a dedicated single session containing only this trial. The entire log is charged. Duplicate, missing or unrelated events can skew the total. The checker rejects mixed sessions, partial turns and parser errors. It cannot verify the log belongs to this task. Alternatively pass `--tokens N --workflow codex` for a manual reading. Valid workflow labels are codex, claude, gemini, opencode, copilot, cursor, manual and other.
5. Supply `--quota N` only for an observed nonnegative difference in percentage points within one meter and reset, without intervening activity. Use `--failures N` for known failed tries within a run. Omit unknown readings. Each flag takes a numeric value.
6. Run `quotatruth benchmark` for individual records and grouped results. Repeat a fixed number of trials in balanced order. Keep failures and report sample sizes. Do not extrapolate these small tasks to a provider ranking.

| ID | Deliverable | Check |
| --- | --- | --- |
| fix | Correct a count | Successful rows grouped and ordered |
| feature | Leaderboard | Minimum support, sums and tie breaking |
| refactor | Remove CASE | Preserve rows and values |
| debug | Correct a predicate | Boundary and conjunction |
| tests | Generate test data | Correct expectations and three mutants killed |
| docs | Structured reference | Column names, filter, order and required terms |
| analysis | Trace dependencies | Exact reverse transitive closure |

SQL is limited to one SELECT, one table, a small function allowlist and 4 KiB of input. The checker uses fresh in-memory SQLite in a separate process with denied writes, no extensions and a three-second timeout. Seven fixed datasets include empty, tie and boundary cases. Result sequences must match the reference. Equivalent answers outside this restricted syntax can fail. The JSON checks parse data only. The documentation rubric checks terminology and structure and cannot assess prose quality.

## Metrics

Time spans task creation to grading and includes idle time. Correctness is evaluated locally. A measured overrun fails the budget test. Without tokens, budget compliance stays unknown and correctness alone determines the displayed outcome. Missing or zero denominators suppress efficiency. Group by workflow and task. Completion = passing attempts / all attempts. Work per 1K tokens = 1,000 × passes / total tokens including failures. Work per quota point uses the sum of reported percentage points. Keep model/settings consistent within a workflow group.

Three distinct USD fields accept manual inputs: `--fee` records a subscription fee, `--charged` a known API charge and `--equivalent` a hypothetical estimate. Never add a repeated subscription fee across attempts. With a single-model log and complete cache data, replace the estimate with `--rates FRESH,CACHED,OUTPUT` in USD per million tokens. The formula is ((input − cached) × fresh rate + cached × cache rate + output × output rate) / 1,000,000. It treats cache writes as fresh input and ignores tiered rates, discounts and separate tools. No rate table is fetched. Inspect provenance before sharing. No real provider benchmark results are bundled.
