# Security and privacy

Support is limited to the latest candidate until the first stable release. For sensitive reports use the repository's **Security → Report a vulnerability** channel once enabled. If unavailable, request a private reporting channel in an issue without including exploit details, logs or credentials. Include the affected version, platform, impact and a minimal synthetic reproduction privately. Coordinate disclosure after a fix can be tested.

## Boundaries

- Use local directories controlled by the current user. Avoid network drives, cloud placeholders and untrusted writable parents. The scanner checks path components and file identity, rejects links and bounds input size. A local attacker swapping parent directories during a scan or changing account files is outside the threat model.
- Provider adapters discard raw commands, tool output, conversation text and paths. Temporary keyed pseudonyms can still reveal correlations. Reports include activity times and numeric values. Never post raw logs, connection URLs or project backups.
- Local HTTP binds to 127.0.0.1. Host and origin checks, random bearer credentials, a static asset allowlist and a restrictive content policy limit exposure. The terminal, process arguments, browser and extensions may see the local address or key. Stop the process after use. Never forward the port.
- The CLI executes no log contents. Grading accepts only constrained SQL or data answers. No provider SDK, credential reader, local proxy or remote pricing feed is required. Local state uses user-only modes on Unix where available and inherited account ACLs on Windows. The files are plaintext. Full disk protection remains the user's responsibility.
- Clear only removes recognized state and task answers. Browser storage, exported reports, provider logs and separately approved instruction backups have independent lifetimes. Backup JSON contains the prior file. Exclude it from source control. Atomic replacement can change extended file attributes. Use ordinary local files.
- [Community service](community/README.md) is a separate deployment. Operator access and address logs are outside local privacy controls. Publicly visible groups are thresholded. A threshold does not guarantee anonymity.
- Run `npm run check` to verify the dependency-free manifest and static imports. Check the actual Node runtime and browser for current patches. Any new dependency requires review of transitive packages, licensing and install scripts.

Release operators must enable private vulnerability reporting, verify release provenance and review generated packages before publishing.
