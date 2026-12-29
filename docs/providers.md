# Provider compatibility

Use `quotatruth scan` for standard locations or `quotatruth scan --root <path>` for one file or a directory containing **only usage exports**. An explicit path replaces automatic discovery. Keep exports private. A missing source means unknown coverage. A successful scan only describes records that were present and recognized.

## Compatibility matrix

| Source | Local input | Normalization | Missing or limited |
| --- | --- | --- | --- |
| OpenAI Codex | `$CODEX_HOME/{sessions,archived_sessions}/**/*.jsonl`, default home `~/.codex` | `event_msg.token_count` input and output already include cached and reasoning subsets. `turn_context` supplies model, effort and project. `response_item` correlates tools and results. | Reads primary and secondary `rate_limits` snapshots for the default Codex limit. Named limits other than `codex` are ignored. Plans and resets may be absent. |
| Claude Code | `$CLAUDE_CONFIG_DIR/projects/**/*.jsonl`, default home `~/.claude`, including subagents | Assistant input = fresh + cache creations + cache reads. Only reads contribute to cache reuse. Assistant tool calls join user tool results by tool ID. | Missing cache components make reported input a lower bound. Thinking is only separated if explicitly reported. No subscription reading is inferred from message logs. |
| Gemini CLI | `~/.gemini/tmp/*/chats/` JSON or JSONL conversations | Input + tool prompt, candidates + thoughts. Cached is a subset of input. Reads messages and metadata including historical `$set.messages` checkpoints. | Requires message IDs. Records with contradictory totals are rejected. Content patches and rewinds do not reverse consumption. Tool result sizes are available only for text. |
| OpenCode | Legacy `$XDG_DATA_HOME/opencode/storage/message` JSON (default `~/.local/share` for XDG data) or exported `messages[].info` JSON | Input + cache read + cache write, output + reasoning, validated against total when supplied. | Modern SQLite stores are never opened. Use `opencode session export <session-id> --sanitize` on compatible releases and save the JSON locally. No quota or tool attribution. |
| GitHub Copilot SDK | Explicit import of recorded JSONL envelopes with `assistant.usage` | Reads per-call input, output, cached and reasoning subsets. Uses `session.start` metadata and agent IDs when present. | These are ephemeral SDK events. Ordinary CLI histories may omit them. No automated capture, account polling or inference from billing credits. |
| Cursor | Explicit dashboard CSV export with Date, Model, Input (w/ Cache Write), Input (w/o Cache Write), Cache Read, Output Tokens and Total Tokens | Both fresh input columns plus cache reads, checked against total. ISO timestamps with a timezone and integer counts required. | No session identifiers. Each distinct row is presented as a separate unit. Identical timestamp, model and count tuples collapse, including indistinguishable parallel requests. No cost or quota inference. |
| Google Antigravity | Unsupported | No supported stable transcript schema was verified. | The CLI metadata layout has changed across versions. No proprietary database decoding or credential access. Use separately recorded task measurements for offline benchmarking. |

### Reading measurements

- All counts come from provider records. No tokenizer estimates, model guesses from filenames, or inferred plan entitlements. Null means missing or withheld. Unknown formats may yield no events. Inspect diagnostics and check coverage before drawing conclusions.
- `context` is the input count associated with the latest reported turn, never a model's advertised maximum. This is a proxy for prompt size, not post-compaction occupancy. Repeated tool signatures compare a keyed hash of name and arguments. Distinct argument ordering may prevent a match. Byte sizes count the returned text including any CLI wrapper. Exit-code recognition in Codex output is a heuristic.
- Confidence is attached to each event. High identifies a direct reading with a stable session ID, medium a delta, incomplete cache breakdown or secondary import, and low a missing session ID or detected gap. Derived context and tool signals inherit those limitations. Source and confidence groups appear in the analysis provenance.
- Codex skips unchanged cumulative input/output snapshots even when the previous per-turn usage is repeated. New quota readings remain visible. Missing spans or decreases use only the last confirmed turn when available. A first cumulative-only reading is an aggregate assigned to its observation time. No prior history can be reconstructed from it. Last-only logs lack a monotonic counter, so separate timestamps may still repeat the same snapshot.
- Mirrored Codex records match on declared parent lineage, original timestamp and counters. Independent sessions with equal counters remain distinct. A changed timestamp, multiple generations of forks or missing parent metadata can defeat this match. Tools deduplicate by provider and call ID. When an ID is absent, uncorrelatable tools are ignored.
- Claude assistant parts use the same message ID, falling back to request ID, row UUID or timestamp with usage. The largest observed output for a response wins. Synthetic messages are omitted. Replayed messages collapse even across different files. If identifiers change on replay, overcounting remains possible. Other JSON adapters deduplicate by provider and message or event ID.
- No account ID is read. Multiple accounts sharing one log tree, usage elsewhere and deleted or missing logs can invalidate subscription comparisons. Select a single account's export directory. A displayed reset is the last observed provider timestamp, not a promise of availability.

### Boundaries

The scanner is read-only. Only use directories you control. It refuses symlinks, hard-linked files and Windows UNC paths. It checks file identity after opening, but a directory being actively replaced by another local user is outside the threat model. The adapter returns only fixed field names, recognized model families and plan labels, times, numeric metrics, predefined tool classes and keyed pseudonyms. Unknown model names become null. The command line never needs provider credentials.

Limits per scan are 2 GiB of candidate data, 100,000 directory entries, 24 levels and 500,000 normalized events. JSONL records are capped at 4 MiB, JSON documents at 16 MiB and CSV lines at 4,096 characters. The latest 4,096 unmatched tool calls per file are available for result correlation. Exceeding scan limits yields a partial report. Narrow the folder or split exports by complete sessions. A file being appended can cause a final malformed record, which may resolve at the next scan.

### Verification and contributing

The synthetic fixtures under `fixtures/providers/` cover all six import shapes. Run `node --test test/providers.test.js`. They validate schema handling, not current live accounts. Add a minimal invented transcript, a normalizer, duplicate and malformed cases and a disclosure test before adding an adapter. Keep raw vendor content inside the adapter. Never contribute a real transcript.

### Format references

- [Codex counters](https://github.com/openai/codex/blob/main/codex-rs/tui/src/token_usage.rs) and [rate-limit-only replay behavior](https://github.com/openai/codex/issues/14489)
- [Claude subagent files](https://code.claude.com/docs/en/sub-agents) and [cache accounting](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- [Gemini session storage](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/session-management.md) and [record shapes](https://github.com/google-gemini/gemini-cli/blob/main/packages/core/src/services/chatRecordingTypes.ts)
- [OpenCode session commands](https://opencode.ai/docs/cli/commands) and [storage migration](https://github.com/ccusage/ccusage/issues/966)
- [Copilot SDK event lifecycle](https://docs.github.com/en/copilot/how-tos/copilot-sdk/features/streaming-events) and [cache fields](https://github.com/microsoft/copilot-sdk/blob/main/docs/features/streaming-events.md)
- [Cursor export example](https://github.com/preloop/preloop/blob/main/docs/guide/cost/importing-cursor-usage.md)
- [Antigravity CLI format changes](https://github.com/ccusage/ccusage/issues/1486)
