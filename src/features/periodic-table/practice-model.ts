import { isRecord } from '../../core/validation.ts';
import { elements, type ElementSymbol } from './elements.ts';
import { familyColors, positions, symbols } from './properties.ts';

export const fields = {
  number: 'Atomic number', weight: 'Atomic weight', symbol: 'Symbol', name: 'Name', family: 'Chemical family',
};
export type Field = keyof typeof fields;
export const fieldKeys = Object.keys(fields) as Field[];
export const scopes = ['First 20', 'All elements', 'Groups', 'Periods', 'Families', 'Custom'] as const;
export const methods = ['Type', 'Multiple choice', 'Drag and drop'] as const;
export const amounts = [25, 50, 75, 100];
export const groups = Array.from({ length: 18 }, (_, i) => String(i + 1));
export const periods = groups.slice(0, 7);
export const families = Object.keys(familyColors);
export type Mode = 'Learn' | 'Test';
export interface Settings {
  scope: typeof scopes[number];
  groups: string[];
  periods: string[];
  families: string[];
  custom: ElementSymbol[];
  fields: Field[];
  amount: number;
  method: typeof methods[number];
  guided: boolean;
  colors: boolean;
  minutes: number;
}
export function defaults(): Settings {
  return { scope: 'First 20', groups: ['1'], periods: ['2'], families: ['Noble Gas'], custom: [],
    fields: ['symbol'], amount: 100, method: 'Type', guided: false, colors: true, minutes: 0 };
}

export function pool(options: Settings) {
  return symbols.filter(s => {
    const { group, period } = positions.get(s)!;
    switch (options.scope) {
      case 'First 20': return elements[s].number <= 20;
      case 'All elements': return true;
      case 'Groups': return options.groups.includes(String(group));
      case 'Periods': return options.periods.includes(String(period));
      case 'Families': return options.families.includes(elements[s].family);
      case 'Custom': return options.custom.includes(s);
    }
  });
}

export function answer(s: ElementSymbol, field: Field) {
  return field === 'symbol' ? s : String(elements[s][field]);
}

export interface Blank {
  symbol: ElementSymbol;
  field: Field;
  input: string;
  solved: boolean;
  missed: boolean;
  hint: boolean;
}

export function correct(item: Blank) {
  const expected = answer(item.symbol, item.field);
  const text = item.input.trim();
  if (!text) return false;
  if (item.field === 'weight') return /^\d+(?:\.\d+)?$/.test(text) && Math.abs(Number(text) - Number(expected)) <= 0.01000001;
  if (item.field === 'symbol') return text === expected;
  const normalize = (value: string) => value.toLowerCase().replace(/[-\s]+/g, ' ');
  const aliases: Record<string, string> = { aluminium: 'Aluminum', caesium: 'Cesium', sulphur: 'Sulfur' };
  return normalize(text) === normalize(expected) || aliases[text.toLowerCase()] === expected;
}

export function shuffled<T>(values: readonly T[]) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; --i) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function questions(options: Settings, subset?: Blank[]): Blank[] {
  const candidates = pool(options);
  const chosen = new Set(shuffled(candidates).slice(0, Math.ceil(candidates.length * options.amount / 100)));
  const pairs = subset ?? candidates.filter(s => chosen.has(s)).flatMap(symbol =>
    fieldKeys.filter(field => options.fields.includes(field)).map(field => ({ symbol, field })));
  return pairs.map(({ symbol, field }) => ({ symbol, field, input: '', solved: false, missed: false, hint: false }));
}

export function choices(item: Blank, count: number) {
  const expected = answer(item.symbol, item.field);
  const alternatives = new Set(symbols.map(s => answer(s, item.field)));
  alternatives.delete(expected);
  return shuffled([expected, ...shuffled([...alternatives]).slice(0, count - 1)]);
}

export function locationText(s: ElementSymbol) {
  const { period, group } = positions.get(s)!;
  return group ? `Period ${period}, group ${group}` : `Period ${period}, inset column ${elements[s].number - (period === 6 ? 56 : 88)}`;
}

export function hintFor(item: Blank) {
  const text = answer(item.symbol, item.field);
  if (item.field === 'number') return 'Between ' + Math.max(1, Number(text) - 2) + ' and ' + (Number(text) + 2);
  if (item.field === 'weight') return 'About ' + Math.round(Number(text)) + ' u';
  return text.length === 1 ? 'One letter · ' + elements[item.symbol].name.slice(0, 2) + '…'
    : `Starts with ${text[0]} · ${text.length} characters`;
}

export interface Progress { right: number; total: number }
export type History = Partial<Record<ElementSymbol, Progress>>;
const key = 'dynamic-learner.ui.periodic-table.practice.v1';

