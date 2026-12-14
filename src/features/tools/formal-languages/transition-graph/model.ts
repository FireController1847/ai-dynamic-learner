import { isRecord } from '../../../../core/validation.ts';
import { isValidId } from '../../../../core/ids.ts';
import { WIDTH, HEIGHT, MAX_STATES, MAX_SYMBOLS, MAX_WORD, validSymbol, hasOnly, coord, type GraphData } from '../shared/graph-model.ts';

export const MAX_LABEL = 64;
export const MAX_EDGES = 1024;
export interface TransitionGraphModel extends GraphData {
  starts: string[];
  word: string;
}
export function emptyTransitionGraph(): TransitionGraphModel {
  return { states: [], starts: [], transitions: [], word: '' };
}
export function transitionGraphIsEmpty(value: unknown): boolean {
  return isRecord(value) && Array.isArray(value.states) && !value.states.length &&
    Array.isArray(value.starts) && !value.starts.length && Array.isArray(value.transitions) &&
    !value.transitions.length && value.word === '';
}
export function validLabel(value: unknown): value is string {
  return typeof value === 'string' && [...value].length <= MAX_LABEL && [...value].every(validSymbol);
}
export function normalizeLabel(value: string): string {
  return value === 'Λ' || value === 'ʌ' ? '' : value;
}
export function validateTransitionGraph(value: unknown): asserts value is TransitionGraphModel {
  if (!isRecord(value) || !hasOnly(value, ['states', 'starts', 'transitions', 'word']) ||
      !Array.isArray(value.states) || value.states.length > MAX_STATES ||
      !Array.isArray(value.starts) || value.starts.length > MAX_STATES ||
      !Array.isArray(value.transitions) || value.transitions.length > MAX_EDGES ||
      typeof value.word !== 'string' || value.word.length > MAX_WORD) throw new Error('Invalid Transition Graph workspace.');
  const ids = new Set<string>(), names = new Set<string>();
  for (const state of value.states) {
    if (!isRecord(state) || !hasOnly(state, ['id', 'name', 'x', 'y', 'final']) || !isValidId(state.id) ||
        typeof state.name !== 'string' || !state.name.trim() || state.name.length > 24 ||
        !coord(state.x, WIDTH) || !coord(state.y, HEIGHT) || typeof state.final !== 'boolean' ||
        ids.has(state.id) || names.has(state.name)) throw new Error('Invalid or duplicate state.');
    ids.add(state.id); names.add(state.name);
  }
  if (value.starts.some(id => typeof id !== 'string' || !ids.has(id)) ||
      new Set(value.starts).size !== value.starts.length || (ids.size > 0 && !value.starts.length)) {
    throw new Error('A nonempty graph must have at least one valid start state.');
  }
  const keys = new Set<string>(), alphabet = new Set<string>();
  for (const edge of value.transitions) {
    if (!isRecord(edge) || !hasOnly(edge, ['from', 'to', 'symbol']) ||
        typeof edge.from !== 'string' || !ids.has(edge.from) ||
        typeof edge.to !== 'string' || !ids.has(edge.to) || !validLabel(edge.symbol)) throw new Error('Invalid transition.');
    const key = JSON.stringify([edge.from, edge.to, edge.symbol]);
    if (keys.has(key)) throw new Error('Duplicate transition.');
    keys.add(key);
    for (const symbol of edge.symbol) alphabet.add(symbol);
  }
  if (alphabet.size > MAX_SYMBOLS) throw new Error('Too many alphabet symbols.');
}
export function exportTransitionGraph(model: TransitionGraphModel): string {
  return JSON.stringify({ format: 'dynamic-learner-transition-graph', version: 1, state: model }, null, 2);
}
export function importTransitionGraph(text: string): TransitionGraphModel {
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new Error('This file is not valid JSON.'); }
  if (!isRecord(value) || !hasOnly(value, ['format', 'version', 'state']) ||
      value.format !== 'dynamic-learner-transition-graph' || value.version !== 1) throw new Error('This is not a supported Transition Graph export.');
  validateTransitionGraph(value.state);
  return value.state;
}
