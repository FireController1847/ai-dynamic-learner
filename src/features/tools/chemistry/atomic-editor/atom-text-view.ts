import { defineComponent, h, nextTick, ref, useId, watch, type PropType } from 'vue';
import type { ElementSymbol } from '../periodic-table/elements.ts';
import {
  chargeOf, chargeText, compoundCharge, compoundFormula, compoundIonFormula, createAtomId,
  elementEntries, ionNotation, MAX_COMPOUND_ATOMS, neutralAtom, setCharge, symbolForAtom,
  type CompoundAtom,
} from './atom-model.ts';

const SUPER_TO_ASCII: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  '⁺': '+', '⁻': '-', '−': '-',
};
const SUB_TO_ASCII: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
  '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
};

const VALID_SYMBOLS = new Set<string>(elementEntries.map(entry => entry.symbol));

const INSERT_CHARGES = ['⁺', '⁻', '²⁺', '²⁻', '³⁺', '³⁻'];
const INSERT_SUBSCRIPTS = ['₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉', '₀'];
const INSERT_SUPERSCRIPTS = ['¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹', '⁰'];

function formatCompoundDraft(items: readonly CompoundAtom[]): string {
  return compoundIonFormula(items);
}

function normalizeToken(raw: string): string {
  return raw.split('').map(ch => SUPER_TO_ASCII[ch] ?? SUB_TO_ASCII[ch] ?? ch).join('');
}

interface ParseResult {
  items: CompoundAtom[];
  error: string | null;
}

