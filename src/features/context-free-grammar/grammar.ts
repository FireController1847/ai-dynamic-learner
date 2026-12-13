import { MAX_ALTERNATIVES, MAX_RHS, MAX_SYMBOLS, type ProductionRow } from './model.ts';

const NULLS = new Set(['Λ', 'λ', 'ʌ', 'ε']);
export const isNonterminal = (symbol: string) => !NULLS.has(symbol) && /^\p{Lu}$/u.test(symbol);
export const isTerminal = (symbol: string) => !NULLS.has(symbol) && !isNonterminal(symbol) && /^[\p{L}\p{N}]$/u.test(symbol);
export const normalizeWord = (word: string) => NULLS.has(word) ? '' : word;
export interface Production { id: number; rowId: string; lhs: string; rhs: string[] }
export interface Grammar {
  productions: Production[];
  terminals: string[];
  nonterminals: string[];
  byLhs: Map<string, Production[]>;
}
export interface GrammarIssue { rowId?: string; message: string }
export function parseGrammar(rows: readonly ProductionRow[]): { grammar: Grammar; issues: GrammarIssue[] } {
  const productions: Production[] = [], issues: GrammarIssue[] = [];
  const terminals = new Set<string>(), nonterminals = new Set<string>(['S']);
  const byLhs = new Map<string, Production[]>(), seen = new Set<string>();
  if (!rows.length) issues.push({ message: 'Add a production to begin.' });
  for (const row of rows) {
    const lhs = row.lhs.trim();
    if (!isNonterminal(lhs)) {
      issues.push({ rowId: row.id, message: 'The left side must be one uppercase nonterminal.' }); continue;
    }
    nonterminals.add(lhs);
    if (!row.rhs.trim()) { issues.push({ rowId: row.id, message: 'Enter a right side, or Λ for the null word.' }); continue; }
    for (const alternative of row.rhs.split(/[,|]/u)) {
      const compact = alternative.replace(/\s/gu, '');
      const rhs = NULLS.has(compact) ? [] : [...compact];
      if (!compact || rhs.length > MAX_RHS || rhs.some(symbol => !isTerminal(symbol) && !isNonterminal(symbol))) {
        issues.push({ rowId: row.id, message: 'Use letters and digits, or Λ alone, in each alternative (up to 64 symbols).' });
        continue;
      }
      const key = JSON.stringify([lhs, rhs]);
      if (seen.has(key)) continue;
      seen.add(key);
      if (productions.length >= MAX_ALTERNATIVES) {
        if (!issues.some(issue => issue.message === 'Too many distinct alternatives (maximum 128).'))
          issues.push({ message: 'Too many distinct alternatives (maximum 128).' });
        continue;
      }
      for (const symbol of rhs) (isNonterminal(symbol) ? nonterminals : terminals).add(symbol);
      const production = { id: productions.length, rowId: row.id, lhs, rhs };
      productions.push(production);
      const list = byLhs.get(lhs);
      if (list) list.push(production); else byLhs.set(lhs, [production]);
    }
  }
  if (terminals.size > MAX_SYMBOLS || nonterminals.size > MAX_SYMBOLS)
    issues.push({ message: 'Use at most 32 terminals and 32 nonterminals.' });
  return { grammar: { productions, byLhs, terminals: [...terminals].sort(), nonterminals: [...nonterminals].sort() }, issues };
}
export interface Analysis {
  nullable: string[];
  productive: string[];
  unproductive: string[];
  reachable: string[];
  unreachable: string[];
  minimum: Map<string, number>;
}
export function analyzeGrammar(grammar: Grammar): Analysis {
  const nullable = new Set<string>(), reachable = new Set<string>(['S']);
  const minimum = new Map(grammar.nonterminals.map(symbol => [symbol, Infinity]));
  let changed = true;
  while (changed) {
    changed = false;
    for (const { lhs, rhs } of grammar.productions) {
      if (!nullable.has(lhs) && rhs.every(symbol => nullable.has(symbol))) { nullable.add(lhs); changed = true; }
      const length = rhs.reduce((sum, symbol) => sum + (isNonterminal(symbol) ? minimum.get(symbol) ?? Infinity : 1), 0);
      if (length < (minimum.get(lhs) ?? Infinity)) { minimum.set(lhs, length); changed = true; }
      if (reachable.has(lhs)) for (const symbol of rhs) {
        if (isNonterminal(symbol) && !reachable.has(symbol)) { reachable.add(symbol); changed = true; }
      }
    }
  }
  const productive = grammar.nonterminals.filter(symbol => Number.isFinite(minimum.get(symbol)));
  return { nullable: [...nullable].sort(), productive,
    unproductive: grammar.nonterminals.filter(symbol => !productive.includes(symbol)),
    reachable: [...reachable].sort(), unreachable: grammar.nonterminals.filter(symbol => !reachable.has(symbol)), minimum };
}
