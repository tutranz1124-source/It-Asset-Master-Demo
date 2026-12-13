# IT Asset Master — demo editions

## Current release candidate — V32

The browser edition now has 13 workspaces, a list-first Asset Master with optional cards, editable staff profiles, manual inspection evidence, confirmed plans, component-upgrade history, workload policy, site inventory, illustrative CapEx, review acknowledgements and session recycle/restore. CSV/XLSX exports follow the filtered asset/staff list or the selected-site inventory/operational CapEx cohort. JSON summaries remain available. Legacy comparison/review pages are fictional training scenarios, not a representation of the retired operational import workflow. Notifications here are hardware/planning review items, not live offboarding. All state is temporary and all default data fictional. No backend, real imports, hardware diagnostics, actual identity or durable audit guarantees.

The sections below are historical milestones and describe their respective versions, not current functionality. Browser baseline 0a396e4 passed 196 Chromium checks, 11 business-flow checks and 22 model checks; V32 changes require their own CI, including independent spreadsheet-reader validation of actual browser downloads. See Actions for the exact candidate result. The separately maintained private Windows V3 SQLite candidate is not a public release.

A small, independent browser adaptation of an offline IT asset management application. It demonstrates selected workflows from the original project: Asset Master, Staff Directory, Device Journal, Activity Log, Reality vs. AssetTiger reconciliation, Tiger Update, and basic fleet distribution.

## Run

Open `index.html` through a static web server. No installation, PowerShell backend, credentials, API keys or cloud service is required.

```sh
python -m http.server 8080 --bind 127.0.0.1
```

Then open `http://127.0.0.1:8080`. For GitHub Pages, publish the root of the main branch.

## Try the demo

- Choose Empty workspace, add fictional staff, register a device and assign it to a staff member. The demo generates its own identifiers and example.invalid email addresses.
- Open an asset, edit its device name, assignment or status, and see the automatically recorded field transitions.
- Add two timestamped notes under different session names; both remain in the Device Journal.
- Open Staff Directory and follow the linked devices.
- In Reconciliation, inspect matched differences and records present on only one side. Record Keep Reality, Await Official Update or Investigate with a reason, or stage a matched reference correction. Tiger Update requires a separate verification and reason to apply. Both snapshots are checked for staleness. Unmatched rows never create or delete assets automatically.
- View Activity Log, basic fleet distribution and export a synthetic inventory summary.
- Reload sample data or choose Empty workspace. Reset actions require confirmation. All state is in memory and is reset on page reload.

## Privacy and scope

Every default record is fictional, with DEMO-prefixed identifiers, example.invalid emails, and generic demo offices. No company records, private repository history, credentials, production files, encrypted vaults or internal configuration were copied. Do not enter real employee information. The site has no backend or external service integration; the Content Security Policy blocks network connections. The original release exported a local JSON summary; current V32 also supports scoped CSV/XLSX as described above.

This is a standalone **subset and adaptation**, not the complete original application or an authoritative implementation of its business rules. The original PowerShell RPC server, encrypted persistence, import contracts, full lifecycle/workload policy evaluation, backups, and administrative tooling are intentionally excluded. Health remains unknown and service-life plans unconfirmed when no evidence exists. Reconciliation staging here is a simplified demo interaction, not a claim that the original workflows are identical.

## Validation

The demo model was checked with 23 isolated assertions for synthetic/empty fixtures, generated identifiers, asset/staff creation, append-only notes, automatic change history, no-op edits, assignment validation, comparison, staging, confirmation, repeat protection, stale changes and discard. JavaScript syntax was checked; browser end-to-end behavior still requires verification.

## Full local edition

A source-faithful Windows local-app candidate is maintained separately for private review. It uses the original PowerShell RPC server, frontend, and encrypted-vault persistence with a newly initialized fictional or empty database. It is not yet a public download. Public release requires source-level privacy review, authorization to distribute the code and bundled dependencies, and Windows runtime testing. This repository deliberately contains only the browser demo and its documentation, not the original private source or history.

