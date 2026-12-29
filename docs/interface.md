# Read a local audit

Run `quotatruth desktop --demo` for the synthetic tour or `quotatruth dashboard` to print a private URL. Keep the terminal open. The browser removes the connection key from the address bar and keeps it in the tab’s session storage. To open another device-independent local tab, use the original URL from the terminal. Never paste this URL into an issue.

## From usage to a change

1. **Overview** shows all scanned history in the summary. The default theme is dark. Select Light theme in the sidebar for a brighter workspace. Choose the daily series and date range to change the plot and its headline total. The period ends on the latest date with complete token counts. Hover or focus a point for exact counts. Select a meter under Quota Radar to see its remaining percentage. Check Details for the observation time. A gap means there is no complete record for that UTC day. When input and output coverage differs, the plot uses whole-turn totals.
2. **Live usage** requests a fresh scan every 15 seconds while visible. Switch pages to stop polling or select Refresh at any time. A quota reading can be older than the scan. Check the original observation time in **Quota Radar**.
3. **Session explorer** filters by session ID, project ID, provider or model. Expand a row to compare observed input, output and calls. Elapsed time spans the first and last timestamp and can include idle time. Session and project aliases can change when restarting the server.
4. **Waste detection** lists evidence and alternative explanations. Select *Inspect session* to narrow the explorer. **Optimization** organizes the same evidence around changes you can try. These pages leave your agent settings alone.
5. **Efficiency** shows source confidence and coverage. A dash means unavailable. Cache share uses only input with an observed cache value. The number of recorded tool calls can understate actual use when a source omits tool events.
6. **Quota Radar** covers comparisons within a particular provider and window length. **Model comparison** includes all observed model groups. Token counts are workload measurements, so compare similar tasks before drawing conclusions. See [methodology](methodology.md).
7. **Benchmarks** lists commands to create isolated attempts and grade your answers. Each attempt is created from the terminal even if you are viewing the demo. Workflow comparisons use your measured inputs. External agents need separate permission and their own budget enforcement.
8. **Community** shows eligible fields privately. The dashboard cannot submit them. Use the CLI to inspect the exact digest before making a voluntary submission.
9. **Settings & privacy** lists scan diagnostics. Confirming *Clear saved data* removes stored snapshots, benchmark records and generated task folders including answers. Original provider logs remain available for the next scan. Keep copies of answers you need.

**Export report** downloads a Markdown audit from a fresh scan. Review aliases, timestamps and measurements before sharing it. A saved report can outlive local data deletion. Theme preference is browser-local to the current origin and may reset when the dashboard chooses a new port.

## Keyboard and small screens

Tab to the skip link to reach page content. Use Enter or Space on a record to expand it. Tables scroll horizontally on narrow screens. Open the menu at the top left to change views. Escape closes the drawer or cancels an open deletion prompt. The interface respects reduced motion.
