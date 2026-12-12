import type { SyntaxNode } from './expression.ts';

type Edge = { to: number; symbol?: string };
export interface Machine { start: number; finish: number; edges: Edge[][] }

// Thompson construction: every subtree gets an entry and exit state.
// An absent edge symbol denotes an epsilon transition, not an input character.
export function compile(node: SyntaxNode): Machine {
  const edges: Edge[][] = [];
  const state = () => edges.push([]) - 1;
  const connect = (from: number, to: number, symbol?: string) => edges[from]!.push({ to, symbol });
  function fragment(current: SyntaxNode): [number, number] {
    const start = state(), finish = state();
    if (current.kind === 'symbol') connect(start, finish, current.text!);
    else if (current.kind === 'null') connect(start, finish);
    else if (current.kind === 'concat') {
      let previous = start;
      for (const child of current.children) {
        const [entry, exit] = fragment(child);
        connect(previous, entry);
        previous = exit;
      }
      connect(previous, finish);
    } else {
      for (const child of current.children) {
        const [entry, exit] = fragment(child);
        connect(start, entry);
        connect(exit, finish);
        if (current.kind === 'star' || current.kind === 'positive') connect(exit, entry);
      }
      if (current.kind === 'star') connect(start, finish);
    }
    return [start, finish];
  }
  const [start, finish] = fragment(node);
  return { start, finish, edges };
}

function closure(machine: Machine, initial: Iterable<number>): Set<number> {
  const reached = new Set(initial);
  const pending = [...reached];
  while (pending.length) {
    for (const edge of machine.edges[pending.pop()!]!) {
      if (edge.symbol === undefined && !reached.has(edge.to)) {
        reached.add(edge.to);
        pending.push(edge.to);
      }
    }
  }
  return reached;
}

function advance(machine: Machine, states: Set<number>, symbol: string): Set<number> {
  const next = new Set<number>();
  for (const state of states) {
    for (const edge of machine.edges[state]!) if (edge.symbol === symbol) next.add(edge.to);
  }
  return closure(machine, next);
}

export function accepts(machine: Machine, word: string): boolean {
  let states = closure(machine, [machine.start]);
  for (const symbol of word) {
    states = advance(machine, states, symbol);
    if (!states.size) return false;
  }
  return states.has(machine.finish);
}

export function preview(machine: Machine, alphabet: readonly string[], maxLength: number) {
  // Breadth-first, with dead prefixes pruned and bounded work/output.
  const pending = [{ word: '', states: closure(machine, [machine.start]), length: 0 }];
  const words: string[] = [];
  let truncated = false;
  for (let i = 0; i < pending.length; i++) {
    const current = pending[i]!;
    if (current.states.has(machine.finish)) {
      if (words.length === 200) { truncated = true; break; }
      words.push(current.word);
    }
    if (current.length >= maxLength) continue;
    // Group all outgoing symbol transitions in a single pass over the
    // active states, rather than rescanning the NFA for every alphabet symbol.
    const destinations = new Map<string, Set<number>>();
    for (const state of current.states) {
      for (const edge of machine.edges[state]!) {
        if (edge.symbol === undefined) continue;
        let targets = destinations.get(edge.symbol);
        if (!targets) { targets = new Set(); destinations.set(edge.symbol, targets); }
        targets.add(edge.to);
      }
    }
    for (const symbol of alphabet) {
      const targets = destinations.get(symbol);
      if (!targets) continue;
      if (pending.length >= 4096) { truncated = true; break; }
      pending.push({ word: current.word + symbol, states: closure(machine, targets), length: current.length + 1 });
    }
  }
  return { words, truncated };
}
