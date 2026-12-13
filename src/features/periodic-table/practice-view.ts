import { h } from 'vue';
import { elements, type ElementSymbol } from './elements.ts';
import { answer, amounts, correct, families, fieldKeys, fields, groups, hintFor, locationText, methods,
  periods, scopes, type Blank, type Field } from './practice-model.ts';
import { type Practice } from './practice.ts';
import { familyColors, symbols } from './properties.ts';
import './practice.css';

function action(text: string, run: () => void, primary = false, disabled = false) {
  return h('button', { type: 'button', class: primary ? 'card-primary-button' : 'quiet-button', disabled, onClick: run }, text);
}

function check(text: string, checked: boolean, run: () => void) {
  return h('label', [h('input', { type: 'checkbox', checked, onChange: run }), text]);
}

function pick<T extends string | number>(text: string, values: readonly T[], selected: T, set: (v: T) => void, suffix = '') {
  return h('label', [text, h('select', { value: String(selected), onChange: (event: Event) => {
    if (!(event.target instanceof HTMLSelectElement)) return;
    const v = values[event.target.selectedIndex];
    if (v !== undefined) set(v);
  } }, values.map(v => h('option', { value: String(v) }, String(v) + suffix)))]);
}

function toggle<T>(list: T[], value: T) {
  const index = list.indexOf(value);
  if (index < 0) list.push(value);
  else list.splice(index, 1);
}

function setup(p: Practice) {
  const o = p.options.value;
  const count = Math.ceil(p.scope.value.length * o.amount / 100);
  const choices = o.scope === 'Groups' ? groups : o.scope === 'Periods' ? periods : families;
  const list = o.scope === 'Groups' ? o.groups : o.scope === 'Periods' ? o.periods : o.families;
  const studied = symbols.filter(s => p.history.value[s]);
  return [
    h('div', { class: 'pt-heading' }, [h('strong', p.mode.value + ' setup'),
      action('Start · ' + count * o.fields.length + ' blanks', () => p.start(), true, !count || !o.fields.length)]),
    p.paused.value?.mode === p.mode.value ? action('Resume saved round · ' + p.paused.value.items.length + ' fields', p.resume) : null,
    pick('Elements', scopes, o.scope, v => { o.scope = v; }),
    ['Groups', 'Periods', 'Families'].includes(o.scope) ? h('div', { class: 'pt-picks' },
      choices.map(v => check(v, list.includes(v), () => toggle(list, v)))) : null,
    o.scope === 'Custom' ? h('div', [
      h('p', 'Select tiles on the table · ' + o.custom.length + ' selected'),
      action('Select all', () => { o.custom = [...symbols]; }), action('Clear', () => { o.custom = []; }),
    ]) : null,
    h('fieldset', [h('legend', 'Hide these fields'),
      ...fieldKeys.map(f => check(fields[f], o.fields.includes(f), () => toggle(o.fields, f))),
      action(o.fields.length === fieldKeys.length ? 'Symbols only' : 'Hide everything', () => {
        o.fields = o.fields.length === fieldKeys.length ? ['symbol'] : [...fieldKeys];
      }),
    ]),
    pick('Share of selected elements', amounts, o.amount, v => { o.amount = v; }, '%'),
    pick('Answer by', methods, o.method, v => { o.method = v; }),
    check('Guide me in atomic number order', o.guided, () => { o.guided = !o.guided; }),
    check('Show family colors', o.colors, () => { o.colors = !o.colors; }),
    !p.learning.value ? h('label', ['Time limit in minutes (0 for none)', h('input', {
      type: 'number', min: 0, max: 180, value: o.minutes,
      onChange: (e: Event) => {
        if (e.target instanceof HTMLInputElement) {
          o.minutes = Math.max(0, Math.min(180, Math.floor(e.target.valueAsNumber || 0)));
          e.target.value = String(o.minutes);
        }
      },
    })]) : null,
    h('p', { class: 'pt-note' }, p.learning.value
      ? 'Check each answer as you go. Practice missed and hinted fields again at the end.'
      : 'Answers stay editable until submission. A timed test submits automatically.'),
    o.fields.includes('weight') ? h('p', 'Weights accept ±0.01 u.') : null,
    h('details', [
      h('summary', 'Progress on this browser · ' + studied.length + ' of 118'),
      h('p', 'First-try answers without hints, across completed rounds. Settings and progress stay on this browser.'),
      ...studied.map(s => {
        const entry = p.history.value[s]!;
        return h('div', { class: 'pt-history' }, [elements[s].name, h('progress', { max: entry.total, value: entry.right }),
          entry.right + '/' + entry.total]);
      }),
    ]),
  ];
}

