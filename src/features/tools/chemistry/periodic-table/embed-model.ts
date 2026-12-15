import { isRecord } from '../../../../core/validation.ts';
import { exactRecord, type AnswerRule } from '../../../../core/embeds/api.ts';
import { elements, type ElementSymbol } from './elements.ts';
import { modes, positions, symbols, type Mode } from './properties.ts';
import { ionAnswerRules, parseIonRows, type IonRows } from './ion-assessment.ts';

export const fields = {
  number: 'Atomic number', weight: 'Atomic weight', symbol: 'Symbol', name: 'Name', family: 'Chemical family',
};
export type Field = keyof typeof fields;
export const fieldKeys = Object.keys(fields) as Field[];
type Mask = Partial<Record<Field, 'hidden' | 'answer'>>;

export interface TableConfig {
  property: Mode;
  colors: boolean;
  visible: ElementSymbol[];
  highlighted: ElementSymbol[];
  selected: ElementSymbol[];
  selection: boolean;
  displayControls: boolean;
  navigation: boolean;
  masks: Partial<Record<ElementSymbol, Mask>>;
  ionRows?: IonRows;
}

export function defaults(): TableConfig {
  return { property: 'family', colors: true, visible: [...symbols], highlighted: [], selected: [],
    selection: false, displayControls: false, navigation: true, masks: {} };
}

function member<T extends string>(list: readonly T[], value: unknown): value is T {
  return list.some(item => item === value);
}

function symbolList(raw: unknown, allowed: ElementSymbol[]) {
  if (!Array.isArray(raw) || raw.length > allowed.length || new Set(raw).size !== raw.length) {
    throw new Error('Expected a list of unique elements.');
  }
  return raw.map((item: unknown) => {
    if (!member(allowed, item)) throw new Error('Unknown or unavailable element.');
    return item;
  });
}

export function parseConfig(raw: unknown): TableConfig {
  const keys = Object.keys(defaults());
  if (isRecord(raw) && Object.hasOwn(raw, 'ionRows')) keys.push('ionRows');
  if (!exactRecord(raw, keys) || !member(modes, raw.property) ||
      typeof raw.colors !== 'boolean' || typeof raw.selection !== 'boolean' ||
      typeof raw.displayControls !== 'boolean' || typeof raw.navigation !== 'boolean' || !isRecord(raw.masks)) {
    throw new Error('Invalid Periodic Table configuration.');
  }
  const visible = symbolList(raw.visible, symbols);
  const highlighted = symbolList(raw.highlighted, visible);
  const selected = symbolList(raw.selected, visible);
  if (!visible.length || selected.length > 2) throw new Error('Show at least one element and initially select at most two.');
  const masks: TableConfig['masks'] = {};
  for (const [symbol, values] of Object.entries(raw.masks)) {
    if (!member(visible, symbol) || !isRecord(values) || !Object.keys(values).length) throw new Error('Invalid element mask.');
    const mask: Mask = {};
    for (const [key, value] of Object.entries(values)) {
      if (!member(fieldKeys, key) || (value !== 'hidden' && value !== 'answer')) throw new Error('Invalid masked field.');
      if (key === 'family' && raw.property !== 'family') throw new Error('Family fields require the chemical family display.');
      mask[key] = value;
    }
    masks[symbol] = mask;
  }
  const ionRows = Object.hasOwn(raw, 'ionRows') ? parseIonRows(raw.ionRows) : undefined;
  if (ionRows !== undefined && (Object.keys(masks).length || raw.selection || raw.displayControls || selected.length)) {
    throw new Error('Ion worksheets require no element masks, selection or display controls.');
  }
  // Details and alternate property views would expose the original data.
  if (Object.keys(masks).length && (raw.selection || raw.displayControls || selected.length)) {
    throw new Error('Disable selection and display controls before hiding fields.');
  }
  return { visible, highlighted, selected, masks, property: raw.property, colors: raw.colors,
    selection: raw.selection, displayControls: raw.displayControls, navigation: raw.navigation,
    ...(ionRows !== undefined ? { ionRows } : {}) };
}

function accepts(field: Field, expected: string, input: string) {
  const text = input.trim();
  if (field === 'weight') return /^\d+(?:\.\d+)?$/.test(text) && Math.abs(Number(text) - Number(expected)) <= 0.01000001;
  if (field === 'symbol') return text === expected;
  const normalize = (value: string) => value.toLowerCase().replace(/[-\s]+/g, ' ');
  const aliases: Record<string, string> = { aluminium: 'Aluminum', caesium: 'Cesium', sulphur: 'Sulfur' };
  return normalize(text) === normalize(expected) || aliases[text.toLowerCase()] === expected;
}

export function rule(symbol: ElementSymbol, field: Field): AnswerRule {
  const { period, group } = positions.get(symbol)!;
  const column = group ? 'group ' + group : 'inset column ' + (elements[symbol].number - (period === 6 ? 56 : 88));
  const expected = field === 'symbol' ? symbol : String(elements[symbol][field]);
  return {
    id: symbol + ':' + field, label: `Period ${period}, ${column} · ${fields[field]}`,
    input: field === 'weight' ? 'decimal' : field === 'number' ? 'numeric' : 'text',
    maxLength: 64, expected, accepts: input => accepts(field, expected, input),
  };
}

export function answerRules(config: TableConfig) {
  return config.ionRows !== undefined ? ionAnswerRules(config.ionRows)
    : symbols.flatMap(s => fieldKeys.filter(f => config.masks[s]?.[f] === 'answer').map(f => rule(s, f)));
}
