import { exactRecord, type AnswerRule } from '../../../../core/embeds/api.ts';
import { isRecord } from '../../../../core/validation.ts';
import {
  chargeOf, ionNotation, symbolForAtom, defaultCompound, MAX_COMPOUND_ATOMS, MAX_ELECTRONS, MAX_NEUTRONS, MAX_PROTONS, MAX_SHELLS,
  MIN_PROTONS, MIN_SHELLS,
  type CompoundAtom, type ViewMode,
} from './atom-model.ts';

export interface AtomicEditorEditable {
  text: boolean;
  bohr: boolean;
  lewis: boolean;
  element: boolean;
  structure: boolean;
  shells: boolean;
  ions: boolean;
}

export const editableFields: readonly { key: keyof AtomicEditorEditable; label: string }[] = [
  { key: 'text', label: 'Text formula' },
  { key: 'bohr', label: 'Bohr canvas' },
  { key: 'lewis', label: 'Lewis dots' },
  { key: 'element', label: 'Element' },
  { key: 'structure', label: 'Structure (p⁺/n⁰/rings)' },
  { key: 'shells', label: 'Shells' },
  { key: 'ions', label: 'Ions' },
];

export interface AtomicEditorConfig {
  view: ViewMode;
  enabledViews: ViewMode[];
  atoms: CompoundAtom[];
  controls: boolean;
  editable: AtomicEditorEditable;
  expected?: CompoundAtom[];
  matchNeutrons?: boolean;
  matchShells?: boolean;
}

export const VIEW_MODES: readonly ViewMode[] = ['text', 'bohr', 'lewis'];
const EDITABLE_KEYS = editableFields.map(field => field.key);

export function cloneCompound(atoms: readonly CompoundAtom[]): CompoundAtom[] {
  return atoms.map(item => ({
    id: item.id,
    atom: {
      protons: item.atom.protons,
      neutrons: item.atom.neutrons,
      shells: [...item.atom.shells],
    },
  }));
}

export function allEditable(): AtomicEditorEditable {
  return {
    text: true,
    bohr: true,
    lewis: true,
    element: true,
    structure: true,
    shells: true,
    ions: true,
  };
}

export function sectionVisible(config: AtomicEditorConfig, key: keyof AtomicEditorEditable): boolean {
  return key === 'text' || key === 'bohr' || key === 'lewis' ? config.enabledViews.includes(key) : config.controls;
}

export function editableSection(config: AtomicEditorConfig, key: keyof AtomicEditorEditable): boolean {
  return config.editable[key] && sectionVisible(config, key);
}

export function defaults(): AtomicEditorConfig {
  return {
    view: 'bohr',
    enabledViews: [...VIEW_MODES],
    atoms: cloneCompound(defaultCompound()),
    controls: true,
    editable: allEditable(),
  };
}

function isIntInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function parseAtom(raw: unknown): CompoundAtom {
  if (!exactRecord(raw, ['id', 'atom']) || typeof raw.id !== 'string' || !raw.id.trim()) {
    throw new Error('Invalid compound atom entry.');
  }
  const atom = raw.atom;
  if (!exactRecord(atom, ['protons', 'neutrons', 'shells'])) {
    throw new Error('Invalid atom structure.');
  }
  if (!isIntInRange(atom.protons, MIN_PROTONS, MAX_PROTONS)) {
    throw new Error('Proton count out of range.');
  }
  if (!isIntInRange(atom.neutrons, 0, MAX_NEUTRONS)) {
    throw new Error('Neutron count out of range.');
  }
  if (!Array.isArray(atom.shells) || atom.shells.length < MIN_SHELLS || atom.shells.length > MAX_SHELLS) {
    throw new Error('Shell count out of range.');
  }
  let total = 0;
  const shells = atom.shells.map((count: unknown) => {
    if (!isIntInRange(count, 0, MAX_ELECTRONS)) {
      throw new Error('Shell electron count out of range.');
    }
    total += count;
    return count;
  });
  if (total > MAX_ELECTRONS) {
    throw new Error('Total electron count out of range.');
  }
  return {
    id: raw.id.trim(),
    atom: { protons: atom.protons, neutrons: atom.neutrons, shells },
  };
}