function entry(p: Practice, index: number, inline: boolean) {
  const b = p.items.value[index];
  return h('input', {
    class: [inline ? 'pt-blank' : 'pt-answer', p.failed.value && p.current.value === index && 'pt-invalid'],
    type: 'text', value: b.input,
    'data-slot': inline ? index : undefined, 'aria-label': fields[b.field] + ', ' + locationText(b.symbol),
    placeholder: inline ? '?' : fields[b.field], maxlength: 64, autocomplete: 'off', autocapitalize: 'off',
    spellcheck: false, autocorrect: 'off', inputmode: b.field === 'weight' ? 'decimal' : b.field === 'number' ? 'numeric' : 'text',
    onFocus: () => p.activate(index),
    onInput: (e: Event) => { if (e.target instanceof HTMLInputElement) p.edit(index, e.target.value); },
    onKeydown: (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === 'Tab' && !e.shiftKey && b.input.trim() && inline && p.learning.value) {
        if (correct(b)) { e.preventDefault(); p.check(index); }
        else p.check(index, false);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        p.check(index);
      }
    },
  });
}

function prompt(p: Practice) {
  const b = p.active.value;
  const index = p.current.value;
  const o = p.options.value;
  const drag = o.method === 'Drag and drop';
  const first = p.mode.value + ' · ' + (index + 1) + ' / ' + p.items.value.length;
  return [
    h('div', { class: 'pt-heading' }, [h('strong', first),
      action(p.learning.value ? 'Finish' : 'Submit', () => {
        if (!p.remaining.value || window.confirm(`Finish with ${p.remaining.value} remaining?`)) p.finish();
      }, !p.learning.value)]),
    h('progress', { 'aria-label': 'Round progress', max: p.items.value.length, value: p.items.value.length - p.remaining.value }),
    h('h3', fields[b.field]),
    h('span', locationText(b.symbol)),
    !p.learning.value && o.method !== 'Type' && b.input ? h('strong', 'Answer: ' + b.input) : null,
    o.method === 'Type' ? entry(p, index, false) : [
      drag ? h('p', 'Drag an answer to a matching blank or tap to fill the active field.') : null,
      h('div', { class: 'pt-choices' }, p.bank.value.map(value => h('button', {
        key: value, type: 'button', class: 'quiet-button', draggable: drag, 'aria-pressed': b.input === value,
        onClick: () => p.place(index, value),
        onDragstart: (e: DragEvent) => { p.dragged.value = value; e.dataTransfer?.setData('text/plain', value); },
        onDragend: () => { p.dragged.value = ''; },
      }, value))),
    ],
    o.method === 'Type' && b.field === 'weight' ? h('span', 'Within ±0.01 u') : null,
    o.method === 'Type' && b.field === 'symbol' ? h('span', 'Use the correct capitalization.') : null,
    h('div', { class: 'pt-choices' }, [
      p.learning.value && o.method === 'Type' ? action('Check', () => p.check(index), true) : null,
      p.learning.value ? action('Hint', () => { b.hint = true; }) : action('Clear answer', () => p.edit(index, '')),
      action('Previous', () => p.step(-1)), action('Next', () => p.step()),
    ]),
    b.hint ? h('p', hintFor(b)) : null,
    h('div', { role: 'status', class: p.failed.value ? 'pt-wrong' : 'pt-feedback' }, p.feedback.value),
    !p.learning.value && p.remaining.value ? action('Next blank', () => p.step(1, true)) : null,
  ];
}

