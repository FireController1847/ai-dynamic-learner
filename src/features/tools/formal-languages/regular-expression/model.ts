import { isRecord } from '../../../../core/validation.ts';

export const MAX_EXPRESSION = 512;
export const MAX_WORD = 512;
export const MAX_WORDS = 32;
export const MAX_PREVIEW_LENGTH = 6;

export interface RegularExpressionModel {
  source: string;
  words: string[];
  previewLength: number;
}

export function emptyRegularExpression(): RegularExpressionModel {
  return { source: '', words: [''], previewLength: 3 };
}

// Also accepts a featureState row, whose identity fields are not editor data.
export function regularExpressionIsEmpty(value: unknown): boolean {
  return isRecord(value) && value.source === '' && value.previewLength === 3 &&
    Array.isArray(value.words) && value.words.length === 1 && value.words[0] === '';
}

export function validateRegularExpression(value: unknown): asserts value is RegularExpressionModel {
  if (!isRecord(value) || Object.keys(value).some(key => !['source', 'words', 'previewLength'].includes(key)) ||
      typeof value.source !== 'string' || value.source.length > MAX_EXPRESSION ||
      !Array.isArray(value.words) || !value.words.length || value.words.length > MAX_WORDS ||
      value.words.some(word => typeof word !== 'string' || word.length > MAX_WORD) ||
      typeof value.previewLength !== 'number' || !Number.isInteger(value.previewLength) ||
      value.previewLength < 0 || value.previewLength > MAX_PREVIEW_LENGTH) {
    throw new Error('Invalid Regular Expression workspace.');
  }
  // Drafts may contain incomplete expressions; syntax is validated by the editor.
}

export function exportRegularExpression(model: RegularExpressionModel): string {
  return JSON.stringify({ format: 'dynamic-learner-regular-expression', version: 1,
    state: { source: model.source, words: [...model.words], previewLength: model.previewLength } }, null, 2);
}

export function importRegularExpression(text: string): RegularExpressionModel {
  let value: unknown;
  try { value = JSON.parse(text); }
  catch { throw new Error('This file is not valid JSON.'); }
  if (!isRecord(value) || value.format !== 'dynamic-learner-regular-expression' || value.version !== 1 ||
      Object.keys(value).some(key => !['format', 'version', 'state'].includes(key))) {
    throw new Error('This is not a supported Regular Expression export.');
  }
  validateRegularExpression(value.state);
  return value.state;
}
