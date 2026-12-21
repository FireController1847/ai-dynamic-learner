# Change routing

Use this as a starting-file index, not a feature specification. Follow imports only as needed.

| Change | Start here |
| --- | --- |
| App identity / metadata | `src/app/app-config.ts`, `build/page-metadata.mts`, `src/html/index.html` |
| Feature registration, labels, routes, groups, versions | `src/features/feature-definitions.ts`, `feature-registry.ts` |
| Public landing page / startup | `build/landing-page.mts`, `src/app/landing/landing-bootstrap.ts`, `src/app/landing/landing-backdrop.ts`, `src/styles/landing/landing.css`, `src/app/landing/landing-entry.ts`, `src/html/index.html`, `webpack.config.mts` |
| App startup splash | `build/app-splash.mts`, `src/app/shell/startup-splash.ts`, `src/html/index.html` |
| Home cards/search | `src/app/shell/home-page.ts`, `src/styles/shell/home.css` |
| Read-only Changelog page / Markdown release notes | `src/app/shell/changelog-page.ts`, `src/styles/shell/changelog.css`, `public/changelogs/README.md`; sidebar link in `src/app/shell/navigation-drawer.ts` |
| Feedback page / GitHub issue forms | `src/app/shell/feedback-page.ts`, `src/styles/shell/feedback.css`, `.github/ISSUE_TEMPLATE/`; sidebar link in `src/app/shell/navigation-drawer.ts` |
| App artwork / visible icons | `src/app/shell/app-icon.ts`, `src/assets/app-icons/`, `src/styles/foundation/base.css` |
| Header / shell / navigation drawer | `src/app/app.ts`, `src/app/shell/navigation-drawer.ts`, `src/app/shell/navigation.ts`, `src/styles/shell/shell.css` |
| Theme registry/settings | `src/app/theme/theme.ts`, `theme-menu.ts`, `theme-picker.ts`, `src/styles/foundation/themes.css`, `src/styles/shell/theme.css` |
| Tips content | `src/app/tips/tips-content.ts` and feature-specific Tips adapters |
| Tips engine/UI | `packages/tips/` |
| Shared buttons/dialogs | `src/styles/foundation/base.css`, `src/components/dialogs/use-dialog.ts`, `popup-dialog.ts` |
| Shared guided AI handoff, source illustration, visual scope selection, import, and animation | `src/components/ai/prompt-exchange.ts`, `src/components/ai/source-intro.ts`, `src/components/ai/scope-choices.ts`, `src/styles/ai/prompt-exchange.css` |
| Shared AI response recovery, partial imports, and guided correction | `src/core/ai/response-recovery.ts`, `src/components/ai/use-recovery.ts`, `src/components/ai/recovery-help.ts`; feature-specific validators and adapters |
| Shared AI category selection, saved lists, and discovery | `src/components/ai/category-picker.ts`, `src/core/ai/study-categories.ts`, `ai/category-history.ts`, `ai/json.ts` |
| Shared GFM rendering / typography | `src/components/markdown/markdown-renderer.ts`, `markdown-content.ts`, `src/styles/markdown/markdown-content.css`; Notebook keeps its heading/outline adapter |
| Answer strictness control | `src/components/study/answer-strictness-field.ts` |
| Delete confirmation | `src/components/dialogs/delete-confirmation.ts`, `src/styles/dialogs/delete-confirmation.css` |
| Shared tree behavior | `src/core/library/tree.ts` plus the calling feature model |
| App library sidebars, trees, resizing and overlays | `src/styles/library/library.css`, `src/components/library/library-home.ts`, `src/styles/library/library-home.css` and feature-specific library components |
| Shared date-based libraries / fading / archive settings | `src/core/library/dated-library.ts`, `src/components/library/dated-library.ts`, `dated-library-settings-fields.ts`, `src/styles/library/dated-library.css` |
| IDs | `src/core/ids.ts` |
| Answer matching / morphology / semantics | `packages/@dynamic-learner/answer-matching/`; `src/core/study/answer-matching.ts` is the legacy-behavior adapter |
| Fill-in-the-blanks parsing | `src/core/study/fill-blank.ts` |
| Leave warnings | `src/core/browser/leave-guards.ts` |
| Automatic cloud workspace synchronization | `src/app/sync/cloud-sync.ts`, `cloud-sync-schedule.ts`, `cloud-sync-records.ts`, `src/app/account/profile-page.ts`, `api/src/record-sync.ts` |
| Authentication/session adapters | `src/core/auth/provider.ts`, `src/app/account/auth-provider.ts`, `src/app/account/auth-session.ts`, `src/app/account/account-access-panel.ts`; see `docs/account-authentication.md` |
| Local identities and ownership | `src/core/data/local-identities.ts`, `src/core/data/indexeddb.ts`, `src/app/data/data-api.ts`, `src/app/workspace/workspace.ts`; see `docs/account-identities.md` |
| Workspace save/load/backups | `src/app/workspace/workspace.ts`, `workspace-format.ts`, `workspace-tools.ts` |
| Workspace feature compatibility / recovery projection | `src/app/data/workspace-compatibility.ts`, `workspace-mapping.ts`, `workspace-observer.ts`, `src/core/data/indexeddb.ts` |
| Active IndexedDB Data API | `src/core/data/indexeddb.ts` for browser schema/transactions/CAS; `src/app/data/data-api.ts` for typed repository operations; `library-commands.ts`, `entry-commands.ts`, `todo-commands.ts` for transactional CRUD; `workspace-mapping.ts` for v1 import/export and relationship checks; `workspace-observer.ts` for the temporary Vue mutation bridge; `workspace-live-merge.ts` for in-place cross-tab reconciliation; see `docs/data-api-design.md` and `docs/indexeddb-design.md` |
| Workspace / library statistics | `src/core/library/statistics.ts`, `src/components/statistics/statistics-context.ts`, `entry-statistics.ts`, `global-statistics.ts`, `src/styles/library/statistics.css`; activity events live in their owning feature/session modules |
| Backup reminders / study suppression | `src/app/workspace/backup-reminders.ts`, `backup-reminder-policy.ts`, `backup-reminder-ui.ts`, `src/core/study/study-activity.ts`, `src/components/study/use-study-session.ts` |
| GitHub Pages / route output | `webpack.config.mts`, `build/site-config.mts`, `build/page-metadata.mts`, `.github/workflows/deploy-pages.yml` |
| Shared graph and Periodic Table viewer | `src/components/viewer/use-viewer.ts`, `src/styles/viewer/viewer.css`, `src/styles/viewer/viewer-header.css` |
| Formal languages / shared traversal and motion | `src/features/tools/formal-languages/shared/trace-controls.ts`, `trace-display.ts`, `trace.css`, `graph.ts`, `graph-editor.css`, and `workspace.css` |
| Formal languages / PDA, TM, PM | `src/features/tools/formal-languages/shared/machine-model.ts`, `machine-simulation.ts`, `machine-examples.ts`, `machine-workspace.ts`, `tape-strip.ts`, and the three app wrappers |
| Formal languages / Context-Free Grammar | `src/features/tools/formal-languages/context-free-grammar/` (draft model, grammar parsing and analysis, Earley recognition, derivation witnesses and editor) |
| Formal languages / Transition Graph | `src/features/tools/formal-languages/transition-graph/` (TG model, reachability and editor) |
| Formal languages / shared graph | `src/features/tools/formal-languages/shared/` (state placement, graph canvas, routing, styles) |
| Formal languages / Finite Automata | `src/features/tools/formal-languages/finite-automata/` (DFA model, algorithms and editor); `src/features/singleton-models.ts` (singleton registry) |
| Formal languages / Regular Expression | `src/features/tools/formal-languages/regular-expression/` (singleton model, parser, membership engine and UI) |
| Embedded tool contracts and registry | `src/core/embeds/api.ts`, `src/features/embed-registry.ts`, [host integration](tool-embeds.md) |
| Periodic Table embedding | `src/features/tools/chemistry/periodic-table/embed.ts`, `embed-model.ts`, `embed-view.ts`, `embed.css` |
| Chemistry / Periodic Table | `src/features/tools/chemistry/periodic-table/` |
| Chemistry / Atomic Editor | `src/features/tools/chemistry/atomic-editor/` (atom model, SVG view and controls) |
| Calculator | `src/features/tools/calculator/` |
| Notebook composition/library | `src/features/work/notebook/notebook.ts`, `library.ts`, `library-model.ts`, `document-types.ts` |
| Notebook Markdown | `markdown-editor.ts`, `markdown-renderer.ts`, `markdown-outline.ts`, `document-files.ts` |
| Notebook Lined Paper | `lined-editor.ts` for writing and RTF download controls; `lined-pagination.ts` for on-screen page divisions; `lined-txt.ts` for page titles and line-aligned margin/text export; `document-files.ts` for safe download filenames; `lined-editor.css` for paper and toolbar presentation |
| Notebook Graph Paper | `graph-editor.ts`, `graph-paper.ts`, `graph-model.ts`, `graph-scene.ts`, `graph-interaction.ts`, `graph-gestures.ts`; see `graph-paper.md` |
| Notebook display settings | `display-options.ts`, `display-settings.ts`, `display-settings.css` |
| Todo library/model/settings | `src/features/work/todo-list/todo-list.ts`, `library.ts`, `library-model.ts`, `library-settings.ts` |
| Todo task behavior | `task-editor.ts`, `task-model.ts`, `todo-list.css` |
| Solve-It Grid dated task-set library | `src/features/work/solve-it-grid/solve-it-grid.ts`, `library-model.ts`, `solve-it-grid.css`, plus the shared dated library |
| Solve-It Grid guided setup / task lists / rounds | `src/features/work/solve-it-grid/task-set-builder.ts`, `task-model.ts`, `task-grid.ts`, `task-set-builder.css`, `task-grid.css`; see `docs/solve-it-grid.md` |
| Index Cards composition/library | `src/features/study/index-cards/index-cards.ts`, `directory-tree.ts`, `tree-model.ts` |
| Flash Cards | `card-set.ts`, `card-paper.ts`, `card-model.ts` |
| Fill in the Blanks | `fill-blank-set.ts`, `fill-blank-paper.ts`, `fill-blank-editor.ts`, `fill-blank-model.ts` |
| Index Cards review | `review-setup.ts`, `review-result.ts`, `card-set.ts`, `fill-blank-set.ts` |
| Index Cards AI category flow | `ai/category-step.ts` plus the shared AI category picker/history |
| Index Cards list / panel sizing | `card-list.ts`, `card-list.css`, `index-cards.ts`, `index-cards.css` |
| Index Cards settings | `display-options.ts`, `display-settings.ts`, `tree-model.ts`, `display-settings.css` |
| Index Cards AI/JSON card creation | `ai/import.ts`, `ai/import-format.ts`, `ai/fill-blank-format.ts`, `ai/import.css`, `set-builder.ts`, `index-cards.ts`, `directory-tree.ts` |
| Word Search library/setup | `src/features/study/word-search/word-search.ts`, `library.ts`, `library-model.ts`, `puzzle-form.ts` |
| Word Search generation/play | `puzzle-generator.ts`, `game-model.ts`, `puzzle-game.ts`, `puzzle-grid.ts` |
| Word Search / Crossword category AI | `src/features/study/shared/ai/puzzle.ts`, `ai/puzzle-format.ts`, `ai/puzzle.css`, plus their respective library toolbars |
| Word Search appearance | `display-options.ts`, `display-settings.ts`, `grid-sizing.ts`, `word-outline.ts` |
| Crossword library/setup | `src/features/study/crossword/crossword.ts`, `library.ts`, `library-model.ts`, `puzzle-form.ts` |
| Crossword generation/play | `puzzle-generator.ts`, `puzzle-model.ts`, `game-model.ts`, `puzzle-game.ts`, `puzzle-grid.ts` |
| Crossword appearance | `display-options.ts`, `display-settings.ts`, `grid-sizing.ts` |
| Guide and Review Discovery | `src/features/master/discovery/` for categories, browsing, previews and add feedback. Each app owns its `discovery-catalog.ts`, `discovery-presets/`, preview content in `discovery.ts`, and library insertion. |
| Guide library/modes | `src/features/master/guide/guide.ts`, `library.ts`, `library-model.ts`, `mode-picker.ts` |
| Guide List | `list-editor.ts` |
| Guide AI/JSON import | `ai/import.ts`, `ai/review.ts`, `ai/confidence.ts`, `guide.ts`, `library.ts` |
| Guide Map | `map-editor.ts`, `map-graph.ts`, `map-study.ts`, `map-presentation.ts`, `map-background.ts`, `guide.css` |
| Review library/model | `src/features/master/review/knowledge-check.ts`, `library.ts`, `library-model.ts` |
| Review authoring | `check-builder.ts`, `question-model.ts`, `fill-blank-editor.ts`, `set-options*.ts` |
| Review solver uploads / AI algorithms | `src/core/parameterized/solver-package.ts`, `solver-sandbox.ts`, `variant-validation.ts`; `src/features/master/review/solver-editor.ts`, `ai/parameterized-format.ts`, `ai/import-format.ts`, `parameterized-session.ts` |
| Review parameterized questions | `src/core/parameterized/` (expressions, RNG, solvers, rules, instances, numeric matching); `parameterized-model.ts`, `parameterized-editor.ts`, `parameterized-fields.ts`, `parameterized-session.ts`, `session-state.ts`; see `docs/parameterized-questions.md` |
| Review Embedded Tool questions | `embedded-question.ts`, `embedded-question-view.ts`, `question-model.ts`, `attempt-history.ts`, `knowledge-session.ts`; see `docs/tool-embeds.md` |
| Review Dropdown matching | `dropdown-model.ts`, `dropdown-editor.ts`, `question-model.ts`, `knowledge-session.ts`, `session-settings.ts` |
| Review Markdown context | `context-editor.ts`, `question-model.ts`, `knowledge-session.ts`, shared Markdown components |
| Review / Publish selection cards | `src/features/master/review/choice-screen.ts`, `mode-picker.ts`, `publishing/publication-setup.ts`, `knowledge-check.css` |
| Review Study/Quiz/Test | `assessment-scoring.ts`, `knowledge-set.ts`, `session-setup.ts`, `session-settings.ts`, `session-intro.ts`, `session-state.ts`, `knowledge-session.ts`, `review-motion.ts`, `review-motion.css` |
| Review publishing modes / Study sheets / Paged.js | `src/features/master/review/publishing/` (`publication-model.ts`, `prepare-publication.ts`, `publication-job.ts`, `paged-runtime.ts`, `publication-viewport.ts`, `publication-setup.ts`, `publication-settings-dialog.ts`, `publication-heading.ts`, `publication-dropdown.ts`, `study-renderer.ts`, `study-sheet.css`); see `docs/review-publishing.md` |
| Review imports | `import-knowledge-set.ts`, `index-cards-import-picker.ts`, `fill-blank-import-resolution.ts`, `import-index-cards.ts` |
| Review AI creation / question mix | `ai/creation.ts`, `ai/creation.css`, `ai/import-format.ts`, `ai/question-mix.ts`, `knowledge-check.ts`, `library.ts` |
| Responsive/touch overrides | `src/styles/foundation/mobile.css`, `src/app/shell/mobile-viewport.ts`, plus the owning feature stylesheet |

Review session question-bank visual: `src/features/master/review/session-question-coverage.ts` (used by session intro, Study recap, and Quiz/Test results).

- Shared library Home cards, navigation, and recent-item selection: `src/components/library/library-home.ts`, `src/components/library/use-library-selection.ts`, `src/styles/library/library-home.css`.
