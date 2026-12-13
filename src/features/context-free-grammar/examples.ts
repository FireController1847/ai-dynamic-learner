import type { ContextFreeGrammarModel } from './model.ts';
function grammar(rows: [string, string][], word = ''): ContextFreeGrammarModel {
  return { rows: rows.map(([lhs, rhs], i) => ({ id: 'p' + i, lhs, rhs })), word };
}
export const examples = [
  { label: 'Simple productions', build: () => grammar([['S', 'A, a'], ['A', 'a']], 'a') },
  { label: 'Unit and null productions (a*b)', build: () => grammar([['S', 'AB'], ['A', 'aA, Λ'], ['B', 'b']], 'aab') },
  { label: 'aⁿbⁿ (n ≥ 0)', build: () => grammar([['S', 'aSb, Λ']], 'aaabbb') },
  { label: 'Balanced parentheses (a = open, b = close)', build: () => grammar([['S', 'aSbS, Λ']], 'aabbab') },
  { label: 'Palindromes over {a, b}', build: () => grammar([['S', 'aSa, bSb, a, b, Λ']], 'abbba') },
  { label: 'Left recursion: one or more a', build: () => grammar([['S', 'Sa, a']], 'aaa') },
  { label: 'Ambiguous: concatenation of a', build: () => grammar([['S', 'SS, a']], 'aaa') },
  { label: 'Nullable and unit productions', build: () => grammar([['S', 'AB'], ['A', 'Λ, a'], ['B', 'b, Λ']], 'ab') },
];
