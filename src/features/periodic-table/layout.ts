import type { ElementSymbol as Symbol } from './elements.ts';

export type Position = Symbol | number | 'series';

// Numbers span the empty groups between the s and p blocks.
export const periods: Position[][] = [
  ['H', 16, 'He'],
  ['Li', 'Be', 10, 'B', 'C', 'N', 'O', 'F', 'Ne'],
  ['Na', 'Mg', 10, 'Al', 'Si', 'P', 'S', 'Cl', 'Ar'],
  ['K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr'],
  ['Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'In', 'Sn', 'Sb', 'Te', 'I', 'Xe'],
  ['Cs', 'Ba', 'series', 'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Tl', 'Pb', 'Bi', 'Po', 'At', 'Rn'],
  ['Fr', 'Ra', 'Rf', 'Db', 'Sg', 'Bh', 'Hs', 'Mt', 'Ds', 'Rg', 'Cn', 'Nh', 'Fl', 'Mc', 'Lv', 'Ts', 'Og'],
];

export const series: Record<string, Symbol[]> = {
  Lanthanides: ['La', 'Ce', 'Pr', 'Nd', 'Pm', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Tm', 'Yb', 'Lu'],
  Actinides: ['Ac', 'Th', 'Pa', 'U', 'Np', 'Pu', 'Am', 'Cm', 'Bk', 'Cf', 'Es', 'Fm', 'Md', 'No', 'Lr'],
};

// Keep the detached series outside numbered groups in this 18-column convention.
export function location(symbol: Symbol) {
  for (const [index, row] of periods.entries()) {
    let group = 1;
    for (const item of row) {
      if (item === symbol) return { group, period: index + 1 };
      group += typeof item === 'number' ? item : 1;
    }
  }
  return { group: null, period: series.Lanthanides.includes(symbol) ? 6 : 7 };
}
