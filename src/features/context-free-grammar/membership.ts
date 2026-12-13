import { isNonterminal, normalizeWord, type Grammar, type Production } from './grammar.ts';
import { MAX_WORD } from './model.ts';

export const MAX_ITEMS = 40000;
export const MAX_WORK = 600000;
export interface ParseNode { symbol: string; production?: Production; children: ParseNode[] }
interface Item { production: Production; dot: number; origin: number; children: ParseNode[] }
interface Column { items: Item[]; keys: Set<string>; waiting: Map<string, Item[]>; nullable: Map<string, ParseNode> }
export interface Recognition {
  status: 'accepted' | 'rejected' | 'unknown';
  reason?: string;
  tree?: ParseNode;
  items: number;
}
class ResourceLimit extends Error {}

// Each item retains only its first finite witness. Recognition is independent
// of ambiguity and does not enumerate parse trees. The nullable index handles
// completions that were processed before a new waiter in the same column.
export function recognize(grammar: Grammar, raw: string): Recognition {
  const word = [...normalizeWord(raw)];
  if (word.length > MAX_WORD) return { status: 'unknown', reason: 'Input exceeds the 64-symbol limit.', items: 0 };
  const alphabet = new Set(grammar.terminals);
  if (word.some(symbol => !alphabet.has(symbol))) return { status: 'rejected', reason: 'The word contains symbols outside the terminal alphabet.', items: 0 };
  const chart: Column[] = Array.from({ length: word.length + 1 }, () => ({
    items: [], keys: new Set(), waiting: new Map(), nullable: new Map(),
  }));
  const root: Production = { id: -1, rowId: '', lhs: '@', rhs: ['S'] };
  let items = 0, work = 0;
  function add(index: number, production: Production, dot: number, origin: number, children: ParseNode[]) {
    if (++work > MAX_WORK) throw new ResourceLimit('Recognition work limit reached.');
    const column = chart[index]!;
    const key = production.id + ':' + dot + ':' + origin;
    if (column.keys.has(key)) return;
    if (++items > MAX_ITEMS) throw new ResourceLimit('Recognition chart limit reached.');
    const item = { production, dot, origin, children };
    column.keys.add(key); column.items.push(item);
    const symbol = production.rhs[dot];
    if (symbol !== undefined && isNonterminal(symbol)) {
      const waiting = column.waiting.get(symbol);
      if (waiting) waiting.push(item); else column.waiting.set(symbol, [item]);
    }
  }
  try {
    add(0, root, 0, 0, []);
    for (let index = 0; index < chart.length; index++) {
      const column = chart[index]!;
      for (let cursor = 0; cursor < column.items.length; cursor++) {
        const item = column.items[cursor]!;
        const symbol = item.production.rhs[item.dot];
        if (symbol === undefined) {
          if (item.production === root && index === word.length) {
            return { status: 'accepted', tree: item.children[0], items };
          }
          const tree: ParseNode = { symbol: item.production.lhs, production: item.production, children: item.children };
          if (item.origin === index && !column.nullable.has(tree.symbol)) column.nullable.set(tree.symbol, tree);
          const waiting = chart[item.origin]!.waiting.get(tree.symbol) ?? [];
          // Waiters may be added by this completion; the loop may visit them,
          // and the per-column nullable index also covers late arrivals.
          for (const parent of waiting)
            add(index, parent.production, parent.dot + 1, parent.origin, [...parent.children, tree]);
        } else if (isNonterminal(symbol)) {
          for (const production of grammar.byLhs.get(symbol) ?? []) add(index, production, 0, index, []);
          const nullable = column.nullable.get(symbol);
          if (nullable) add(index, item.production, item.dot + 1, item.origin, [...item.children, nullable]);
        } else if (word[index] === symbol) {
          add(index + 1, item.production, item.dot + 1, item.origin,
            [...item.children, { symbol, children: [] }]);
        }
      }
    }
    return { status: 'rejected', items };
  } catch (error) {
    if (error instanceof ResourceLimit) return { status: 'unknown', reason: error.message, items };
    throw error;
  }
}
