## v1.7.1

<small data-utc="2026-12-21T16:43:51Z">2026-12-21 16:43:51 UTC</small>

- **Appearance:** Restyle the standalone Page not found document with the shared Fluent light/dark design, product branding, and a clear return action while keeping every style inline. Unknown local development requests also return this page with HTTP 404.

<details>
<summary>View 1 commit</summary>
Release commit link pending.
</details>

## v1.7.0

<small data-utc="2026-12-21T01:08:58Z">2026-12-21 01:08:58 UTC</small>

- **Apps:** Added Atomic Editor to Chemistry for building and inspecting atoms and ionic compounds.

<details>
<summary>View 2 commits</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/2e0a9191fdabbe97cfc41928a2c25bb564fd1a39">2e0a9191</a> — Add Atomic Editor with graded embeds</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/1b51471247910bf1cc52880f2df440c4dbb121d6">1b514712</a> — Add Donate page and navigation shortcuts</li></ol>
</details>

## v1.6.0

<small data-utc="2026-12-20T05:35:57Z">2026-12-20 05:35:57 UTC</small>

- **Navigation:** Added Changelog and Feedback shortcuts, plus an in-app Feedback form that prefills a GitHub issue.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/819ee307850774f7545deae63a071ac02b3b9f43">819ee307</a> — Add in-app feedback and issue templates (#42)</li></ol>
</details>

## v1.5.4

<small data-utc="2026-12-16T04:24:46Z">2026-12-16 at 04:24 UTC</small>

- **Performance:** Open the workspace with one validated startup snapshot and overlap initial page loading and account checks, without loading unrelated apps or changing saved data formats.
- **Startup:** Reveal the real view as soon as it is ready instead of waiting for the splash animation to finish.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/87ddab24b3e361f0f24af7ed47c842b2e0659791">87ddab2</a> — Shorten the workspace startup critical path in v1.5.4</li></ol>
</details>

## v1.5.3

<small data-utc="2026-12-16T01:56:27Z">2026-12-16 at 01:56 UTC</small>

- **Appearance:** Match the startup splash and its recovery controls to the selected light or dark theme, including when following the system appearance.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/7af303efc228e97160e6ffde5174aef4786667c7">7af303e</a> — Respect the selected theme on the startup splash in v1.5.3</li></ol>
</details>

## v1.5.2

<small data-utc="2026-12-15T23:00:38Z">2026-12-15 at 23:00 UTC</small>

- **Mobile:** The Home and app folder lists have a compact footer that scrolls with the app cards instead of taking up permanent screen space.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/b73fd1ef4d6cc952a4b8e4719ce4949274394b5a">b73fd1e</a> — Compact the mobile home footer in Dynamic Learner v1.5.2</li></ol>
</details>

## v1.5.1

<small data-utc="2026-12-15T22:35:11Z">2026-12-15 at 22:35 UTC</small>

- **Profile:** Remove contact email and phone fields, explain future Community Discovery visibility and account email privacy through a small info icon while editing.
- **Profile:** Separate personal profile content from account email and sign-in method, hide empty bios, and remove the redundant save confirmation.
- **Profile:** Place the workspace backup button beside its description, matching the delete actions.
- **Privacy:** Remove obsolete stored contact details and use a neutral default display name instead of deriving it from the account email.

<details>
<summary>View 6 commits</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/34f79a3e0d84e17f59972b2dbd43d6eb5b3155f9">34f79a3</a> — Minimize private profile data and clarify visibility in v1.5.1</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/4181bd4740e731666e8fd1c560f5095b6d40d57a">4181bd4</a> — Refine pending v1.5.1 Profile privacy and backup layout</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/670ba72f5166fd78e959ba0eaa39aa22040f3ede">670ba72</a> — Separate personal profile from account access details</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/e55931714fff6225a2c41b562567b426d98f0efd">e559317</a> — Hide empty profile bios</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/859b99de0fcb3d469ce628937943faf58d50252c">859b99d</a> — Remove redundant profile save confirmation</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/9843d122cf0e28077ef7dd0fb1b484b5cd84776e">9843d12</a> — Keep profile name aligned when editing</li></ol>
</details>

## v1.5.0

<small data-utc="2026-12-15T22:33:29Z">2026-12-15 at 22:33 UTC</small>

