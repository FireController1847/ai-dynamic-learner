import { defineComponent, h } from 'vue';
import './periodic-table.css';

const periods = [
  'H . . . . . . . . . . . . . . . . He',
  'Li Be . . . . . . . . . . B C N O F Ne',
  'Na Mg . . . . . . . . . . Al Si P S Cl Ar',
  'K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr',
  'Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe',
  'Cs Ba * Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn',
  'Fr Ra ** Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og',
];

const series = [
  'La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu',
  'Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr',
];

function cells(row: string) {
  return row.split(' ').map(symbol => h('td', symbol === '.' ? '' : symbol));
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
          ...cells(row),
        ]))),
        h('tbody', series.map((row, index) => h('tr', [
          h('th', { scope: 'row', colspan: 4 }, index === 0 ? '* Lanthanides' : '** Actinides'),
          ...cells(row),
        ]))),
      ]),
    ]);
  },
});
