import { computed, defineComponent, h, nextTick, onBeforeUnmount, onDeactivated, ref, shallowRef, watch, type PropType } from 'vue';
import { PopupDialog } from '../../components/popup-dialog.ts';
import { downloadText } from '../../core/file-download.ts';
import { createId } from '../../core/ids.ts';
import { examples } from './examples.ts';
import { analyzeGrammar, parseGrammar, type GrammarIssue } from './grammar.ts';
import { recognize, type Recognition } from './membership.ts';
import { findWitnesses, type Witnesses } from './derivations.ts';
import { ParseTree } from './tree-preview.ts';
import { emptyContextFreeGrammar, contextFreeGrammarIsEmpty, exportContextFreeGrammar, importContextFreeGrammar,
  MAX_ROWS, MAX_DRAFT, MAX_WORD, type ContextFreeGrammarModel } from './model.ts';
import '../formal-languages/workspace.css';
import './context-free-grammar.css';

const input = (event: Event) => (event.target as HTMLInputElement | HTMLSelectElement).value;
const symbols = (values: string[]) => values.length ? '{ ' + values.join(', ') + ' }' : '∅';
const form = (values: string[]) => values.join('') || 'Λ';

export const ContextFreeGrammar = defineComponent({
  name: 'ContextFreeGrammar',
  props: { model: { type: Object as PropType<ContextFreeGrammarModel>, required: true } },
  setup(props) {
    const showAnalysis = ref(true), showTests = ref(true);
    const message = ref(''), error = ref(false);
    const fileInput = ref<HTMLInputElement | null>(null);
    const pending = ref<{ state: ContextFreeGrammarModel; label: string } | null>(null);
    const dialog = ref<'check' | 'tree' | null>(null);
    const editor = ref<HTMLElement | null>(null);
    const selectedRow = ref<string | null>(null);
    const parsed = computed(() => parseGrammar(props.model.rows));
    const analysis = computed(() => analyzeGrammar(parsed.value.grammar));
    const result = shallowRef<Recognition | null>(null);
    const witnesses = shallowRef<Witnesses | null>(null);
    const selected = ref(0), step = ref(0);
    const busy = ref(false);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const witness = computed(() => witnesses.value?.values[selected.value]);
    const activeRow = computed(() => witness.value?.steps[step.value]?.production?.rowId ?? null);
    const activeProduction = computed(() => witness.value?.steps[step.value]?.production);
    function cancel() { if (timer !== undefined) clearTimeout(timer); timer = undefined; busy.value = false; }
    function invalidate() {
      cancel(); result.value = null; witnesses.value = null; selected.value = 0; step.value = 0;
      if (dialog.value === 'tree') dialog.value = null;
    }
    // Results are transient; a draft edit (including remote updates) makes any
    // previously computed witness stale. The saved model contains only input.
    watch(() => JSON.stringify(props.model), invalidate, { flush: 'sync' });
    onBeforeUnmount(cancel);
    onDeactivated(() => { cancel(); pending.value = null; dialog.value = null; });
    function announce(text: string, isError = false) { message.value = text; error.value = isError; }
    function focusRow(id: string, rhs = false) {
      selectedRow.value = id;
      void nextTick(() => {
        const row = editor.value?.querySelector('[data-row="' + id + '"]');
        const field = row?.querySelector<HTMLInputElement>(rhs ? '.cfg-rhs' : '.cfg-lhs');
        field?.focus(); row?.scrollIntoView({ block: 'nearest' });
      });
    }
    function addRow() {
      if (props.model.rows.length >= MAX_ROWS) return;
      const id = createId();
      props.model.rows.push({ id, lhs: props.model.rows.length ? '' : 'S', rhs: '' });
      focusRow(id, props.model.rows.length === 1);
    }
    function apply(state: ContextFreeGrammarModel) {
      props.model.rows = state.rows; props.model.word = state.word; selectedRow.value = null; invalidate();
    }
    function replace(state: ContextFreeGrammarModel, label: string) {
      if (contextFreeGrammarIsEmpty(props.model)) { apply(state); announce(label + ' complete.'); }
      else pending.value = { state, label };
    }
    async function importFile(event: Event) {
      const field = event.target as HTMLInputElement, file = field.files?.[0]; field.value = '';
      if (!file) return;
      try {
        if (file.size > 8 * 1024 * 1024) throw new Error('Choose a JSON file smaller than 8 MiB.');
        replace(importContextFreeGrammar(await file.text()), 'Import');
      } catch (err) { announce(err instanceof Error ? err.message : 'Import failed.', true); }
    }
    async function exportFile() {
      try {
        await downloadText('context-free-grammar.json', exportContextFreeGrammar(props.model), 'application/json', { deferPaint: false });
        announce('Export ready.');
      } catch { announce('Could not export the grammar.', true); }
    }
    function test() {
      if (parsed.value.issues.length) { dialog.value = 'check'; return; }
      invalidate(); busy.value = true;
      const grammar = parsed.value.grammar, word = props.model.word;
      // Yield once so the loading indication can paint; resource limits bound
      // the synchronous computation. No background jobs or persisted results.
      timer = setTimeout(() => {
        timer = undefined;
        try {
          const next = recognize(grammar, word);
          result.value = next;
          if (next.tree) witnesses.value = findWitnesses(grammar, word, next.tree);
        } catch (err) {
          result.value = { status: 'unknown', reason: err instanceof Error ? err.message : 'Unable to complete recognition.', items: 0 };
        } finally { busy.value = false; }
      }, 0);
    }
    function locate(issue: GrammarIssue) {
      if (!issue.rowId) return;
      dialog.value = null; focusRow(issue.rowId);
    }
    const button = (label: string, action: () => void, options: Record<string, unknown> = {}) =>
      h('button', { type: 'button', class: 'quiet-button', onClick: action, ...options }, label);
    function setWord(value: string) { props.model.word = [...value].slice(0, MAX_WORD).join(''); }
    function witnessPicker() {
      const available = witnesses.value;
      if (!available?.values.length) return null;
      return h('label', { class: 'cfg-field' }, [
        'Derivation witness',
        h('select', { value: String(selected.value), onChange: (event: Event) => { selected.value = Number(input(event)); step.value = 0; } },
          available.values.map((_, i) => h('option', { value: String(i) }, 'Derivation ' + (i + 1)))),
      ]);
    }
    function stepControls() {
      const current = witness.value;
      if (!current) return null;
      const max = current.steps.length - 1;
      return h('div', { class: 'cfg-step-controls' }, [
        h('strong', 'Step ' + step.value + ' / ' + max),
        h('div', { class: 'cfg-actions' }, [
          button('Reset', () => { step.value = 0; }, { disabled: step.value === 0 }),
          button('Previous', () => { step.value--; }, { disabled: step.value === 0 }),
          button('Next', () => { step.value++; }, { disabled: step.value === max }),
          button('Finish', () => { step.value = max; }, { disabled: step.value === max }),
        ]),
        h('p', { class: 'cfg-current-form' }, form(current.steps[step.value]?.form ?? [])),
        activeProduction.value ? h('p', { class: 'cfg-muted' }, 'Applied: ' + activeProduction.value.lhs + ' → ' + form(activeProduction.value.rhs)) : null,
      ]);
    }
    function derivationList() {
      const current = witness.value;
      if (!current) return null;
      return h('ol', { class: 'cfg-derivation', start: 0 }, current.steps.map((entry, i) => h('li', { key: i }, [
        h('button', { class: ['quiet-button', 'cfg-derivation-row', i === step.value && 'cfg-active'],
          type: 'button', 'aria-pressed': i === step.value, onClick: () => { step.value = i; } }, [
          h('span', { class: 'cfg-form' }, (i ? '⇒ ' : '') + form(entry.form)),
          entry.production ? h('small', entry.production.lhs + ' → ' + form(entry.production.rhs)) : null,
        ]),
      ])));
    }
    return () => h('div', { class: 'fl-page cfg-page' }, [
      h('div', { class: 'visually-hidden', role: 'status' }, error.value ? '' : message.value),
      h('input', { type: 'file', ref: fileInput, accept: '.json,application/json', hidden: true,
        onChange: (event: Event) => { void importFile(event); } }),
      h('div', { class: ['fl-workspace', !showAnalysis.value && 'fl-no-left', !showTests.value && 'fl-no-right'] }, [
        showAnalysis.value ? h('aside', { class: 'fl-sidebar fl-left', tabindex: 0, 'aria-label': 'Grammar tools and analysis' }, [
          h('section', { class: 'fl-card cfg-panel' }, [
            h('h3', 'Workspace'),
          button('New', () => replace(emptyContextFreeGrammar(), 'New grammar')),
          button('Import', () => fileInput.value?.click()),
          button('Export', () => { void exportFile(); }),
          h('select', { value: '', 'aria-label': 'Load grammar example', onChange: (event: Event) => {
            const field = event.target as HTMLSelectElement, example = examples[Number(field.value)]; field.value = '';
            if (example) replace(example.build(), 'Load example');
          } }, [h('option', { value: '', disabled: true }, 'Choose an example…'), ...examples.map((example, i) => h('option', { value: String(i) }, example.label))]),
          ]),
          h('section', { class: 'fl-card cfg-panel' }, [
          h('h3', 'Grammar analysis'),
          h('p', { class: parsed.value.issues.length ? 'cfg-error' : 'cfg-success', role: 'status' },
            parsed.value.issues.length ? parsed.value.issues.length + ' issue(s)' : 'Valid grammar'),
          h('p', { class: 'cfg-muted' }, parsed.value.grammar.productions.length + ' distinct production alternatives'),
          h('dl', { class: 'cfg-analysis' }, [
            ['Nullable', analysis.value.nullable], ['Productive', analysis.value.productive], ['Unproductive', analysis.value.unproductive],
            ['Reachable', analysis.value.reachable], ['Unreachable', analysis.value.unreachable],
          ].flatMap(([label, values]) => [h('dt', String(label)), h('dd', symbols(values as string[]))])),
          !parsed.value.issues.length && !analysis.value.productive.includes('S') ? h('p', { class: 'cfg-muted' }, 'S is unproductive; this grammar generates the empty language.') : null,
          parsed.value.issues.length ? h('p', { class: 'cfg-muted' }, 'Analysis reflects the valid portions of the draft.') : null,
          ]),
        ]) : null,
        h('section', { class: 'fl-center cfg-editor', ref: editor }, [
          h('div', { class: 'fl-header' }, [
            h('strong', 'Grammar'),
            h('div', { class: 'fl-header-actions' }, [
              button(parsed.value.issues.length ? '⚠ Check grammar' : '✓ Valid', () => { dialog.value = 'check'; }, { class: ['quiet-button', parsed.value.issues.length ? 'cfg-error' : 'cfg-success'] }),
              button('Tree', () => { dialog.value = 'tree'; }, { disabled: !witness.value }),
              button(showAnalysis.value ? 'Hide tools' : 'Show tools', () => { showAnalysis.value = !showAnalysis.value; }, { 'aria-expanded': showAnalysis.value }),
              button(showTests.value ? 'Hide details' : 'Show details', () => { showTests.value = !showTests.value; }, { 'aria-expanded': showTests.value }),
            ]),
          ]),
          h('div', { class: 'fl-editor-body cfg-panel', tabindex: 0, role: 'region', 'aria-label': 'Grammar editor content' }, [
          h('h3', 'Productions'),
          h('p', { class: 'cfg-muted' }, props.model.rows.length + ' rows · ' + parsed.value.grammar.productions.length + ' distinct alternatives'),
          h('p', { class: 'cfg-muted' }, 'Start symbol S. Uppercase letters are nonterminals; other letters and digits are terminals. Separate alternatives with commas or |. Use Λ for the null word.'),
          h('div', { class: 'cfg-production-list' }, props.model.rows.map((row, i) => {
            const issues = parsed.value.issues.filter(issue => issue.rowId === row.id);
            return h('div', { class: ['cfg-production', activeRow.value === row.id && 'cfg-active', selectedRow.value === row.id && 'cfg-selected'],
              key: row.id, 'data-row': row.id }, [
              h('div', { class: 'cfg-production-fields' }, [
                h('input', { class: 'cfg-lhs', value: row.lhs, maxlength: 64, spellcheck: false, placeholder: 'S',
                  'aria-label': 'Production ' + (i + 1) + ' left side', 'aria-invalid': !!issues.length,
                  onFocus: () => { selectedRow.value = row.id; },
                  onInput: (event: Event) => { row.lhs = input(event); } }),
                h('span', { class: 'cfg-arrow', 'aria-hidden': true }, '→'),
                h('input', { class: 'cfg-rhs', value: row.rhs, maxlength: MAX_DRAFT, spellcheck: false, placeholder: 'aSb, Λ',
                  'aria-label': 'Production ' + (i + 1) + ' right side', 'aria-invalid': !!issues.length,
                  onFocus: () => { selectedRow.value = row.id; },
                  onInput: (event: Event) => { row.rhs = input(event); },
                  onKeydown: (event: KeyboardEvent) => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); addRow(); } } }),
                button('×', () => { props.model.rows.splice(i, 1); selectedRow.value = null; },
                  { 'aria-label': 'Remove production ' + (i + 1), class: 'quiet-button delete-button' }),
              ]),
              issues.length ? h('small', { class: 'cfg-error' }, issues[0]?.message) : null,
            ]);
          })),
          button('Add production', addRow, { class: 'card-primary-button cfg-add', disabled: props.model.rows.length >= MAX_ROWS }),
          h('div', { class: 'cfg-actions' }, [
            button('Insert Λ', () => {
              const field = editor.value?.querySelector<HTMLInputElement>('[data-row="' + (selectedRow.value ?? '') + '"] .cfg-rhs');
              const row = props.model.rows.find(row => row.id === selectedRow.value);
              if (!row || !field) return;
              const start = field.selectionStart ?? row.rhs.length, end = field.selectionEnd ?? start;
              if (row.rhs.length - (end - start) >= MAX_DRAFT) return;
              row.rhs = row.rhs.slice(0, start) + 'Λ' + row.rhs.slice(end);
              void nextTick(() => { field.focus(); field.setSelectionRange(start + 1, start + 1); });
            }, { disabled: !selectedRow.value || !props.model.rows.some(row => row.id === selectedRow.value) }),
          ]),
          witness.value ? h('section', { class: 'cfg-tree-section' }, [
            h('h3', 'Parse tree'),
            h(ParseTree, { tree: witness.value.tree, active: step.value - 1 }),
          ]) : null,
          ]),
          h('div', { class: 'fl-footer' }, [
            h('span', { class: error.value ? 'fl-error' : 'fl-muted', role: error.value ? 'alert' : undefined },
              error.value ? message.value : 'Enter adds another production row.'),
          ]),
        ]),
        showTests.value ? h('aside', { class: 'fl-sidebar fl-right', tabindex: 0, 'aria-label': 'Symbols and membership testing' }, [
          h('section', { class: 'fl-card cfg-panel' }, [
          h('h3', 'Inferred symbols'),
          h('dl', { class: 'cfg-analysis' }, [
            h('dt', 'Terminals (Σ)'), h('dd', symbols(parsed.value.grammar.terminals)),
            h('dt', 'Nonterminals'), h('dd', symbols(parsed.value.grammar.nonterminals)), h('dt', 'Start'), h('dd', 'S'),
          ]),
          ]),
          h('section', { class: 'fl-card cfg-panel' }, [
          h('h3', 'Test word'),
          h('label', { class: 'cfg-field' }, ['Input', h('input', { value: props.model.word, maxlength: MAX_WORD * 2,
            spellcheck: false, placeholder: 'Λ', onInput: (event: Event) => { setWord(input(event)); },
            onKeydown: (event: KeyboardEvent) => { if (event.key === 'Enter' && !event.isComposing && !busy.value) test(); } })]),
          h('p', { class: 'cfg-muted' }, 'Empty input or Λ represents the null word. Maximum 64 symbols.'),
          button(busy.value ? 'Testing…' : 'Test membership', test, { class: 'card-primary-button', disabled: busy.value }),
          result.value ? h('p', { role: 'status', class: result.value.status === 'accepted' ? 'cfg-success' : result.value.status === 'rejected' ? 'cfg-error' : 'cfg-muted' },
            result.value.status === 'accepted' ? 'Accepted' : result.value.status === 'rejected' ? 'Rejected' : 'Unknown — resource limit or error') : null,
          result.value?.reason ? h('p', { class: 'cfg-muted' }, result.value.reason) : null,
          result.value ? h('p', { class: 'cfg-muted' }, result.value.items.toLocaleString() + ' chart items') : null,
          witnesses.value ? h('p', { class: 'cfg-muted' }, !witnesses.value.values.length ? 'Accepted, but the derivation exceeds display limits.' :
            witnesses.value.values.length + ' distinct witness(es). ' +
            (witnesses.value.exhaustive ? 'Search exhausted.' : 'Search bounded; more derivations may exist.')) : null,
          witnessPicker(), stepControls(), derivationList(),
          ]),
        ]) : null,
      ]),
      pending.value ? h(PopupDialog, { title: 'Replace current grammar?', headingId: 'cfg-replace-title', onClose: () => { pending.value = null; } },
        { default: () => [h('p', 'This replaces your production rows and test word. Export first to keep a separate copy.'),
          h('div', { class: 'cfg-actions' }, [button('Cancel', () => { pending.value = null; }),
            button(pending.value!.label, () => { if (pending.value) { apply(pending.value.state); announce(pending.value.label + ' complete.'); pending.value = null; } },
              { class: 'card-primary-button' })])] }) : null,
      dialog.value === 'check' ? h(PopupDialog, { title: 'Grammar validation', headingId: 'cfg-check-title', width: 650, onClose: () => { dialog.value = null; } },
        { default: () => [h('p', { class: parsed.value.issues.length ? 'cfg-error' : 'cfg-success' }, parsed.value.issues.length ? 'Incomplete or invalid grammar' : 'Valid context-free grammar'),
          ...parsed.value.issues.map(issue => h('div', { class: 'cfg-issue' }, [
            h('span', issue.message), issue.rowId ? button('Locate', () => locate(issue)) : null,
          ])),
          h('p', 'Unreachable and unproductive symbols are analysis results, not structural errors.')] }) : null,
      dialog.value === 'tree' && witness.value ? h(PopupDialog, { title: 'Parse tree', headingId: 'cfg-tree-title', width: 1000, onClose: () => { dialog.value = null; } },
        { default: () => [witnessPicker(), stepControls(), h(ParseTree, { tree: witness.value!.tree, active: step.value - 1 })] }) : null,
    ]);
  },
});