See [local release gates](LOCAL_RELEASE_CHECKLIST.md). The web edition remains the zero-install experience; its browser model is not the original backend.

## Sample scenario (V3)

12 fictional staff, 24 devices, two demo offices, five comparison differences, five timestamped sample notes, two illustrative change events and one pending review item. Reset restores this scenario. No real identities or hardware records are used.

## BM-01 — data authority (V4)

A reference snapshot is explicitly distinguished from operating reality. Decisions are recorded against the two observed snapshots, with timestamps and reasons. A keep/await/investigate decision does not remove an actual discrepancy or mutate inventory. Pending corrections cannot be applied without explicit verification, a reason and unchanged comparison data. Both one-sided cases are visible; registration or disposal of unmatched assets is deliberately outside this demo's reconciliation actions. The sample has five matched differences plus two unmatched records (one each direction). The empty workspace has no reference snapshot, so absence is not misrepresented as a discrepancy. This is a demonstration, not a real approval system.

BM-01 model assertions: 22 passed in isolated JavaScript evaluation. Browser UI and Windows runtime were not exercised.

## BM-02 — operational assignment integrity (V5)

The same model rules govern registration, manual edits and accepted reference corrections. Custody changes require confirmation of recovery from the previous holder and/or handover to the new holder. Availability requires a readiness confirmation; repair intake, site transfer, retirement and reactivation have explicit attestations and a reason. Category changes require a reason. Selecting a staff member never silently moves a device to that staff member's site. Repair may retain its assignee while the device is still with that person. Checks are illustrative operational attestations, not a live approval system. No actual evidence collection is implied. All actions remain temporary and fictional.

BM-02 isolated model assertions: 28 passed. Browser and Windows runtime validation remain pending.

## BM-04 — Device Journal & audit history (V6)

Device notes and assignment notes are separate scopes. Assignment notes retain the staff, role and site at the time of writing; later assignments do not relabel them. Note corrections append a linked record and preserve the original. Asset mutations produce historical field changes and before/after context with the source and operational attestations. Staff registration and reconciliation decisions appear in Activity Log. Accepted reference decisions retain the original comparison baseline, not the post-update asset. Site filters use historical context and the audit export is explicitly scoped to the current filter. Records are frozen in the demo model, but there is no authenticated actor, persistent audit store or tamper-proof ledger. BM-03 offboarding remains intentionally excluded.

BM-04 isolated model assertions: 26 passed. Browser rendering and Windows runtime not tested.

## BM-05 — operational reporting (V7)

Operational Reporting builds a detached current-session snapshot for the selected site. Available, checked out, repair and retired are mutually exclusive operational statuses; assigned includes repair devices that still have a holder. Reconciliation uses both involved sites and keeps pending official updates in the discrepancy count. A missing reference snapshot is unknown, not a clean comparison. Pending queue items are classified as stale against both current comparison sides, including items whose discrepancy disappeared. Activity is scoped by historical event context; the latest ten records are displayed/exported along with the total. Site-level comparison/activity counts may overlap for transfers and must not be summed as a global total. The report export uses the exact snapshot displayed, including generation time and scope. Search is disabled for site-wide reporting and fleet views. No offboarding, financial, health or service-life forecasts are introduced.

BM-05 isolated model and wiring assertions: 21 passed. Browser rendering and Windows runtime were not exercised.

## BM-06 — business-rule alignment (V8)

This is scoped alignment, not backend parity. A fictional directory-owned assignment demonstrates the original source's assignment authority boundary. A conflicting reference cannot stage or apply an assignment/site overwrite; the conservative demo blocks the entire mixed correction. Local verified edits remain possible. Local asset revisions invalidate staged comparisons and decisions after any actual edit, including a change followed by reversal; notes do not advance asset revisions. Authority and revision metadata are not editable via the generic asset form. No staff offboarding workflow, original source, production data, or real approval system was added.