- **Cloud sync:** Enforce account storage, record, staging and daily upload limits, and independent account and network request budgets.
- **Cloud sync:** Explain quota failures in the synchronization warning and Needs attention status, preserving local work; prevent oversized Notebook uploads.
- **Profile:** Align the workspace backup action to the right, keep auto-sync unchecked and disabled after deleting data until a new workspace is synchronized, and simplify the profile-saved notice.
- **Cloud maintenance:** Expire abandoned uploads and old deletion history safely, and retire legacy uploads while preserving recovery reads.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/691f8904ad1d6dd1e8d450b445ea9bca0e026632">691f890</a> — Enforce cloud sync quotas and refine Profile controls in v1.5.0</li></ol>
</details>

## v1.4.10

<small data-utc="2026-12-15T22:22:32Z">2026-12-15 at 22:22 UTC</small>

- **Recovery:** Replace Clear workspace data with Reset workspace data in compatibility and read-only recovery modes. After two confirmations, reset all local workspaces and recreate the supported database without deleting cloud data or downloaded backups.
- **Cloud sync:** Shorten the synchronization limits notice.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/800d3ba2bc5644486b681938a02db7a4dd156911">800d3ba</a> — Add explicit compatibility workspace reset and shorten sync notice in v1.4.10</li></ol>
</details>

## v1.4.9

<small data-utc="2026-12-15T22:19:11Z">2026-12-15 at 22:19 UTC</small>

- **Cloud sync:** Display a compact notice about synchronization limits and local backups. The notice changes into the existing red safety alert during synchronization, then returns to its normal warning state.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/5ff5e1878aeccc78d34410bb154c167768b54c8b">5ff5e18</a> — Show cloud sync limits and transition to the active sync warning in v1.4.9</li></ol>
</details>

## v1.4.8

<small data-utc="2026-12-15T21:52:23Z">2026-12-15 at 21:52 UTC</small>

- **Mobile:** Keep mobile navigation on one row with a separate actions menu and synchronization status below the drawer branding. Reduce hub card spacing and preserve scrolling in short viewports.
- **Accessibility:** Improve touch target sizes, text-entry sizing, software keyboard handling, and graph controls without disabling browser zoom.
- **Layout:** Respect mobile safe areas in the landing page and dialogs, refine narrow profile layouts, and keep the startup wordmark responsive.

<details>
<summary>View 2 commits</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/dffac48ffa1a57ec8e24a3eae9bf435296e8a02f">dffac48</a> — Refine mobile workspace layouts, keyboard sizing and touch controls in v1.4.8</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/38d27a4d80e466f5c47051c669eb679ff60f842d">38d27a4</a> — Keep mobile navigation single-row with a separate actions menu and drawer sync status</li></ol>
</details>

## v1.4.7

<small data-utc="2026-12-15T21:44:54Z">2026-12-15 at 21:44 UTC</small>

- **Startup:** Show the centered Dynamic Learner icon and wordmark on a white backdrop when opening the workspace in a new browser session, with a subtle scale-up and a minimum 300 ms display.
- **Reliability:** Reveal the workspace once its initial view is ready, respect reduced-motion preferences, and skip the splash on the public landing page and subsequent visits in the same session, except when explicitly entering through Explore.

- **Accessibility:** Keep programmatic navigation focus without drawing a focus outline around the entire workspace; interactive controls retain their focus indicators.

<details>
<summary>View 5 commits</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/28c4dfd9255863d7495d74729456316a21caf39c">28c4dfd</a> — Add a session-scoped native app startup splash in Dynamic Learner v1.4.7</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/f54d8e580c5a7d00dd82f7008bec54af06eb876a">f54d8e5</a> — Start the splash backdrop and logo preload before workspace resources load</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/482c5239ea8953baba85f51c4525a7aa8d6764a1">482c523</a> — Use the full Dynamic Learner wordmark in the startup splash</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/0f6f7c94e9cbfaf3b7a38f0a95a50f03550e9110">0f6f7c9</a> — Replay the startup splash on explicit Explore entry</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/75bb6ef7bc13ca480755183d8cdc06998824b173">75bb6ef</a> — Suppress the workspace-wide focus outline without removing keyboard focus</li></ol>
</details>

## v1.4.6

<small data-utc="2026-12-15T21:37:19Z">2026-12-15 at 21:37 UTC</small>