function member<T>(allowed: readonly T[], value: unknown): value is T {
  return allowed.some(item => item === value);
}
function subset<T>(allowed: readonly T[], value: unknown): value is T[] {
  return Array.isArray(value) && value.length <= allowed.length && new Set(value).size === value.length &&
    value.every((v: unknown) => member(allowed, v));
}
function validSettings(o: unknown): o is Settings {
  return isRecord(o) && member(scopes, o.scope) && subset(groups, o.groups) && subset(periods, o.periods) &&
    subset(families, o.families) && subset(symbols, o.custom) && subset(fieldKeys, o.fields) && o.fields.length > 0 &&
    member(amounts, o.amount) && member(methods, o.method) && typeof o.guided === 'boolean' && typeof o.colors === 'boolean' &&
    typeof o.minutes === 'number' && Number.isInteger(o.minutes) && o.minutes >= 0 && o.minutes <= 180;
}

export function loadPractice() {
  const history: History = {};
  let settings = defaults();
  let warning = '';
  try {
    const text = localStorage.getItem(key);
    if (text) {
      const data: unknown = text.length < 32000 ? JSON.parse(text) : null;
      if (!isRecord(data) || !validSettings(data.settings) || !isRecord(data.history)) throw new Error();
      settings = data.settings;
      for (const s of symbols) {
        const entry = data.history[s];
        if (isRecord(entry) && typeof entry.right === 'number' && typeof entry.total === 'number' &&
          Number.isSafeInteger(entry.right) && Number.isSafeInteger(entry.total) &&
          entry.right >= 0 && entry.total >= entry.right && entry.total > 0) {
          history[s] = { right: entry.right, total: entry.total };
        }
      }
    }
  } catch { warning = 'Could not read local practice history.'; }
  return { settings, history, warning };
}

export function savePractice(settings: Settings, history: History) {
  try {
    localStorage.setItem(key, JSON.stringify({ settings, history }));
    return '';
  } catch { return 'Could not save practice settings and progress on this browser.'; }
}

export interface PausedRound {
  mode: Mode;
  settings: Settings;
  items: Blank[];
  current: number;
  banks: string[][];
}

const pausedKey = 'dynamic-learner.ui.periodic-table.paused.v1';

export function saveRound(round: PausedRound | null) {
  try {
    if (round) localStorage.setItem(pausedKey, JSON.stringify(round));
    else localStorage.removeItem(pausedKey);
    return true;
  } catch { return false; }
}

export function loadRound(): PausedRound | null {
  try {
    const text = localStorage.getItem(pausedKey);
    if (!text || text.length > 512000) return null;
    const data: unknown = JSON.parse(text);
    if (!isRecord(data) || (data.mode !== 'Learn' && data.mode !== 'Test') || !validSettings(data.settings) ||
      (data.mode === 'Test' && data.settings.minutes !== 0) || !Array.isArray(data.items) ||
      !data.items.length || data.items.length > symbols.length * fieldKeys.length ||
      !Array.isArray(data.banks) || typeof data.current !== 'number' || !Number.isInteger(data.current)) return null;
    const allowed = new Set(pool(data.settings));
    const items: Blank[] = [];
    const banks: string[][] = [];
    const seen = new Set<string>();
    for (const b of data.items as unknown[]) {
      if (!isRecord(b) || !member(symbols, b.symbol) || !allowed.has(b.symbol) ||
        !member(data.settings.fields, b.field) || typeof b.input !== 'string' || b.input.length > 64 ||
        typeof b.solved !== 'boolean' || typeof b.missed !== 'boolean' || typeof b.hint !== 'boolean') return null;
      const id = b.symbol + ':' + b.field;
      if (seen.has(id)) return null;
      seen.add(id);
      const blank = { symbol: b.symbol, field: b.field, input: b.input, solved: b.solved, missed: b.missed, hint: b.hint };
      if ((blank.solved && !correct(blank)) || (data.mode === 'Test' && (blank.solved || blank.missed || blank.hint))) return null;
      if (data.settings.method !== 'Type') {
        const bank: unknown = data.banks[items.length];
        const values = symbols.map(s => answer(s, blank.field));
        if (!subset(values, bank) || bank.length !== (data.settings.method === 'Multiple choice' ? 4 : 8) ||
          !bank.includes(answer(blank.symbol, blank.field)) || (blank.input && !bank.includes(blank.input))) return null;
        banks.push(bank);
      }
      items.push(blank);
    }
    if (!items[data.current] || items[data.current].solved) return null;
    return { mode: data.mode, settings: data.settings, current: data.current, items, banks };
  } catch { return null; }
}
