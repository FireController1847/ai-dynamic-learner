import { h } from 'vue';
import { elements, type ElementSymbol } from './elements.ts';
import { label, metricKeys, metrics, positions } from './properties.ts';
import { properties } from './reference.ts';
import { exampleIons, ionsForElement, polyatomicIons, chargeLabel } from './ions.ts';

function shellModel(symbol: ElementSymbol) {
  const { number, shells, name } = elements[symbol];
  const neutrons = properties[symbol].isotope - number;
  return h('svg', {
    class: 'pt-atom', viewBox: '-100 -100 200 200', role: 'img',
    'aria-label': `${name}, ${number} protons, ${neutrons} neutrons. Electrons by shell: ${shells.join(', ')}`,
  }, [
    h('circle', { r: 23, fill: 'var(--surface-subtle)', stroke: 'var(--control-border)' }),
    h('text', { y: -2 }, number + ' p⁺'),
    h('text', { y: 12 }, neutrons + ' n'),
    ...shells.map((count, index) => {
      const radius = 33 + (index + 1) * 60 / shells.length;
      const outer = index === shells.length - 1;
      return h('g', { class: 'pt-shell', style: { '--pt-shell-index': index } }, [
        h('circle', { r: radius, stroke: outer ? 'var(--brand)' : 'var(--control-border)', fill: 'none' }),
        ...Array.from({ length: count }, (_, i) => {
          const angle = (i / count + index * 0.07) * Math.PI * 2;
          return h('circle', { cx: radius * Math.cos(angle), cy: radius * Math.sin(angle),
            r: outer ? 3.6 : 2.6, fill: outer ? 'var(--brand)' : 'var(--text-secondary)' });
        }),
      ]);
    }),
  ]);
}

function ionSummary(symbol: ElementSymbol) {
  const ions = ionsForElement(symbol);
  const related = polyatomicIons.filter(ion => ion.atoms.includes(symbol));
  return h('div', { class: 'pt-ion-summary' }, [
    h('span', { class: 'pt-note' }, 'Common monatomic ions'),
    ions.length ? h('div', { class: 'pt-ion-badges' }, ions.map(ion => h('div', { key: ion.formula }, [
      h('strong', ion.formula), h('span', ion.name + ' · ' + chargeLabel(ion.charge)),
    ]))) : h('span', { class: 'pt-note' }, 'No common example listed'),
    related.length ? h('details', [
      h('summary', 'Polyatomic ions containing ' + symbol),
      h('div', { class: 'pt-ion-badges' }, related.map(ion => h('div', { key: ion.formula }, [
        h('strong', ion.formula), h('span', ion.name),
      ]))),
    ]) : null,
  ]);
}

type Fact = [string, (s: ElementSymbol) => string | number, string?];
const facts: Fact[] = [
  ['Atomic number', s => elements[s].number],
  ['Atomic weight (u)', s => elements[s].weight],
  ['Family', s => elements[s].family],
  ['Group', s => positions.get(s)!.group ?? 'Inset series'],
  ['Period', s => positions.get(s)!.period],
  ['State', s => properties[s].state],
  ['Block', s => label(s, 'block')],
  ['Example isotope', s => s + '-' + properties[s].isotope],
  ['Protons', s => elements[s].number],
  ['Neutrons in example', s => properties[s].isotope - elements[s].number],
  ['Electrons (neutral)', s => elements[s].number],
  ['Electrons by shell', s => elements[s].shells.join(' · ')],
  ['Outer shell', s => label(s, 'outer'), 'These are the valence electrons in main-group elements. Inner electrons can also participate in bonding for transition metals.'],
  ['Example ions', exampleIons, 'Losing electrons gives a positive charge. Gaining electrons gives a negative charge. A dash means no example is listed here.'],
  ['Configuration', s => properties[s].configuration],
  ['Stability', s => label(s, 'stability')],
  ...metricKeys.map((key): Fact => {
    const [name, unit] = metrics[key];
    return [name + (unit ? ' (' + unit + ')' : ''), s => label(s, key), metrics[key][2]];
  }),
];

export function details(selected: ElementSymbol[], compare: boolean, remove: (s: ElementSymbol) => void, removable = true) {
  if (!selected.length) return h('p', 'Select two elements on the table to compare them.');
  const pair = selected.length === 2;
  return [
    compare && !pair ? h('p', 'Choose a second element. The first stays pinned.') : null,
    h('div', { class: 'pt-models' }, selected.map(s => h('div', { key: s }, [
      h('strong', elements[s].name + ' (' + s + ')'),
      shellModel(s),
      ionSummary(s),
      pair && removable ? h('button', { type: 'button', class: 'quiet-button', onClick: () => remove(s),
        'aria-label': 'Remove ' + elements[s].name }, 'Remove') : null,
    ]))),
    h('p', { class: 'pt-note' }, 'Neutral atoms · The colored ring marks the outer shell. Dots represent electrons, not fixed paths.'),
    h('table', { class: 'pt-facts', 'aria-label': 'Element properties' }, [
      h('thead', h('tr', [h('th', 'Property'), ...selected.map(s => h('th', { key: s, scope: 'col', class: 'pt-fact-value' }, s))])),
      h('tbody', facts.map(([name, value, hint]) => h('tr', [
        h('th', { scope: 'row' }, hint ? [h('details', [
          h('summary', name), h('p', hint),
        ])] : name), ...selected.map(s => h('td', { key: s, class: 'pt-fact-value' }, value(s))),
      ]))),
    ]),
    h('details', [
      h('summary', 'Reading these values'),
      h('p', 'Atomic number counts protons. A neutral atom has the same number of electrons. Subtract protons from the isotope mass number to count neutrons.'),
      h('p', 'Atomic weight usually averages naturally occurring isotopes. For elements without a standard weight, the table lists a reference isotope mass.'),
      h('p', 'In 2p5, the first number is the shell, p is the subshell and 5 counts electrons. Brackets stand for the electron configuration of a noble gas.'),
      h('p', 'Values come from the PubChem Periodic Table and NIST isotopic compositions. Superheavy element properties may be predictions. Unknown means no value is listed.'),
    ]),
  ];
}
