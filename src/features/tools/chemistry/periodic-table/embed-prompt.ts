import { defaults, fieldKeys, fields, type TableConfig } from './embed-model.ts';
import { periodicTableTool } from './embed-registration.ts';
import { ionFieldKeys } from './ion-assessment.ts';
import { allIons } from './ions.ts';
import { modes, symbols, title } from './properties.ts';

const config: TableConfig = {
  ...defaults(), visible: ['Li', 'Na', 'K'], highlighted: ['Na'], masks: { Na: { name: 'answer' } },
};

export const periodicTableExample = {
  tool: periodicTableTool.id, version: periodicTableTool.version, config,
};

export function periodicTablePrompt() {
  return [
    'Periodic Table embed example: ' + JSON.stringify(periodicTableExample),
    'Use exactly tool, version and config as shown. All config keys shown are required. Only ionRows is optional.',
    'property (use the key before the parentheses): ' + modes.map(mode => mode + ' (' + title(mode) + ')').join(', ') + '.',
    'visible is a nonempty array of unique case-sensitive element symbols. highlighted and selected are unique subsets of visible. Use [] for none. selected initially opens at most two elements. Symbols: ' + symbols.join(' '),
    'Booleans: colors enables coloring, selection allows opening element details, displayControls allows changing the display, navigation enables pan and zoom.',
    'masks is {} or maps visible symbols to nonempty field objects. Fields: ' + fieldKeys.map(key => key + ' (' + fields[key] + ')').join(', ') + '. Mask family only with property "family".',
    'For both elements and ions, omit shown fields. Use "hidden" to conceal a field or "answer" for a learner input. Supply no solutions or responses. Keep enough clues to answer without revealing solutions elsewhere.',
    'With any masks or with ionRows, set selected=[], selection=false and displayControls=false.',
    'For an ion worksheet set masks={} and add ionRows to config, e.g. {"SO₄²⁻":{"formula":"answer"},"NH₄⁺":{"name":"answer"},"Fe³⁺":{"charge":"answer"}}. Each row may mask ' +
      ionFieldKeys.join(', ') + '. Leave at least one field shown per row. {} shows the whole row.',
    'Use only these exact ion keys including Unicode subscripts and superscripts: ' + allIons.map(ion => ion.formula).join(' '),
  ].join('\n');
}
