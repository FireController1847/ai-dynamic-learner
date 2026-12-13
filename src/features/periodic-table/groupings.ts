import { h } from 'vue';
import { elements, type ElementSymbol } from './elements.ts';
import { classification, familyColors, symbols } from './properties.ts';
import { chargeLabel, monatomicIons, polyatomicIons, type Ion } from './ions.ts';

interface Grouping {
  id: string;
  title: string;
  matches: ReadonlySet<ElementSymbol>;
  ions?: readonly Ion[];
  polyatomic?: boolean;
}
interface GroupingSection { title: string; choices: Grouping[] }
function elementGroup(id: string, title: string, test: (s: ElementSymbol) => boolean): Grouping {
  return { id, title, matches: new Set(symbols.filter(test)) };
}
function ionGroup(id: string, title: string, ions: readonly Ion[], polyatomic = false): Grouping {
  return { id, title, ions, polyatomic, matches: new Set(ions.flatMap(ion => ion.atoms)) };
}
export const groupingSections: GroupingSection[] = [
  { title: 'Element classifications', choices: ['Metal', 'Metalloid', 'Nonmetal'].map(kind =>
    elementGroup('kind-' + kind, kind + 's', s => classification(s) === kind)) },
  { title: 'Chemical families', choices: Object.keys(familyColors).map(family =>
    elementGroup('family-' + family, family, s => elements[s].family === family)) },
  { title: 'Common monatomic ions', choices: [
    ionGroup('mono-all', 'Monatomic ions', monatomicIons),
    ionGroup('mono-positive', 'Monatomic cations (+)', monatomicIons.filter(ion => ion.charge > 0)),
    ionGroup('mono-negative', 'Monatomic anions (−)', monatomicIons.filter(ion => ion.charge < 0)),
    ...[1, 2, 3, 4, -1, -2, -3].map(charge =>
      ionGroup('mono-' + charge, 'Monatomic ' + chargeLabel(charge), monatomicIons.filter(ion => ion.charge === charge))),
  ] },
  { title: 'Common polyatomic ions', choices: [
    ionGroup('poly-all', 'Polyatomic ions', polyatomicIons, true),
    ionGroup('poly-positive', 'Polyatomic cations (+)', polyatomicIons.filter(ion => ion.charge > 0), true),
    ionGroup('poly-negative', 'Polyatomic anions (−)', polyatomicIons.filter(ion => ion.charge < 0), true),
    ...[-1, -2, -3].map(charge =>
      ionGroup('poly-' + charge, 'Polyatomic ' + chargeLabel(charge), polyatomicIons.filter(ion => ion.charge === charge), true)),
  ] },
];
export function findGrouping(id: string) {
  return groupingSections.flatMap(section => section.choices).find(group => group.id === id);
}
export function groupingReference(group: Grouping) {
  if (!group.ions) return h('section', { class: 'pt-grouping-reference' }, [
    h('strong', group.title), h('p', group.matches.size + ' elements in this grouping.'),
  ]);
  return h('section', { class: 'pt-grouping-reference', key: group.id }, [
    h('strong', group.title),
    h('p', group.polyatomic
      ? 'Polyatomic ions contain multiple atoms. Highlighted elements are constituents of these example ions, not ions themselves.'
      : 'Monatomic ions contain one atom. These are common introductory examples; some elements form more than one ion.'),
    h('table', { class: 'pt-ion-table', 'aria-label': group.title }, [
      h('thead', [h('tr', ['Name', 'Symbol/formula', 'Charge'].map(text => h('th', { scope: 'col' }, text)))]),
      h('tbody', group.ions.map(ion => h('tr', { key: ion.formula }, [
        h('td', ion.name), h('td', { class: 'pt-ion-formula' }, [h('strong', ion.formula)]), h('td', chargeLabel(ion.charge)),
      ]))),
    ]),
    h('p', { class: 'pt-note' }, ['Reference: ', h('a', {
      href: 'https://openstax.org/books/chemistry-2e/pages/2-6-ionic-and-molecular-compounds',
      target: '_blank', rel: 'noopener noreferrer',
    }, 'OpenStax Chemistry 2e, §2.6')]),
  ]);
}