See [business rule alignment](BUSINESS_RULE_ALIGNMENT.md) for shared rules and intentional differences.

BM-06 isolated assertions: 18 passed. No Windows or browser end-to-end validation was performed.

## DP-01 — workspace refinement (V9)

Compact navigation groups, site/search toolbar, inventory status/category filters and responsive inventory cards, collapsible discrepancy rows and a three-panel asset detail (Overview, Edit, Journal). Edit and journal drafts stay mounted when changing detail panels or journal filters. Notes are composed on demand. Demo reset controls are tucked away. Existing model, data authority, confirmation rules, history, and export semantics are unchanged. No additional dependencies or external assets.

## DP-04 — welcoming workspace (V11)

The browser demo now opens on an Overview with current-site inventory counts, an operational status distribution, and guided shortcuts to existing workflows. A warm neutral/green visual layer, lighter navigation, simpler page titles and lightweight overview transitions make the demo easier to explore. The overview uses the same operational report model; no new sample dataset, health measurements or historical trends are invented. Existing model, confirmation requirements, audit logic and export semantics are unchanged. The public redesign has not yet received browser end-to-end verification and does not include the unpublished local DP-01 fixes. Full Local App source remains separate.

## DP-06 — page-specific product UI (V13)

All eight web workspaces have a coordinated, light red/pink-and-neutral visual system with page-specific presentation: overview summary, device inventory, people cards, guided comparison, review queue cards, activity timeline, fleet distribution, and report status breakdown. Shared device dialogs, journal, form evidence, empty states, and responsive styles were refined. Brand accents are illustrative and independent; status colors remain semantic. The original model, confirmation and audit logic, export behavior, and CSP are preserved. JavaScript syntax and 96 isolated page-render scenarios passed (eight views × sample/empty × three site scopes × two search terms; basic markup balance checked). These checks do not replace browser, accessibility, or end-to-end validation. The unpublished local Codex fixes still need integration. Full Local App remains separate.

## DP-07 — device profiles and record cards (V14)

Devices now default to a responsive card layout, with an optional compact list using the same site, search, category, and status filters. The device modal has a consistent identity header, independently mounted Overview/Edit/Journal panels, profile-style assignment and specifications, and explicit unknown condition/service-life states. Journal, activity, and report records use a shared typed card with readable note content, historical context, visible changes, correction links, and expandable metadata. Existing model, evidence checks, exports, and CSP are unchanged. JavaScript syntax and 236 isolated checks passed: 192 page render scenarios (both inventory layouts, sample/empty, three site scopes, two search terms), seeded device modal markup, seeded event cards in both contexts, and static integration checks. The modal markup harness omits DOM-only evidence and tab wiring; this is not a browser interaction test. Public Pages deployment, real browser rendering, accessibility, and integration of unpublished Codex fixes remain unverified.

## DP-08 — dialog interaction refinement (V15)

Shared creation, decision and correction dialogs now have contextual headers, record previews, required-verification groups, scrollable form bodies and anchored actions. Staged values are explicitly identified as historical snapshots. Native dialogs retain Escape handling and focus trapping, with explicit focus restoration after redraws. Success messages appear in the workspace or active device dialog; errors remain inline. Successful journal actions retain the other editor's draft, and assignment-context changes require scope reconfirmation for a pending assignment note. The model, CSP and operational confirmations are unchanged. An isolated markup harness passed 260 checks before the final staged-label clarification; final JavaScript syntax and 10 focused draft-helper checks passed afterward. Actual browser behavior, keyboard/focus interaction, visual quality and Pages deployment have not been verified. Codex's unpublished fixes remain to be reconciled.

## DP-09 — unified design system (V16)

