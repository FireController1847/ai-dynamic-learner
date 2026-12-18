import { elements, type ElementSymbol } from '../../../tools/chemistry/periodic-table/elements.ts';
import { classification, positions, symbols } from '../../../tools/chemistry/periodic-table/properties.ts';
import { defaults, type TableConfig } from '../../../tools/chemistry/periodic-table/embed-model.ts';
import { periodicTableTool } from '../../../tools/chemistry/periodic-table/embed-registration.ts';
import { monatomicIons, polyatomicIons, type Ion } from '../../../tools/chemistry/periodic-table/ions.ts';
import { createQuestion, type Question } from '../question-model.ts';
import type { DiscoveryPreset } from '../discovery-catalog.ts';
import { chemistryEntries, type ChemistryTopic } from './chemistry-metadata.ts';
import { compounds } from './ionic-compounds.ts';

function worksheet(prompt: string, config: Partial<TableConfig>): Question {
  return { ...createQuestion('embedded-tool'), prompt,
    embed: { tool: periodicTableTool.id, version: periodicTableTool.version, config: { ...defaults(), ...config } } };
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
}

function elementQuestions(field: 'name' | 'symbol') {
  const questions: Question[] = [];
  function add(label: string, visible: ElementSymbol[]) {
    const masks: TableConfig['masks'] = {};
    for (const s of visible) masks[s] = { weight: 'hidden', [field]: 'answer' };
    questions.push(worksheet('Enter the element ' + field + 's for these ' + label + '.', { visible, masks }));
  }
  for (const [family, label] of [
    ['Nonmetal', 'other nonmetals'], ['Halogen', 'halogens'], ['Noble Gas', 'noble gases'],
    ['Metalloid', 'metalloids'], ['Alkali Metal', 'alkali metals'], ['Alkaline Earth Metal', 'alkaline earth metals'],
    ['Transition Metal', 'transition metals'], ['Post-Transition Metal', 'post-transition metals'],
    ['Lanthanide', 'lanthanides'], ['Actinide', 'actinides'],
  ]) {
    const members = symbols.filter(s => elements[s].family === family);
    if (family === 'Transition Metal') {
      for (const period of [4, 5, 6, 7]) {
        const row = members.filter(s => positions.get(s)?.period === period);
        chunks(row, 5).forEach((part, i) => add(label + ' in period ' + period + ' (part ' + (i + 1) + ')', part));
      }
    } else if (members.length > 7) {
      chunks(members, family === 'Post-Transition Metal' ? 6 : 5).forEach((part, i) =>
        add(label + ' (part ' + (i + 1) + ')', part));
    } else add(label, members);
  }
  if (field === 'symbol') {
    add('metals with less familiar symbols (part 1)', ['Na', 'K', 'Fe', 'Cu']);
    add('elements with less familiar symbols (part 2)', ['Ag', 'Sn', 'Sb', 'W']);
    add('metals with less familiar symbols (part 3)', ['Au', 'Hg', 'Pb']);
  }
  return questions;
}

function classifications(): Question[] {
  // Interleave classes so the learner has to distinguish neighboring elements.
  const groups: ElementSymbol[][] = [
    ['H', 'Li', 'B', 'C', 'Be'], ['Na', 'Si', 'P', 'Al', 'S'], ['Ge', 'Ga', 'Se', 'As', 'Br'],
    ['Sn', 'I', 'Sb', 'Xe', 'Te'], ['Mg', 'Cl', 'Ne', 'K', 'Ca'], ['Fe', 'O', 'Cu', 'Si', 'N'],
    ['F', 'Ba', 'B', 'Cs', 'He'], ['Zn', 'C', 'Pb', 'Ge', 'Kr'], ['Au', 'Pt', 'S', 'As', 'Ar'],
    ['La', 'U', 'H', 'Te', 'Rn'], ['Bi', 'Po', 'At', 'Fr', 'Ra'], ['Ag', 'P', 'Hg', 'Sb', 'I'],
  ];
  const broad = groups.map(group => ({
    ...createQuestion('dropdown'), prompt: 'Classify each element as a metal, metalloid or nonmetal.',
    choices: ['Metal', 'Metalloid', 'Nonmetal'],
    matches: group.map(s => ({ label: elements[s].name + ' (' + s + ')', answer: classification(s) })),
  }));
  const families: ElementSymbol[][] = [
    ['Li', 'Be', 'Na', 'Mg'], ['F', 'Ne', 'Cl', 'Ar'], ['B', 'C', 'Al', 'Si', 'P'],
    ['K', 'Ca', 'Sc', 'Ga', 'Ge'], ['O', 'S', 'Se', 'Te', 'I'], ['Fe', 'Cu', 'Sn', 'Ag', 'Pb'],
    ['La', 'Ce', 'Th', 'U'], ['Sm', 'Am', 'Gd', 'Cm', 'Hf'], ['Rb', 'Sr', 'In', 'Sb', 'Xe'],
    ['H', 'He', 'Br', 'Ba', 'Au', 'Bi'],
  ];
  return [...broad, ...families.map(visible => worksheet('Enter the chemical family of each element. Use “Nonmetal” for other nonmetals.', {
    visible, colors: false, masks: Object.fromEntries(visible.map(s => [s, { family: 'answer', weight: 'hidden' }])),
  }))];
}

