import { analyzeGrammar, isNonterminal, normalizeWord, type Grammar, type Production } from './grammar.ts';
import type { ParseNode } from './membership.ts';

const MAX_STEPS = 300;
const MAX_FRONTIER = 1024;
const MAX_WITNESSES = 12;
const SEARCH_NODES = 6000;
const SEARCH_WORK = 50000;
export interface DerivationStep { form: string[]; production?: Production }
export interface Witness { tree: ParseNode; steps: DerivationStep[]; key: string }
export interface Witnesses { values: Witness[]; exhaustive: boolean }

// A production sequence uniquely specifies a leftmost derivation. Rebuild
// the parse tree from that sequence, bounding both frontier and node counts.
function buildWitness(productions: Production[]): Witness | null {
  const root: ParseNode = { symbol: 'S', children: [] };
  let frontier = [root];
  const steps: DerivationStep[] = [{ form: ['S'] }];
  if (productions.length > MAX_STEPS) return null;
  for (const production of productions) {
    const index = frontier.findIndex(node => isNonterminal(node.symbol));
    const node = frontier[index];
    if (!node || node.symbol !== production.lhs) return null;
    node.production = production;
    node.children = production.rhs.map(symbol => ({ symbol, children: [] }));
    frontier.splice(index, 1, ...node.children);
    if (frontier.length > MAX_FRONTIER) return null;
    steps.push({ form: frontier.map(node => node.symbol), production });
  }
  if (frontier.some(node => isNonterminal(node.symbol))) return null;
  return { tree: root, steps, key: productions.map(production => production.id).join(',') };
}

function firstWitness(tree: ParseNode): Witness | null {
  const pending = [tree], productions: Production[] = [];
  while (pending.length) {
    const node = pending.pop()!;
    if (!node.production) continue;
    if (productions.length === MAX_STEPS) return null;
    productions.push(node.production);
    for (let i = node.children.length - 1; i >= 0; i--) pending.push(node.children[i]!);
  }
  return buildWitness(productions);
}

export function findWitnesses(grammar: Grammar, raw: string, tree: ParseNode): Witnesses {
  const word = [...normalizeWord(raw)], minimum = analyzeGrammar(grammar).minimum;
  const first = firstWitness(tree);
  const values: Witness[] = first ? [first] : [];
  const keys = new Set(values.map(value => value.key));
  let exhaustive = !!first, work = 0;
  interface Candidate { form: string[]; parent: number; production?: Production; depth: number }
  const queue: Candidate[] = [{ form: ['S'], parent: -1, depth: 0 }];
  function possible(form: string[]): boolean {
    let min = 0, prefix = 0, suffix = form.length - 1;
    for (const symbol of form) min += isNonterminal(symbol) ? minimum.get(symbol) ?? Infinity : 1;
    if (min > word.length) return false;
    while (prefix < form.length && !isNonterminal(form[prefix]!)) {
      if (form[prefix] !== word[prefix]) return false;
      prefix++;
    }
    let end = word.length - 1;
    while (suffix >= prefix && !isNonterminal(form[suffix]!)) {
      if (form[suffix] !== word[end]) return false;
      suffix--; end--;
    }
    return prefix < form.length || form.length === word.length;
  }
  search: for (let i = 0; i < queue.length; i++) {
    const current = queue[i]!;
    const index = current.form.findIndex(isNonterminal);
    if (index < 0) {
      if (current.form.join('') !== word.join('')) continue;
      const sequence: Production[] = [];
      for (let cursor = i; cursor >= 0;) {
        const candidate = queue[cursor]!;
        if (candidate.production) sequence.push(candidate.production);
        cursor = candidate.parent;
      }
      const witness = buildWitness(sequence.reverse());
      if (witness && !keys.has(witness.key)) {
        if (values.length >= MAX_WITNESSES) { exhaustive = false; break; }
        keys.add(witness.key); values.push(witness);
      }
      continue;
    }
    if (current.depth >= MAX_STEPS) { exhaustive = false; continue; }
    for (const production of grammar.byLhs.get(current.form[index]!) ?? []) {
      if (++work > SEARCH_WORK) { exhaustive = false; break search; }
      const form = [...current.form.slice(0, index), ...production.rhs, ...current.form.slice(index + 1)];
      if (form.length > MAX_FRONTIER) { exhaustive = false; continue; }
      if (!possible(form)) continue;
      if (queue.length >= SEARCH_NODES) { exhaustive = false; break search; }
      queue.push({ form, parent: i, production, depth: current.depth + 1 });
    }
  }
  return { values, exhaustive };
}