The browser entry point now loads only `demo-ui.css`, consolidating the six previous UI stylesheets in their original cascade order. 224 superseded declarations were removed conservatively; 52 targeted declarations refine shared controls, surfaces, focus states, overflow, verification checkboxes, and narrow-screen layouts. The legacy stylesheets remain in the repository as inactive references to ease reconciliation with unpublished local work. Edit `demo-ui.css` for future public Web Demo styling; do not re-enable the old cascade or append a separate stylesheet for every design pass. The readable consolidated file is larger than the combined old minified/formatted source; the goal is maintainability and fewer stylesheet requests, not a proven speed or size improvement. All 14 static consolidation checks passed, including retained declaration order, later overrides for omitted declarations, unchanged application/model/motion script blobs and CSP. Browser computed-style parity, visual checks, Pages deployment, and integration with local Codex fixes remain pending. Full Local App is untouched.

## DP-10 — component hierarchy and visual density (V17)

Device cards now use a compact identity header, a single clearly labeled detail action, an assignment summary, and recorded memory/storage values only where present. Unknown computer specifications remain explicit; non-computer cards do not display an irrelevant missing-memory prompt. Activity and journal cards have clearer text hierarchy, labeled previous/updated values, and grouped record details and correction actions. The device Overview displays compact recent-journal previews with the full records accessible from Journal. Metric accent colors are assigned by meaning rather than position. All styling remains in `demo-ui.css`. JavaScript syntax, 243 isolated page/card/preview checks (including escaping), and seven static integration checks passed. Model, motion script and CSP are unchanged. Actual browser layout, modal interactions, visual regression and Pages deployment remain unverified; local Codex fixes have not been merged.

## DP-11 — coordinated motion design (V18)

Shared timing tokens coordinate navigation, detail tabs, inventory layout switches, charts and record expansion. Dialog entrance and exit use progressive native CSS transitions where discrete display/overlay transitions are supported; other browsers retain an entrance animation and immediate native close. Application close, validation, focus restoration and form lifecycle are not delayed or intercepted. Card hover and directional action micro-interactions are pointer-aware; reduced-motion preferences disable motion and cancel active Web Animations. Search/input cancels active presentation animation, and saves and ordinary filters do not trigger entrance animations. All styling remains in `demo-ui.css`. JavaScript syntax and 22 isolated motion-controller and static integration checks passed. The application script, model and CSP are unchanged. Mocked motion-controller checks are not actual browser or assistive-technology validation; dialog transitions and Pages deployment remain unverified. Local Codex fixes remain separate.

## DP-12 — responsive workspace (V19)

The existing navigation becomes an accessible inline disclosure at widths of 900px and below, with one navigation tree for all screen sizes. It closes after successful page selection, supports Escape, preserves focus across responsive changes, and leaves the navigation available without the enhancement. The device profile becomes full-screen at 700px and below, with a separate scrolling body, stable tabs, safe-area spacing and touch-friendly controls. Smaller dialogs retain their native modal and anchored actions. Tablet card layouts, compact filters, narrow-screen toolbar stacking, landscape dialog sizing and 16px mobile form input text were refined in `demo-ui.css`. The model and motion engine are unchanged. All 24 isolated navigation-controller and static integration checks passed, as did JavaScript syntax. These are not real browser interaction or screenshot tests. Chromium was available in the authoring environment but public GitHub source retrieval failed at DNS resolution, so real browser visual verification and Pages deployment are pending. Local Codex fixes and Full Local App remain separate.

## DP-13 — browser regression and screenshot baseline

