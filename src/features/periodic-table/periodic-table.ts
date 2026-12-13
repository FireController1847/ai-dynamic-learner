import { defineComponent, h } from 'vue';
import { elements } from './elements.ts';
import './periodic-table.css';

type Symbol = keyof typeof elements;
type Position = Symbol | number | '57–71' | '89–103';

// Numbers span the empty groups between the s and p blocks.
const periods: Position[][] = [
  ['H', 16, 'He'],
  ['Li', 'Be', 10, 'B', 'C', 'N', 'O', 'F', 'Ne'],
  ['Na', 'Mg', 10, 'Al', 'Si', 'P', 'S', 'Cl', 'Ar'],
  ['K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr'],
  ['Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'In', 'Sn', 'Sb', 'Te', 'I', 'Xe'],
  ['Cs', 'Ba', '57–71', 'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Tl', 'Pb', 'Bi', 'Po', 'At', 'Rn'],
  ['Fr', 'Ra', '89–103', 'Rf', 'Db', 'Sg', 'Bh', 'Hs', 'Mt', 'Ds', 'Rg', 'Cn', 'Nh', 'Fl', 'Mc', 'Lv', 'Ts', 'Og'],
];

const series: Record<string, Symbol[]> = {
  Lanthanides: ['La', 'Ce', 'Pr', 'Nd', 'Pm', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Tm', 'Yb', 'Lu'],
  Actinides: ['Ac', 'Th', 'Pa', 'U', 'Np', 'Pu', 'Am', 'Cm', 'Bk', 'Cf', 'Es', 'Fm', 'Md', 'No', 'Lr'],
};

function cell(symbol: Position) {
  if (typeof symbol === 'number') return h('td', { colspan: symbol });
  if (symbol === '57–71' || symbol === '89–103') return h('td', { class: 'periodic-range' }, symbol);

  const { number, name, weight, shells } = elements[symbol];
  const massLabel = weight.startsWith('[') ? 'Isotope mass number' : 'Atomic weight';
  return h('td', [h('div', { class: 'periodic-tile' }, [
    h('div', { class: 'periodic-number', title: 'Atomic number' }, [
      h('span', { class: 'visually-hidden' }, 'Atomic number '), number,
    ]),
    h('div', { class: 'periodic-shells', title: 'Electrons per shell' }, [
      h('span', { class: 'visually-hidden' }, 'Electrons per shell '),
      shells.slice(0, 4).join(' '),
      shells.length > 4 ? h('div', shells.slice(4).join(' ')) : null,
    ]),
    h('strong', symbol),
    h('a', {
      href: `https://pubchem.ncbi.nlm.nih.gov/element/${number}`,
      target: '_blank', rel: 'noopener noreferrer',
      title: `Open ${name} on PubChem in a new tab`,
      style: { fontSize: `${Math.min(15, 142 / name.length)}cqi` },
    }, name),
    h('div', { title: massLabel }, [h('span', { class: 'visually-hidden' }, massLabel + ' '), weight]),
  ])]);
}

export const PeriodicTable = defineComponent({
  name: 'PeriodicTable',
  setup() {
    return () => h('section', { class: 'periodic-table', tabindex: 0, 'aria-label': 'Periodic Table' }, [
      h('table', { 'aria-label': 'Elements by period and group' }, [
        h('thead', h('tr', [
          h('th'),
          ...Array.from({ length: 18 }, (_, i) => h('th', { scope: 'col' }, i + 1)),
        ])),
        h('tbody', periods.map((row, index) => h('tr', [
          h('th', { scope: 'row' }, index + 1),
          ...row.map(cell),
        ]))),
        h('tbody', Object.entries(series).map(([name, row]) => h('tr', [
          h('th', { scope: 'row', colspan: 3 }, name),
          ...row.map(cell),
          h('td'),
        ]))),
      ]),
    ]);
  },
});
