# Release and launch plan

## Before announcing

1. Check the intended GitHub owner, repository slug and npm name again. No public package should be assumed. Confirm the owner's identity, attribution and distribution scope. Set the repository description to “Local usage audits, quota comparisons and offline task grading for coding agents.” Suggested topics: codex, claude-code, ai-tools, token-usage, local-first, benchmarks.
2. Run the test matrix, inspect packages, attach checksums and require an independent review of privacy and metric assumptions. Enable private security reports. Pin a compatibility issue. Create a pre-release tag only after owner approval. Do not mark the candidate stable if a platform has failed.
3. Link a verified, eligible sponsorship profile only with the owner's explicit approval. The disabled example under .github is intentional. Suggested support copy: “If this helped you diagnose a session, consider funding maintenance of the provider fixtures.” Explain how support will be used. Keep all features free.
4. Ask early testers for the OS, client version and whether the first result was understandable. Ask for invented counterexamples. Avoid identifying account data. Track time-to-first-result in voluntary usability sessions, reproducible issues and accepted fixes.

## Draft announcements

**Show HN: QuotaTruth – Local coding-agent usage audits with an uncertainty check**

I wanted to know whether a shorter session meant a smaller allowance or a different workload. QuotaTruth reads supported local logs, flags repeated tool operations and compares matched reset windows. If the records cannot support a comparison it tells you why. You can grade a small SQL or JSON task offline and compare passes per thousand tokens. I'd like feedback on which workload differences should invalidate a comparison.

**Reddit and agent communities**

Check each community's self-promotion rules first. Share one example specific to that client. For Codex, show how unchanged cumulative counters are handled. For Claude Code, show the distinction between cache reads and cache writes. Disclose authorship. Ask which format changed most recently and link the fixture guide. No cross-post blasts.

**X**

Where did that session go? QuotaTruth shows repeated calls, how much output they returned and what could explain the repetition. Local files, no provider credentials. The short tour uses synthetic data. Feedback on the first release candidate is welcome.

**Technical newsletter pitch**

An open-source audit tool pairs recorded activity with conservative quota analysis and offline coding tasks. Its methodology and fixtures are public. The interesting question is when the data is too weak to claim a change.

Attach the verified repository URL and [tour](tour.webm) at launch. Answer questions in the original threads, credit comparable tools, and publish corrections. Treat GitHub Trending as an incidental outcome. Never buy or coordinate votes, stars or repetitive messages. No launch message has been sent.