- **Welcome:** Render the complete landing page as native HTML with inline styles, without waiting for Vue or JavaScript to mount the page. Preserve the interactive background, theme, and responsive layout.
- **Performance:** Reduce the landing page's JavaScript to optional enhancements and redirect unambiguous first visits before initializing the workspace.

<details>
<summary>View 3 commits</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/4d2ae142c3e4706df5dfda8ed2dbf51582ea7941">4d2ae14</a> — Render the landing page as native HTML with progressive enhancement in v1.4.6</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/c9b949cb668a7d896a023e5f4e66fe20df826d88">c9b949c</a> — Inline landing styles and enforce the native document boundary in build diagnostics</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/2a19defdf2a9db316c5b5e644ce372d52acd32c3">2a19def</a> — Redirect unambiguous first visits before the workspace initializes</li></ol>
</details>

## v1.4.5

<small data-utc="2026-12-15T21:26:17Z">2026-12-15 at 21:26 UTC</small>

- **Performance:** Download each learning app and its styles when opened instead of loading every app with the workspace. Load optional pages, publishing tools, and Discovery content only when needed.
- **Caching:** Keep third-party libraries, shared capabilities, workspace services, and individual apps independently cacheable across updates.
- **Assets:** Use optimized app icons and publish only the original artwork needed for social previews.
- **Reliability:** Recover from unavailable or outdated app chunks with a save-and-reload action that respects local storage and synchronization safeguards.

<details>
<summary>View 13 commits</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/149a87f31bd572ebbced96a1d14fc3685519f44d">149a87f</a> — Load application views on demand through the typed feature registry</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/2c738af0ca8d31110b98edd8dbec628483176c6a">2c738af</a> — Extract feature-owned styles and load rendering CSS with its consumers</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/d5d6d352047968d14f8c58c6c7913524963ae5d9">d5d6d35</a> — Isolate Webpack runtimes and content-hashed third-party chunks</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/c75b539f3388548c5fa16e51eb0d2e0a4eeaa583">c75b539</a> — Separate embedded tool validation and scoring from graphical views</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/a325dee3a7e77d7742d9ac67ffaa4fa92a7ef9bf">a325dee</a> — Defer secondary pages, workspace tools, Discovery and publication views</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/58797eed06360e75f972c23755c2a20801fda50d">58797ee</a> — Split Discovery metadata from individually loaded educational presets</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/443cb70141432d2cfc6da49c7eebda1cf308d6d0">443cb70</a> — Publish optimized application artwork and retain required social images</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/fabd0dfad6a4c3a989960649e1bc1125c8b9acd0">fabd0df</a> — Fix asset filtering and isolate persistent workspace and shared capability chunks</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/f5af7b93e57a6332076b58d800f767424ea2beb5">f5af7b9</a> — Report production bundle sizes and verify cross-release cache isolation</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/031080715e4cf19197ee20c21aecdd522b0a5e06">0310807</a> — Keep shared library and responsive styles in the library feature layer</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/ddc66f3f80732cd69f563ba587169046dfbad2d6">ddc66f3</a> — Recover from obsolete asynchronous chunks without discarding workspace edits</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/553a3ba7750292c3a8582ad9c813931328a0af88">553a3ba</a> — Move remaining optional shell views and styles behind their consumers</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/ea3ee9df39535275ac09d622ce164fa97d87aacf">ea3ee9d</a> — Release Dynamic Learner v1.4.5 with modular application loading</li></ol>
</details>

## v1.4.4

<small data-utc="2026-12-15T20:48:40Z">2026-12-15 at 20:48 UTC</small>

- **Performance:** Load the public landing page independently of the learning workspace and its apps for a faster first render.
- **Welcome:** Keep the screen empty until the initial view is ready, without temporary HTML or a loading message. Preserve the public metadata and JavaScript-disabled fallback.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/cc22fb14f5c740742df0a86f754d80c55bcf9898">cc22fb1</a> — Render the landing page without startup placeholders in Dynamic Learner v1.4.4</li></ol>
</details>

## v1.4.3

<small data-utc="2026-12-14T00:34:37Z">2026-12-14 at 00:34 UTC</small>

- **Welcome:** Keep the landing page logo and Explore button on a single mobile navigation row, with more compact branding and a slightly smaller hero logo.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/669bf45a6b40ada45d28a9f99aea9322cc92893d">669bf45</a> — Keep mobile landing navigation on one row in Dynamic Learner v1.4.3</li></ol>
</details>

