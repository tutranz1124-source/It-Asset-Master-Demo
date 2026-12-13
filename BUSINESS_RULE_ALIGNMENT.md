# Business rule alignment — Web Demo V32

## Current alignment addendum

The WC70–74-informed web adaptation now supports fictional manual inspection and conflicts, confirmed service-life dates, append-only component upgrade records, editable role/seniority RAM/storage policy, independent accounting inputs and NBV, staff profile activation/offboarding with custody guards, archive/restore and derived review acknowledgements. The selected-site inventory includes retired assets; the operational fleet and CapEx exclude them. Filtered asset/staff exports reuse the displayed cohort. These are independent demo implementations, not copied backend semantics. In particular, RAM/storage checks are not CPU/GPU benchmarks; financial policy is illustrative; health/planning review notifications are not the original offboarding notification center; legacy reference comparison and queue are retained solely for the guided fictional workday. Native Windows/SQLite and operational application behavior remain separate acceptance gates. The V8 matrix below is retained as historical context, superseded where the current addendum describes new functionality.

Scope: static comparison of the private local candidate's pinned runtime and this independently authored browser demo. This is not certification of runtime parity, nor authorization to publish the private source.

| Area | Shared intent | Intentional difference / release gate |
|---|---|---|
| Identity | Link devices to a stable staff identity; preserve unassignment | Demo generated IDs; original uses canonical asset tags, serial validation, stable staff IDs, raw-row and email resolution; no real imports in demo. |
| Assignment authority | Directory-owned assignment cannot be overwritten by conflicting reference | Original protects directory-owned assignments and derives department/site via canonical resolver; demo has one explicit fictional authority marker and conservatively blocks the whole conflicting correction. Site selection and attestations are demo UX rules, not exact production behavior. |
| Status | Ownerless deployed device is not valid; repair and retirement are distinct | Demo four states: Available, Checked Out, In Repair, Retired. Correspond to original Available, Checked out, Under Repair, Decommissioned; original also supports In Use, Broken, Unconfirmed, Disposed, Sold and configured statuses. Demo rejects invalid combinations instead of reproducing every normalization branch. |
| Reconciliation | Compare operational reality with an external register without automatic overwrite | Original persists imported comparison sessions and resolves external identities. Demo compares prepared fictional IDs, records decisions in memory and stages matched corrections; no live import or write-back. |
| Tiger Update | Verified corrections are applied to internal inventory once | Original supports import/manual values, additional queue actions and transaction/version controls. Demo has matched corrections only and extra illustrative attestations. No automatic creation/deletion of unmatched rows. |
| Concurrency | Reject stale mutations | Original database revisions, persistence transactions and conflict checks. Demo per-asset revision and both comparison snapshots; no multi-user or durable concurrency guarantee. |
| Notes & audit | Separate device observations from assignment context; record changes | Original includes device journal categories, occurrence date, recorded timestamp, workload context and distinct current notes/editing/history paths. Demo uses session notes and append-only corrections, historical contexts and a unified event projection. Not the same note schema or edit/delete policy. |
| Reporting | Distinguish observed condition, lifecycle, and planning | Original hardware/workload/lifecycle reporting and exports are broader. Demo current-session inventory and reference alignment reports, no financial forecasts, health measurements or approved plans. |
| Persistence | Preserve state integrity | Original encrypted local vault. Demo temporary memory only. |
| Offboarding | Out of portfolio scope | No new workflow in either edition. Existing original implementation untouched. |

## Validation gates

- Use fictional records only. Never copy private source, vault, logs, configuration or company data into this public repository.
- Model assertions validate the demo, not the original PowerShell backend.
- Windows startup, synthetic seed migration, encrypted save/reopen, browser interactions and public-source distribution approval remain separate release gates.
- Revisit this matrix whenever an original business rule or demo feature changes. Avoid forcing feature equivalence through duplicate implementations.
