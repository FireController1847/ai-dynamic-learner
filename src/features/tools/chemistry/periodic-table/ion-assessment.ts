import { isRecord } from '../../../../core/validation.ts';
import type { AnswerRule } from '../../../../core/embeds/api.ts';
import { allIons, chargeLabel, type Ion } from './ions.ts';

export const ionFields = { name: 'Name', formula: 'Symbol/formula', charge: 'Charge' } as const;
export type IonField = keyof typeof ionFields;
export const ionFieldKeys = Object.keys(ionFields) as IonField[];
export type IonMask = Partial<Record<IonField, 'hidden' | 'answer'>>;
export type IonRows = Record<string, IonMask>;

export function parseIonRows(raw: unknown): IonRows {
  if (!isRecord(raw) || Object.keys(raw).length > allIons.length) throw new Error('Invalid ion reference rows.');
  const rows: IonRows = {};
  for (const [formula, value] of Object.entries(raw)) {
    if (!allIons.some(ion => ion.formula === formula) || !isRecord(value)) throw new Error('Unknown ion or invalid ion fields.');
    const mask: IonMask = {};
    for (const [field, state] of Object.entries(value)) {
      if (!ionFieldKeys.some(key => key === field) || (state !== 'hidden' && state !== 'answer')) throw new Error('Invalid ion field.');
      mask[field as IonField] = state;
    }
    if (ionFieldKeys.every(field => mask[field])) throw new Error('Leave at least one ion field visible as a clue.');
    rows[formula] = mask;
  }
  return rows;
}

export function selectedIons(rows: IonRows) {
  return allIons.filter(ion => Object.hasOwn(rows, ion.formula));
}
export function ionValue(ion: Ion, field: IonField) {
  return field === 'charge' ? chargeLabel(ion.charge) : ion[field];
}

const subscripts = '₀₁₂₃₄₅₆₇₈₉';
const superscripts = '⁰¹²³⁴⁵⁶⁷⁸⁹';
function asciiSub(value: string) {
  return value.replace(/[₀₁₂₃₄₅₆₇₈₉]/g, digit => String(subscripts.indexOf(digit)));
}
function asciiSup(value: string) {
  return value.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, digit => String(superscripts.indexOf(digit)))
    .replace(/⁺/g, '+').replace(/[⁻−]/g, '-');
}
function chargeMatches(input: string, charge: number) {
  const text = asciiSup(input).replace(/\s/g, '');
  const magnitude = String(Math.abs(charge)), sign = charge > 0 ? '+' : '-';
  return text === sign + magnitude || text === magnitude + sign || (magnitude === '1' && text === sign);
}
function formulaMatches(input: string, ion: Ion) {
  const expected = ion.formula.match(/^(.+?)([⁰¹²³⁴⁵⁶⁷⁸⁹]*[⁺⁻])$/);
  if (!expected) return false;
  const base = asciiSub(expected[1]);
  const raw = asciiSub(input.trim()).replace(/−/g, '-');
  const text = raw.replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹]*[⁺⁻])$/, tail => '^' + asciiSup(tail)).replace(/\s/g, '');
  if (!text.startsWith(base)) return false;
  const tail = text.slice(base.length);
  if (tail.startsWith('^')) return chargeMatches(tail.slice(1), ion.charge);
  if (!chargeMatches(tail, ion.charge)) return false;
  // Avoid treating an atom count as a charge in an ambiguous plain-text formula.
  if (Math.abs(ion.charge) === 1 || !/\d$/.test(base) || /^[+-]/.test(tail)) return true;
  return /\s[0-9]+[+-]$/.test(raw);
}
function normalizeName(value: string) {
  return value.trim().toLowerCase().replace(/\s+ion$/, '').replace(/\s*\(\s*/g, '(').replace(/\s*\)/g, ')').replace(/[-\s]+/g, ' ');
}
function nameMatches(input: string, ion: Ion) {
  const names = ion.name === 'hydrogen carbonate (bicarbonate)' ? ['hydrogen carbonate', 'bicarbonate', ion.name]
    : ion.name === 'hydrogen sulfate' ? [ion.name, 'bisulfate', 'hydrogen sulphate', 'bisulphate']
      : [ion.name, ion.name.replace('sulf', 'sulph').replace('aluminum', 'aluminium').replace('cesium', 'caesium')];
  return names.some(name => normalizeName(input) === normalizeName(name));
}
export function ionRule(ion: Ion, field: IonField, row: number): AnswerRule {
  return {
    id: 'ion:' + ion.formula + ':' + field, label: 'Ion row ' + (row + 1) + ' · ' + ionFields[field],
    input: 'text', maxLength: 64, expected: ionValue(ion, field),
    accepts: input => field === 'charge' ? chargeMatches(input, ion.charge)
      : field === 'formula' ? formulaMatches(input, ion) : nameMatches(input, ion),
  };
}
export function ionAnswerRules(rows: IonRows) {
  return selectedIons(rows).flatMap((ion, index) => ionFieldKeys.filter(field => rows[ion.formula][field] === 'answer')
    .map(field => ionRule(ion, field, index)));
}
