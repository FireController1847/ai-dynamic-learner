import { elements, type ElementSymbol } from './elements.ts';
import { location } from './layout.ts';
import { properties } from './reference.ts';

export const symbols = Object.keys(elements) as ElementSymbol[];
export const positions = new Map(symbols.map(s => [s, location(s)]));

export const familyColors = {
  'Alkali Metal': '#f5a0a6', 'Alkaline Earth Metal': '#b9adf2', 'Transition Metal': '#91c5f3',
  'Post-Transition Metal': '#95dca2', Metalloid: '#cbdc87', Nonmetal: '#f9e784', Halogen: '#eeaedc',
  'Noble Gas': '#f8c08a', Lanthanide: '#84dce9', Actinide: '#8ed9c5',
};

export const metrics = {
  electronegativity: ['Electronegativity', 'Pauling', 'Attraction for shared electrons. Generally increases toward the upper right, especially near fluorine.'],
  radius: ['Atomic radius', 'pm', 'Van der Waals radius estimates atomic size. Atoms generally grow down a group as shells are added. Across a period the increasing nuclear charge usually pulls electrons closer.'],
  ionization: ['First ionization energy', 'eV', 'Energy needed to remove one electron from a neutral gas atom. Generally increases up and to the right.'],
  affinity: ['Electron affinity', 'eV', 'Energy released when a neutral gas atom gains an electron. Halogens tend to release a lot of energy.'],
  density: ['Density', 'g/cm³', 'Mass per unit volume. Compare elements in the same phase because gases are much less dense than solids.'],
  melting: ['Melting point', 'K', 'Temperature where solid and liquid coexist. Pressure matters, particularly for carbon and helium.'],
  boiling: ['Boiling point', 'K', 'Temperature where vapor pressure equals the surrounding pressure. Strong attractions generally raise the boiling point.'],
  discovery: ['Discovery year', '', 'Earlier discoveries appear at the low end of the scale. Elements known in antiquity have a separate label.'],
} as const;
export type Metric = keyof typeof metrics;
export const metricKeys = Object.keys(metrics) as Metric[];
export const categories = {
  family: ['Chemical family', 'Families share chemical behavior. Select a group number or family to highlight related elements.'],
  state: ['Physical state', 'Standard state near room temperature. Some superheavy elements have only predicted states.'],
  kind: ['Metal classification', 'Metals tend to conduct electricity. Metalloids have a mixture of metallic and nonmetallic properties.'],
  outer: ['Outer-shell electrons', 'Count in the outermost occupied shell of a neutral atom. For main-group atoms these are the valence electrons. Transition metals can also use inner electrons.'],
  block: ['Electron block', 'The subshell associated with this region of the table. Helium is in the s block. The two detached rows are shown as the f block.'],
  stability: ['Radioactivity', 'Stable means at least one stable isotope is known. Other isotopes of that element can still be radioactive.'],
} as const;
export type Mode = keyof typeof categories | Metric;
export const modes = [...Object.keys(categories) as (keyof typeof categories)[], ...metricKeys];
export function isMetric(mode: Mode): mode is Metric { return Object.hasOwn(metrics, mode); }
export const title = (mode: Mode) => isMetric(mode) ? metrics[mode][0] : categories[mode][0];
export const explanation = (mode: Mode) => isMetric(mode) ? metrics[mode][2] : categories[mode][1];

export function classification(s: ElementSymbol) {
  const family = elements[s].family;
  if (family === 'Metalloid') return family;
  return ['Halogen', 'Nonmetal', 'Noble Gas'].includes(family) ? 'Nonmetal' : 'Metal';
}

export function label(s: ElementSymbol, mode: Mode): string {
  const { family, number, shells } = elements[s];
  const { group } = positions.get(s)!;
  switch (mode) {
    case 'family': return family;
    case 'kind': return classification(s);
    case 'state': return properties[s].state;
    case 'outer': return String(shells.at(-1));
    case 'block': return !group ? 'f' : group <= 2 || s === 'He' ? 's' : group >= 13 ? 'p' : 'd';
    case 'stability': return number === 43 || number === 61 || number > 82 ? 'Radioactive only' : 'Stable isotope';
    default: return String(properties[s][mode] ?? (mode === 'discovery' ? 'Ancient' : 'Unknown'));
  }
}

export const missingColor = '#dfe3e9';
const palette = ['#91c5f3', '#f8b97d', '#95dca2', '#eea6cf', '#b9adf2', '#f9e784', '#7cdedb', '#d9af91', '#c7d986'];

export function makeScale(mode: Mode) {
  if (!isMetric(mode)) {
    const entries = [...new Set(symbols.map(s => label(s, mode)))].sort();
    const legend = new Map(entries.map((key, i) => [key, mode === 'family'
      ? familyColors[key as keyof typeof familyColors] : palette[i % palette.length]]));
    return { legend, color: (s: ElementSymbol) => legend.get(label(s, mode))! };
  }
  const values = symbols.map(s => properties[s][mode]).filter(v => v !== null);
  const min = Math.min(...values), max = Math.max(...values);
  const color = (s: ElementSymbol) => {
    const value = properties[s][mode];
    if (value === null) return missingColor;
    const t = (value - min) / (max - min);
    return `hsl(${210 - 190 * t} 85% 71%)`;
  };
  return { min, max, color, missing: values.length < symbols.length };
}

const groups = [
  'Alkali metals readily lose one electron. Hydrogen is a nonmetal with one electron.',
  'Alkaline earth metals often form ions with a 2+ charge.',
  'Scandium and yttrium commonly form 3+ ions. The two inset series are shown separately.',
  'The titanium family often reaches an oxidation state of +4.',
  'Vanadium and its neighbors can use several oxidation states, including +5.',
  'Chromium, molybdenum and tungsten form hard metals and many different compounds.',
  'Manganese and its neighbors show multiple oxidation states, reaching +7.',
  'The iron family includes metals used as catalysts.',
  'The cobalt family includes metals that form coordination compounds.',
  'Nickel, palladium and platinum are widely used as catalysts.',
  'Copper, silver and gold conduct electricity well and have long been used in coins.',
  'Zinc and cadmium commonly form 2+ ions. Mercury is liquid near room temperature.',
  'The boron family has three main-group valence electrons.',
  'The carbon family has four main-group valence electrons and includes silicon.',
  'The nitrogen family has five main-group valence electrons.',
  'The oxygen family, or chalcogens, has six main-group valence electrons.',
  'Halogens have seven valence electrons. Many readily gain one electron.',
  'Noble gases have filled outer shells and generally low reactivity.',
];

export function axisNote(group: number, period: number) {
  if (group) return 'Group ' + group + ' · ' + groups[group - 1];
  if (period) return 'Period ' + period + ' · This row starts filling shell ' + period +
    '. Atomic number increases from left to right.' + (period >= 6 ? ' The highlighted inset row belongs to this period.' : '');
  return '';
}
