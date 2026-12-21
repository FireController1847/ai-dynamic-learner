# Embedded tools

A tool provides a configurable view, optional authoring controls and optional answer rules. A host owns the embed's position in a document, its response state and any session, grading or persistence policy. The registry is separate from the standalone app launcher.

## Host contract

Import `embeddedTools` and `resolveEmbed` from `src/features/embed-registry.ts` in the feature layer. Use the registry to list tools and call the chosen definition's `create()` to get a fresh document. Resolve a document from `unknown` before use. Unknown tools, unsupported versions and invalid configurations throw. Preserve unsupported content and report it to the author rather than replacing it with defaults.

- Store only the resolved `document` with the host's block or question. It contains a tool ID, a version for that tool's configuration, and the validated configuration. Give each host item its own ID and Vue key.
- Render `resolved.author?.(replaceDocument)` in an editor. Resolve the replacement after each edit. Discard responses for removed or changed slots before using the new configuration.
- Render `resolved.render()` for a read-only presentation. Selection and display controls are configured separately from answer editing. Use `onSelection` for selection changes.
- Give each instance a separate response map. Validate imported answers with `resolved.parseResponses(raw)`. Unknown keys and non-string or oversized values are rejected. Missing keys mean unanswered. Feed changes back through the host's reactive state.
- Use `resolved.slots` for input labels and stable local IDs. A host can require at least one slot for assessment. Call `resolved.evaluate(responses)` when the host permits checking. Each result contains the slot ID, expected value, answered flag and correctness. Keep expected values out of the learner UI until feedback is allowed. Preserve the original document and graded results when archiving attempts.

## Review questions

Choose **Embedded Tool** in the Review builder. For example, select **Na** and **Cl**, pick **Symbol**, then choose **Make editable**. Repeat with **Name** to create a 4-point table with partial credit enabled. **Hide** removes a clue without adding a point.

Review stores the document in `question.embed` and requires at least one editable field. The versioned slot order maps each tool response to a dense Review answer array, including empty strings for untouched fields. Keep that order and the grading rules stable within a tool version.

A table occupies one position in question limits, navigation, retries and Study checks. Quiz and Test award one point per correct field by default. Disabling partial credit makes the whole table worth one point. Results and history use the same totals, with fully correct questions recorded in `correctIds`. Score-only tests omit the answer breakdown. Print layouts warn before excluding interactive questions.

## Guide Teaching Blocks

Select **Embedded Tool** in a map stop's Teaching Blocks editor. Pick a registered tool, configure its document using its own authoring controls, and optionally add instructions. Guide accepts illustrations with zero answer slots as well as editable practice. Each block owns its responses through the existing lesson session. **Check answers** provides optional feedback, not a score or a requirement to finish the lesson. Editing the tool configuration replaces the block's response identity so previous answers cannot be reused for different slots; resetting lesson interactions clears saved answers. Guide AI imports accept the same versioned `embed` document.

## Atomic Editor

Set the starting compound, then enable **Set a target compound** to copy it into an independent target editor. Use **Learner preview** to try the configured controls without changing either compound. **Learners can view** controls which views appear in the activity, including read-only playback. The optional `enabledViews` array defaults to all three views. It must contain the initial `view` and have no duplicates. Starting compound, Target compound and Learner preview all use the same view, sidebar and editing settings. To build a compound with a tool learners cannot use, enable it while editing and disable it afterward. Only the text formula can change the number of atoms. Disabling a section locks that editing method. For example, the formula can still change elements when the sidebar element picker is disabled.

Review counts the entire target as one answer. Each atom must match by proton count and individual charge, including duplicates, in any order. Optional neutron and shell checks apply to the same atom. Shell matching includes empty rings. Guide activities without a target have no answer slots and keep edits local to the open diagram.

The `compound` response stores an ordered JSON array of atom states without selection IDs. Use `formatResponse` for readable feedback and the original response string for rendering saved work or an answer key.

## Periodic Table examples

The following configuration highlights the alkali metals. Students can inspect individual elements while the displayed property stays fixed.

```ts
const tool = embeddedTools.find(entry => entry.id === 'periodic-table')!;
const table = tool.create();
table.config.property = 'outer';
table.config.highlighted = ['Li', 'Na', 'K', 'Rb', 'Cs', 'Fr'];
table.config.selection = true;
const illustration = resolveEmbed(table);
```

For an inline exercise, create a separate document and mask individual fields. With a reactive `responses` object owned by the host, the render function can return the tool directly.

```ts
const exercise = tool.create();
exercise.config.colors = false;
exercise.config.masks = {
  Na: { symbol: 'answer', name: 'hidden' },
  Cl: { number: 'answer' },
};
const activity = resolveEmbed(exercise);
const responses = reactive<Record<string, string>>({});
const render = () => activity.render({
  responses,
  onResponse: (id, text) => { responses[id] = text; },
});
```

Version 1 supports `visible`, `highlighted`, up to two initially `selected` elements, a `property`, and flags for `colors`, `selection`, `displayControls` and `navigation`. Disabling navigation removes the viewer toolbar, pan and zoom handlers. A narrow host can still scroll to see the whole grid.

A mask can hide or request a symbol, name, number, weight or family. Hidden fields have no slot. Masks disable selection, initial details and alternate display controls to avoid revealing answers. Family masks require the family property. Colors can provide clues. Slots are ordered by atomic number and then field order, independent of author selection order. The example produces `Na:symbol` and `Cl:number`. Symbols are case-sensitive. Weights accept a difference of up to 0.01 u. Names and families ignore case and normalize spaces and hyphens.

An optional `ionRows` object selects the ion reference activity instead of the element grid. Use the exact formula from the ion catalog as a row key; an empty object for a row displays all three fields. Each row can independently mask `name`, `formula` or `charge` as `hidden` or `answer`. Leave at least one visible clue per row. Set element masks to an empty object, selection and displayControls to false, and selected to an empty array. For example:

```ts
const exercise = tool.create();
exercise.config.ionRows = {
  'SO₄²⁻': { formula: 'answer' },
  'NH₄⁺': { name: 'answer' },
  'Fe³⁺': { charge: 'answer' },
};
```

Ion slots have stable IDs such as `ion:SO₄²⁻:formula`, ordered by the ion catalog and then field order (name, formula, charge). Formula answers preserve element case and atom counts; Unicode subscripts/superscripts and explicit ASCII notation such as SO4^2- are accepted. Charges require a sign. Version 1 documents without ionRows remain valid and preserve their previous slot order.

## Adding another tool

Call `defineTool<Config, VNode>` in the owning feature and register it in `src/features/embed-registry.ts`. Import shared types and helpers from `src/core/embeds/api.ts` to avoid a circular registry import. Validate and copy configuration from unknown values, provide fresh defaults and render using Vue. Omit answer rules for illustration-only tools. Keep standalone navigation, storage and session code out of the embed.