function parseEditable(raw: unknown): AtomicEditorEditable {
  if (!exactRecord(raw, EDITABLE_KEYS)) {
    throw new Error('Invalid Atomic Editor editable options.');
  }
  for (const key of EDITABLE_KEYS) {
    if (typeof raw[key] !== 'boolean') {
      throw new Error('Invalid Atomic Editor editable option.');
    }
  }
  return {
    text: raw.text as boolean,
    bohr: raw.bohr as boolean,
    lewis: raw.lewis as boolean,
    element: raw.element as boolean,
    structure: raw.structure as boolean,
    shells: raw.shells as boolean,
    ions: raw.ions as boolean,
  };
}

function parseCompound(raw: unknown): CompoundAtom[] {
  if (!Array.isArray(raw)) throw new Error('Invalid compound.');
  if (raw.length < 1 || raw.length > MAX_COMPOUND_ATOMS) {
    throw new Error(`Expected between 1 and ${MAX_COMPOUND_ATOMS} atoms.`);
  }
  const seen = new Set<string>();
  return raw.map(entry => {
    if (!isRecord(entry)) throw new Error('Invalid compound atom entry.');
    const parsed = parseAtom(entry);
    if (seen.has(parsed.id)) throw new Error('Duplicate atom id.');
    seen.add(parsed.id);
    return parsed;
  });
}

export function parseConfig(raw: unknown): AtomicEditorConfig {
  if (!isRecord(raw) ||
      Object.keys(raw).some(key => !['view', 'enabledViews', 'atoms', 'controls', 'editable', 'expected', 'matchNeutrons', 'matchShells'].includes(key)) ||
      !VIEW_MODES.some(mode => mode === raw.view) || typeof raw.controls !== 'boolean' ||
      (raw.matchNeutrons !== undefined && typeof raw.matchNeutrons !== 'boolean') ||
      (raw.matchShells !== undefined && typeof raw.matchShells !== 'boolean')) {
    throw new Error('Invalid Atomic Editor configuration.');
  }
  const requested: unknown = raw.enabledViews === undefined ? VIEW_MODES : raw.enabledViews;
  if (!Array.isArray(requested)) throw new Error('Invalid Atomic Editor views.');
  const enabledViews = VIEW_MODES.filter(mode => requested.includes(mode));
  const view = enabledViews.find(mode => mode === raw.view);
  if (!view || enabledViews.length !== requested.length) {
    throw new Error('Choose unique Atomic Editor views and include the initial view.');
  }
  return {
    view, enabledViews,
    atoms: parseCompound(raw.atoms),
    ...(raw.expected === undefined ? {} : { expected: parseCompound(raw.expected) }),
    matchNeutrons: raw.matchNeutrons ?? false,
    matchShells: raw.matchShells ?? false,
    controls: raw.controls,
    editable: parseEditable(raw.editable),
  };
}

// Local selection IDs are unrelated to the answer and may vary between sessions.
export function encodeCompound(items: readonly CompoundAtom[]): string {
  return JSON.stringify(items.map(({ atom }) => atom));
}

export function decodeCompound(value: string): CompoundAtom[] | undefined {
  if (!value) return undefined;
  try {
    const raw: unknown = JSON.parse(value);
    if (Array.isArray(raw) && raw.length <= MAX_COMPOUND_ATOMS) {
      return parseCompound(raw.map((atom: unknown, i) => ({ id: 'answer-' + i, atom })));
    }
  } catch {
    // Invalid stored answers cannot replace a valid diagram or earn credit.
  }
  return undefined;
}

export function answerRules(config: AtomicEditorConfig): AnswerRule[] {
  if (!config.expected) return [];
  // Sort complete per-atom signatures so duplicates and isotope/charge pairings survive.
  function signature(items: CompoundAtom[]) {
    return items.map(({ atom }) => JSON.stringify([
      atom.protons, chargeOf(atom), config.matchNeutrons && atom.neutrons, config.matchShells && atom.shells,
    ])).sort().join('|');
  }
  const target = signature(config.expected);
  return [{
    id: 'compound', label: 'Compound', input: 'text', maxLength: 1024,
    expected: encodeCompound(config.expected),
    accepts(value) {
      const atoms = decodeCompound(value);
      return !!atoms && signature(atoms) === target;
    },
    format(value) {
      return decodeCompound(value)?.map(({ atom }) => {
        const symbol = symbolForAtom(atom);
        return [
          ionNotation(symbol === 'X' ? 'X(' + atom.protons + 'p)' : symbol, chargeOf(atom)),
          config.matchNeutrons && atom.neutrons + 'n',
          config.matchShells && 'shells [' + atom.shells.join(', ') + ']',
        ].filter(Boolean).join(' ');
      }).join(' · ') ?? 'Invalid compound';
    },
  }];
}
