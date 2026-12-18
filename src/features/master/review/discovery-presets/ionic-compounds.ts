import { createQuestion, type Question } from '../question-model.ts';

interface Compound {
  name: string;
  formula: string;
  positive: string;
  negative: string;
  counts: [number, number];
  otherFormulas: string[];
  otherNames: string[];
}

const examples: Compound[] = [
  { name: 'sodium chloride', formula: 'NaCl', positive: 'Na⁺', negative: 'Cl⁻', counts: [1, 1],
    otherFormulas: ['Na₂Cl', 'NaCl₂', 'NaClO'], otherNames: ['sodium chlorate', 'sodium chlorite', 'potassium chloride'] },
  { name: 'magnesium chloride', formula: 'MgCl₂', positive: 'Mg²⁺', negative: 'Cl⁻', counts: [1, 2],
    otherFormulas: ['MgCl', 'Mg₂Cl', 'MgCl₃'], otherNames: ['magnesium chlorate', 'manganese(II) chloride', 'magnesium fluoride'] },
  { name: 'aluminum oxide', formula: 'Al₂O₃', positive: 'Al³⁺', negative: 'O²⁻', counts: [2, 3],
    otherFormulas: ['AlO', 'Al₃O₂', 'AlO₃'], otherNames: ['aluminum peroxide', 'aluminum hydroxide', 'aluminum sulfide'] },
  { name: 'potassium sulfide', formula: 'K₂S', positive: 'K⁺', negative: 'S²⁻', counts: [2, 1],
    otherFormulas: ['KS₂', 'KS', 'K₂SO₄'], otherNames: ['potassium sulfate', 'potassium sulfite', 'calcium sulfide'] },
  { name: 'iron(II) oxide', formula: 'FeO', positive: 'Fe²⁺', negative: 'O²⁻', counts: [1, 1],
    otherFormulas: ['Fe₂O₃', 'FeO₂', 'Fe₂O'], otherNames: ['iron(III) oxide', 'iron(I) oxide', 'iron(II) hydroxide'] },
  { name: 'iron(III) chloride', formula: 'FeCl₃', positive: 'Fe³⁺', negative: 'Cl⁻', counts: [1, 3],
    otherFormulas: ['Fe₃Cl', 'FeCl', 'FeCl₂'], otherNames: ['iron(II) chloride', 'iron(III) chlorate', 'iron(I) chloride'] },
  { name: 'copper(I) oxide', formula: 'Cu₂O', positive: 'Cu⁺', negative: 'O²⁻', counts: [2, 1],
    otherFormulas: ['CuO', 'CuO₂', 'Cu₂O₃'], otherNames: ['copper(II) oxide', 'copper(I) hydroxide', 'copper(III) oxide'] },
  { name: 'calcium nitrate', formula: 'Ca(NO₃)₂', positive: 'Ca²⁺', negative: 'NO₃⁻', counts: [1, 2],
    otherFormulas: ['CaNO₃', 'Ca₂NO₃', 'Ca(NO₂)₂'], otherNames: ['calcium nitrite', 'calcium nitride', 'calcium carbonate'] },
  { name: 'ammonium sulfate', formula: '(NH₄)₂SO₄', positive: 'NH₄⁺', negative: 'SO₄²⁻', counts: [2, 1],
    otherFormulas: ['NH₄SO₄', 'NH₄(SO₄)₂', '(NH₄)₂SO₃'], otherNames: ['ammonium sulfite', 'ammonium sulfide', 'ammonium hydrogen sulfate'] },
  { name: 'aluminum sulfate', formula: 'Al₂(SO₄)₃', positive: 'Al³⁺', negative: 'SO₄²⁻', counts: [2, 3],
    otherFormulas: ['Al₃(SO₄)₂', 'AlSO₄', 'Al₂(SO₃)₃'], otherNames: ['aluminum sulfite', 'aluminum sulfide', 'aluminum phosphate'] },
  { name: 'calcium phosphate', formula: 'Ca₃(PO₄)₂', positive: 'Ca²⁺', negative: 'PO₄³⁻', counts: [3, 2],
    otherFormulas: ['Ca₂(PO₄)₃', 'CaPO₄', 'Ca₃P₂'], otherNames: ['calcium phosphide', 'calcium hydrogen phosphate', 'calcium sulfate'] },
  { name: 'copper(II) hydroxide', formula: 'Cu(OH)₂', positive: 'Cu²⁺', negative: 'OH⁻', counts: [1, 2],
    otherFormulas: ['CuOH', 'Cu₂OH', 'CuO₂H'], otherNames: ['copper(I) hydroxide', 'copper(II) oxide', 'copper(I) oxide'] },
];

export function compounds(): Question[] {
  return examples.flatMap(({ name, formula, positive, negative, counts, otherFormulas, otherNames }, i) => {
    const explanation = 'In ' + formula + ', ' + counts[0] + ' × ' + positive + ' and ' + counts[1] + ' × ' + negative +
      ' give a net charge of zero. The compound is ' + name + '.';
    function choice(prompt: string, answer: string, distractors: string[], position: number) {
      const choices = [...distractors];
      choices.splice(position % 4, 0, answer);
      return { ...createQuestion(), prompt, answer, choices, explanation };
    }
    return [
      choice('Which formula represents ' + name + '?', formula, otherFormulas, i),
      choice('What is the name of ' + formula + '?', name, otherNames, i + 2),
      { ...createQuestion('dropdown'), prompt: 'How many of each ion form one neutral formula unit of ' + name + '?',
        choices: ['1', '2', '3', '4'], explanation,
        matches: [positive, negative].map((label, index) => ({ label, answer: String(counts[index]) })) },
    ];
  });
}
