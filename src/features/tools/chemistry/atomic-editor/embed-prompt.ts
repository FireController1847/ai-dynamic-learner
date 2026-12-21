import { defaults } from './embed-model.ts';
import { atomicEditorTool } from './embed-registration.ts';

export const atomicEditorExample = {
  tool: atomicEditorTool.id, version: atomicEditorTool.version,
  config: {
    ...defaults(),
    enabledViews: ['bohr', 'lewis'],
    controls: false,
    editable: { text: false, bohr: true, lewis: true, element: false, structure: false, shells: false, ions: false },
    expected: [{ id: 'na', atom: { protons: 11, neutrons: 12, shells: [2, 8, 0] } }],
    matchNeutrons: false, matchShells: false,
  },
};

export function atomicEditorPrompt(includeExample = true) {
  return [
    includeExample ? 'Atomic Editor ' + JSON.stringify(atomicEditorExample) : 'Atomic Editor',
    'Use the example keys. enabledViews defaults to all. Choose 1–3 unique text/bohr/lewis views including view (initial). editable toggles edits separately. Sidebar edits (element, structure, shells, ions) require controls=true.',
    'atoms and expected each need 1–8 unique nonempty string IDs. Integers: protons 0–200, neutrons 0–300, shells 1–10 nonnegative electron counts totaling ≤300.',
    'Review requires expected. Guide may omit it for exploration. Match atoms by protons and charge in any order. Optional matchNeutrons and matchShells require exact counts and shell arrays respectively (default false).',
    'Make the target different and reachable. Changing atom count requires text in enabledViews and editable.text=true. State strict requirements.',
  ].join('\n');
}
