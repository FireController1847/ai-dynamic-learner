import { computed, defineComponent, h, onDeactivated, ref, watch, type PropType } from 'vue';
import { TraceControls } from '../shared/trace-controls.ts';
import { TraceHistory, InputProgress } from '../shared/trace-display.ts';
import { PopupDialog } from '../../../../components/dialogs/popup-dialog.ts';
import { downloadText } from '../../../../core/browser/file-download.ts';
import { AutomataGraph, type GraphSelection, type GraphTool, type GraphContextTarget, type GraphContextAction } from '../shared/graph.ts';
import { useGraphHistory } from '../shared/use-history.ts';
import { examples } from './examples.ts';
import { addState, alphabetOf, completeWithSink, freePoint, graphIssues, missingTransitions, moveState, removeState,
  renameTransition, setTransition, targetOf, traceWord } from './machine.ts';
import { automataModes, emptyFiniteAutomata, exportFiniteAutomata, finiteAutomataIsEmpty, importFiniteAutomata, MAX_STATES, MAX_WORD,
  validSymbol, type AutomataModel, type FiniteAutomataModel, type Point } from './model.ts';
import { TransitionGraph } from '../transition-graph/transition-graph.ts';
import '../shared/workspace.css';
import '../shared/graph-editor.css';
import '../shared/machine-workspace.css';

const input = (event: Event) => (event.target as HTMLInputElement | HTMLSelectElement).value;
const tools: { id: GraphTool; label: string }[] = [
  { id: 'select', label: 'Select / move' },
  { id: 'state', label: 'Add state' },
  { id: 'final', label: 'Add final state' },
  { id: 'transition', label: 'Add transition' },
];

