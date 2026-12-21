import { isRecord } from '../../../../core/validation.ts';
import { isValidId } from '../../../../core/ids.ts';

import { MAX_STATES, MAX_SYMBOLS, MAX_WORD, WIDTH, HEIGHT, validSymbol, hasOnly, coord, type State, type Transition } from '../shared/graph-model.ts';
import { emptyTransitionGraph, transitionGraphIsEmpty, validateTransitionGraph, type TransitionGraphModel } from '../transition-graph/model.ts';
export * from '../shared/graph-model.ts';

export const automataModes = ['fa', 'tg'] as const;
export type AutomataMode = typeof automataModes[number];

export interface FiniteAutomataModel {
  states: State[];
  start: string | null;
  transitions: Transition[];
  word: string;
}

export interface AutomataModel {
  mode: AutomataMode;
  variants: {
    fa: FiniteAutomataModel;
    tg: TransitionGraphModel;
  };
}

export function emptyAutomata(): AutomataModel {
  return { mode: 'fa', variants: { fa: emptyFiniteAutomata(), tg: emptyTransitionGraph() } };
}
export function automataIsEmpty(value: unknown): boolean {
  if (isRecord(value) && Object.hasOwn(value, 'variants')) {
    return isRecord(value.variants) && finiteAutomataIsEmpty(value.variants.fa) && transitionGraphIsEmpty(value.variants.tg);
  }
  return finiteAutomataIsEmpty(value);
}
export function validateAutomata(value: unknown): asserts value is AutomataModel {
  if (!isRecord(value) || !hasOnly(value, ['mode', 'variants']) ||
      !automataModes.includes(value.mode as AutomataMode) ||
      !isRecord(value.variants) || !hasOnly(value.variants, ['fa', 'tg'])) {
    throw new Error('Invalid Finite Automata workspace.');
  }
  validateFiniteAutomata(value.variants.fa);
  validateTransitionGraph(value.variants.tg);
}
export function emptyFiniteAutomata(): FiniteAutomataModel {
  return { states: [], start: null, transitions: [], word: '' };
}
export function finiteAutomataIsEmpty(value: unknown): boolean {
  return isRecord(value) && Array.isArray(value.states) && !value.states.length &&
    value.start === null && Array.isArray(value.transitions) && !value.transitions.length && value.word === '';
}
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
