import { defaults, fieldKeys, type TableConfig } from './embed-model.ts';
import { periodicTableTool } from './embed-registration.ts';
import { ionFieldKeys } from './ion-assessment.ts';
import { allIons } from './ions.ts';
import { modes } from './properties.ts';

const config: TableConfig = {
  ...defaults(), visible: ['Li', 'Na', 'K'], highlighted: ['Na'], masks: { Na: { name: 'answer' } },
};

export const periodicTableExample = {
  tool: periodicTableTool.id, version: periodicTableTool.version, config,
};

export function periodicTablePrompt(includeExample = true) {
  return [
    includeExample ? 'Periodic Table ' + JSON.stringify(periodicTableExample) : 'Periodic Table',
    'All example keys required. property: ' + modes.join('|') + '. kind=metal class, outer=outer electrons, stability=radioactivity.',
    'visible: ≥1 unique standard element symbol (H–Og, case-sensitive). highlighted and selected: unique visible subsets (selected ≤2). colors=coloring, selection=details, displayControls=display options, navigation=pan/zoom.',
    'masks: {} or visible symbol → nonempty mask of ' + fieldKeys.join('|') + '. Mask family only for property=family.',
    'Optional ionRows: {"SO₄²⁻":{"formula":"answer"}} requires masks={}. Fields: ' + ionFieldKeys.join('|') + '. Leave ≥1 visible per ion. {} shows all.',
    'Both: omit visible fields, use "hidden" or "answer" for others. Give clues without solutions. With masks or ionRows use selected=[], selection=false, displayControls=false.',
    'Exact ion keys: ' + allIons.map(ion => ion.formula).join(' '),
  ].join('\n');
}
