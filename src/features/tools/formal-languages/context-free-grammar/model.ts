import { isRecord } from '../../../../core/validation.ts';
import { isValidId } from '../../../../core/ids.ts';

export const MAX_ROWS = 64;
export const MAX_RHS = 64;
export const MAX_ALTERNATIVES = 128;
export const MAX_SYMBOLS = 32;
export const MAX_WORD = 64;
export const MAX_DRAFT = 16384;
export interface ProductionRow { id: string; lhs: string; rhs: string }
export interface ContextFreeGrammarModel { rows: ProductionRow[]; word: string }

export function emptyContextFreeGrammar(): ContextFreeGrammarModel {
  return { rows: [], word: '' };
}
export function contextFreeGrammarIsEmpty(value: unknown): boolean {
  return isRecord(value) && Array.isArray(value.rows) && !value.rows.length && value.word === '';
}
const only = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).every(key => keys.includes(key));
export function validateContextFreeGrammar(value: unknown): asserts value is ContextFreeGrammarModel {
  if (!isRecord(value) || !only(value, ['rows', 'word']) || !Array.isArray(value.rows) ||
      value.rows.length > MAX_ROWS || typeof value.word !== 'string' || [...value.word].length > MAX_WORD) {
    throw new Error('Invalid Context-Free Grammar workspace.');
  }
  const ids = new Set<string>();
  for (const row of value.rows) {
    if (!isRecord(row) || !only(row, ['id', 'lhs', 'rhs']) || !isValidId(row.id) ||
        ids.has(row.id) || typeof row.lhs !== 'string' || row.lhs.length > 64 ||
        typeof row.rhs !== 'string' || row.rhs.length > MAX_DRAFT) throw new Error('Invalid production draft.');
    ids.add(row.id);
  }
}
export function exportContextFreeGrammar(model: ContextFreeGrammarModel): string {
  return JSON.stringify({ format: 'dynamic-learner-context-free-grammar', version: 1, state: model }, null, 2);
}
export function importContextFreeGrammar(text: string): ContextFreeGrammarModel {
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new Error('This file is not valid JSON.'); }
  if (!isRecord(value) || !only(value, ['format', 'version', 'state']) ||
      value.format !== 'dynamic-learner-context-free-grammar' || value.version !== 1) {
    throw new Error('This is not a supported Context-Free Grammar export.');
  }
  validateContextFreeGrammar(value.state);
  return value.state;
}
