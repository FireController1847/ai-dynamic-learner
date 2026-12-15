## v1.3.0

<small data-utc="2026-12-15T22:59:38Z">2026-12-15 at 22:59 UTC</small>

- **Touch:** Pinch to zoom and pan the graph without accidentally moving or selecting states or transitions.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/5096164eacf5727a0eef762bcc82476fece6ba43">5096164</a> — Add touch pinch zoom and mobile Periodic Table details</li></ol>
</details>

## v1.2.1

<small data-utc="2026-12-13T22:50:07Z">2026-12-13 at 22:50 UTC</small>

- **Viewer:** Graphs open at 125% zoom, with separate Fit and Center actions in the toolbar and context menu. Center preserves the current zoom.
- **Polish:** Improved touchpad zoom sensitivity and clarified expand and restore controls.

<details>
<summary>View 4 commits</summary>
<ol>
<li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/b474f2f671109bfb0bfd7c48a9b01464abeb10db">b474f2f</a> — Open viewers at 125% and add element selection in Periodic Table v0.5.0</li>
<li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/b9ce426e33eba3c1200415723d0b955803cef37b">b9ce426</a> — Reduce touchpad zoom sensitivity, use viewer arrows and list Chemistry first</li>
<li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/b5f0f98248f838b77a4ef273a137228d7b67a3e0">b5f0f98</a> — Separate Fit and Center in shared viewers and refresh Periodic Table v0.6.0</li>
<li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/1f0512f5acf96658a72494db7384385cf60c7387">1f0512f</a> — Consolidate next into Dynamic Learner v1.3.0 release versions</li>
</ol>
</details>

## v1.2.0

<small data-utc="2026-12-13T05:07:43Z">December 12, 2026 at 10:07 PM MST</small>

- **Traversal:** Added shared playback, step seeking, input-consumption display and navigable execution history. Rejected words now show a representative furthest-reaching path without implying acceptance.
- **Graph:** Highlight the exact edge label, visited route, and current state with sequential transition animations.
- **Interface:** Reduced redundant status text and unified graph controls.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/a91376fb1282676a494c502402f329b9f9c0b134">a91376f</a> — Polish all formal-language editors and unify animated traversal</li></ol>
</details>

## v1.1.2

<small data-utc="2026-12-13T02:42:41Z">December 12, 2026 at 7:42 PM MST</small>

- **Layout:** Fit the graph to the available workspace height and keep the graph header and footer visible. Tool and detail panels scroll independently when necessary.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/8d746a9223a8633a86c36ecc57fdaa726397a386">8d746a9</a> — Constrain formal-language editors to the available workspace height</li></ol>
</details>

## v1.1.1

<small data-utc="2026-12-13T02:09:33Z">December 12, 2026 at 7:09 PM MST</small>

- **Layout:** Restored workspace actions in the left sidebar, graph controls in the canvas header, and selection properties on the right. Enlarged the graph, sized the viewport to the actual canvas, and placed contextual errors in the footer instead of above the editor.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/87e465bb3f00a7c44e29ccdf22777b4632baffdf">87e465b</a> — Restore reference formal-language workspace layouts</li></ol>
</details>

## v1.1.0

<small data-utc="2026-12-13T00:14:00Z">December 12, 2026 at 5:14 PM MST</small>

- **Graph:** Added right-click and keyboard context actions for states, edges and the background, including multiple-start designation controls and double-click property dialogs.
- **Canvas:** Added background dismissal and validation, table, and property controls in the expanded graph; improved edge routing near grid boundaries.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/f87db1fc285181639bd75313c0e9f327dc303bea">f87db1f</a> — Restore formal-language editor interaction parity</li></ol>
</details>

## v1.0.0

<small data-utc="2026-12-12T23:41:26Z">December 12, 2026 at 4:41 PM MST</small>

- **Graph:** Draw nondeterministic connections with word and null labels, multiple start states, and accepting states using the shared graph editor.
- **Simulation:** Test entire words and step through one shortest accepting path, including null transitions.
- **Examples:** Explore EVEN-EVEN, branching, word labels, and null-word graphs.
- **Workspace:** Keep the current graph and input automatically; import and export standalone JSON.

<details>
<summary>View 1 commit</summary>
<ol><li><a href="https://github.com/FireController1847/ai-dynamic-learner/commit/af0845d3c63a391f7dc41c1a70b34167333d9163">af0845d</a> — Add native Transition Graph tool and shared formal-language canvas</li></ol>
</details>
