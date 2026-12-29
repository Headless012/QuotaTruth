# Reading the evidence

The local report describes the activity visible in the selected logs. A missing measurement is unknown. A zero requires an explicit observation or an empty count of observed events. A project with incomplete logs can appear unusually efficient.

## What goes into the totals

One normalized event can carry tokens, tools, meter readings or a combination. See [the adapter matrix](providers.md) for provider-specific conventions. After adapter reconciliation, the engine keeps the first matching provider and event ID, sorts by time and groups by provider and session. A session can contain several models or projects. The model and project rollups attribute each turn separately. Unknown labels form separate groups. Duration is elapsed time between the first and last dated records, including idle time. The daily series lists UTC activity dates only. Undated observations count towards overall totals.

| Metric | Calculation | Interpretation |
| --- | --- | --- |
| Turns | Events with any token reading | A provider's recording unit can differ from a user message. |
| Total | Sum of input plus output where both exist | Cached tokens are inside input. Reasoning tokens are inside output. |
| Input, output, cached, reasoning | Sum of available readings for each field | Sums can cover different turns. Check `coverage` before comparing them. |
| Cache share | Cached input divided by input on turns with both fields | Weighted by eligible input. Undefined for zero eligible input. |
| Calls | Recorded tool invocations | A call may have no recorded outcome. |
| Quotas | Most recent dated reading per provider and window length | Percentage already used at the observation time. No extrapolation past reset. |

`provenance.origins` breaks down measured counts and coverage by source, provider and adapter confidence. `duplicateEvents` counts additional duplicate IDs encountered after parsing. Adapter-level duplicates are reported in diagnostics. Provider counters and bytes are observed values. Sums, shares and timespans are derived. All Radar changes are estimates. Unknown and invalid splits stay null. Aggregate overflow stops analysis instead of rounding large integer counts silently.

## Why a pattern appears in the review queue

Rules operate within one session. At most one finding per rule is shown there. Confidence refers to the observed pattern only. Repetition can be useful. No rule estimates money saved, changes project files, inspects source text or treats a flag as proof of unnecessary work.

| Rule | Trigger | Reason to check before acting |
| --- | --- | --- |
| Repeated read, command, search or other tool | Same kind and private argument signature at least twice, reporting the most frequent of each kind | Inputs on disk and remote state can change. |
| Retry | At least two explicit failures with a matching signature | Some failures are transient. |
| Loop | Three consecutive repetitions of an ordered sequence of 1–4 signed calls | Intentional polling can look identical. |
| Large response | At least 65,536 observed bytes | Provider truncation or filtering can change the model's actual input. |
| Context growth | At least three readings. Final size at least 32,768 tokens, twice the first, and up by at least 16,384 | Input size is a proxy where the actual context is unavailable. |
| Cache decline | Last six positive-input turns on one known model, each with a cache measurement and at least 1,000 input tokens. Weighted share falls by at least 30 percentage points from the first three to the next three | Expiry, routing or a new task can explain this. |

These are inspection thresholds chosen for v1. They have no calibrated false-positive rate. The analyzer cannot determine whether a file changed, identify wasteful instruction text or prove that two different searches had equivalent intent. It never exports tool signatures. Tool-only observations do not inflate turn counts.

## Quota Radar

**Question.** How did observed tokens per percentage point of used quota change between comparable periods? More tokens per point can come from extra cached context, lower output share or a changed workload. It does not establish a change in the provider's limit, monetary value, quality or task throughput. Use graded benchmarks for the last question.

### Collect comparable measurements

Use a single account and plan, a repeatable task type, fixed model and effort, and one project. Avoid parallel sessions, other devices, temporary promotions and shared-plan activity. Keep full logs. Review the observation dates and check the provider's own readings. If another source affected the meter, set a confounder or disregard the comparison. Never spend credits just to obtain a Radar result.

