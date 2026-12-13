## v1.6.2

<small data-utc="2026-12-13T05:15:18Z">December 12, 2026 at 10:15 PM MST</small>

- **Icons:** The Formal Languages & Algorithms folder now has a custom icon on the home page, in the navigation drawer, and in the folder header.

## v1.6.1

<small data-utc="2026-12-13T05:02:32Z">December 12, 2026 at 10:02 PM MST</small>

- **Icons:** Each of the seven apps in Formal Languages & Algorithms now has its own icon on the home page, in the navigation drawer, and in the app header.

## v1.6.0

<small data-utc="2026-12-13T03:09:23Z">December 12, 2026 at 8:09 PM MST</small>

- **Tools:** Added Pushdown Automata, Turing Machine, and Post Machine to Formal Languages & Algorithms, completing the seven-tool collection.

<details>
<summary>View 2 commits</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/91ca40ed38d9640e2cffe881b6ab04f3c09ac50a">91ca40e</a> — Complete formal-language collection with PDA, Turing and Post machines</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/3b8424adf11c471fa3444c878fa90282b61f5d8b">3b8424a</a> — Align machine controls and live traces with reference layouts</li></ol>
</details>

## v1.5.0

<small data-utc="2026-12-13T00:08:18Z">December 12, 2026 at 5:08 PM MST</small>

- **Tools:** Added Context-Free Grammar to Formal Languages & Algorithms, with production editing, grammar analysis, membership testing, derivations, and parse trees.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/b0aa15a8fcab0714e39be39f814e51d11783f04d">b0aa15a</a> — Add native Context-Free Grammar tool</li></ol>
</details>

## v1.4.0

<small data-utc="2026-12-12T23:41:26Z">December 12, 2026 at 4:41 PM MST</small>

- **Tools:** Added Transition Graph to Formal Languages & Algorithms, with nondeterministic word-labeled transitions and accepting-path exploration.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/af0845d3c63a391f7dc41c1a70b34167333d9163">af0845d</a> — Add native Transition Graph tool and shared formal-language canvas</li></ol>
</details>

## v1.3.0

<small data-utc="2026-12-12T23:30:16Z">December 12, 2026 at 4:30 PM MST</small>

- **Tools:** Added Finite Automata to Formal Languages & Algorithms, with a visual editor and deterministic word simulation.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/145e7290a3e4f735c2a1877f2effc0520926be66">145e729</a> — Add native Finite Automata tool and shared singleton registration</li></ol>
</details>

## v1.2.0

<small data-utc="2026-12-12T23:12:48Z">December 12, 2026 at 4:12 PM MST</small>

- **Tools:** Added the Formal Languages & Algorithms folder and its first application, Regular Expression.
- **Workspace:** Single-document tools can now retain their state in workspace storage and backups without needing a library.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/1c3d4e5c6dd6a88c54b16eca787702cf8e0a7037">1c3d4e5</a> — Add native Regular Expression tool and Formal Languages folder</li></ol>
</details>

## v1.1.2

<small data-utc="2026-12-10T23:42:47Z">December 10, 2026 at 4:42 PM MST</small>

- **Synchronization:** Opening apps or library entries no longer queues an upload. Passive visit statistics remain locally recorded and can travel with meaningful uploads; actual learning activity and edits still schedule synchronization.
- **Conflict handling:** Overlapping statistics changes favor the cloud copy rather than requiring a workspace conflict decision. Learning-content conflicts retain existing safeguards.
- **Navigation:** Home and Profile only resume an already deferred cloud pull; navigating between pages does not initiate a new check.

- **Interface:** Added a prominent warning on Profile while synchronization is active, reminding users not to navigate away or close their browser.

<details>
<summary>View 3 commits</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/ea5b6bafe56b8afc2f0903995b20c419411adba9">ea5b6ba</a> — Prevent passive navigation from scheduling cloud sync and resolve statistics conflicts</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/286aa222ed21151771eba86f640b6817114b28fd">286aa22</a> — Finalize v1.1.2 statistics reconciliation and release notes</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/04185d70c0dd8b4b95fdef567a2e67161fe67a48">04185d7</a> — Warn users not to leave Profile during active synchronization</li></ol>
</details>

## v1.1.1

<small data-utc="2026-12-10T23:29:48Z">December 10, 2026 at 4:29 PM MST</small>

