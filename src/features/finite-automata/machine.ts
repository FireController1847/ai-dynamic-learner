import { createId } from '../../core/ids.ts';
import { GRID, WIDTH, HEIGHT, MAX_STATES, MAX_SYMBOLS, STATE_RADIUS, validSymbol,
  type FiniteAutomataModel, type Point, type State } from './model.ts';

export function alphabetOf(model: FiniteAutomataModel): string[] {
  return [...new Set(model.transitions.map(edge => edge.symbol))].sort();
}
export function targetOf(model: FiniteAutomataModel, from: string, symbol: string): string | undefined {
  return model.transitions.find(edge => edge.from === from && edge.symbol === symbol)?.to;
}
export function setTransition(model: FiniteAutomataModel, from: string, symbol: string, to: string | null): void {
  if (!validSymbol(symbol)) throw new Error('Use one letter or digit; null transitions are not allowed in a DFA.');
  if (!model.states.some(state => state.id === from) || (to !== null && !model.states.some(state => state.id === to))) {
    throw new Error('Select existing states.');
  }
  if (to !== null && !alphabetOf(model).includes(symbol) && alphabetOf(model).length >= MAX_SYMBOLS) {
    throw new Error('The alphabet is limited to ' + MAX_SYMBOLS + ' symbols.');
  }
  const index = model.transitions.findIndex(edge => edge.from === from && edge.symbol === symbol);
  if (to === null) { if (index >= 0) model.transitions.splice(index, 1); }
  else if (index >= 0) model.transitions[index]!.to = to;
  else model.transitions.push({ from, to, symbol });
}
export function removeState(model: FiniteAutomataModel, id: string): void {
  model.transitions = model.transitions.filter(edge => edge.from !== id && edge.to !== id);
  model.states = model.states.filter(state => state.id !== id);
  if (model.start === id) model.start = model.states[0]?.id ?? null;
}
export function snap(point: Point): Point {
  const bound = (n: number, max: number) => Math.max(GRID * 2, Math.min(max - GRID * 2, Math.round(n / GRID) * GRID));
  return { x: bound(point.x, WIDTH), y: bound(point.y, HEIGHT) };
}
export function available(model: FiniteAutomataModel, point: Point, except?: string): boolean {
  return model.states.every(state => state.id === except || Math.hypot(state.x - point.x, state.y - point.y) >= 96);
}
export function moveState(model: FiniteAutomataModel, id: string, point: Point): boolean {
  const state = model.states.find(state => state.id === id);
  const next = snap(point);
  if (!state || !available(model, next, id)) return false;
  Object.assign(state, next);
  return true;
}
export function nextName(model: FiniteAutomataModel): string {
  let index = 0;
  while (model.states.some(state => state.name === 'q' + index)) index++;
  return 'q' + index;
}
export function addState(model: FiniteAutomataModel, point: Point, final = false, name = nextName(model)): State {
  if (model.states.length >= MAX_STATES) throw new Error('The graph is limited to ' + MAX_STATES + ' states.');
  const next = snap(point);
  if (!available(model, next)) throw new Error('Place states at least four grid spaces apart.');
  const state = { id: createId(), name, ...next, final };
  model.states.push(state);
  if (model.start === null) model.start = state.id;
  return state;
}
export function freePoint(model: FiniteAutomataModel): Point | null {
  const points: Point[] = [];
  for (let y = GRID * 4; y < HEIGHT - STATE_RADIUS; y += GRID * 4) {
    for (let x = GRID * 4; x < WIDTH - STATE_RADIUS; x += GRID * 4) points.push({ x, y });
  }
  points.sort((a, b) => Math.hypot(a.x - WIDTH / 2, a.y - HEIGHT / 2) - Math.hypot(b.x - WIDTH / 2, b.y - HEIGHT / 2));
  return points.find(point => available(model, point)) ?? null;
}
export function missingTransitions(model: FiniteAutomataModel): { from: string; symbol: string }[] {
  const alphabet = alphabetOf(model);
  const present = new Set(model.transitions.map(edge => JSON.stringify([edge.from, edge.symbol])));
  return model.states.flatMap(state => alphabet.filter(symbol => !present.has(JSON.stringify([state.id, symbol])))
    .map(symbol => ({ from: state.id, symbol })));
}
export function graphIssues(model: FiniteAutomataModel): string[] {
  if (!model.states.length) return ['Add at least one state.'];
  if (!alphabetOf(model).length) return ['Add a labeled transition to define the alphabet.'];
  return missingTransitions(model).map(({ from, symbol }) =>
    (model.states.find(state => state.id === from)?.name ?? from) + ' has no transition on ' + symbol + '.');
}
export function completeWithSink(model: FiniteAutomataModel): string | null {
  const missing = missingTransitions(model), alphabet = alphabetOf(model);
  if (!missing.length) return null;
  const point = freePoint(model);
  if (!point) throw new Error('There is no room for a sink state.');
  let name = 'sink', index = 1;
  while (model.states.some(state => state.name === name)) name = 'sink' + index++;
  const sink = addState(model, point, false, name);
  for (const edge of missing) setTransition(model, edge.from, edge.symbol, sink.id);
  for (const symbol of alphabet) setTransition(model, sink.id, symbol, sink.id);
  return sink.id;
}
export interface Trace { accepted: boolean; states: string[]; symbols: string[]; error?: string }
export function traceWord(model: FiniteAutomataModel, input: string): Trace {
  const symbols = input === 'Λ' || input === 'ʌ' ? [] : [...input];
  const issues = graphIssues(model);
  if (issues.length || model.start === null) return { accepted: false, states: [], symbols, error: 'Complete the graph before testing words.' };
  const alphabet = alphabetOf(model);
  if (symbols.some(symbol => !alphabet.includes(symbol))) return { accepted: false, states: [], symbols, error: 'The word contains symbols outside the alphabet.' };
  const states = [model.start];
  for (const symbol of symbols) {
    const next = targetOf(model, states.at(-1)!, symbol);
    if (next === undefined) return { accepted: false, states: [], symbols, error: 'A transition is missing.' };
    states.push(next);
  }
  return { accepted: model.states.some(state => state.id === states.at(-1) && state.final), states, symbols };
}
