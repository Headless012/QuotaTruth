# Competitive review · 29 December 2026

This is a public documentation and repository review. Stars are approximate figures displayed in the retrieved GitHub pages, which may lag or represent different snapshots. They measure visibility, not active installations. No third-party performance claim was reproduced or third-party code incorporated.

| Project | Distribution and adoption signal | Implementation and tradeoff |
|---|---|---|
| [RTK](https://github.com/rtk-ai/rtk) | Rust binary, Homebrew, winget, shell installer, 91.6k | Filters command output before ingestion. [Gain](https://github.com/rtk-ai/rtk/blob/develop/docs/usage/FEATURES.md) estimates tokens from bytes. That measures one channel of consumption. |
| [Headroom](https://github.com/headroomlabs-ai/headroom) | Python pip/uv, TS SDK, 82.7k | Compression pipeline and proxy for tool output, context and retrieval. Requires integration into the data path for active savings. |
| [Context Mode](https://github.com/mksglu/context-mode) | Node plugin, Git Bash on Windows, 45.1k | Sandboxed execution, local FTS5 search, agent hooks. Controls context before it reaches the model. Adds tooling to the agent environment. |
| [ccusage](https://github.com/ccusage/ccusage) | npx, pnpm or Bun, 20.1k | Broad local parsing, model costs and time blocks. A strong reporting baseline. API cost comparisons alone cannot establish plan capacity. |
| [Codex Usage Audit](https://github.com/razzededge-org/codex-usage-audit) | Local plugin or Python script, Windows and Unix instructions, 6 | Conversation and task scopes, descendants, pressure, cache and cost. Codex-specific. Several projects have similar names. |
| [Did It Shrink?](https://github.com/pofanghsueh/did-it-shrink) | Python script, local Codex and Claude logs, 1 | Whole windows and uncertainty, price-weighted proxy. Closest Radar precedent. Price weights and missing traffic matter. |
| [SubscriptionBench](https://github.com/data-john/SubscriptionBench) | Linux, Docker, Python 3.12 and agent setup, 2 | Automated Antigravity coding workloads and grading, rich reproducibility at higher provisioning and credit cost. |
| [MCP Token Saver](https://github.com/victorTAKI/mcp-token-saver) | pip with optional Bedrock or FAISS, 1 | Semantic filtering of tool catalogs at a gateway. Relevant to large catalogs. Selection quality can affect tool availability. |
| [AIUsage](https://github.com/sylearn/AIUsage) | macOS 14+, Homebrew or download, 770 | Multi-account management, proxy, quotas and costs. Wider account access than a read-only log reader. |
| [UsageAtlas](https://github.com/SRX9/UsageAtlas) | Windows, macOS, Linux downloads, 23 | Rich multi-provider dashboard, optional cloud history. [Some limits](https://github.com/SRX9/UsageAtlas/blob/main/docs/QUOTA_PROVIDERS.md) require credentials. |
| [VenHub](https://venhub.dev/about) | Web, no local install, active users unknown | Provider pricing, reset planning and changes. Complements individual evidence. |
| [AI Gauge](https://news.ycombinator.com/item?id=48392849) and [Peras](https://news.ycombinator.com/item?id=50180215) | Show HN desktop utility and governor, adoption unverified | Monitoring and intervention are established use cases. |

[Reddit discussion](https://www.reddit.com/r/chatgptplus/comments/1yu13gn/) illustrates how quickly shared usage can complicate a comparison. [A cache report](https://github.com/openai/codex/issues/70815) raises an alternative explanation. Both are anecdotal.

## Opportunity

Pair per-session evidence and caveats with comparable windows and independently graded tasks. Let someone diagnose repeat work before installing a proxy, then test one workflow change on the same task. Keep the raw logs local and support an explicit “insufficient evidence” outcome. Neither quota tracking nor context compression is a new category.

## Naming

Exact-name web and GitHub searches found no clear competing standalone QuotaTruth product. Similar terms appear in other tools. Registry lookup failed locally (DNS). This is a working name. Recheck the target owner/repository, npm registry and any relevant trademark conflicts before public distribution. Never infer availability from an empty search.
