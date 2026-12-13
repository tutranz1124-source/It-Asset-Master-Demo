# Full local edition — release gates

Status: private Local Demo V3 candidate uses a dedicated SQLite encrypted-snapshot store beneath the original PowerShell business logic; public distribution not approved or native runtime-tested. Do not substitute public Web Demo CI for private V3 native acceptance. The separate private candidate must prove actual authenticated vault writes, restart, independent writer conflicts, recovery, dependencies and source clearance.

## Required before publishing a code-only archive

- Review every included runtime and frontend source file, including generated HTML, for employee and asset identifiers, email addresses, site configuration, internal URLs, credentials, operational examples, and company-specific references. A filename-based exclusion list is not enough.
- Replace sensitive examples with fictional values without changing source-specific import contracts, canonical field mapping, or business behavior. Regenerate the frontend from reviewed source and verify source/build synchronization.
- Verify authorization to distribute the source code and bundled third-party libraries and include applicable license notices.
- Start from a new empty database and independent vault password; never decrypt, copy, or reuse an operational database, template vault, logs, backups, exports, reconciliation sessions, or password verifier.
- Run the actual Windows local server on a dedicated loopback port. Verify initialization, vault unlock/lock, asset and staff creation, assignment invariants, timestamped notes, automatic change history, import preview/confirmation, encrypted save/reopen, and reset/recovery behavior against fictional data.
- Run regression checks for security, persistence, concurrency, and reconciliation using synthetic fixtures. Record failures and scope limitations.
- Produce a new clean source snapshot or release ZIP, not a clone or fork with the original Git history. Inspect the final archive contents and scan its source again before upload.
- Never publish a runtime-generated demo vault, backup, exported records, or a private branch's Git history.

The public browser edition requires no access to the original repository, operating data, credentials or local server. Its simplified workflows are disclosed in the README.
