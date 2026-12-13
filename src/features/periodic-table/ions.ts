import { elements, type ElementSymbol } from './elements.ts';

// Introductory examples, not an exhaustive list of possible oxidation states.
// Reference: OpenStax Chemistry 2e, sections 2.6 and 2.7.
// https://openstax.org/books/chemistry-2e/pages/2-6-ionic-and-molecular-compounds
export interface Ion {
  name: string;
  formula: string;
  charge: number;
  atoms: readonly ElementSymbol[];
}
const superscripts = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];
function suffix(charge: number) {
  return (Math.abs(charge) === 1 ? '' : superscripts[Math.abs(charge)]) + (charge > 0 ? '⁺' : '⁻');
}
export function chargeLabel(charge: number) {
  return Math.abs(charge) + (charge > 0 ? '+' : '−');
}
function mono(symbol: ElementSymbol, charge: number, name?: string): Ion {
  return { name: name ?? elements[symbol].name.toLowerCase(), formula: symbol + suffix(charge), charge, atoms: [symbol] };
}
export const monatomicIons: readonly Ion[] = [
  mono('H', 1, 'hydrogen'), mono('Li', 1), mono('Na', 1), mono('K', 1), mono('Rb', 1), mono('Cs', 1),
  mono('Ag', 1), mono('Cu', 1, 'copper(I)'),
  mono('Be', 2), mono('Mg', 2), mono('Ca', 2), mono('Sr', 2), mono('Ba', 2), mono('Zn', 2), mono('Cd', 2),
  mono('Fe', 2, 'iron(II)'), mono('Cu', 2, 'copper(II)'), mono('Co', 2, 'cobalt(II)'), mono('Ni', 2, 'nickel(II)'),
  mono('Mn', 2, 'manganese(II)'), mono('Cr', 2, 'chromium(II)'), mono('Hg', 2, 'mercury(II)'),
  mono('Sn', 2, 'tin(II)'), mono('Pb', 2, 'lead(II)'),
  mono('Al', 3), mono('Fe', 3, 'iron(III)'), mono('Co', 3, 'cobalt(III)'), mono('Cr', 3, 'chromium(III)'),
  mono('Sn', 4, 'tin(IV)'), mono('Pb', 4, 'lead(IV)'),
  mono('H', -1, 'hydride'), mono('F', -1, 'fluoride'), mono('Cl', -1, 'chloride'),
  mono('Br', -1, 'bromide'), mono('I', -1, 'iodide'),
  mono('O', -2, 'oxide'), mono('S', -2, 'sulfide'), mono('Se', -2, 'selenide'), mono('Te', -2, 'telluride'),
  mono('N', -3, 'nitride'), mono('P', -3, 'phosphide'),
];
function poly(name: string, formula: string, charge: number, atoms: readonly ElementSymbol[]): Ion {
  return { name, formula: formula + suffix(charge), charge, atoms };
}
export const polyatomicIons: readonly Ion[] = [
  poly('ammonium', 'NH₄', 1, ['N', 'H']),
  poly('mercury(I)', 'Hg₂', 2, ['Hg']),
  poly('hydroxide', 'OH', -1, ['O', 'H']),
  poly('nitrate', 'NO₃', -1, ['N', 'O']), poly('nitrite', 'NO₂', -1, ['N', 'O']),
  poly('hydrogen carbonate (bicarbonate)', 'HCO₃', -1, ['H', 'C', 'O']),
  poly('acetate', 'C₂H₃O₂', -1, ['C', 'H', 'O']),
  poly('cyanide', 'CN', -1, ['C', 'N']), poly('permanganate', 'MnO₄', -1, ['Mn', 'O']),
  poly('hypochlorite', 'ClO', -1, ['Cl', 'O']), poly('chlorite', 'ClO₂', -1, ['Cl', 'O']),
  poly('chlorate', 'ClO₃', -1, ['Cl', 'O']), poly('perchlorate', 'ClO₄', -1, ['Cl', 'O']),
  poly('hydrogen sulfate', 'HSO₄', -1, ['H', 'S', 'O']),
  poly('dihydrogen phosphate', 'H₂PO₄', -1, ['H', 'P', 'O']),
  poly('carbonate', 'CO₃', -2, ['C', 'O']), poly('sulfate', 'SO₄', -2, ['S', 'O']),
  poly('sulfite', 'SO₃', -2, ['S', 'O']), poly('chromate', 'CrO₄', -2, ['Cr', 'O']),
  poly('dichromate', 'Cr₂O₇', -2, ['Cr', 'O']), poly('peroxide', 'O₂', -2, ['O']),
  poly('hydrogen phosphate', 'HPO₄', -2, ['H', 'P', 'O']),
  poly('oxalate', 'C₂O₄', -2, ['C', 'O']), poly('phosphate', 'PO₄', -3, ['P', 'O']),
];
export const allIons = [...monatomicIons, ...polyatomicIons];
export function ionsForElement(symbol: ElementSymbol) {
  return monatomicIons.filter(ion => ion.atoms.includes(symbol));
}
export function exampleIons(symbol: ElementSymbol) {
  return ionsForElement(symbol).map(ion => ion.formula).join(', ') || '—';
}