// Resolve by formula to keep related ions together even when reference order changes.
function ionGroups(ions: readonly Ion[], groups: string[][]) {
  const byFormula = new Map(ions.map(ion => [ion.formula, ion]));
  return groups.map(group => group.map(formula => {
    const ion = byFormula.get(formula);
    if (!ion) throw new Error('Unknown ion in Chemistry preset: ' + formula);
    return ion;
  }));
}

function ionQuestions(polyatomic: boolean) {
  const groups = polyatomic ? ionGroups(polyatomicIons, [
    ['NH₄⁺', 'OH⁻', 'CN⁻', 'C₂H₃O₂⁻'], ['NO₂⁻', 'NO₃⁻', 'SO₃²⁻', 'SO₄²⁻'],
    ['CO₃²⁻', 'HCO₃⁻', 'HSO₄⁻'], ['PO₄³⁻', 'HPO₄²⁻', 'H₂PO₄⁻'],
    ['ClO⁻', 'ClO₂⁻', 'ClO₃⁻', 'ClO₄⁻'], ['CrO₄²⁻', 'Cr₂O₇²⁻', 'MnO₄⁻'],
    ['Hg₂²⁺', 'O₂²⁻', 'C₂O₄²⁻'],
  ]) : ionGroups(monatomicIons, [
    ['Li⁺', 'Na⁺', 'K⁺', 'Rb⁺', 'Cs⁺'], ['Be²⁺', 'Mg²⁺', 'Ca²⁺', 'Sr²⁺', 'Ba²⁺'],
    ['Ag⁺', 'Zn²⁺', 'Cd²⁺', 'Al³⁺'], ['Fe²⁺', 'Fe³⁺', 'Cu⁺', 'Cu²⁺'],
    ['Co²⁺', 'Co³⁺', 'Cr²⁺', 'Cr³⁺'], ['Sn²⁺', 'Sn⁴⁺', 'Pb²⁺', 'Pb⁴⁺'],
    ['Ni²⁺', 'Mn²⁺', 'Hg²⁺', 'H⁺', 'H⁻'], ['F⁻', 'Cl⁻', 'Br⁻', 'I⁻'],
    ['O²⁻', 'S²⁻', 'Se²⁻', 'Te²⁻', 'N³⁻', 'P³⁻'],
  ]);
  // A charged formula gives away the charge. Mix families and show names alone.
  const mixed = Array.from({ length: Math.max(...groups.map(group => group.length)) }, (_, i) =>
    groups.flatMap(group => group.slice(i, i + 1))).flat();
  return [
    ...groups.map(group => worksheet('Name each ion. Include a Roman numeral where needed.', {
      ionRows: Object.fromEntries(group.map(ion => [ion.formula, { name: 'answer', charge: 'hidden' }])),
    })),
    ...groups.map(group => worksheet('Write each ion’s formula including its charge. Plain text such as Al^3+ or SO4^2- works.', {
      ionRows: Object.fromEntries(group.map(ion => [ion.formula, { formula: 'answer', charge: 'hidden' }])),
    })),
    ...chunks(mixed, polyatomic ? 4 : 6).map(group => worksheet('Give each ion’s charge, including the sign.', {
      ionRows: Object.fromEntries(group.map(ion => [ion.formula, { formula: 'hidden', charge: 'answer' }])),
    })),
  ];
}

export function chemistryPreset(topic: ChemistryTopic): DiscoveryPreset {
  const factories = {
    names: () => elementQuestions('name'), symbols: () => elementQuestions('symbol'), classifications,
    monatomic: () => ionQuestions(false), polyatomic: () => ionQuestions(true), compounds,
  };
  return { ...chemistryEntries[topic], createQuestions: factories[topic],
    options: { quizPresentation: 'one-at-a-time', testPresentation: 'one-at-a-time', partialCredit: true } };
}
