import { computed, defineComponent, h, nextTick, onDeactivated, ref, shallowRef, watch, type PropType, type VNode } from 'vue';
import { PopupDialog } from '../../components/popup-dialog.ts';
import { downloadText } from '../../core/file-download.ts';
import { inferAlphabet, parseExpression, syntaxLabel, type SyntaxNode } from './expression.ts';
import { accepts, compile, preview } from './membership.ts';
import { emptyRegularExpression, exportRegularExpression, importRegularExpression, MAX_EXPRESSION,
  MAX_WORD, MAX_WORDS, MAX_PREVIEW_LENGTH, type RegularExpressionModel } from './model.ts';
import '../formal-languages/workspace.css';
import './regular-expression.css';

const examples = [
  { label: 'Ends in a', source: '(a+b)*a' },
  { label: 'Contains aa', source: '(a+b)*aa(a+b)*' },
  { label: 'Alternating ab pairs', source: '(ab)*' },
  { label: 'Null word or ab', source: 'Λ+ab' },
  { label: 'Even-length strings of a or b', source: '((a+b)(a+b))*' },
  { label: 'One or more digits 0 or 1', source: '(0+1)⁺' },
];
const operators = [
  ['+', 'Union'], ['*', 'Kleene closure'], ['⁺', 'Positive closure'],
  ['(', 'Open group'], [')', 'Close group'], ['Λ', 'Null word'],
];
const input = (event: Event) => (event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;

export const RegularExpression = defineComponent({
  name: 'RegularExpression',
  props: { model: { type: Object as PropType<RegularExpressionModel>, required: true } },
  setup(props) {
    const editor = ref<HTMLTextAreaElement | null>(null);
    const fileInput = ref<HTMLInputElement | null>(null);
    const message = ref('');
    const fileError = ref(false);
    const selected = shallowRef<SyntaxNode | null>(null);
    const pending = ref<{ state: RegularExpressionModel; label: string } | null>(null);
    const treeOpen = ref(false), validationOpen = ref(false);
    const showTools = ref(true), showDetails = ref(true);
    const savedSelection = { start: 0, end: 0 };
    const alphabet = computed(() => inferAlphabet(props.model.source));
    const parsed = computed(() => {
      try {
        const tree = parseExpression(props.model.source);
        return { tree, machine: compile(tree), error: '' };
      } catch (error) {
        return { tree: null, machine: null, error: error instanceof Error ? error.message : 'Invalid expression.' };
      }
    });
    const language = computed(() => parsed.value.machine ?
      preview(parsed.value.machine, alphabet.value, props.model.previewLength) : null);
    const tests = computed(() => props.model.words.map(word => {
      if (!parsed.value.machine) return { text: 'Enter a valid expression', tone: '' };
      const actual = word === 'Λ' || word === 'ʌ' ? '' : word;
      if ([...actual].some(symbol => !alphabet.value.includes(symbol))) return { text: 'Outside alphabet', tone: 'reject' };
      const accepted = accepts(parsed.value.machine, actual);
      return { text: accepted ? 'Accepted' : 'Rejected', tone: accepted ? 'accept' : 'reject' };
    }));
    watch(() => props.model.source, () => { selected.value = null; treeOpen.value = false; });
    onDeactivated(() => { pending.value = null; treeOpen.value = false; validationOpen.value = false; });

    function setSource(source: string) {
      props.model.source = source;
      selected.value = null;
    }
    function rememberSelection() {
      if (editor.value) { savedSelection.start = editor.value.selectionStart; savedSelection.end = editor.value.selectionEnd; }
    }
    function insert(symbol: string, wrap = false) {
      const field = editor.value;
      const start = Math.min(savedSelection.start, props.model.source.length);
      const end = Math.min(savedSelection.end, props.model.source.length);
      const inserted = wrap ? '(' + props.model.source.slice(start, end) + ')' : symbol;
      const next = props.model.source.slice(0, start) + inserted + props.model.source.slice(end);
      if (next.length > MAX_EXPRESSION) return;
      setSource(next);
      const cursor = wrap && start === end ? start + 1 : start + inserted.length;
      savedSelection.start = cursor; savedSelection.end = cursor;
      void nextTick(() => { field?.focus(); field?.setSelectionRange(cursor, cursor); });
    }
    function apply(state: RegularExpressionModel) {
      setSource(state.source);
      savedSelection.start = state.source.length; savedSelection.end = state.source.length;
      props.model.words = [...state.words];
      props.model.previewLength = state.previewLength;
    }
    function replace(state: RegularExpressionModel, label: string) {
      if (props.model.source || props.model.words.some(Boolean) || props.model.words.length > 1 || props.model.previewLength !== 3) {
        pending.value = { state, label };
      } else {
        apply(state);
        message.value = label + ' complete.';
        fileError.value = false;
      }
    }
    async function importFile(event: Event) {
      const target = event.target as HTMLInputElement;
      const file = target.files?.[0];
      target.value = '';
      if (!file) return;
      try {
        if (file.size > 128 * 1024) throw new Error('Choose a Regular Expression JSON file smaller than 128 KiB.');
        const state = importRegularExpression(await file.text());
        replace(state, 'Import');
      } catch (error) {
        message.value = error instanceof Error ? error.message : 'Could not import the file.';
        fileError.value = true;
      }
    }
    async function exportFile() {
      try {
        await downloadText('regular-expression.json', exportRegularExpression(props.model), 'application/json', { deferPaint: false });
        message.value = 'Export ready.';
        fileError.value = false;
      } catch {
        message.value = 'Could not export the editor state.';
        fileError.value = true;
      }
    }
    function selectNode(node: SyntaxNode) {
      selected.value = node;
      treeOpen.value = false;
      savedSelection.start = node.start; savedSelection.end = node.end;
      void nextTick(() => { editor.value?.focus(); editor.value?.setSelectionRange(node.start, node.end); });
    }
    function tree(node: SyntaxNode): VNode {
      return h('li', { key: node.kind + ':' + node.start + ':' + node.end }, [
        h('button', { type: 'button', class: 'quiet-button re-node',
          'aria-pressed': selected.value === node, onClick: () => selectNode(node) },
        syntaxLabel(node)),
        node.children.length ? h('ul', node.children.map(tree)) : null,
      ]);
    }
    const button = (label: string, onClick: () => void, options: Record<string, unknown> = {}) =>
      h('button', { type: 'button', class: 'quiet-button', onClick, ...options }, label);

    return () => h('div', { class: 'fl-page re-page' }, [
      h('div', { class: 'visually-hidden', role: 'status' }, fileError.value ? '' : message.value),
      h('input', { ref: fileInput, type: 'file', accept: '.json,application/json', hidden: true,
        onChange: (event: Event) => { void importFile(event); } }),
      h('div', { class: ['fl-workspace', !showTools.value && 'fl-no-left', !showDetails.value && 'fl-no-right'] }, [
        showTools.value ? h('aside', { class: 'fl-sidebar fl-left', tabindex: 0, 'aria-label': 'Expression tools' }, [
          h('section', { class: 'fl-card re-panel re-palette' }, [
          h('h3', 'Tools'),
          h('p', { class: 're-muted' }, 'The alphabet is inferred from your expression.'),
          h('div', { class: 're-actions' }, alphabet.value.map(symbol => button(symbol, () => insert(symbol), { title: 'Insert ' + symbol }))),
          !alphabet.value.length ? h('p', { class: 're-muted' }, 'Type letters or digits to begin.') : null,
          h('h3', 'Operators'),
          ...operators.filter(([symbol]) => symbol !== '(' && symbol !== ')').map(([symbol, label]) =>
            button(symbol + '  ' + label, () => insert(symbol!), { title: label, 'aria-label': 'Insert ' + label })),
          button('( ) Group selection', () => insert('', true)),
          ]),
          h('section', { class: 'fl-card re-panel' }, [
            h('h3', 'Workspace'),
          button('New', () => replace(emptyRegularExpression(), 'New expression')),
          button('Import', () => fileInput.value?.click()),
          button('Export', () => { void exportFile(); }),
          h('label', { class: 're-field' }, [
            'Load an example',
            h('select', { value: '', onChange: (event: Event) => {
              const target = event.target as HTMLSelectElement;
              const example = examples[Number(target.value)];
              target.value = '';
              if (example) replace({ ...emptyRegularExpression(), source: example.source }, 'Load example');
            } }, [h('option', { value: '', disabled: true }, 'Choose an example…'),
              ...examples.map((example, index) => h('option', { value: String(index) }, example.label))]),
          ]),
          ]),
        ]) : null,
        h('section', { class: 'fl-center re-editor' }, [
          h('div', { class: 'fl-header' }, [
            h('strong', 'Expression'),
            h('div', { class: 'fl-header-actions' }, [
              button(parsed.value.error ? '⚠ Check expression' : '✓ Valid', () => { validationOpen.value = true; }, { class: ['quiet-button', parsed.value.error ? 're-reject' : 're-accept'] }),
              button('Tree', () => { treeOpen.value = true; }, { disabled: !parsed.value.tree }),
              button(showTools.value ? 'Hide tools' : 'Show tools', () => { showTools.value = !showTools.value; }, { 'aria-expanded': showTools.value }),
              button(showDetails.value ? 'Hide details' : 'Show details', () => { showDetails.value = !showDetails.value; }, { 'aria-expanded': showDetails.value }),
            ]),
          ]),
          h('div', { class: 'fl-editor-body', tabindex: 0, role: 'region', 'aria-label': 'Expression editor content' }, [
          h('label', { class: 're-field', for: 're-source' }, 'Expression'),
          h('textarea', { id: 're-source', ref: editor, value: props.model.source, maxlength: MAX_EXPRESSION,
            rows: 4, spellcheck: false, autocapitalize: 'off', placeholder: '(a+b)*a',
            'aria-describedby': 're-validation', 'aria-invalid': Boolean(parsed.value.error && props.model.source),
            onSelect: rememberSelection, onKeyup: rememberSelection, onPointerup: rememberSelection, onBlur: rememberSelection,
            onInput: (event: Event) => { setSource(input(event)); rememberSelection(); } }),
          h('p', { class: 're-muted' }, 'Precedence: closure, concatenation, union. Concatenation is implicit.'),
          h('p', { id: 're-validation', role: 'status', class: props.model.source ? parsed.value.error ? 're-reject' : 're-accept' : 're-muted' },
            parsed.value.error || 'Valid regular expression'),
          h('h3', 'Expression structure'),
          parsed.value.tree ? h('div', { class: 're-tree', tabindex: 0, 'aria-label': 'Scrollable expression structure' }, [h('ul', [tree(parsed.value.tree)])]) :
            h('p', { class: 're-muted' }, 'A valid expression will display its structure here.'),
          selected.value && parsed.value.tree ? h('p', { class: 're-muted' }, 'Selected: ' +
            props.model.source.slice(selected.value.start, selected.value.end)) : null,
          ]),
          h('div', { class: 'fl-footer' }, [
            h('span', { class: fileError.value ? 'fl-error' : 'fl-muted', role: fileError.value ? 'alert' : undefined },
              fileError.value ? message.value : 'Formal language notation · ' + props.model.source.length + ' / ' + MAX_EXPRESSION + ' characters'),
          ]),
        ]),
        showDetails.value ? h('aside', { class: 'fl-sidebar fl-right', tabindex: 0, 'aria-label': 'Language and membership' }, [
          h('section', { class: 'fl-card re-panel' }, [
          h('h3', 'Expression overview'),
          h('p', { class: 're-alphabet' }, alphabet.value.length ? 'Σ = { ' + alphabet.value.join(', ') + ' }' : 'Σ = ∅'),
          ]),
          h('section', { class: 'fl-card re-panel' }, [
          h('div', { class: 're-section-heading' }, [
            h('h3', 'Test words'),
            button('Add word', () => { props.model.words.push(''); void nextTick(() => document.getElementById('re-word-' + (props.model.words.length - 1))?.focus()); }, { disabled: props.model.words.length >= MAX_WORDS }),
          ]),
          h('p', { class: 're-muted' }, 'Leave a word empty or enter Λ to test the null word.'),
          ...props.model.words.map((word, index) => h('div', { class: 're-word', key: index }, [
            h('div', { class: 're-word-input' }, [
              h('input', { id: 're-word-' + index, value: word, maxlength: MAX_WORD, spellcheck: false, autocapitalize: 'off',
                placeholder: 'Λ', 'aria-label': 'Test word ' + (index + 1),
                onInput: (event: Event) => { props.model.words[index] = input(event); } }),
              button('×', () => props.model.words.splice(index, 1), { disabled: props.model.words.length === 1,
                'aria-label': 'Remove word ' + (index + 1) }),
            ]),
            h('span', { class: ['re-word-result', tests.value[index]?.tone === 'accept' ? 're-accept' :
              tests.value[index]?.tone === 'reject' ? 're-reject' : 're-muted'], role: 'status' }, tests.value[index]?.text),
          ])),
          ]),
          h('section', { class: 'fl-card re-panel' }, [
          h('h3', 'Language preview'),
          h('label', { class: 're-field' }, ['Maximum word length',
            h('select', { value: String(props.model.previewLength), onChange: (event: Event) => { props.model.previewLength = Number(input(event)); } },
              Array.from({ length: MAX_PREVIEW_LENGTH + 1 }, (_, n) => h('option', { value: String(n) }, String(n)))),
          ]),
          language.value ? [
            h('p', { class: 're-muted' }, language.value.truncated ? 'Preview truncated (bounded exploration).' :
              language.value.words.length + ' accepted word(s) within this length.'),
            h('div', { class: 're-preview' }, language.value.words.length ?
              language.value.words.map(word => h('code', { key: word }, word || 'Λ')) : 'No accepted words in this range.'),
          ] : h('p', { class: 're-muted' }, 'Enter a valid expression to explore its language.'),
          ]),
        ]) : null,
      ]),
      validationOpen.value ? h(PopupDialog, { title: 'Expression validation', headingId: 're-check-title', onClose: () => { validationOpen.value = false; } }, { default: () => [
        h('p', { class: parsed.value.error ? 're-reject' : 're-accept' }, parsed.value.error || 'Valid regular expression'),
        h('p', 'Σ = ' + (alphabet.value.length ? '{ ' + alphabet.value.join(', ') + ' }' : '∅')),
        button('Edit expression', () => { validationOpen.value = false; void nextTick(() => editor.value?.focus()); }),
      ] }) : null,
      pending.value ? h(PopupDialog, { title: 'Replace current expression?', headingId: 're-replace-title',
        onClose: () => { pending.value = null; } }, { default: () => [
        h('p', 'This will replace the current expression, test words, and preview settings. Export first to keep a separate copy.'),
        h('div', { class: 're-actions' }, [
          button('Cancel', () => { pending.value = null; }),
          button(pending.value!.label, () => {
            if (!pending.value) return;
            apply(pending.value.state);
            message.value = pending.value.label + ' complete.';
            fileError.value = false;
            pending.value = null;
          }, { class: 'card-primary-button' }),
        ]),
      ] }) : null,
      treeOpen.value && parsed.value.tree ? h(PopupDialog, { title: 'Syntax tree', headingId: 're-tree-title', width: 860,
        onClose: () => { treeOpen.value = false; } }, { default: () => [
        h('div', { class: 're-tree' }, [h('ul', [tree(parsed.value.tree!)])]),
        selected.value ? h('p', 'Selected: ' + props.model.source.slice(selected.value.start, selected.value.end)) : null,
      ] }) : null,
    ]);
  },
});