The engine accepts `analyze(events, {provider, window, confounders})`. Window length is in minutes. A nonempty array of confounders suppresses an estimate. Without overrides, Radar selects the most recently metered provider and its shortest observed window. It never pools a short meter with a weekly meter. Historical resets may appear even when there is no current allowance reading.

### Match the windows

1. Split the selected meter by reset timestamp. Require explicit dated, non-overlapping epochs. Use up to the latest 60 epochs in chronological order. Split them in equal halves, leaving the middle epoch unused for an odd count. Pair the first epoch in each half, then the second, and so on. No search for the strongest change.
2. Measure the segment from its first post-turn reading to the last. The baseline can be a standalone reading. Count work **after** the baseline through the final reading. Ignore unchanged same-session, same-plan standalone snapshots. Require at least three measured turns, at least ten percentage points of usage, complete token pairs, positive input overall, a known cache split and consistent reasoning coverage.
3. Reject expired, low-confidence, saturated, decreasing, ambiguous or detached readings, unmetered turns inside the segment, time ties and gaps over 20 minutes. Reject three consecutive unchanged increments or an unchanged final increment. These checks reduce the effect of delayed meters. They cannot prove that the endpoints settled.
4. Require one distinct session per measured epoch. Match plan, project pseudonym, model, effort and reasoning coverage across all pairs. Automatic routing is ambiguous. Within a pair, require turn counts within a factor of 2 and mean tokens per turn within 1.5. Output share and reported reasoning share of total must differ by at most 5 percentage points each. Cache share may differ by at most 10 points.
5. Any failed pair blocks the estimate. At least six valid pairs are required. This is intentionally conservative. Ordinary multitasking histories often lack enough evidence. The reported sample count counts pairs, never individual meter ticks.

### Compute the interval

For each paired segment, let `T` be the sum of input plus output and `D` be the increase in used percentage points. Let A designate the earlier segment and B the later one. The paired change in percent is

```text
100 × ((T_B / T_A) × (D_A / D_B) − 1)
```

The point estimate is the median paired change, averaging the middle two for even sample sizes. The JSON result includes the paired counts, totals, deltas and period boundaries when estimable.

For n independent pairs with a common population median, choose the largest zero-based k satisfying `2 × P(Binomial(n, 0.5) ≤ k) ≤ 0.05`. Use sorted indices k and n−1−k as a distribution-free sign interval. At six pairs, the unadjusted interval spans the smallest and largest observations, with 96.875% coverage under the continuous independent model. Five pairs cannot reach 95% coverage with finite order statistics.

Allow half a percentage point of rounding per endpoint, hence one point per delta. For the lower limit, sort ratios using `(D_A − 1) / (D_B + 1)`. For the upper limit use `(D_A + 1) / (D_B − 1)`. Take the corresponding order statistics separately. This conservative expansion assumes the endpoint error bound holds. Meter lag, coarser quantization, unrelated consumption, repeated experimentation and serial dependence can invalidate the nominal coverage. No correction is made for repeatedly checking evolving periods.

| Classification | Rule |
| --- | --- |
| Possible efficiency increase | Entire interval above +10% |
| Possible efficiency decrease | Entire interval below −10% |
| No significant change detected | Entire interval inside [−10%, +10%] |
| Insufficient evidence | Interval crosses a decision boundary, measurements are missing or unreliable, or there are too few pairs |
| Incomparable measurement periods | Overlap, reused sessions or detectable changes in settings or workload |

The ±10% band defines a practical decision threshold. A broad interval produces uncertainty even if it includes zero. A narrow interval inside the band still permits small changes. Local traces cannot detect all changes in task complexity, account identity or provider policy.

## Reproduce the checks

Run `node --test test/analytics.test.js` from the repository root. The fixtures are synthetic and cover both directions of change, stable observations, missing data, stale readings, overlap, mismatches, delayed meters, outliers, redaction and a large history. They establish software behavior only.