## v1.4.2

<small data-utc="2026-12-14T00:31:02Z">2026-12-14 at 00:31 UTC</small>

- **Welcome:** Keep the landing page footer compact and content-sized across screen sizes without changing the full-height hero.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/b6cf763e7c4718de3e93e10f509b88ec77642715">b6cf763</a> — Keep the landing footer compact in Dynamic Learner v1.4.2</li></ol>
</details>

## v1.4.1

<small data-utc="2026-12-14T00:27:20Z">2026-12-14 at 00:27 UTC</small>

- **Welcome:** Removed the flash of temporary HTML on the landing page while the app loads, preserving its static fallback and matching the startup background to the selected theme.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/34288275e1973ef752791554628fadfd71afbb0d">3428827</a> — Prevent the landing page startup flash in Dynamic Learner v1.4.1</li></ol>
</details>

## v1.4.0

<small data-utc="2026-12-14T00:16:18Z">2026-12-14 at 00:16 UTC</small>

- **Welcome:** Added a public landing page introducing Dynamic Learner's student-first purpose, sample learning experiences, and four app categories.
- **Navigation:** Explore the existing apps list without signing in. First-time visitors see the introduction; signed-in users revisit it monthly, while guests can continue exploring during their visit.
- **Design:** The full-height landing hero centers its content in the viewport and includes an animated, theme-aware study-sketch background, interactive sketch bursts, a pause control, and reduced-motion support.
- **Discoverability:** The landing page is the public introduction with dedicated search and social metadata, a sitemap, and links from the app navigation and project README; individual apps retain their direct links.
- **Compatibility:** Review now lives at `/review/`. Legacy `/knowledge-check/` and `/knowledge-set/` URLs redirect to the new address while existing workspace data remains compatible.

<details>
<summary>View 6 commits</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/d94f06b7848aab78a193d100a76082122108851d">d94f06b</a> — Migrate Review to /review/ with legacy redirects in Dynamic Learner v1.3.1</li>
<li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/c5b8a6532a6550c807200a5128086edc26a4cefa">c5b8a65</a> — Add student-first public landing page in Dynamic Learner v1.4.0</li>
<li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/f6489da782d4ff2315022de48dbbb7c0b06ff0d1">f6489da</a> — Polish the landing hero with an animated study backdrop in v1.4.1</li>
<li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/af2760d7a9090201a84001976a60e1766649e898">af2760d</a> — Fill the landing viewport and add interactive study sketches in v1.4.2</li>
<li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/1564c5ec733a8756ff228c70ad6c1609d03ffa1c">1564c5e</a> — Consolidate unreleased Dynamic Learner changes into v1.4.0</li>
<li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/b9c9b554ceb0a88c9f664d347b09f4a95305612e">b9c9b55</a> — Center the landing splash and make it the public site entry</li></ol>
</details>

## v1.3.0

<small data-utc="2026-12-13T22:50:07Z">2026-12-13 at 22:50 UTC</small>

- **Tools:** Added a Chemistry folder with the new Periodic Table app.
- **Navigation:** Shortened the Formal Languages folder name, refined tool ordering, and added Chemistry and Periodic Table artwork. Existing links remain compatible.

<details>
<summary>View 6 commits</summary>
<ol>
<li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/f2bf3485bb9a36b03a36fb6d53138ca3d25ee6a1">f2bf348</a> — Add Chemistry and Periodic Table v0.1.0 to Dynamic Learner v1.3.0</li>
<li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/b474f2f671109bfb0bfd7c48a9b01464abeb10db">b474f2f</a> — Open viewers at 125% and add element selection in Periodic Table v0.5.0</li>
<li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/b9ce426e33eba3c1200415723d0b955803cef37b">b9ce426</a> — Reduce touchpad zoom sensitivity, use viewer arrows and list Chemistry first</li>
<li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/adf0a31f673ba570b046330ff9cea789fe5abb64">adf0a31</a> — Refine Periodic Table v0.6.1 labels and icon and move Chemistry in Dynamic Learner v1.3.3</li>
<li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/640aee2b36e21aacedc99933cddd1fac1cb2e0c9">640aee2</a> — Rename the folder to Formal Languages in Dynamic Learner v1.3.4</li>
<li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/1f0512f5acf96658a72494db7384385cf60c7387">1f0512f</a> — Consolidate next into Dynamic Learner v1.3.0 release versions</li>
</ol>
</details>