function results(p: Practice) {
  const list = p.items.value;
  const blank = list.filter(b => !b.input.trim()).length;
  const right = list.filter(correct).length;
  const misses = p.misses.value;
  return [
    h('div', { class: 'pt-heading' }, [h('strong', p.expired.value ? 'Time up' : 'Results'),
      action('New round', () => p.configure(p.mode.value))]),
    h('h3', right + ' / ' + list.length + ' correct · ' + Math.round(right * 100 / list.length) + '%'),
    h('p', (list.length - blank - right) + ' incorrect · ' + blank + ' unanswered'),
    p.learning.value ? h('p', (list.length - misses.length) + ' correct on the first try without hints') : null,
    misses.length ? action('Retry missed · ' + misses.length, () => p.start(true), true) : null,
    h('div', { class: 'pt-review' }, [...misses, ...list.filter(b => !misses.includes(b))].map(b => {
      const ok = correct(b);
      return h('div', [
        h('strong', elements[b.symbol].name + ' · ' + fields[b.field]),
        h('div', { class: ok ? 'pt-feedback' : 'pt-wrong' },
          (ok ? '✓ ' : '✕ ') + (b.input.trim() || 'Unanswered') + (ok ? '' : ' → ' + answer(b.symbol, b.field))),
        b.hint || b.missed ? h('small', b.hint ? 'Hint used' : 'Needed practice') : null,
      ]);
    })),
  ];
}

export function practicePanel(p: Practice) {
  return h('aside', { key: p.phase.value, class: 'pt-panel pt-practice', 'aria-label': p.mode.value }, [
    p.warning.value ? h('p', { role: 'alert' }, p.warning.value) : null,
    ...(p.phase.value === 'setup' ? setup(p) : p.running.value ? prompt(p) : results(p)),
  ]);
}

export function practiceFooter(p: Practice) {
  const seconds = p.seconds.value;
  const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  return [h('span', { class: 'viewer-summary' }, p.running.value
    ? (seconds ? time + ' left · ' : '') + p.remaining.value + (p.learning.value ? ' to solve' : ' unanswered') + ' · ' + p.options.value.method
    : p.phase.value === 'setup' ? p.scope.value.length + ' elements in scope' : 'Select New round to change your settings.'),
  p.running.value && !seconds ? action('Save & exit', p.pause) : null,
  p.running.value ? action('End round', () => p.configure(p.mode.value)) : null];
}

function slot(p: Practice, s: ElementSymbol, field: Field) {
  const index = p.indexFor(s, field);
  const value = answer(s, field);
  if (index === undefined) return value;
  const b: Blank = p.items.value[index];
  if (!p.running.value || b.solved) return h('span', { class: correct(b) ? 'pt-right' : 'pt-miss' }, value);
  const here = index === p.current.value;
  const locked = p.options.value.guided && !here;
  if (locked) return b.input || '…';
  if (p.options.value.method === 'Type') return entry(p, index, true);
  return h('button', {
    class: ['pt-blank', p.failed.value && here && 'pt-invalid'], type: 'button', 'data-slot': index, 'aria-label': fields[field] + ', ' + locationText(s),
    onClick: () => p.activate(index),
    onFocus: () => { if (!p.dragged.value) p.activate(index); },
    onDragover: (e: DragEvent) => { if (p.dragged.value && field === p.active.value.field) e.preventDefault(); },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      if (p.dragged.value && field === p.active.value.field) p.place(index, p.dragged.value);
      p.dragged.value = '';
    },
  }, b.input || '?');
}

export function practiceCell(p: Practice, s: ElementSymbol) {
  const colors = p.options.value.colors;
  const style = { backgroundColor: colors ? familyColors[elements[s].family] : '#eef2f7' };
  if (p.phase.value === 'setup') {
    const custom = p.options.value.scope === 'Custom';
    return h('td', h('button', { type: 'button', class: ['periodic-tile', !p.scope.value.includes(s) && 'pt-dim'],
      style, disabled: !custom, 'aria-pressed': custom ? p.scope.value.includes(s) : undefined,
      onClick: () => toggle(p.options.value.custom, s) }, [
      h('span', { class: 'periodic-values' }, [h('span', elements[s].number), h('span', elements[s].weight)]),
      h('strong', s), h('span', { class: 'periodic-name' }, elements[s].name), h('span', { class: 'periodic-family' }, elements[s].family),
    ]));
  }
  const active = p.running.value && p.active.value.symbol === s;
  return h('td', h('div', { class: ['periodic-tile', active && 'pt-current'], style }, [
    h('span', { class: 'periodic-values' }, [h('span', [slot(p, s, 'number')]), h('span', [slot(p, s, 'weight')])]),
    h('strong', [slot(p, s, 'symbol')]),
    h('span', { class: 'periodic-name' }, [slot(p, s, 'name')]),
    h('span', { class: 'periodic-family' }, [slot(p, s, 'family')]),
  ]));
}
