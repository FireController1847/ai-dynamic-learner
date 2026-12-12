import { isRecord } from '../../core/validation.ts';
import { isValidId } from '../../core/ids.ts';

export const WIDTH = 1440;
export const HEIGHT = 960;
export const GRID = 24;
export const MAX_STATES = 64;
export const MAX_SYMBOLS = 16;
export const MAX_WORD = 512;
export const STATE_RADIUS = 30;
export interface Point { x: number; y: number }
export interface State extends Point { id: string; name: string; final: boolean }
export interface Transition { from: string; to: string; symbol: string }
export interface FiniteAutomataModel {
  states: State[];
  start: string | null;
  transitions: Transition[];
  word: string;
}
export function emptyFiniteAutomata(): FiniteAutomataModel {
  return { states: [], start: null, transitions: [], word: '' };
}
export function finiteAutomataIsEmpty(value: unknown): boolean {
  return isRecord(value) && Array.isArray(value.states) && !value.states.length &&
    value.start === null && Array.isArray(value.transitions) && !value.transitions.length && value.word === '';
}
export const validSymbol = (value: unknown): value is string => typeof value === 'string' &&
  /^[\p{L}\p{N}]$/u.test(value) && value !== 'Λ' && value !== 'ʌ';
const hasOnly = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).every(key => keys.includes(key));
const coord = (value: unknown, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= STATE_RADIUS && value <= max - STATE_RADIUS;
export function validateFiniteAutomata(value: unknown): asserts value is FiniteAutomataModel {
  if (!isRecord(value) || !hasOnly(value, ['states', 'start', 'transitions', 'word']) ||
      !Array.isArray(value.states) || value.states.length > MAX_STATES ||
      !Array.isArray(value.transitions) || value.transitions.length > MAX_STATES * MAX_SYMBOLS ||
      typeof value.word !== 'string' || value.word.length > MAX_WORD) throw new Error('Invalid Finite Automata workspace.');
  const ids = new Set<string>(), names = new Set<string>();
  for (const state of value.states) {
    if (!isRecord(state) || !hasOnly(state, ['id', 'name', 'x', 'y', 'final']) || !isValidId(state.id) ||
        typeof state.name !== 'string' || !state.name.trim() || state.name.length > 24 ||
        !coord(state.x, WIDTH) || !coord(state.y, HEIGHT) || typeof state.final !== 'boolean' ||
        ids.has(state.id) || names.has(state.name)) throw new Error('Invalid or duplicate state.');
    ids.add(state.id); names.add(state.name);
  }
  if (ids.size ? typeof value.start !== 'string' || !ids.has(value.start) : value.start !== null) {
    throw new Error('A nonempty automaton must have exactly one start state.');
  }
  const keys = new Set<string>(), symbols = new Set<string>();
  for (const edge of value.transitions) {
    if (!isRecord(edge) || !hasOnly(edge, ['from', 'to', 'symbol']) ||
        typeof edge.from !== 'string' || !ids.has(edge.from) ||
        typeof edge.to !== 'string' || !ids.has(edge.to) || !validSymbol(edge.symbol)) {
      throw new Error('Invalid transition.');
    }
    const key = JSON.stringify([edge.from, edge.symbol]);
    if (keys.has(key)) throw new Error('A state cannot have two destinations for the same symbol.');
    keys.add(key); symbols.add(edge.symbol);
  }
  if (symbols.size > MAX_SYMBOLS) throw new Error('Too many alphabet symbols.');
}
export function exportFiniteAutomata(model: FiniteAutomataModel): string {
  return JSON.stringify({ format: 'dynamic-learner-finite-automata', version: 1, state: model }, null, 2);
}
export function importFiniteAutomata(text: string): FiniteAutomataModel {
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new Error('This file is not valid JSON.'); }
  if (!isRecord(value) || !hasOnly(value, ['format', 'version', 'state']) ||
      value.format !== 'dynamic-learner-finite-automata' || value.version !== 1) {
    throw new Error('This is not a supported Finite Automata export.');
  }
  validateFiniteAutomata(value.state);
  return value.state;
}
