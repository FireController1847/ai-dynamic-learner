import { computed, defineComponent, h, onDeactivated, ref, watch, type PropType } from 'vue';
import { TraceControls } from '../shared/trace-controls.ts';
import { TraceHistory, InputProgress } from '../shared/trace-display.ts';
import { PopupDialog } from '../../../../components/dialogs/popup-dialog.ts';
import { downloadText } from '../../../../core/browser/file-download.ts';
import { AutomataGraph, type GraphSelection, type GraphTool, type GraphContextTarget, type GraphContextAction } from '../shared/graph.ts';
import { useGraphHistory } from '../shared/use-history.ts';
import { freePoint, moveState } from '../shared/graph-editing.ts';
import { MAX_STATES, MAX_WORD, type Point } from '../shared/graph-model.ts';
import { examples } from './examples.ts';
import { addState, alphabetOf, graphIssues, removeState, removeTransition, setStart, traceWord, updateTransition } from './machine.ts';
import { emptyTransitionGraph, exportTransitionGraph, importTransitionGraph, transitionGraphIsEmpty,
  normalizeLabel, validLabel, MAX_LABEL, type TransitionGraphModel } from './model.ts';
import '../shared/workspace.css';
import '../shared/graph-editor.css';
import '../shared/machine-workspace.css';

const input = (event: Event) => (event.target as HTMLInputElement | HTMLSelectElement).value;
const labelOf = (value: string) => value || 'Λ';
const tools: { id: GraphTool; label: string }[] = [
  { id: 'select', label: 'Select / move' },
  { id: 'state', label: 'Add state' },
  { id: 'final', label: 'Add final state' },
  { id: 'transition', label: 'Add transition' },
];