## v1.2.0

<small data-utc="2026-12-13T05:19:20Z">December 12, 2026 at 10:15 PM MST</small>

- **Tools:** Added the Formal Languages & Algorithms folder with seven native applications: Regular Expression, Finite Automata, Transition Graph, Context-Free Grammar, Pushdown Automata, Turing Machine, and Post Machine.
- **Editing:** Explore formal expressions, grammar productions, automata, and instruction graphs with interactive editors, validation, examples, property dialogs, and transition tables.
- **Simulation:** Test words, explore accepting and rejected paths, step through derivations and machine execution, and choose nondeterministic PDA branches. Shared playback, execution history, input progress, and animated graph, tree, tape, and stack displays make traversal easier to follow.
- **Workspace:** Library-free tools automatically retain their drafts through workspace storage, cloud synchronization, and backups, with standalone JSON import and export.
- **Interface:** Consistent Dynamic Learner theming, fixed-height editors, independently scrolling panels, collapsible sidebars, and reduced-motion support.
- **Icons:** Added custom icons for the folder and all seven applications across home, navigation, and headers.

<details>
<summary>View 21 commits</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/1c3d4e5c6dd6a88c54b16eca787702cf8e0a7037">1c3d4e5</a> — Add native Regular Expression tool and Formal Languages folder</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/6337e66a3c3772929552675bceffd88e4d95e7ae">6337e66</a> — Finalize Regular Expression interactions and release notes</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/145e7290a3e4f735c2a1877f2effc0520926be66">145e729</a> — Add native Finite Automata tool and shared singleton registration</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/5794e8eccc972bdc081b38ce40de74f30f41188a">5794e8e</a> — Document Finite Automata v1.0.0 release commit</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/af0845d3c63a391f7dc41c1a70b34167333d9163">af0845d</a> — Add native Transition Graph tool and shared formal-language canvas</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/24e8f19b36f30a1378ea4f86586c6e347a9955b6">24e8f19</a> — Document Transition Graph v1.0.0 release commit</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/b0aa15a8fcab0714e39be39f814e51d11783f04d">b0aa15a</a> — Add native Context-Free Grammar tool</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/c42bbf09d570396753463917bb9d4a472541ec48">c42bbf0</a> — Document Context-Free Grammar v1.0.0 release commit</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/f87db1fc285181639bd75313c0e9f327dc303bea">f87db1f</a> — Restore formal-language editor interaction parity</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/494c9b17e8eb6c9d2a6039337afdd8d8a542cf5c">494c9b1</a> — Link formal-language v1.1.0 release notes</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/87e465bb3f00a7c44e29ccdf22777b4632baffdf">87e465b</a> — Restore reference formal-language workspace layouts</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/352af07adf20b027d5a7a7ee17d4212da1537980">352af07</a> — Link formal-language v1.1.1 layout release notes</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/8d746a9223a8633a86c36ecc57fdaa726397a386">8d746a9</a> — Constrain formal-language editors to the available workspace height</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/19089351e43359dceb3ee75b6902d8182bafc5e5">1908935</a> — Link formal-language v1.1.2 release notes</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/91ca40ed38d9640e2cffe881b6ab04f3c09ac50a">91ca40e</a> — Complete formal-language collection with PDA, Turing and Post machines</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/3b8424adf11c471fa3444c878fa90282b61f5d8b">3b8424a</a> — Align machine controls and live traces with reference layouts</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/5ec765ef668c25375ae49b5484fc0781598cb752">5ec765e</a> — Link PDA, Turing Machine and Post Machine release notes</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/d4fa5a639a06d23f415c645dcdfc49ae85cf9da6">d4fa5a6</a> — Add icons for formal language apps</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/a91376fb1282676a494c502402f329b9f9c0b134">a91376f</a> — Polish all formal-language editors and unify animated traversal</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/764465c7291f19a3dbe87c3a5576961b16017663">764465c</a> — Link formal-language polish release notes</li><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/a2244230153eefec02fae9f8ce56957211a807c1">a224423</a> — Add Formal Languages folder icon</li></ol>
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
