import { MAX_SYMBOLS, type Point, type State, type Transition } from '../formal-languages/graph-model.ts';
import { placeState } from '../formal-languages/graph-editing.ts';
import { MAX_EDGES, normalizeLabel, validLabel, type TransitionGraphModel } from './model.ts';

export function alphabetOf(model: TransitionGraphModel): string[] {
  return [...new Set(model.transitions.flatMap(edge => [...edge.symbol]))].sort();
}
export function addState(model: TransitionGraphModel, point: Point, final = false): State {
  const state = placeState(model, point, final);
  if (!model.starts.length) model.starts.push(state.id);
  return state;
}
export function removeState(model: TransitionGraphModel, id: string): void {
  model.states = model.states.filter(state => state.id !== id);
  model.transitions = model.transitions.filter(edge => edge.from !== id && edge.to !== id);
  model.starts = model.starts.filter(start => start !== id);
  if (!model.starts.length && model.states.length) model.starts.push(model.states[0]!.id);
}
export function setStart(model: TransitionGraphModel, id: string, enabled: boolean): void {
  if (!model.states.some(state => state.id === id)) throw new Error('Select an existing state.');
  if (enabled) { if (!model.starts.includes(id)) model.starts.push(id); }
  else {
    if (model.starts.length === 1 && model.starts[0] === id) throw new Error('Keep at least one start state.');
    model.starts = model.starts.filter(start => start !== id);
  }
}
const same = (a: Transition, b: Transition) => a.from === b.from && a.to === b.to && a.symbol === b.symbol;
export function updateTransition(model: TransitionGraphModel, from: string, to: string, label: string, previous?: Transition): void {
  const symbol = normalizeLabel(label);
  if (!validLabel(symbol)) throw new Error('Use letters or digits (up to 64 symbols), or Λ for the null word.');
  if (!model.states.some(state => state.id === from) || !model.states.some(state => state.id === to)) throw new Error('Select existing states.');
  const next = { from, to, symbol };
  const remaining = previous ? model.transitions.filter(edge => !same(edge, previous)) : [...model.transitions];
  if (!remaining.some(edge => same(edge, next))) remaining.push(next);
  if (remaining.length > MAX_EDGES) throw new Error('The graph is limited to ' + MAX_EDGES + ' edges.');
  if (new Set(remaining.flatMap(edge => [...edge.symbol])).size > MAX_SYMBOLS) throw new Error('The alphabet is limited to ' + MAX_SYMBOLS + ' symbols.');
  model.transitions = remaining;
}
export function removeTransition(model: TransitionGraphModel, edge: Transition): void {
  model.transitions = model.transitions.filter(candidate => !same(candidate, edge));
}
export function graphIssues(model: TransitionGraphModel): string[] {
  if (!model.states.length) return ['Add at least one state.'];
  if (!model.starts.length) return ['Select at least one start state.'];
  return [];
}
export interface PathStep { state: string; consumed: number; label: string | null }
export interface Trace { accepted: boolean; steps: PathStep[]; visited: number; error?: string }

// BFS over (state, consumed code-point count). Mark on enqueue to terminate
// epsilon cycles and recover a shortest accepting path without exponential branching.
export function traceWord(model: TransitionGraphModel, raw: string): Trace {
  const word = [...normalizeLabel(raw)];
  if (graphIssues(model).length) return { accepted: false, steps: [], visited: 0, error: 'Add a state and designate a start.' };
  if (word.some(symbol => !alphabetOf(model).includes(symbol))) return {
    accepted: false, steps: [], visited: 0, error: 'The word contains symbols outside the alphabet.',
  };
  const finals = new Set(model.states.filter(state => state.final).map(state => state.id));
  const outgoing = new Map<string, { edge: Transition; symbols: string[] }[]>();
  for (const edge of model.transitions) {
    const entry = { edge, symbols: [...edge.symbol] };
    const list = outgoing.get(edge.from);
    if (list) list.push(entry); else outgoing.set(edge.from, [entry]);
  }
  type Configuration = PathStep & { parent: number };
  const queue: Configuration[] = [];
  const seen = new Set<string>();
  function enqueue(state: string, consumed: number, label: string | null, parent: number) {
    const key = JSON.stringify([state, consumed]);
    if (seen.has(key)) return;
    seen.add(key);
    queue.push({ state, consumed, label, parent });
  }
  function path(index:number):PathStep[] {
    const steps:PathStep[]=[];
    while(index>=0){const {parent,...step}=queue[index]!;steps.push(step);index=parent;}
    return steps.reverse();
  }
  for (const start of model.starts) enqueue(start, 0, null, -1);
  let furthest=0;
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i]!;
    if (current.consumed > queue[furthest]!.consumed) furthest=i;
    if (current.consumed === word.length && finals.has(current.state)) {
      return { accepted: true, steps: path(i), visited: seen.size };
    }
    for (const { edge, symbols } of outgoing.get(current.state) ?? []) {
      if (current.consumed + symbols.length > word.length ||
          !symbols.every((symbol, offset) => word[current.consumed + offset] === symbol)) continue;
      enqueue(edge.to, current.consumed + symbols.length, edge.symbol, i);
    }
  }
  return { accepted: false, steps: path(furthest), visited: seen.size };
}