function parseFormulaInput(input: string): ParseResult {
  const trimmed = input.trim();
  if (!trimmed) return { items: [], error: 'Enter a formula such as Na⁺Cl⁻ or CaCl₂.' };

  // Split ion terms on whitespace or " + " separators (preserving concatenated ions like Na⁺Cl⁻).
  const rawTerms = trimmed
    .split(/(?:\s+\+\s+|\s+)+/)
    .map(term => term.trim())
    .filter(Boolean);

  const parsed: CompoundAtom[] = [];
  const elementHead = /^[A-Z][a-z]?/;
  const subPattern = /^_([₀₁₂₃₄₅₆₇₈₉]+|\d+)|^([₀₁₂₃₄₅₆₇₈₉]+)/;
  const supPattern = /^\^([⁰¹²³⁴⁵⁶⁷⁸⁹]+|\d+)?([⁺⁻+\-−])|^\^([⁺⁻+\-−])([⁰¹²³⁴⁵⁶⁷⁸⁹]+|\d+)?|^([⁰¹²³⁴⁵⁶⁷⁸⁹]+)([⁺⁻+\-−])|^([⁺⁻+\-−])([⁰¹²³⁴⁵⁶⁷⁸⁹]+)?/;
  const plainDigitsPattern = /^(\d+)/;
  const asciiSignPattern = /^([+\-−])(\d+(?![A-Za-z]))?/;
  const bareSupDigits = /^\^?([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/;

  for (const term of rawTerms) {
    let cursor = term;
    let coeff = 1;
    const coeffMatch = /^(\d+|[₀₁₂₃₄₅₆₇₈₉]+)(?=[A-Z])/.exec(cursor);
    if (coeffMatch) {
      coeff = Number(normalizeToken(coeffMatch[1]));
      if (!Number.isInteger(coeff) || coeff < 1 || coeff > MAX_COMPOUND_ATOMS) {
        return { items: [], error: `Coefficient "${coeffMatch[1]}" must be between 1 and ${MAX_COMPOUND_ATOMS}.` };
      }
      cursor = cursor.slice(coeffMatch[0].length);
    }

    const termAtoms: { symbol: ElementSymbol; charge: number; count: number }[] = [];
    let pos = 0;
    while (pos < cursor.length) {
      const symMatch = elementHead.exec(cursor.slice(pos));
      if (!symMatch) {
        return { items: [], error: `Could not parse "${term}".` };
      }
      const sym = symMatch[0];
      if (!VALID_SYMBOLS.has(sym)) {
        return { items: [], error: `Unknown element symbol "${sym}".` };
      }
      pos += sym.length;

      let count = 1;
      let hasCount = false;
      let charge = 0;
      let hasCharge = false;

      // Consume subscript count and superscript charge modifiers in any order (e.g., Na₂²⁻ or Na²⁻₂).
      while (pos < cursor.length) {
        const rest = cursor.slice(pos);
        if (elementHead.test(rest)) {
          break;
        }
        const subMatch = subPattern.exec(rest);
        if (subMatch && !hasCount) {
          count = Number(normalizeToken(subMatch[1] ?? subMatch[2]));
          hasCount = true;
          pos += subMatch[0].length;
          continue;
        }
        const supMatch = supPattern.exec(rest);
        if (supMatch && !hasCharge) {
          const signChar = supMatch[2] ?? supMatch[3] ?? supMatch[6] ?? supMatch[7];
          const magStr = supMatch[1] ?? supMatch[4] ?? supMatch[5] ?? supMatch[8];
          const sign = (signChar === '⁻' || signChar === '-' || signChar === '−') ? -1 : 1;
          const mag = magStr ? Number(normalizeToken(magStr)) : 1;
          if (!Number.isInteger(mag) || mag < 0 || mag > 20) {
            return { items: [], error: `Charge on "${sym}" is out of range.` };
          }
          charge = sign * mag;
          hasCharge = true;
          pos += supMatch[0].length;
          continue;
        }
        const asciiMatch = asciiSignPattern.exec(rest);
        if (asciiMatch && !hasCharge) {
          const signChar = asciiMatch[1];
          const magStr = asciiMatch[2];
          const sign = (signChar === '-' || signChar === '−') ? -1 : 1;
          const mag = magStr ? Number(magStr) : 1;
          if (!Number.isInteger(mag) || mag < 0 || mag > 20) {
            return { items: [], error: `Charge on "${sym}" is out of range.` };
          }
          charge = sign * mag;
          hasCharge = true;
          pos += asciiMatch[0].length;
          continue;
        }
        const plainMatch = plainDigitsPattern.exec(rest);
        if (plainMatch && !hasCount) {
          const nextAfter = rest.slice(plainMatch[0].length);
          const signAfter = /^([⁺⁻+\-−])/.exec(nextAfter);
          if (signAfter && !hasCharge) {
            const sign = (signAfter[1] === '⁻' || signAfter[1] === '-' || signAfter[1] === '−') ? -1 : 1;
            const mag = Number(plainMatch[1]);
            if (!Number.isInteger(mag) || mag < 0 || mag > 20) {
              return { items: [], error: `Charge on "${sym}" is out of range.` };
            }
            charge = sign * mag;
            hasCharge = true;
            pos += plainMatch[0].length + signAfter[0].length;
          } else {
            count = Number(plainMatch[1]);
            hasCount = true;
            pos += plainMatch[0].length;
          }
          continue;
        }
        const bareSup = bareSupDigits.exec(rest);
        if (bareSup) {
          return { items: [], error: `Add ⁺ or ⁻ after "${sym}${bareSup[0]}" to specify its charge.` };
        }
        return { items: [], error: `Could not parse "${term}".` };
      }

      if (!Number.isInteger(count) || count < 1 || count > MAX_COMPOUND_ATOMS) {
        return { items: [], error: `Count for "${sym}" must be between 1 and ${MAX_COMPOUND_ATOMS}.` };
      }
      termAtoms.push({ symbol: sym as ElementSymbol, charge, count });
    }

    if (!termAtoms.length) {
      return { items: [], error: `Could not parse "${term}".` };
    }

    for (let c = 0; c < coeff; c += 1) {
      for (const entry of termAtoms) {
        for (let k = 0; k < entry.count; k += 1) {
          if (parsed.length >= MAX_COMPOUND_ATOMS) {
            return { items: [], error: `Maximum of ${MAX_COMPOUND_ATOMS} atoms per compound.` };
          }
          const atom = neutralAtom(entry.symbol);
          if (entry.charge > atom.protons) {
            return { items: [], error: 'Charge exceeds the number of protons in ' + entry.symbol + '.' };
          }
          parsed.push({ id: createAtomId(), atom: setCharge(atom, entry.charge) });
        }
      }
    }
  }

  if (!parsed.length) return { items: [], error: 'Enter a formula such as Na⁺Cl⁻ or CaCl₂.' };
  return { items: parsed, error: null };
}

export const AtomTextView = defineComponent({
  name: 'AtomTextView',
  props: {
    items: { type: Array as PropType<CompoundAtom[]>, required: true },
    disabled: Boolean,
    selectedId: { type: String, required: true },
  },
  emits: {
    invalid: () => true,
    select: (_id: string) => true,
    replace: (_items: CompoundAtom[]) => true,
  },
  setup(props, { emit }) {
    const inputId = useId();
    const inputEl = ref<HTMLInputElement | null>(null);
    const draft = ref(formatCompoundDraft(props.items));
    const error = ref<string | null>(null);
    let editing = false;

    watch(() => props.items, (next) => {
      if (!editing) {
        draft.value = formatCompoundDraft(next);
        error.value = null;
      }
    });

    function applyDraft(value: string) {
      draft.value = value;
      const result = parseFormulaInput(value);
      error.value = result.error;
      if (!result.error && result.items.length) {
        emit('replace', result.items);
      } else emit('invalid');
    }

    function insertText(snippet: string) {
      const el = inputEl.value;
      const start = el?.selectionStart ?? draft.value.length;
      const end = el?.selectionEnd ?? draft.value.length;
      const next = draft.value.slice(0, start) + snippet + draft.value.slice(end);
      editing = true;
      applyDraft(next);
      void nextTick(() => {
        if (!el) return;
        const pos = start + snippet.length;
        el.focus();
        el.setSelectionRange(pos, pos);
      });
    }

    function insertRow(label: string, tokens: readonly string[]) {
      return h('div', { class: 'atom-insert-row' }, [
        h('span', { class: 'atom-insert-label' }, label),
        h('div', { class: 'atom-insert-buttons' }, tokens.map(token => h('button', {
          key: token,
          type: 'button',
          class: 'quiet-button atom-insert-btn',
          disabled: props.disabled,
          onMousedown: (event: MouseEvent) => event.preventDefault(),
          onClick: () => insertText(token),
        }, token))),
      ]);
    }

    return () => {
      const formula = compoundFormula(props.items);
      const net = compoundCharge(props.items);

      return h('div', { class: 'atom-text-view', role: 'region', 'aria-label': 'Formula text editor' }, [
        h('div', { class: 'atom-equation' }, [
          h('span', { class: 'atom-equation-expr' }, formula.ionFormula),
          h('span', {
            class: ['atom-status', formula.balanced ? 'atom-status--ion' : 'atom-status--modified'],
          }, formula.balanced ? 'Balanced' : `Net ${chargeText(net)}`),
        ]),
        h('div', { class: 'atom-formula-box' }, [
          h('label', { class: 'atom-field', for: inputId }, [
            h('span', { class: 'fl-muted' }, 'Compound formula or ions'),
          ]),
          h('div', { class: 'atom-formula-input-row' }, [
            h('input', {
              id: inputId,
              ref: inputEl,
              readonly: props.disabled,
              type: 'text',
              class: ['atom-formula-input', error.value && 'is-error'],
              value: draft.value,
              placeholder: 'e.g., Na⁺Cl⁻  or  CaCl₂',
              spellcheck: false,
              autocomplete: 'off',
              onFocus: () => { editing = true; },
              onBlur: () => { editing = false; },
              onInput: (event: Event) => {
                const target = event.target;
                if (target instanceof HTMLInputElement) {
                  editing = true;
                  applyDraft(target.value);
                }
              },
            }),
            h('button', {
              type: 'button',
              class: 'quiet-button',
              disabled: props.disabled,
              onClick: () => {
                editing = true;
                applyDraft('');
                inputEl.value?.focus();
              },
            }, 'Clear'),
          ]),
          error.value
            ? h('p', { class: 'atom-formula-error', role: 'status' }, error.value)
            : h('p', { class: 'fl-muted' }, 'Examples: Na⁺Cl⁻ · Ca²⁺Cl₂⁻ · MgO · Al₂O₃'),
        ]),
        h('div', { class: 'atom-insert-pad', role: 'group', 'aria-label': 'Insert symbols and digits' }, [
          insertRow('Charges', INSERT_CHARGES),
          insertRow('Subscripts', INSERT_SUBSCRIPTS),
          insertRow('Superscripts', INSERT_SUPERSCRIPTS),
        ]),
        h('div', { class: 'atom-parsed-list', role: 'group', 'aria-label': 'Parsed atoms' },
          props.items.map(item => {
            const label = ionNotation(symbolForAtom(item.atom), chargeOf(item.atom));
            return h('button', {
              key: item.id,
              type: 'button',
              class: ['quiet-button compound-chip', item.id === props.selectedId && 'is-active'],
              'aria-pressed': item.id === props.selectedId,
              onClick: () => emit('select', item.id),
            }, label);
          })),
      ]);
    };
  },
});