- **Synchronization:** Selecting library entries, changing display preferences, or rotating a Word Search board no longer schedules cloud synchronization. Learning content, progress, statistics, and behavioral settings still synchronize.
- **Device preferences:** Cloud downloads preserve each device's own selections and display preferences. Existing cloud workspaces remain compatible without a database migration.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/4bee58da0ace35ae35abf3d4585ead31ac9f0c9d">4bee58d</a> — Keep device UI preferences out of cloud synchronization</li></ol>
</details>

## v1.1.0

<small data-utc="2026-12-10T23:12:18Z">December 10, 2026 at 4:12 PM MST</small>

- **Synchronization:** Added optional automatic workspace synchronization across devices, disabled by default, with changes batched after a 30-second delay.
- **Efficiency:** Replaced whole-workspace snapshot transfers with incremental record changes, reducing unnecessary uploads and downloads.
- **Data safety:** Added verified legacy snapshot conversion, atomic cloud updates, independent-edit merging, and explicit conflict resolution when edits overlap.
- **Interface:** Added a live synchronization indicator beside the current page title, an immediate sync action, and account-wide automatic synchronization controls in Profile.
- **Offline:** Local work remains available without a connection; automatic synchronization retries when connectivity returns.
- **Privacy:** Added a dedicated Account and data section with direct workspace backup downloads.
- **Data management:** Added confirmed deletion of cloud and current-device workspace data while retaining the account and disabling automatic sync.
- **Account security:** Added permanent account deletion with a time-limited email confirmation code or current password, including revocation of account sessions.
- **Navigation:** Removed the empty demonstration folder; folder infrastructure remains available for future applications.

<details>
<summary>View 12 commits</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/ce23731b869d3a84eaa66fa53f798137401269f9">ce23731</a> — Add bounded automatic cloud workspace synchronization</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/8edfe8233c3c17d1b98223bdd0a96f8b796d8ea3">8edfe82</a> — Harden sync timing, authentication guards, and TypeScript compatibility</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/ee3bffc557268d0a8bb2927bf7f236b11ef29d85">ee3bffc</a> — Add D1 record synchronization migration and transactional batch API</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/cd8a9ab072020c5c148dc19f2f9102d98729be1f">cd8a9ab</a> — Use incremental cloud records and opt-in account synchronization</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/0bcbae83aac973559e81386998b9c6233f131324">0bcbae8</a> — Verify record digests, optimize delta queries, and merge independent edits safely</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/3b12bb8e6faef713b91c0342b0c3b7f7e5f25e8c">3b12bb8</a> — Preserve legacy link provenance and recent sync baselines across devices</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/3bfa55356e80ab44e9360155022d29dff51e976d">3bfa553</a> — Polish profile synchronization controls and relocate status beside page title</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/d0c3c4deabe5475e406744e06cf1af6a3ea7a68f">d0c3c4d</a> — Preserve applied D1 migration and add separate sync provenance migration</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/0743e903ff7c4099cf09a38446ebd1d7813badba">0743e90</a> — Fit navbar sync status to content and expose immediate manual sync</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/96fa7945f3eca8f0ecb847cd0cd5809571f88683">96fa794</a> — Use icon-only immediate sync and align navbar separator</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/7df5041d8293ba96cd2b974f21c110d7d14b9eb9">7df5041</a> — Merge automatic-cloud-sync into next and bump platform to v1.1.0</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/fdc01b019697345af1502baab1028b02cfd5c201">fdc01b0</a> — Add confirmed account and workspace deletion with reset safeguards</li></ol>
</details>

## v1.0.0

<small data-utc="2026-12-10T22:51:55Z">December 10, 2026 at 3:51 PM MST</small>

- **Platform:** Established independent versioning and an Overall changelog for Dynamic Learner as an application provider.
- **Organization:** Added application folders to the home page, beginning with Formal Languages under Tools.
- **Navigation:** Added bookmarkable folder pages, hierarchical application URLs, and collapsible folders in the navigation drawer.
- **Applications:** Existing apps retain their individual versions, release histories, and workspace data.

<details>
<summary>View 4 commits</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/8ffbca3ebc28f872fae4a522ff08c8eecf3d97e2">8ffbca3</a> — Add home page app folders</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/5c5e24f928feffd47f54c6c9815f0b63b78710fb">5c5e24f</a> — Derive application routes from home folder membership</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/55460cc8b3c30f858785e1ee329f08be4c24b231">55460cc</a> — Add collapsible folders to application navigation</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/ebe4263396354bbfd3b2f3681f76d20c8d1ffd15">ebe4263</a> — Introduce overall Dynamic Learner version 1.0.0</li></ol>
</details>
