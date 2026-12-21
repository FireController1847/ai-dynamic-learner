import { elements, type ChemicalElement, type ElementSymbol } from '../periodic-table/elements.ts';

export interface AtomState {
  protons: number;
  neutrons: number;
  shells: number[];
}

export interface CompoundAtom {
  id: string;
  atom: AtomState;
}

export type ViewMode = 'bohr' | 'lewis' | 'text';

export interface ElementEntry {
  symbol: ElementSymbol;
  element: ChemicalElement;
}

export const MIN_PROTONS = 0;
export const MAX_PROTONS = 200;
export const MAX_NEUTRONS = 300;
export const MAX_ELECTRONS = 300;
export const MIN_SHELLS = 1;
export const MAX_SHELLS = 10;
export const MAX_COMPOUND_ATOMS = 8;

export const elementEntries: readonly ElementEntry[] = (Object.entries(elements) as [ElementSymbol, ChemicalElement][])
  .map(([symbol, element]) => ({ symbol, element }))
  .sort((a, b) => a.element.number - b.element.number);

const byNumber = new Map(elementEntries.map(entry => [entry.element.number, entry]));

export function elementForProtons(protons: number): ElementEntry | null {
  return byNumber.get(protons) ?? null;
}

export function neutralAtom(symbol: ElementSymbol): AtomState {
  const element = elements[symbol];
  const mass = Math.round(Number(element.weight));
  return {
    protons: element.number,
    neutrons: Math.max(0, mass - element.number),
    shells: [...element.shells],
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function totalElectrons(atom: AtomState): number {
  return atom.shells.reduce((sum, count) => sum + count, 0);
}

export function outerShellIndex(atom: AtomState): number {
  return Math.max(0, atom.shells.length - 1);
}

export function valenceElectrons(atom: AtomState): number {
  return atom.shells[outerShellIndex(atom)] ?? 0;
}

export function chargeOf(atom: AtomState): number {
  return atom.protons - totalElectrons(atom);
}

export function massNumberOf(atom: AtomState): number {
  return atom.protons + atom.neutrons;
}

// Adjust total electrons while preserving the user's shell structure.
// Added electrons enter the outermost ring; removals come from the outside in.
export function withElectrons(atom: AtomState, target: number): AtomState {
  const desired = clamp(Math.round(target), 0, MAX_ELECTRONS);
  const shells = atom.shells.length > 0 ? [...atom.shells] : [0];
  const current = totalElectrons(atom);

  if (desired > current) {
    shells[shells.length - 1] += desired - current;
  } else if (desired < current) {
    let remaining = current - desired;
    for (let index = shells.length - 1; index >= 0 && remaining > 0; index -= 1) {
      const amount = Math.min(shells[index], remaining);
      shells[index] -= amount;
      remaining -= amount;
    }
  }

  return { ...atom, shells };
}

export function setCharge(atom: AtomState, charge: number): AtomState {
  return withElectrons(atom, atom.protons - charge);
}

export function resizeShells(atom: AtomState, count: number): AtomState {
  const desired = clamp(Math.round(count), MIN_SHELLS, MAX_SHELLS);
  if (desired === atom.shells.length) return atom;
  if (desired > atom.shells.length) {
    return { ...atom, shells: [...atom.shells, ...Array<number>(desired - atom.shells.length).fill(0)] };
  }
  return { ...atom, shells: atom.shells.slice(0, desired) };
}

export function addElectron(atom: AtomState, shellIndex: number): AtomState {
  if (shellIndex < 0 || shellIndex >= atom.shells.length || totalElectrons(atom) >= MAX_ELECTRONS) return atom;
  return {
    ...atom,
    shells: atom.shells.map((count, index) => index === shellIndex ? count + 1 : count),
  };
}

export function removeElectron(atom: AtomState, shellIndex: number): AtomState {
  if (shellIndex < 0 || shellIndex >= atom.shells.length || atom.shells[shellIndex] <= 0) return atom;
  return {
    ...atom,
    shells: atom.shells.map((count, index) => index === shellIndex ? count - 1 : count),
  };
}

export function moveElectron(atom: AtomState, fromShell: number, toShell: number): AtomState {
  if (fromShell === toShell || fromShell < 0 || fromShell >= atom.shells.length ||
      toShell < 0 || toShell >= atom.shells.length || atom.shells[fromShell] <= 0) return atom;
  return {
    ...atom,
    shells: atom.shells.map((count, index) => {
      if (index === fromShell) return count - 1;
      if (index === toShell) return count + 1;
      return count;
    }),
  };
}

const superscripts = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];
const subscripts = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];

function superscript(value: number): string {
  return String(value).split('').map(digit => superscripts[Number(digit)] ?? digit).join('');
}

function subscript(value: number): string {
  return String(value).split('').map(digit => subscripts[Number(digit)] ?? digit).join('');
}