export const FiniteAutomataEditor = defineComponent({
  name: 'FiniteAutomataEditor',
  props: {
    model: { type: Object as PropType<FiniteAutomataModel>, required: true },
    variant: { type: String, default: '' },
    variants: { type: Array as PropType<readonly { value: string; label: string }[]>, default: () => [] },
  },
  emits: { variant: (_value: string) => true },
  setup(props, { emit }) {
    const tool = ref<GraphTool>('select');
    const selection = ref<GraphSelection | null>(null);
    const source = ref<string | null>(null);
    const symbol = ref('a');
    const destination = ref('');
    const message = ref('');
    const error = ref(false);
    const showTools = ref(true), showTests = ref(true);
    const fileInput = ref<HTMLInputElement | null>(null);
    const pending = ref<{ state: FiniteAutomataModel; label: string } | null>(null);
    const dialog = ref<'table' | 'check' | 'properties' | null>(null);
    const recenter = ref(0);
    const locate = ref<{ id: string; token: number } | null>(null);
    const step = ref(0);
    const alphabet = computed(() => alphabetOf(props.model));
    const missing = computed(() => missingTransitions(props.model));
    const issues = computed(() => graphIssues(props.model));
    const incomplete = computed(() => !alphabet.value.length ? props.model.states.map(state => state.id) :
      [...new Set(missing.value.map(edge => edge.from))]);
    const selectedState = computed(() => {
      const current = selection.value;
      return current?.kind === 'state' ? props.model.states.find(state => state.id === current.id) : undefined;
    });
    const selectedEdges = computed(() => {
      const current = selection.value;
      return current?.kind === 'edge' ? props.model.transitions.filter(edge => edge.from === current.from && edge.to === current.to) : [];
    });
    const trace = computed(() => traceWord(props.model, props.model.word));
    const active = computed(() => trace.value.states[Math.min(step.value, trace.value.states.length - 1)] ?? null);
    const activeEdge = computed(() => {
      const { states, symbols } = trace.value, n = step.value;
      return n > 0 && states[n - 1] && states[n] && symbols[n - 1] ?
        { from: states[n - 1]!, to: states[n]!, symbol: symbols[n - 1]! } : null;
    });
    watch(trace, () => { step.value = 0; });
    watch(() => props.model.states.map(state => state.id), ids => {
      if (source.value && !ids.includes(source.value)) source.value = null;
      const current = selection.value;
      if (current && (current.kind === 'state' ? !ids.includes(current.id) :
        !ids.includes(current.from) || !ids.includes(current.to))) selection.value = null;
    });
    onDeactivated(() => { dialog.value = null; pending.value = null; source.value = null; });
    const name = (id: string) => props.model.states.find(state => state.id === id)?.name ?? id;
    function announce(text: string, isError = false) { message.value = text; error.value = isError; }
    function attempt(action: () => void) {
      try { action(); } catch (err) { announce(err instanceof Error ? err.message : 'Unable to edit the graph.', true); }
    }
    function chooseTool(value: GraphTool) { tool.value = value; source.value = null; announce(''); }
    function selectState(id: string) {
      selection.value = { kind: 'state', id };
      destination.value = '';
      if (tool.value !== 'transition') return;
      if (!validSymbol(symbol.value)) { announce('Enter one alphabet symbol before connecting states.', true); return; }
      if (!source.value) { source.value = id; announce('Select a destination for ' + name(id) + '.'); return; }
      const from = source.value;
      attempt(() => {
        const current = targetOf(props.model, from, symbol.value);
        if (current && current !== id) throw new Error('This symbol already has a destination. Use the state inspector to replace it.');
        setTransition(props.model, from, symbol.value, id);
        selection.value = { kind: 'edge', from, to: id }; source.value = null;
        announce('Transition added.');
      });
    }
    function selectEdge(from: string, to: string) { selection.value = { kind: 'edge', from, to }; source.value = null; tool.value = 'select'; }
    function openProperties(target: GraphSelection) {
      tool.value = 'select'; source.value = null; selection.value = target; destination.value = '';
      dialog.value = 'properties';
    }
    function contextActions(target: GraphContextTarget): GraphContextAction[] {
      if (target.kind === 'background') {
        const point = target.point;
        const disabled = point.x < 0 || point.x > 1440 || point.y < 0 || point.y > 960 || props.model.states.length >= MAX_STATES;
        const place = (final: boolean) => attempt(() => {
          const state = addState(props.model, point, final);
          selection.value = { kind: 'state', id: state.id }; tool.value = 'select'; source.value = null; announce('State added.');
        });
        return [{ label: 'Add state here', disabled, run: () => place(false) }, { label: 'Add final state here', disabled, run: () => place(true) }];
      }
      if (target.kind === 'state') {
        const state = props.model.states.find(state => state.id === target.id);
        if (!state) return [];
        return [
          { label: 'Properties', run: () => openProperties(target) },
          { label: 'Set as start state', disabled: props.model.start === target.id, run: () => { props.model.start = target.id; } },
          { label: state.final ? 'Remove final designation' : 'Set as final state', run: () => { state.final = !state.final; } },
          { label: 'Delete state', run: () => { removeState(props.model, target.id); selection.value = null; source.value = null; announce('State deleted.'); } },
        ];
      }
      const edges = props.model.transitions.filter(edge => edge.from === target.from && edge.to === target.to);
      return [
        { label: 'Properties', run: () => openProperties(target) },
        ...edges.map(edge => ({ label: 'Remove ' + edge.symbol, run: () => { setTransition(props.model, edge.from, edge.symbol, null); announce('Transition removed.'); } })),
        { label: 'Delete connection', run: () => { for (const edge of edges) setTransition(props.model, edge.from, edge.symbol, null); selection.value = null; announce('Connection deleted.'); } },
      ];
    }
    function background(point: Point) {
      if (tool.value === 'state' || tool.value === 'final') attempt(() => {
        const state = addState(props.model, point, tool.value === 'final');
        selection.value = { kind: 'state', id: state.id }; announce('State added.');
      });
      else { selection.value = null; source.value = null; }
    }
    function addAtCenter() {
      attempt(() => {
        const point = freePoint(props.model);
        if (!point) throw new Error('There is no free grid position.');
        const state = addState(props.model, point, tool.value === 'final');
        selection.value = { kind: 'state', id: state.id }; locate.value = { id: state.id, token: Date.now() };
        announce('State added.');
      });
    }
    const history = useGraphHistory<Pick<FiniteAutomataModel, 'states' | 'start' | 'transitions'>>(
      () => JSON.stringify({ states: props.model.states, start: props.model.start, transitions: props.model.transitions }),
      snapshot => {
        props.model.states = snapshot.states;
        props.model.start = snapshot.start;
        props.model.transitions = snapshot.transitions;
        if (source.value && !snapshot.states.some(s => s.id === source.value)) source.value = null;
        const current = selection.value;
        if (current && (current.kind === 'state' ? !snapshot.states.some(s => s.id === current.id) :
          !snapshot.states.some(s => s.id === current.from) || !snapshot.states.some(s => s.id === current.to))) selection.value = null;
      },
    );
    function apply(state: FiniteAutomataModel) {
      props.model.states = state.states; props.model.start = state.start;
      props.model.transitions = state.transitions; props.model.word = state.word;
      selection.value = null; source.value = null; tool.value = 'select'; step.value = 0; recenter.value++;
      history.reset();
    }
    function replace(state: FiniteAutomataModel, label: string) {
      if (finiteAutomataIsEmpty(props.model)) { apply(state); announce(label + ' complete.'); }
      else pending.value = { state, label };
    }
    async function importFile(event: Event) {
      const field = event.target as HTMLInputElement, file = field.files?.[0]; field.value = '';
      if (!file) return;
      try {
        if (file.size > 512 * 1024) throw new Error('Choose a JSON file smaller than 512 KiB.');
        replace(importFiniteAutomata(await file.text()), 'Import');
      } catch (err) { announce(err instanceof Error ? err.message : 'Import failed.', true); }
    }
    async function exportFile() {
      try { await downloadText('finite-automata.json', exportFiniteAutomata(props.model), 'application/json', { deferPaint: false }); announce('Export ready.'); }
      catch { announce('Could not export the graph.', true); }
    }
    function fillSink() {
      attempt(() => {
        const id = completeWithSink(props.model);
        if (id) { selection.value = { kind: 'state', id }; locate.value = { id, token: Date.now() }; announce('Missing transitions completed.'); }
      });
    }
    function rename(id: string, event: Event) {
      const field = event.target as HTMLInputElement, state = props.model.states.find(s => s.id === id);
      if (!state) return;
      const value = field.value.trim();
      if (!value || props.model.states.some(s => s.id !== id && s.name === value)) {
        field.value = state.name; announce('State names must be nonempty and unique.', true); return;
      }
      state.name = value;
    }
    const button = (label: string, action: () => void, options: Record<string, unknown> = {}) =>
      h('button', { type: 'button', class: 'quiet-button', onClick: action, ...options }, label);
    const destinationOptions = () => props.model.states.map(state => h('option', { value: state.id, key: state.id }, state.name));
    function stateInspector() {
      const state = selectedState.value;
      if (!state) return null;
      return h('section', { class: 'fa-inspector' }, [
        h('h3', 'State properties'),
        h('label', { class: 'fa-field' }, ['Name', h('input', { value: state.name, maxlength: 24,
          onChange: (event: Event) => rename(state.id, event) })]),
        h('label', { class: 'fa-check' }, [h('input', { type: 'radio', name: 'fa-start', checked: props.model.start === state.id,
          onChange: () => { props.model.start = state.id; } }), 'Start state']),
        h('label', { class: 'fa-check' }, [h('input', { type: 'checkbox', checked: state.final,
          onChange: (event: Event) => { state.final = (event.target as HTMLInputElement).checked; } }), 'Final state']),
        h('h4', 'Outgoing transitions'),
        ...alphabet.value.map(letter => h('label', { class: 'fa-transition-field', key: letter }, [
          h('code', letter), h('select', { value: targetOf(props.model, state.id, letter) ?? '',
            'aria-label': 'Destination on ' + letter, onChange: (event: Event) => attempt(() => setTransition(props.model, state.id, letter, input(event) || null)) },
          [h('option', { value: '' }, 'Missing'), ...destinationOptions()]),
        ])),
        h('label', { class: 'fa-field' }, ['New symbol', h('input', { value: symbol.value, maxlength: 2, spellcheck: false,
          onInput: (event: Event) => { symbol.value = input(event); } })]),
        h('label', { class: 'fa-field' }, ['Destination', h('select', { value: destination.value,
          onChange: (event: Event) => { destination.value = input(event); } },
          [h('option', { value: '' }, 'Choose state…'), ...destinationOptions()])]),
        button('Set transition', () => attempt(() => {
          setTransition(props.model, state.id, symbol.value, destination.value); announce('Transition updated.');
        }), { disabled: !validSymbol(symbol.value) || !destination.value }),
        button('Delete state', () => { removeState(props.model, state.id); selection.value = null; announce('State deleted.'); }, { class: 'quiet-button delete-button' }),
      ]);
    }
    function edgeInspector() {
      const edges = selectedEdges.value;
      if (!edges.length) return null;
      return h('section', { class: 'fa-inspector' }, [
        h('h3', 'Transition properties'),
        h('p', name(edges[0]!.from) + ' → ' + name(edges[0]!.to)),
        ...edges.map(edge => h('div', { class: 'fa-transition-field', key: edge.symbol }, [
          h('input', { value: edge.symbol, maxlength: 2, spellcheck: false,
            'aria-label': 'Edit transition symbol ' + edge.symbol,
            onKeydown: (event: KeyboardEvent) => { if (event.key === 'Enter') (event.target as HTMLInputElement).blur(); },
            onChange: (event: Event) => {
              const field = event.target as HTMLInputElement;
              try { renameTransition(props.model, edge.from, edge.to, edge.symbol, field.value); announce('Transition updated.'); }
              catch (err) { field.value = edge.symbol; announce(err instanceof Error ? err.message : 'Invalid symbol.', true); }
            } }), button('Remove', () => { setTransition(props.model, edge.from, edge.symbol, null); }, { 'aria-label': 'Remove transition on ' + edge.symbol }),
        ])),
        button('Delete connection', () => {
          for (const edge of [...edges]) setTransition(props.model, edge.from, edge.symbol, null);
          selection.value = null; announce('Connection deleted.');
        }, { class: 'quiet-button delete-button' }),
      ]);
    }
    return () => h('div', { class: 'fl-page fa-page' }, [
      h('div', { class: 'visually-hidden', role: 'status' }, error.value ? '' : message.value),
      h('input', { type: 'file', ref: fileInput, accept: '.json,application/json', hidden: true,
        onChange: (event: Event) => { void importFile(event); } }),
      props.variants.length ? h('div', { class: 'machine-variants', role: 'group', 'aria-label': 'Automaton variant' },
        props.variants.map(v => button(v.label, () => emit('variant', v.value), { 'aria-pressed': props.variant === v.value,
          class: ['quiet-button', props.variant === v.value && 'fa-tool-active'] }))) : null,
      h('div', { class: ['fl-workspace', !showTools.value && 'fl-no-left', !showTests.value && 'fl-no-right'] }, [
        showTools.value ? h('aside', { class: 'fl-sidebar fl-left', tabindex: 0, 'aria-label': 'Graph tools' }, [
          h('section', { class: 'fl-card fa-panel' }, [
          h('h3', 'Tools'),
          ...tools.map(entry => button(entry.label, () => chooseTool(entry.id), { 'aria-pressed': tool.value === entry.id,
            class: ['quiet-button', tool.value === entry.id && 'fa-tool-active'] })),
          button('Place state automatically', addAtCenter, { disabled: props.model.states.length >= MAX_STATES }),
          ]),
          h('section', { class: 'fl-card fa-panel' }, [
            h('h3', 'Workspace'),
          button('New', () => replace(emptyFiniteAutomata(), 'New graph')),
          button('Import', () => fileInput.value?.click()),
          button('Export', () => { void exportFile(); }),
          h('select', { 'aria-label': 'Load example', value: '', onChange: (event: Event) => {
            const field = event.target as HTMLSelectElement, example = examples[Number(field.value)]; field.value = '';
            if (example) replace(example.build(), 'Load example');
          } }, [h('option', { value: '', disabled: true }, 'Choose an example…'), ...examples.map((example, i) => h('option', { value: String(i) }, example.label))]),
          ]),
          tool.value === 'transition' ? h('section', { class: 'fl-card fa-panel' }, [
            h('h3', 'Transition options'),
          tool.value === 'transition' ? h('label', { class: 'fa-field' }, ['Transition symbol',
            h('input', { value: symbol.value, maxlength: 2, spellcheck: false,
              onInput: (event: Event) => { symbol.value = input(event); source.value = null; } }),
          ]) : null,
            button('Cancel', () => { source.value = null; tool.value = 'select'; }, { disabled: false }),
          ]) : null,
        ]) : null,
        h('section', { class: 'fl-center fa-center' }, [
          h(AutomataGraph, { model: props.model, starts: props.model.start === null ? [] : [props.model.start], graphLabel: 'Finite automaton graph', tool: tool.value, selection: selection.value, source: source.value, active: active.value,
            activeEdge: activeEdge.value, traceIndex:step.value, visitedStates:trace.value.states.slice(0,step.value+1), traversedEdges:trace.value.states.slice(1,step.value+1).map((to,i)=>({from:trace.value.states[i]!,to,symbol:trace.value.symbols[i]!})), incomplete: incomplete.value, recenter: recenter.value, locate: locate.value,
            canUndo: history.canUndo.value, canRedo: history.canRedo.value, onUndo: history.undo, onRedo: history.redo,
            contextActions, issueCount: issues.value.length, toolsVisible: showTools.value, detailsVisible: showTests.value,
            onToggleTools: () => { showTools.value = !showTools.value; }, onToggleDetails: () => { showTests.value = !showTests.value; },
            footerText: error.value ? message.value : tool.value === 'transition' ? (source.value ? 'Select destination' : 'Select source') : tool.value === 'state' || tool.value === 'final' ? 'Select a position' : '', footerError: error.value,
            onProperties: openProperties, onCheck: () => { dialog.value = 'check'; }, onTable: () => { dialog.value = 'table'; },
            onDelete: (target: GraphSelection) => {
              if (target.kind === 'state') {
                removeState(props.model, target.id);
                selection.value = null; source.value = null; announce('State deleted.');
              } else {
                const edges = props.model.transitions.filter(edge => edge.from === target.from && edge.to === target.to);
                for (const edge of edges) setTransition(props.model, edge.from, edge.symbol, null);
                selection.value = null; announce('Connection deleted.');
              }
            },
            onBackground: background, onState: selectState, onEdge: selectEdge, onMove: (id: string, point: Point) => { moveState(props.model, id, point); } }),
        ]),
        showTests.value ? h('aside', { class: 'fl-sidebar fl-right', tabindex: 0, 'aria-label': 'Validation and word testing' }, [
          h('section', { class: 'fl-card fa-panel' }, [
          h('h3', 'Graph overview'),
          h('p', { class: 'fa-mono' }, alphabet.value.length ? 'Σ = { ' + alphabet.value.join(', ') + ' }' : 'Σ = ∅'),
          missing.value.length ? button('Complete with sink', fillSink, { disabled: props.model.states.length >= MAX_STATES }) : null,
          ]),
          h('section', { class: 'fl-card fa-panel' }, [
          h('h3', 'Test word'),
          h('input', { value: props.model.word, maxlength: MAX_WORD, spellcheck: false, 'aria-label':'Test word',
            placeholder: 'Λ', onInput: (event: Event) => { props.model.word = input(event); } }),
          h('p', { class: ['fl-result',trace.value.error?'fl-result-unknown':trace.value.accepted?'fl-result-accepted':'fl-result-rejected'], role: 'status' },
            trace.value.error ?? (trace.value.accepted ? 'Accepted' : 'Rejected')),
          trace.value.states.length ? h('div', { class: 'fa-trace' }, [

            h(InputProgress,{symbols:trace.value.symbols,consumed:step.value,previous:Math.max(0,step.value-1)}),
            h('p',{class:'fl-trace-current'},step.value > 0 ? name(trace.value.states[step.value-1]!) + ' → ' + name(trace.value.states[step.value]!) + ' · ' + trace.value.symbols[step.value-1] : 'Start · ' + name(trace.value.states[0]!)),
            h(TraceControls,{index:step.value,last:trace.value.states.length-1,session:trace.value,suspended:!!dialog.value||!!pending.value,onSeek:(index:number)=>{step.value=index;}}),
            h(TraceHistory,{entries:trace.value.states.map((id,i)=>({state:name(id),action:i?trace.value.symbols[i-1]:'Start'})),index:step.value,onSeek:(index:number)=>{step.value=index;}}),
          ]) : null,
          ]),
          dialog.value !== 'properties' && (selectedState.value || selectedEdges.value.length) ? h('section', { class: 'fl-card fa-panel' }, [stateInspector(), edgeInspector()]) : null,
        ]) : null,
      ]),
      pending.value ? h(PopupDialog, { title: 'Replace current graph?', headingId: 'fa-replace-title', onClose: () => { pending.value = null; } },
        { default: () => [h('p', 'This replaces your states, transitions, and test word. Export the current graph to keep a separate copy.'),
          h('div', { class: 'fa-actions' }, [button('Cancel', () => { pending.value = null; }),
            button(pending.value!.label, () => { if (pending.value) { apply(pending.value.state); announce(pending.value.label + ' complete.'); pending.value = null; } },
              { class: 'card-primary-button' })])] }) : null,
      dialog.value === 'properties' ? h(PopupDialog, { title: 'Graph properties', headingId: 'fa-properties-title', width: 480, onClose: () => { dialog.value = null; } },
        { default: () => [h('div', { class: 'fa-properties-dialog' }, [stateInspector(), edgeInspector(),
          !selectedState.value && !selectedEdges.value.length ? h('p', 'This component no longer exists.') : null]),
          message.value && error.value ? h('p', { class: 'fa-error', role: 'alert' }, message.value) : null] }) : null,
      dialog.value === 'table' ? h(PopupDialog, { title: 'Transition table', headingId: 'fa-table-title', width: 820, onClose: () => { dialog.value = null; } },
        { default: () => [h('p', '− marks the start state; + marks a final state. Missing destinations are shown as —.'),
          h('div', { class: 'fa-table-scroll' }, [h('table', { class: 'fa-table' }, [
            h('thead', [h('tr', [h('th', { scope: 'col' }, 'State'), ...alphabet.value.map(letter => h('th', { scope: 'col' }, letter))])]),
            h('tbody', props.model.states.map(state => h('tr', { key: state.id }, [
              h('th', { scope: 'row' }, (props.model.start === state.id ? '− ' : '') + (state.final ? '+ ' : '') + state.name),
              ...alphabet.value.map(letter => { const target = targetOf(props.model, state.id, letter); return h('td', { class: !target && 'fa-error' }, target ? name(target) : '—'); }),
            ]))),
          ])]) ] }) : null,
      dialog.value === 'check' ? h(PopupDialog, { title: 'Graph validation', headingId: 'fa-check-title', width: 650, onClose: () => { dialog.value = null; } },
        { default: () => [h('p', { class: issues.value.length ? 'fa-error' : 'fa-success' }, issues.value.length ? 'Incomplete graph' : 'Complete deterministic automaton'),
          missing.value.length ? h('div', { class: 'fa-actions' }, [button('Complete with sink', fillSink, { disabled: props.model.states.length >= MAX_STATES })]) : null,
          missing.value.length ? h('ul', { class: 'fa-issue-list' }, missing.value.map(edge => h('li', [
            h('span', name(edge.from) + ' has no transition on ' + edge.symbol),
            button('Locate', () => { selection.value = { kind: 'state', id: edge.from }; locate.value = { id: edge.from, token: Date.now() }; dialog.value = null; }),
          ]))) : h('ul', issues.value.map(issue => h('li', issue))) ] }) : null,
    ]);
  },
});

const automataVariants = [
  { value: 'fa', label: 'FA (deterministic)' },
  { value: 'tg', label: 'TG (nondeterministic)' },
] as const;

export const FiniteAutomata = defineComponent({
  name: 'FiniteAutomata',
  props: { model: { type: Object as PropType<AutomataModel>, required: true } },
  setup(props) {
    const onVariant = (value: string) => {
      const next = automataModes.find(mode => mode === value);
      if (next) props.model.mode = next;
    };
    return () => props.model.mode === 'tg'
      ? h(TransitionGraph, { model: props.model.variants.tg, variant: props.model.mode, variants: automataVariants, onVariant })
      : h(FiniteAutomataEditor, { model: props.model.variants.fa, variant: props.model.mode, variants: automataVariants, onVariant });
  },
});