export const TransitionGraph = defineComponent({
  name: 'TransitionGraph',
  props: {
    model: { type: Object as PropType<TransitionGraphModel>, required: true },
    variant: { type: String, default: '' },
    variants: { type: Array as PropType<readonly { value: string; label: string }[]>, default: () => [] },
  },
  emits: { variant: (_value: string) => true },
  setup(props, { emit }) {
    const tool = ref<GraphTool>('select');
    const selection = ref<GraphSelection | null>(null);
    const source = ref<string | null>(null), label = ref('a'), destination = ref('');
    const message = ref(''), error = ref(false);
    const showTools = ref(true), showTests = ref(true);
    const fileInput = ref<HTMLInputElement | null>(null);
    const pending = ref<{ state: TransitionGraphModel; label: string } | null>(null);
    const dialog = ref<'table' | 'check' | 'properties' | null>(null);
    const recenter = ref(0), locate = ref<{ id: string; token: number } | null>(null);
    const step = ref(0);
    const alphabet = computed(() => alphabetOf(props.model));
    const issues = computed(() => graphIssues(props.model));
    const selectedState = computed(() => {
      const current = selection.value;
      return current?.kind === 'state' ? props.model.states.find(state => state.id === current.id) : undefined;
    });
    const selectedEdges = computed(() => {
      const current = selection.value;
      return current?.kind === 'edge' ? props.model.transitions.filter(edge => edge.from === current.from && edge.to === current.to) : [];
    });
    const trace = computed(() => traceWord(props.model, props.model.word));
    const active = computed(() => trace.value.steps[step.value]?.state ?? null);
    const activeEdge = computed(() => {
      const current = trace.value.steps[step.value], previous = trace.value.steps[step.value - 1];
      return current && previous && current.label !== null ?
        { from: previous.state, to: current.state, symbol: current.label } : null;
    });
    watch(trace, () => { step.value = 0; });
    watch(() => props.model.states.map(state => state.id), ids => {
      if (source.value && !ids.includes(source.value)) source.value = null;
      const current = selection.value;
      if (current && (current.kind === 'state' ? !ids.includes(current.id) :
        !ids.includes(current.from) || !ids.includes(current.to))) selection.value = null;
    });
    onDeactivated(() => { pending.value = null; dialog.value = null; source.value = null; });
    const name = (id: string) => props.model.states.find(state => state.id === id)?.name ?? id;
    function announce(text: string, isError = false) { message.value = text; error.value = isError; }
    function attempt(action: () => void) {
      try { action(); } catch (err) { announce(err instanceof Error ? err.message : 'Unable to edit the graph.', true); }
    }
    function chooseTool(value: GraphTool) { tool.value = value; source.value = null; announce(''); }
    function selectState(id: string) {
      selection.value = { kind: 'state', id }; destination.value = '';
      if (tool.value !== 'transition') return;
      if (!validLabel(normalizeLabel(label.value))) { announce('Enter letters, digits, or Λ before connecting states.', true); return; }
      if (!source.value) { source.value = id; announce('Select a destination for ' + name(id) + '.'); return; }
      const from = source.value;
      attempt(() => {
        updateTransition(props.model, from, id, label.value);
        selection.value = { kind: 'edge', from, to: id }; source.value = null;
        announce('Transition added.');
      });
    }
    function selectEdge(from: string, to: string) {
      selection.value = { kind: 'edge', from, to }; source.value = null; tool.value = 'select';
    }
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
          { label: props.model.starts.includes(target.id) ? 'Remove start designation' : 'Set as start state', disabled: props.model.starts.includes(target.id) && props.model.starts.length === 1, run: () => attempt(() => setStart(props.model, target.id, !props.model.starts.includes(target.id))) },
          { label: state.final ? 'Remove final designation' : 'Set as final state', run: () => { state.final = !state.final; } },
          { label: 'Delete state', run: () => { removeState(props.model, target.id); selection.value = null; source.value = null; announce('State deleted.'); } },
        ];
      }
      const edges = props.model.transitions.filter(edge => edge.from === target.from && edge.to === target.to);
      return [
        { label: 'Properties', run: () => openProperties(target) },
        ...edges.map(edge => ({ label: 'Remove ' + labelOf(edge.symbol), run: () => { removeTransition(props.model, edge); announce('Transition removed.'); } })),
        { label: 'Delete connection', run: () => { for (const edge of edges) removeTransition(props.model, edge); selection.value = null; announce('Connection deleted.'); } },
      ];
    }
    function background(point: Point) {
      if (tool.value === 'state' || tool.value === 'final') attempt(() => {
        const state = addState(props.model, point, tool.value === 'final');
        selection.value = { kind: 'state', id: state.id }; announce('State added.');
      });
      else { selection.value = null; source.value = null; }
    }
    function placeAutomatically() {
      attempt(() => {
        const point = freePoint(props.model);
        if (!point) throw new Error('There is no free grid position.');
        const state = addState(props.model, point, tool.value === 'final');
        selection.value = { kind: 'state', id: state.id }; locate.value = { id: state.id, token: Date.now() };
        announce('State added.');
      });
    }
    const history = useGraphHistory<Pick<TransitionGraphModel, 'states' | 'starts' | 'transitions'>>(
      () => JSON.stringify({ states: props.model.states, starts: props.model.starts, transitions: props.model.transitions }),
      snapshot => {
        props.model.states = snapshot.states;
        props.model.starts = snapshot.starts;
        props.model.transitions = snapshot.transitions;
        if (source.value && !snapshot.states.some(s => s.id === source.value)) source.value = null;
        const current = selection.value;
        if (current && (current.kind === 'state' ? !snapshot.states.some(s => s.id === current.id) :
          !snapshot.states.some(s => s.id === current.from) || !snapshot.states.some(s => s.id === current.to))) selection.value = null;
      },
    );
    function apply(state: TransitionGraphModel) {
      props.model.states = state.states; props.model.starts = state.starts;
      props.model.transitions = state.transitions; props.model.word = state.word;
      selection.value = null; source.value = null; tool.value = 'select'; step.value = 0; recenter.value++;
      history.reset();
    }
    function replace(state: TransitionGraphModel, action: string) {
      if (transitionGraphIsEmpty(props.model)) { apply(state); announce(action + ' complete.'); }
      else pending.value = { state, label: action };
    }
    async function importFile(event: Event) {
      const field = event.target as HTMLInputElement, file = field.files?.[0]; field.value = '';
      if (!file) return;
      try {
        if (file.size > 512 * 1024) throw new Error('Choose a JSON file smaller than 512 KiB.');
        replace(importTransitionGraph(await file.text()), 'Import');
      } catch (err) { announce(err instanceof Error ? err.message : 'Import failed.', true); }
    }
    async function exportFile() {
      try { await downloadText('transition-graph.json', exportTransitionGraph(props.model), 'application/json', { deferPaint: false }); announce('Export ready.'); }
      catch { announce('Could not export the graph.', true); }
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
    const button = (text: string, action: () => void, options: Record<string, unknown> = {}) =>
      h('button', { type: 'button', class: 'quiet-button', onClick: action, ...options }, text);
    const destinationOptions = () => props.model.states.map(state => h('option', { value: state.id, key: state.id }, state.name));
    function labelField(title: string) {
      return h('label', { class: 'fa-field' }, [title, h('input', { value: label.value, maxlength: MAX_LABEL * 2,
        placeholder: 'Λ', spellcheck: false, onInput: (event: Event) => { label.value = input(event); source.value = null; } })]);
    }
    function stateInspector() {
      const state = selectedState.value;
      if (!state) return null;
      const edges = props.model.transitions.filter(edge => edge.from === state.id);
      return h('section', { class: 'fa-inspector' }, [
        h('h3', 'State properties'),
        h('label', { class: 'fa-field' }, ['Name', h('input', { value: state.name, maxlength: 24,
          onChange: (event: Event) => rename(state.id, event) })]),
        h('label', { class: 'fa-check' }, [h('input', { type: 'checkbox', checked: props.model.starts.includes(state.id),
          disabled: props.model.starts.length === 1 && props.model.starts.includes(state.id),
          onChange: (event: Event) => attempt(() => setStart(props.model, state.id, (event.target as HTMLInputElement).checked)) }), 'Start state']),
        h('label', { class: 'fa-check' }, [h('input', { type: 'checkbox', checked: state.final,
          onChange: (event: Event) => { state.final = (event.target as HTMLInputElement).checked; } }), 'Final state']),
        h('h4', 'Outgoing transitions'),
        ...edges.map(edge => button(labelOf(edge.symbol) + ' → ' + name(edge.to), () => selectEdge(edge.from, edge.to))),
        !edges.length ? h('p', { class: 'fa-muted' }, 'No outgoing transitions.') : null,
        labelField('New transition label'),
        h('label', { class: 'fa-field' }, ['Destination', h('select', { value: destination.value,
          onChange: (event: Event) => { destination.value = input(event); } },
          [h('option', { value: '' }, 'Choose state…'), ...destinationOptions()])]),
        button('Add transition', () => attempt(() => {
          updateTransition(props.model, state.id, destination.value, label.value); announce('Transition added.');
        }), { disabled: !validLabel(normalizeLabel(label.value)) || !destination.value }),
        button('Delete state', () => { removeState(props.model, state.id); selection.value = null; announce('State deleted.'); },
          { class: 'quiet-button delete-button' }),
      ]);
    }
    function edgeInspector() {
      const edges = selectedEdges.value;
      if (!edges.length) return null;
      return h('section', { class: 'fa-inspector' }, [
        h('h3', 'Transition properties'), h('p', name(edges[0]!.from) + ' → ' + name(edges[0]!.to)),
        ...edges.map(edge => h('div', { class: 'fa-transition-field', key: edge.symbol }, [
          h('input', { value: labelOf(edge.symbol), maxlength: MAX_LABEL * 2, spellcheck: false,
            'aria-label': 'Edit transition label ' + labelOf(edge.symbol),
            onKeydown: (event: KeyboardEvent) => { if (event.key === 'Enter') (event.target as HTMLInputElement).blur(); },
            onChange: (event: Event) => {
              const field = event.target as HTMLInputElement;
              try {
                updateTransition(props.model, edge.from, edge.to, field.value, edge);
                field.value = labelOf(normalizeLabel(field.value)); announce('Transition updated.');
              } catch (err) { field.value = labelOf(edge.symbol); announce(err instanceof Error ? err.message : 'Invalid label.', true); }
            } }),
          button('Remove', () => removeTransition(props.model, edge), { 'aria-label': 'Remove transition on ' + labelOf(edge.symbol) }),
        ])),
        button('Delete connection', () => {
          for (const edge of [...edges]) removeTransition(props.model, edge);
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
          button('Place state automatically', placeAutomatically, { disabled: props.model.states.length >= MAX_STATES }),
          ]),
          h('section', { class: 'fl-card fa-panel' }, [
            h('h3', 'Workspace'),
          button('New', () => replace(emptyTransitionGraph(), 'New graph')),
          button('Import', () => fileInput.value?.click()),
          button('Export', () => { void exportFile(); }),
          h('select', { 'aria-label': 'Load example', value: '', onChange: (event: Event) => {
            const field = event.target as HTMLSelectElement, example = examples[Number(field.value)]; field.value = '';
            if (example) replace(example.build(), 'Load example');
          } }, [h('option', { value: '', disabled: true }, 'Choose an example…'), ...examples.map((example, i) => h('option', { value: String(i) }, example.label))]),
          ]),
          tool.value === 'transition' ? h('section', { class: 'fl-card fa-panel' }, [
            h('h3', 'Transition options'),
          tool.value === 'transition' ? labelField('Transition label') : null,
            button('Cancel', () => { source.value = null; tool.value = 'select'; }, { disabled: false }),
          ]) : null,
        ]) : null,
        h('section', { class: 'fl-center fa-center' }, [
          h(AutomataGraph, { model: props.model, starts: props.model.starts, graphLabel: 'Transition graph',
            tool: tool.value, selection: selection.value, source: source.value, active: active.value,
            activeEdge: activeEdge.value, traceIndex:step.value, visitedStates:trace.value.steps.slice(0,step.value+1).map(entry=>entry.state), traversedEdges:trace.value.steps.slice(1,step.value+1).map((entry,i)=>({from:trace.value.steps[i]!.state,to:entry.state,symbol:entry.label??''})), incomplete: [], recenter: recenter.value, locate: locate.value,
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
                for (const edge of edges) removeTransition(props.model, edge);
                selection.value = null; announce('Connection deleted.');
              }
            },
            onBackground: background, onState: selectState, onEdge: selectEdge, onMove: (id: string, point: Point) => { moveState(props.model, id, point); } }),
        ]),
        showTests.value ? h('aside', { class: 'fl-sidebar fl-right', tabindex: 0, 'aria-label': 'Validation and word testing' }, [
          h('section', { class: 'fl-card fa-panel' }, [
          h('h3', 'Graph overview'),
          h('p', { class: 'fa-mono' }, alphabet.value.length ? 'Σ = { ' + alphabet.value.join(', ') + ' }' : 'Σ = ∅'),
          ]),
          h('section', { class: 'fl-card fa-panel' }, [
          h('h3', 'Test word'),
          h('input', { value: props.model.word, maxlength: MAX_WORD, spellcheck: false, 'aria-label':'Test word',
            placeholder: 'Λ', onInput: (event: Event) => { props.model.word = input(event); } }),
          h('p', { class: ['fl-result',trace.value.error?'fl-result-unknown':trace.value.accepted?'fl-result-accepted':'fl-result-rejected'], role: 'status' },
            trace.value.error ?? (trace.value.accepted ? 'Accepted' : 'Rejected')),
          trace.value.steps.length ? h('div', { class: 'fa-trace' }, [
            h('p',{class:'fl-trace-note'},trace.value.accepted?'Shortest accepting path':'Furthest reachable path · no accepting path'),
            h(InputProgress,{symbols:[...normalizeLabel(props.model.word)],consumed:trace.value.steps[step.value]?.consumed ?? 0,previous:trace.value.steps[step.value-1]?.consumed ?? 0}),
            h('p',{class:'fl-trace-current'},step.value > 0 ? name(trace.value.steps[step.value-1]!.state) + ' → ' + name(trace.value.steps[step.value]!.state) + ' · ' + labelOf(trace.value.steps[step.value]!.label ?? '') : 'Start · ' + name(trace.value.steps[0]!.state)),
            h(TraceControls,{index:step.value,last:trace.value.steps.length-1,session:trace.value,suspended:!!dialog.value||!!pending.value,onSeek:(index:number)=>{step.value=index;}}),
            h(TraceHistory,{entries:trace.value.steps.map(entry=>({state:name(entry.state),action:entry.label===null?'Start':labelOf(entry.label),detail:entry.consumed+' consumed'})),index:step.value,onSeek:(index:number)=>{step.value=index;}}),
          ]) : null,
          ]),
          dialog.value !== 'properties' && (selectedState.value || selectedEdges.value.length) ? h('section', { class: 'fl-card fa-panel' }, [stateInspector(), edgeInspector()]) : null,
        ]) : null,
      ]),
      pending.value ? h(PopupDialog, { title: 'Replace current graph?', headingId: 'tg-replace-title', onClose: () => { pending.value = null; } },
        { default: () => [h('p', 'This replaces your states, transitions, and test word. Export the current graph to keep a separate copy.'),
          h('div', { class: 'fa-actions' }, [button('Cancel', () => { pending.value = null; }),
            button(pending.value!.label, () => { if (pending.value) { apply(pending.value.state); announce(pending.value.label + ' complete.'); pending.value = null; } },
              { class: 'card-primary-button' })])] }) : null,
      dialog.value === 'properties' ? h(PopupDialog, { title: 'Graph properties', headingId: 'tg-properties-title', width: 480, onClose: () => { dialog.value = null; } },
        { default: () => [h('div', { class: 'fa-properties-dialog' }, [stateInspector(), edgeInspector(),
          !selectedState.value && !selectedEdges.value.length ? h('p', 'This component no longer exists.') : null]),
          message.value && error.value ? h('p', { class: 'fa-error', role: 'alert' }, message.value) : null] }) : null,
      dialog.value === 'table' ? h(PopupDialog, { title: 'Transition table', headingId: 'tg-table-title', width: 820, onClose: () => { dialog.value = null; } },
        { default: () => [h('p', '− marks a start state; + marks a final state. Λ labels consume no input.'),
          h('div', { class: 'fa-table-scroll' }, [h('table', { class: 'fa-table' }, [
            h('thead', [h('tr', ['From', 'Label', 'To'].map(text => h('th', { scope: 'col' }, text)))]),
            h('tbody', props.model.transitions.map(edge => h('tr', { key: JSON.stringify([edge.from, edge.to, edge.symbol]) }, [
              h('td', (props.model.starts.includes(edge.from) ? '− ' : '') + (props.model.states.some(s => s.id === edge.from && s.final) ? '+ ' : '') + name(edge.from)),
              h('td', labelOf(edge.symbol)),
              h('td', (props.model.starts.includes(edge.to) ? '− ' : '') + (props.model.states.some(s => s.id === edge.to && s.final) ? '+ ' : '') + name(edge.to)),
            ]))),
          ])]), !props.model.transitions.length ? h('p', { class: 'fa-muted' }, 'No transitions.') : null] }) : null,
      dialog.value === 'check' ? h(PopupDialog, { title: 'Graph validation', headingId: 'tg-check-title', width: 650, onClose: () => { dialog.value = null; } },
        { default: () => [h('p', { class: issues.value.length ? 'fa-error' : 'fa-success' }, issues.value.length ? 'Incomplete graph' : 'Valid transition graph'),
          ...issues.value.map(issue => h('p', issue)),
          h('p', 'A transition graph does not require a destination for every input symbol. Multiple starts, nondeterministic edges, and Λ transitions are valid.')] }) : null,
    ]);
  },
});
