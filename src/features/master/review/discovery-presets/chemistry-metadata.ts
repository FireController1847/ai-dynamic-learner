import type { DiscoveryEntry } from '../../discovery/catalog.ts';

function chemistry(id: string, title: string, description: string, ...tags: string[]): DiscoveryEntry {
  return { id: 'chemistry-' + id, title, description, category: 'chemistry', tags };
}

export const chemistryEntries = {
  names: chemistry('element-names', 'Periodic Table — Element Names',
    'Name all 118 elements from their symbols, one family or short stretch of a period at a time.',
    'Periodic table', 'Metals', 'Nonmetals', 'Metalloids'),
  symbols: chemistry('element-symbols', 'Periodic Table — Element Symbols',
    'Write the symbols for all 118 elements, then revisit tricky pairs like sodium and Na.',
    'Periodic table', 'Element names', 'Symbols'),
  classifications: chemistry('classification', 'Periodic Table — Element Classification',
    'Sort metals, metalloids and nonmetals, then identify chemical families on an uncolored table. Uses Dynamic Learner’s classifications.',
    'Periodic table', 'Families', 'Groups'),
  monatomic: chemistry('monatomic-ions', 'Common Monatomic Ions',
    'Practice names, charged symbols and charges for individual ions, including metals with several possible charges.',
    'Cations', 'Anions', 'Roman numerals'),
  polyatomic: chemistry('polyatomic-ions', 'Common Polyatomic Ions',
    'Compare related ions such as nitrate and nitrite. Recall their names, formulas and charges in mixed worksheets.',
    'Oxyanions', 'Cations', 'Anions'),
  compounds: chemistry('ionic-compounds', 'Ionic Compounds — Names and Formulas',
    'Balance positive and negative charges, name compounds and find the smallest whole-number ratio of ions in each formula unit.',
    'Nomenclature', 'Polyatomic ions', 'Roman numerals'),
};
export type ChemistryTopic = keyof typeof chemistryEntries;