const SHELL_LETTERS = ['K', 'L', 'M', 'N', 'O', 'P', 'Q'];

export function shellName(shellIndex: number): string {
  const letter = SHELL_LETTERS[shellIndex];
  return letter ? `${letter} shell` : `Shell ${shellIndex + 1}`;
}

export function shellCapacity(shellIndex: number): number {
  const n = shellIndex + 1;
  return 2 * n * n;
}

export function chargeText(charge: number): string {
  return charge === 0 ? 'Neutral' : `${charge > 0 ? '+' : '−'}${Math.abs(charge)}`;
}

export function ionChargeSuperscript(charge: number): string {
  if (charge === 0) return '';
  const sign = charge > 0 ? '⁺' : '⁻';
  return Math.abs(charge) === 1 ? sign : `${superscript(Math.abs(charge))}${sign}`;
}

export function ionNotation(symbol: string, charge: number): string {
  return `${symbol}${ionChargeSuperscript(charge)}`;
}

export function symbolForAtom(atom: AtomState): string {
  return elementForProtons(atom.protons)?.symbol ?? 'X';
}

export function compoundCharge(items: readonly CompoundAtom[]): number {
  return items.reduce((sum, item) => sum + chargeOf(item.atom), 0);
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const temp = y;
    y = x % y;
    x = temp;
  }
  return x || 1;
}

export interface CompoundFormulaInfo {
  formula: string;
  ionFormula: string;
  reduced: boolean;
  rawRatio: string;
  balanced: boolean;
}

export function compoundIonFormula(items: readonly CompoundAtom[]): string {
  if (!items.length) return '—';
  // Group identical (symbol, charge) ions so four Cl⁻ render as Cl₄⁻ instead of Cl⁻Cl⁻Cl⁻Cl⁻.
  const groups = new Map<string, { symbol: string; charge: number; count: number; firstIndex: number }>();
  items.forEach((item, index) => {
    const symbol = symbolForAtom(item.atom);
    const charge = chargeOf(item.atom);
    const key = `${symbol}|${charge}`;
    const existing = groups.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      groups.set(key, { symbol, charge, count: 1, firstIndex: index });
    }
  });
  return [...groups.values()]
    .sort((a, b) => a.firstIndex - b.firstIndex)
    .map(group => {
      const countText = group.count > 1 ? subscript(group.count) : '';
      return `${group.symbol}${countText}${ionChargeSuperscript(group.charge)}`;
    })
    .join('');
}

export function compoundFormula(items: readonly CompoundAtom[]): CompoundFormulaInfo {
  if (!items.length) return { formula: '—', ionFormula: '—', reduced: true, rawRatio: '—', balanced: false };
  const net = compoundCharge(items);
  const ionFormula = compoundIonFormula(items);
  const counts = new Map<string, { count: number; chargeSum: number; firstIndex: number }>();

  items.forEach((item, index) => {
    const sym = symbolForAtom(item.atom);
    const ch = chargeOf(item.atom);
    const existing = counts.get(sym);
    if (existing) {
      existing.count += 1;
      existing.chargeSum += ch;
    } else {
      counts.set(sym, { count: 1, chargeSum: ch, firstIndex: index });
    }
  });

  // Order cations before anions, then neutral atoms, preserving insertion order within groups.
  const ordered = [...counts.entries()].sort(([, a], [, b]) => {
    const rank = (entry: { chargeSum: number }) => entry.chargeSum > 0 ? 0 : entry.chargeSum < 0 ? 1 : 2;
    return rank(a) - rank(b) || a.firstIndex - b.firstIndex;
  });

  const rawRatio = ordered
    .map(([sym, entry]) => entry.count > 1 ? `${sym}${subscript(entry.count)}` : sym)
    .join('');

  if (ordered.length === 1) {
    const [sym, entry] = ordered[0];
    const singleNotation = entry.count === 1
      ? ionNotation(sym, entry.chargeSum)
      : rawRatio;
    return { formula: singleNotation, ionFormula, reduced: true, rawRatio: singleNotation, balanced: net === 0 };
  }

  const divisor = ordered.reduce((acc, [, entry]) => gcd(acc, entry.count), ordered[0][1].count);
  const reducedFormula = ordered
    .map(([sym, entry]) => {
      const reducedCount = entry.count / divisor;
      return reducedCount > 1 ? `${sym}${subscript(reducedCount)}` : sym;
    })
    .join('');

  return {
    formula: net === 0 ? reducedFormula : rawRatio,
    ionFormula,
    reduced: divisor === 1,
    rawRatio,
    balanced: net === 0,
  };
}

let nextIdCounter = 1;
export function createAtomId(): string {
  nextIdCounter += 1;
  return `atom-${nextIdCounter}`;
}

export function defaultCompound(): CompoundAtom[] {
  return [
    { id: 'atom-na', atom: neutralAtom('Na') },
  ];
}