The Web Demo now has a test-only Chromium runner at `tests/browser/smoke.cjs` and a [GitHub Actions workflow](https://github.com/tutranz1124-source/It-Asset-Master-Demo/actions/workflows/browser-regression.yml). It runs against a local static server, not production, with no external application requests, secrets, or real data. The public application files are unchanged (V19).

Coverage: all eight workspaces at 360, 390, 768, 900, 901, 1024, 1440 and 1920px, plus 844×390 landscape; both inventory layouts, device modal tabs, creation dialog, expanded activity/comparison records, viewport overflow, focus restoration and compact-menu Escape, reduced-motion preference, runtime errors, and mobile/desktop journal draft, correction, review, filtering and empty-workspace creation scenarios. Screenshots, failure screenshots, results.json and the static server log are uploaded for seven days. These are smoke/geometry checks and visual inspection artifacts, not automatic pixel-diff baselines or complete accessibility certification.

To run locally, use Node 22 and Python 3. From the repository root, install test tooling once:

```sh
npm install --prefix tests/browser --no-save --package-lock=false --ignore-scripts --no-audit --no-fund playwright@1.56.1
node tests/browser/node_modules/playwright/cli.js install chromium
```

In one terminal: `python -m http.server 8080 --bind 127.0.0.1`. In another: `node tests/browser/smoke.cjs`. Keep local test dependencies and `test-results/` out of commits. GitHub Actions pins Ubuntu 24.04 because the first run failed installing the older pinned Playwright browser on ubuntu-latest (26.04); no application assertions ran in that attempt. The revised workflow has not yet been verified green. Do not declare the demo browser-verified until the run passes and screenshot artifacts have been inspected. The local Full Local App and unpublished Codex changes remain out of scope.

## DP-14A — guided inventory-control business case (V20)

Overview now introduces an optional, fictional business case alongside independent workspace exploration. The first case links the existing DEMO-004 custody discrepancy and DEMO-007 pending repair-return correction to all-site management reporting. Visitors use the actual comparison decision and verification forms. Progress requires new recorded decisions against the original comparison/staged signature, the expected current device state, and opening the all-site report. Navigation alone cannot complete the operational steps. The final summary compares actual baseline/current session counts and discloses that other changes are included. Starting, exiting, or navigating the guide never mutates business records; explicit sample reset clears guide progress. Unexpected changes block the expected path instead of silently resetting data. The model and security policy are unchanged. Fourteen isolated model/guide checks passed before minor resume/exit refinements; two new browser workflow cases are included in the existing test-only suite, but real browser results and Pages deployment remain unverified. This is the first business case; onboarding, journal maintenance and equipment return walkthroughs remain planned. No production information or external service integration is introduced.

## DP-14B — employee onboarding and equipment allocation (V21)

Overview now offers two independent business cases. Onboarding uses a fictional Sam Demo / Designer profile in Demo Office A and the existing available Spare Mac, DEMO-020. Progress requires a new matching staff identity and registration event, a confirmed handover to that exact identity, a new assignment-scoped Equipment handover note recorded after the current assignment, and viewing the matching employee profile. Unrelated staff, missing evidence, device-scoped notes, outdated handover notes, ambiguous identities and wrong assignments cannot complete the case. Starting or leaving a case does not change records. A completed case shows actual before/current counts, including any unrelated session changes. The inventory control case remains available. The model is unchanged. Twenty-three isolated guide/model checks passed before the final profile visibility guard; final syntax passed. Two additional browser tests cover phone and desktop onboarding, but their runtime results and deployment remain unverified. The original Full Local App is separate. Maintenance and equipment return remain planned.

## DP-14C — equipment maintenance and repair (V22)

A third independent guided case uses DEMO-001, Studio laptop, assigned to Alex Example in Office A. The visitor records a new device-scoped Fault inspection note, confirms the Checked Out to In Repair transition, records a new device-scoped Repair completion note while In Repair, and confirms the In Repair to Checked Out handover to the same recorded assignee. The evaluator checks chronological event order, recorded context, required confirmations and current device state. Pre-existing notes, wrong note scopes, premature status changes and unrelated custody changes do not complete the case. The current assignment stays recorded during repair; this does not assert physical possession during repair. The summary reports real session outcomes, not measured health or a physical repair. The case selector adapts to three cases. Twenty-one isolated model/guide checks passed; final JavaScript syntax passed and the model is unchanged. Two additional Chromium scenarios are registered for desktop and phone; actual browser results and deployment remain unverified. Equipment return and combined management review remain planned. Full Local App and private data remain out of scope.

## DP-14D — employee equipment return (V23)

A fourth independent business case uses DEMO-017, Training notebook, originally assigned to Robin Example in Office A. The visitor creates an assignment-scoped Equipment return receipt, then a device-scoped Return inspection, before releasing custody with both recovered and ready confirmations. The case requires new chronological records, the original assignment context, an unassigned Available device at the same site and a review of the former assignee's People profile. Premature release, incorrect note scopes, hidden profiles and later reallocation cannot satisfy current completion. The staff profile, device identity and historical notes remain intact. This is equipment custody recovery, not full HR offboarding or measured hardware health. Twenty-three isolated guide/model checks passed. Two phone/desktop browser cases are registered but have not been verified at runtime. The model and CSS are unchanged; the existing adaptive case grid accommodates four cases. Actual browser results, Pages deployment, combined management review and continuous workday demonstration remain pending. Full Local App and production data remain out of scope.

## DP-14E — combined management review (V24)

The four guided business cases now retain historical completion within the current workspace session. The Overview case library shows completed cases, and the all-site Reports view includes a combined workday summary against the baseline captured when sample or empty data was loaded. Historical completion is separate from whether the current records still satisfy each case's outcome. Independent edits are included in counts and new activity, and the local JSON summary retains current reference differences and pending reviews. The guide remains active when management review is opened; explicit exit and confirmed workspace reset preserve their existing meanings. Reset clears milestones and captures a fresh baseline. No persistent storage, real integrations, or automatic mutations were added. Twenty isolated checks passed, including the four cases in a single session, retained discrepancies, later custody changes, site scope, and reset. In the tested synthetic sequence, people increase 12→13, devices remain 24, assigned devices remain 16, available devices increase 5→6, repair devices decrease 2→1, pending reviews decrease 1→0, reference differences increase 7→8, and 13 new activity records are created. The increase in differences reflects comparison to an unchanged reference, not an increase in unresolved repair work. Two browser cases cover management report scope, JSON export and reset; actual browser results and Pages deployment remain unverified. The continuous guided workday experience remains planned. Full Local App and production data are out of scope.

## DP-14F — A Day in IT Operations (V25)

The Overview now starts a continuous workday using the existing four case evaluators in order: inventory control, employee onboarding, maintenance, equipment return, then all-site management review. Explicit continuation buttons appear after each successful case; unfinished or blocked operations cannot be skipped by navigation. Previously completed cases in the same session are recognized and the first incomplete case is selected. The itinerary shows fictional parts of the day and recorded case progress, not real elapsed time. Pausing retains the active guide's evidence baseline in memory, including partially completed onboarding; returning to the guide resumes against the current records. Ending a paused walkthrough requires confirmation and leaves business records and completed milestones intact. An unavailable next case is reported without resetting records. Workspace reset clears guide, pause state and milestones. Independent business cases remain available. Twenty isolated checks passed, including the complete four-case sequence, read-only navigation, pause/resume after staff registration, empty workspace handling and final report. Two browser scenarios cover the inventory-to-onboarding-to-maintenance transition and pause/resume; their runtime results and Pages deployment remain unverified. The full sequence has been tested against the actual model in an isolated harness, not a real browser. No model, backend or production-data changes. Full Local App remains separate.

## DP-14G — request-driven portfolio presentation (V26)

Each guided case now has a clearly fictional request brief identifying the requester, task and relevant records, with optional engineering notes. Matching staff registration, review, device edit and journal forms show step-specific read-only guidance; hints are restricted to the active case, expected step, asset and review action. No fields, evidence attestations or business actions are automatically filled or confirmed. Paused, completed, blocked and unrestricted cases do not display active form hints. Overview includes a collapsed technical explanation of the four business workflows and explicitly describes the browser adaptation's scope and excluded backend capabilities. Resuming a blocked or already-completed paused case now reveals its guide panel. Twenty-one isolated narrative/context checks passed; two new phone and desktop browser scenarios cover matching hints, blank input and unchecked evidence controls, and removal of guidance after exit. Application and test syntax passed. The model and CSP remain unchanged. Browser runtime results, visual inspection and Pages deployment remain unverified. Fictional request briefs are presentation metadata, not a ticketing system, real employee messages or notifications. Full Local App remains separate. Next: DP-14H browser verification and portfolio release gates rather than further speculative features.

## DP-14H — stabilization candidate (V27)

Guide milestones now refresh after search changes and detail-dialog closure. Browser tests target the actual tab strip rather than ambiguous duplicate edit/journal actions; note composers are opened idempotently, and geometry checks include the guide outside the workspace. The new dependency-free `node tests/browser/business-flow.cjs` regression executes the full four-case sequence, required evidence, note scope, pause/resume, current vs historical outcomes and reset. Eleven grouped checks passed in an isolated JavaScript harness against the actual model and application source; this does not constitute a Node CLI or browser run. CI now runs that script before installing Chromium. JavaScript syntax passed for the application and both test scripts. The model and CSS are unchanged.

**Release gate: candidate, not verified release.** The push-triggered GitHub Actions run is not accessible through the available commit lookup. Open [Browser Regression Actions](https://github.com/tutranz1124-source/It-Asset-Master-Demo/actions/workflows/browser-regression.yml) to obtain the latest V27 run. A successful browser suite, actual screenshot review at phone/tablet/desktop sizes, and deployed Pages smoke test are still required. Reconcile unpublished local Web Demo fixes before treating this as the final portfolio build. No Full Local App distribution or private data is authorized by this candidate.


## App-aligned showcase — full-batch candidate (V31)

The browser edition now uses a compact horizontal desktop navigation and table-first Asset Master while retaining the optional card view and original four guided business cases. New session-only Inventory, CapEx, Settings, Notification Center and Recycle Bin workspaces share the existing asset/staff model. The Asset Inspector exposes manual physical condition, confirmed service-life dates, recorded RAM/storage, accounting inputs and append-only component upgrades. Staff editing and offboard/reactivate preserve identity and require device return before offboarding. Archiving requires released custody and no pending correction; restore keeps the original ID and increments its revision. CSV and minimal OOXML XLSX downloads use current filtered assets/staff or the selected site's report cohort. CSV protects formula-like text; XLSX uses typed cells, not formulas.

The reference and Tiger queue workflows are retained as a **legacy comparison showcase**, not current supported live import functionality. All employee identities, accounting amounts, physical evidence and editable policy defaults are fictional. Physical condition is subjective manual evidence; missing, stale or conflicting evidence remains unknown. RAM/storage readiness is not a CPU/GPU benchmark. Upgrade history does not automatically modify specifications, health, confirmed replacement dates or NBV. Recorded NBV takes precedence over illustrative straight-line estimates; unknown and zero are distinct. Notification items are derived review suggestions, not the original offboarding notification engine; acknowledging one does not resolve a physical issue. No original runtime source, original policy tables, production data, credentials, live integrations, Neon connection or encrypted vault is included. This is a browser adaptation, not backend or pixel-level parity.

Validation: 11 original business-flow groups and 22 new model/export groups passed in an isolated JavaScript harness; the latter used UTF-8 adapters because the tool runtime lacks native TextEncoder/TextDecoder. 156 isolated view render scenarios (13 views × sample/empty × three site scopes × two search terms) and 24 Inspector markup projections also passed. These are not browser or native Node runs. The XLSX test checks ZIP structure and worksheet XML, not independent spreadsheet-reader compatibility. The Chromium workflow now includes the candidate branch, all 13 workspaces, and new phone/desktop inspection, plan, upgrade, CapEx download and archive/restore interactions. Inspect actual CI and screenshots before merging or publishing. Full Local App remains separate.
