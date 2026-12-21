import { h } from 'vue';
import { periodicTableTool } from './tools/chemistry/periodic-table/embed-registration.ts';
import { periodicTableExample, periodicTablePrompt } from './tools/chemistry/periodic-table/embed-prompt.ts';
import { atomicEditorTool } from './tools/chemistry/atomic-editor/embed-registration.ts';
import { atomicEditorExample, atomicEditorPrompt } from './tools/chemistry/atomic-editor/embed-prompt.ts';

const supportedTools = [
  { id: periodicTableTool.id, label: periodicTableTool.label, example: periodicTableExample, prompt: periodicTablePrompt,
    task: 'Enter the missing element name.', explanation: 'Use the symbol and atomic number to identify the element.' },
  { id: atomicEditorTool.id, label: atomicEditorTool.label, example: atomicEditorExample, prompt: atomicEditorPrompt,
    task: 'Form a sodium ion with a +1 charge.', explanation: 'Remove one electron from the neutral sodium atom.' },
];

export function promptTools(ids: readonly string[] = []) {
  return supportedTools.filter(tool => ids.includes(tool.id));
}

export function embeddedToolOptions(ids: readonly string[], update: (next: string[]) => void, custom: boolean) {
  return h('fieldset', { class: 'ai-options-section' }, [
    h('legend', 'Embedded tools'),
    h('small', { class: 'study-ai-muted' }, 'Choose only the tools you need. Each tool adds instructions and examples that can make the prompt much longer.'),
    ...supportedTools.map(tool => h('label', { key: tool.id, class: 'ai-options-mode' }, [
      h('input', { type: 'checkbox', checked: ids.includes(tool.id),
        onChange: () => update(ids.includes(tool.id) ? ids.filter(id => id !== tool.id) : [...ids, tool.id]) }),
      h('span', [h('strong', tool.label), h('span', '+' + tool.prompt().length.toLocaleString() + ' characters of tool instructions')]),
    ])),
    custom && ids.length ? h('small', { class: 'study-ai-muted' },
      'Adjust the embedded tool percentage below. A zero allocation leaves tool instructions out of the prompt.') : null,
  ]);
}

// Undo the initial allocation exactly when the user simply toggles tools off.
// Rebalancing twice can otherwise shift rounding points between unrelated types.
export function toolMix<W extends Record<'embedded-tool', number>>(
  defaults: W, rebalance: (weights: W, type: 'embedded-tool', value: number) => W,
) {
  let previous: W | undefined;
  let initial: W | undefined;
  return (weights: W, enabled: boolean): W => {
    if (enabled) {
      previous = weights;
      initial = rebalance(weights, 'embedded-tool', 10);
      return initial;
    }
    if (previous && initial && (Object.keys(initial) as (keyof W)[]).every(key => initial?.[key] === weights[key])) {
      return previous;
    }
    return weights['embedded-tool'] === 100 ? { ...defaults } : rebalance(weights, 'embedded-tool', 0);
  };
}
