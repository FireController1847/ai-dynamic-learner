import { computed, defineComponent, h, ref, shallowRef, watch, onActivated, onDeactivated, onBeforeUnmount, type PropType } from 'vue';
import { TraceControls } from './trace-controls.ts';
import { TraceHistory, InputProgress } from './trace-display.ts';
import { PopupDialog } from '../../../../components/dialogs/popup-dialog.ts';
import { downloadText } from '../../../../core/browser/file-download.ts';
import { AutomataGraph, type GraphTool, type GraphSelection, type GraphContextTarget, type GraphContextAction, type NodePresentation } from './graph.ts';
import { useGraphHistory } from './use-history.ts';
import { createId } from '../../../../core/ids.ts';
import { freePoint, moveState, snap, available, nextName } from './graph-editing.ts';
import { MAX_STATES, type Point, type Transition } from './graph-model.ts';
import { BLANK, MAX_INPUT, MAX_STEPS, operations, isPda, isHalt, isSymbol, readSymbol, parseRule, displayRule, alphabets, machineIssues,
  pruneExcluded, setEdge, removeEdge, emptyMachine, type MachineDraft, type MachineKind, type Operation, type Instruction } from './machine-model.ts';
import { execute, initial, halt, choices, failedChoice, noExit, type Configuration, type Execution, type Outcome, type Choice } from './machine-simulation.ts';
import { machineExamples } from './machine-examples.ts';
import { TapeStrip } from './tape-strip.ts';
import './workspace.css';
import './graph-editor.css';
import './machine-workspace.css';

const input = (event: Event) => (event.target as HTMLInputElement | HTMLSelectElement).value;
const subscript = (n: number) => String(n).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]!);
const statusLabel: Record<Outcome,string> = { accepted:'Accepted', rejected:'Rejected', crashed:'Crashed', loop:'Loop detected', unknown:'Undetermined', running:'Running' };
type EditRule = { read: string; write: string; move: 'L' | 'R' };

export const MachineWorkspace = defineComponent({
  name: 'MachineWorkspace',
  props: {
    model: { type: Object as PropType<MachineDraft>, required: true },
    kind: { type: String as PropType<MachineKind>, required: true },
    appLabel: { type: String, required: true },
    exportFile: { type: Function as PropType<() => string>, required: true },
    importFile: { type: Function as PropType<(text: string) => () => void>, required: true },
    variant: { type: String, default: '' },
    variants: { type: Array as PropType<readonly {value:string;label:string}[]>, default: () => [] },
  },
  emits: { variant: (_value: string) => true },
  setup(props, { emit }) {
    const tool = ref<GraphTool>('select'), operation = ref<Operation>('START');
    const placementValue = ref('X'), placementStack = ref<1|2>(1);
    const selection = ref<GraphSelection | null>(null), source = ref<string | null>(null);
    const symbol = ref('a'), write = ref('a'), direction = ref<'L'|'R'>('R');
    const showTools = ref(true), showDetails = ref(true), recenter = ref(0);
    const locate = ref<{id:string;token:number} | null>(null);
    const file = ref<HTMLInputElement | null>(null);
    const message = ref(''), error = ref(false);
    const pending = shallowRef<{ label: string; apply: () => void } | null>(null);
    const dialog = ref<'check'|'properties'|'table'|'trace'|null>(null);
    const mode = ref<'automatic'|'manual'>('automatic');
    const result = shallowRef<Execution | null>(null);
    const manual = shallowRef<Configuration[]>([]);
    const manualOutcome = ref<Outcome>('running'), manualReason = ref('');
    const step = ref(0), tracePage = ref(0), busy = ref(false);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const alphabet = computed(() => alphabets(props.model, props.kind));
    const issues = computed(() => machineIssues(props.model, props.kind));
    const starts = computed(() => props.model.states.filter(s => s.operation === 'START').map(s => s.id));
    const selectedState = computed(() => {
      const target = selection.value; return target?.kind === 'state' ? props.model.states.find(s => s.id === target.id) : undefined;
    });
    const selectedEdges = computed(() => {
      const target = selection.value; return target?.kind === 'edge' ? props.model.transitions.filter(e => e.from === target.from && e.to === target.to) : [];
    });
    const steps = computed(() => mode.value === 'manual' ? manual.value : result.value?.steps ?? []);
    const current = computed(() => steps.value[step.value]);
    const traceEntries = computed(() => steps.value.map((config,i)=>({ state: name(config.state), action: config.edge ? displayRule(props.kind,config.edge.symbol) || '→' : 'Start', detail: i === 0 ? undefined : isPda(props.kind) ? config.offset + ' consumed' : props.kind === 'tm' ? 'Cell '+config.offset : config.tape.length+' in store' })));
    const possible = computed(() => mode.value === 'manual' && manualOutcome.value === 'running' && current.value ? choices(props.model, props.kind, current.value) : []);
    const nondeterministic = computed(() => props.kind === 'pda' || props.kind === '2pda');
    const status = computed(() => mode.value === 'manual' ? manualOutcome.value : result.value?.status);
    const reason = computed(() => mode.value === 'manual' ? manualReason.value : result.value?.reason ?? '');
    const byId = (id:string) => props.model.states.find(node => node.id === id);
    const instructionName = (node:Instruction) => ['START','ACCEPT','REJECT'].includes(node.operation) ? node.operation :
      node.operation + subscript(props.model.states.filter(s => s.operation === node.operation).findIndex(s => s.id === node.id) + 1);
    const name = (id:string) => { const node = byId(id); return node ? (props.kind === 'tm' && node.operation === 'STATE' ? node.name : instructionName(node)) : id; };
    function presentation(id:string): NodePresentation {
      const node = byId(id);
      if (!node) return { shape:'circle',label:'?' };
      const shape = ['START','ACCEPT','REJECT'].includes(node.operation) ? 'oval' :
        ['READ','POP'].includes(node.operation) ? 'diamond' : ['PUSH','ADD'].includes(node.operation) ? 'rectangle' : 'circle';
      const isWrite = node.operation === 'PUSH' || node.operation === 'ADD';
      const sub = props.kind === '2pda' && (node.operation === 'PUSH' || node.operation === 'POP')
        ? 'S' + node.stack
        : undefined;
      return { shape, label: name(id), value: isWrite ? node.value : undefined, sublabel: sub };
    }
    function announce(text:string, failed = false) { message.value = text; error.value = failed; }
    function attempt(fn:()=>void) { try { fn(); announce(''); } catch(e) { announce(e instanceof Error ? e.message : 'Operation failed.',true); } }
    function cancelRun() { if (timer !== undefined) clearTimeout(timer); timer = undefined; busy.value = false; }
    function resetTrace() { cancelRun(); result.value = null; manual.value = []; manualOutcome.value = 'running'; manualReason.value = ''; step.value = 0; tracePage.value = 0; }
    watch(() => [props.kind, props.model], () => { selection.value = null; source.value = null; tool.value = 'select'; mode.value = 'automatic'; resetTrace(); recenter.value++; }, { flush:'sync' });
    let activeWorkspace = true;
    function scheduleTest() {
      resetTrace();
      if (!activeWorkspace || issues.value.length) return;
      busy.value = true;
      timer = setTimeout(() => { timer = undefined; test(false); }, 150);
    }
    watch(() => JSON.stringify([props.kind, mode.value, props.model.states.map(({id,operation,value,stack})=>[id,operation,value,stack]),props.model.transitions,props.model.excluded,props.model.word]), scheduleTest, {flush:'post', immediate:true});
    onActivated(() => { activeWorkspace = true; scheduleTest(); });
    onDeactivated(() => { activeWorkspace = false; cancelRun(); dialog.value = null; pending.value = null; source.value = null; }); onBeforeUnmount(cancelRun);
    function test(interactive = true) {
      resetTrace();
      if (issues.value.length) { if (interactive) dialog.value = 'check'; return; }
      if (mode.value === 'manual') {
        try { manual.value = [initial(props.model,props.kind)]; updateManual(); }
        catch(e) { manualOutcome.value = 'unknown'; manualReason.value = String(e instanceof Error ? e.message : e); }
        return;
      }
      busy.value = true;
      timer = setTimeout(() => { timer = undefined; try { result.value = execute(props.model,props.kind); } catch(e) { result.value = {status:'unknown',reason:String(e),steps:[]}; } finally { busy.value = false; } },0);
    }
    function updateManual() {
      const config = current.value; if (!config) return;
      const outcome = halt(props.model,props.kind,config);
      manualOutcome.value = outcome; manualReason.value = outcome === 'accepted' ? '' : outcome === 'rejected' ? 'This path only; use automatic search to test membership.' : '';
      if (outcome === 'running' && !choices(props.model,props.kind,config).length) { manualOutcome.value = noExit(props.kind); manualReason.value = 'No matching exit on this path.'; }
    }
    function advance(choice:Choice) {
      if (!current.value || mode.value !== 'manual' || manualOutcome.value !== 'running') return;
      if (!choice.next || manual.value.length >= MAX_STEPS) { manualOutcome.value = choice.next ? 'unknown' : failedChoice(choice); manualReason.value = choice.reason ?? 'Execution limit reached.'; return; }
      manual.value = [...manual.value.slice(0,step.value+1), choice.next]; step.value = manual.value.length - 1; updateManual();
    }
    function go(index:number) {
      if (index < 0 || index >= steps.value.length) return;
      step.value = index;
      if (mode.value === 'manual') { manual.value = manual.value.slice(0,index+1); updateManual(); }
    }
    function chooseTool(next:GraphTool, op?:Operation) { tool.value = next; source.value = null; if (op) operation.value = op; announce(''); }
    function add(point:Point, op:Operation) {
      if (op === 'START' && starts.value.length) throw new Error('Only one START is allowed.');
      if (props.model.states.length >= MAX_STATES) throw new Error('State limit reached.');
      const next = snap(point);
      if (!available(props.model,next)) throw new Error('Place instructions at least four grid spaces apart.');
      const id = createId();
      const value = op === 'PUSH' || op === 'ADD' ? placementValue.value : '';
      if ((op === 'PUSH' || op === 'ADD') && !isSymbol(value)) throw new Error('Choose one letter or digit.');
      props.model.states.push({id,name:nextName(props.model),...next,final:op==='ACCEPT',operation:op,value,stack:props.kind==='2pda'&&['PUSH','POP'].includes(op)?placementStack.value:1});
      selection.value = {kind:'state',id}; tool.value = 'select'; source.value = null;
    }
    function deleteState(id:string) { props.model.transitions = props.model.transitions.filter(e => e.from !== id && e.to !== id); props.model.states = props.model.states.filter(s => s.id !== id); pruneExcluded(props.model,props.kind); selection.value = null; source.value = null; }
    function labelFor(from:string) {
      const node = byId(from);
      if (props.kind === 'tm') return symbol.value + '/' + write.value + '/' + direction.value;
      return node?.operation === 'READ' || node?.operation === 'POP' ? symbol.value : '';
    }
    function onState(id:string) {
      selection.value = {kind:'state',id};
      if (tool.value !== 'transition') return;
      if (!source.value) {
        if (isHalt(byId(id)!.operation)) { announce('Halt instructions have no outgoing edges.',true); return; }
        source.value = id; return;
      }
      const from = source.value;
      attempt(() => { setEdge(props.model,props.kind,{from,to:id,symbol:labelFor(from)}); source.value = null; selection.value = {kind:'edge',from,to:id}; });
    }
    function onEdge(from:string,to:string) { selection.value = {kind:'edge',from,to}; source.value = null; tool.value = 'select'; }
    function openProperties(target:GraphSelection) { selection.value = target; source.value = null; tool.value = 'select'; dialog.value = 'properties'; }
    function contextActions(target:GraphContextTarget):GraphContextAction[] {
      if (target.kind === 'background') return operations(props.kind).map(op => ({ label:'Add '+op, disabled:props.model.states.length >= MAX_STATES || (op === 'START' && !!starts.value.length) || target.point.x < 0 || target.point.x > 1440 || target.point.y < 0 || target.point.y > 960,run:()=>attempt(()=>add(target.point,op)) }));
      if (target.kind === 'state') return [{label:'Properties',run:()=>openProperties(target)},{label:'Delete instruction',run:()=>deleteState(target.id)}];
      const edges = props.model.transitions.filter(e => e.from === target.from && e.to === target.to);
      return [{label:'Properties',run:()=>openProperties(target)},...edges.map(edge=>({label:'Remove '+(displayRule(props.kind,edge.symbol)||'unconditional exit'),run:()=>removeEdge(props.model,props.kind,edge)})),{label:'Delete connection',run:()=>{for(const edge of edges)removeEdge(props.model,props.kind,edge);selection.value=null;}}];
    }
    const history = useGraphHistory<Pick<MachineDraft, 'states' | 'transitions' | 'excluded'>>(
      () => JSON.stringify({ states: props.model.states, transitions: props.model.transitions, excluded: props.model.excluded }),
      snapshot => {
        props.model.states = snapshot.states;
        props.model.transitions = snapshot.transitions;
        props.model.excluded = snapshot.excluded;
        if (source.value && !snapshot.states.some(s => s.id === source.value)) source.value = null;
        const current = selection.value;
        if (current && (current.kind === 'state' ? !snapshot.states.some(s => s.id === current.id) :
          !snapshot.states.some(s => s.id === current.from) || !snapshot.states.some(s => s.id === current.to))) selection.value = null;
      },
      () => [props.kind, props.model],
    );
    function replaceDraft(next:MachineDraft) { Object.assign(props.model,next); selection.value = null; source.value = null; tool.value = 'select'; resetTrace(); recenter.value++; history.reset(); }
    function request(label:string,apply:()=>void) { pending.value={label,apply}; }
    async function load(event:Event) {
      const field = event.target as HTMLInputElement, selected = field.files?.[0]; field.value = '';
      if (!selected) return;
      try { if (selected.size > 8*1024*1024) throw new Error('File exceeds 8 MiB.'); request('Import',props.importFile(await selected.text())); }
      catch(e) { announce(e instanceof Error ? e.message : 'Import failed.',true); }
    }
    async function save() { try { await downloadText(props.appLabel.toLowerCase().replaceAll(' ','-')+'.json',props.exportFile(),'application/json',{deferPaint:false}); announce('Export ready.'); } catch { announce('Could not export the machine.',true); } }
    const button = (text:string,run:()=>void,extra:Record<string,unknown>={}) => h('button',{type:'button',class:'quiet-button',onClick:run,...extra},text);
    const card = (title:string,children:ReturnType<typeof h>[]) => h('section',{class:'fl-card fa-panel'},[h('h3',title),...children]);
    function field(label:string,value:string,change:(value:string)=>void,extra:Record<string,unknown>={}) { return h('label',{class:'fa-field'},[label,h('input',{value,maxlength:2,spellcheck:false,onInput:(e:Event)=>change(input(e)),...extra})]); }
    function moveField(value:'L'|'R',change:(value:'L'|'R')=>void) { return h('label',{class:'fa-field'},['Move',h('select',{value,onChange:(e:Event)=>change(input(e)==='L'?'L':'R')},[h('option',{value:'L'},'Left (L)'),h('option',{value:'R'},'Right (R)')])]); }
    function transitionOptions() {
      const branch = source.value ? byId(source.value)?.operation : undefined;
      const fields = props.kind === 'tm' ? [field('Read',symbol.value,v=>{symbol.value=v;}),field('Write',write.value,v=>{write.value=v;}),moveField(direction.value,v=>{direction.value=v;}),h('div',{class:'fa-actions'},[button('Read Δ',()=>{symbol.value=BLANK;}),button('Write Δ',()=>{write.value=BLANK;})])] :
        !branch || branch === 'READ' || branch === 'POP' ? [field('Symbol (Δ = blank)',symbol.value,v=>{symbol.value=v;}),button('Δ Blank',()=>{symbol.value=BLANK;})] : [h('p',{class:'fa-muted'},'Unconditional exit')];
      return card('Transition options',[...fields,button('Cancel',()=>{chooseTool('select');})]);
    }
    function changeRule(edge:Transition,rule:string,event?:Event) {
      try { setEdge(props.model,props.kind,{...edge,symbol:rule},edge); announce(''); }
      catch(e) { if(event) (event.target as HTMLInputElement).value = edge.symbol; announce(e instanceof Error ? e.message : 'Invalid rule.',true); }
    }
    function edgeEditor(edge:Transition) {
      const key = edge.from+':'+edge.to+':'+edge.symbol;
      const rule = parseRule(edge.symbol);
      return h('div',{class:'machine-rule',key},[
        h('strong',name(edge.from)+' → '+name(edge.to)),
        props.kind === 'tm' && rule ? h('div',{class:'machine-rule-fields'},[
          field('Read',rule.read,()=>{}, {onInput:undefined,onChange:(e:Event)=>{const v=input(e);changeRule(edge,v+'/'+rule.write+'/'+rule.move);}}),
          field('Write',rule.write,()=>{}, {onInput:undefined,onChange:(e:Event)=>changeRule(edge,rule.read+'/'+input(e)+'/'+rule.move)}),
          moveField(rule.move,v=>changeRule(edge,rule.read+'/'+rule.write+'/'+v)),
        ]) : edge.symbol ? field('Label',edge.symbol,()=>{}, {onInput:undefined,onChange:(e:Event)=>changeRule(edge,input(e),e)}) : h('p',{class:'fa-muted'},'Unconditional'),
        button('Remove',()=>removeEdge(props.model,props.kind,edge),{class:'quiet-button delete-button'}),
      ]);
    }
    function properties() {
      const node = selectedState.value;
      if (node) return [
        h('p',name(node.id)+' · '+node.operation),
        ...(node.operation === 'STATE' ? [field('Name',node.name,()=>{}, {maxlength:24,onInput:undefined,onChange:(e:Event)=>attempt(()=>{const v=input(e).trim();if(!v||props.model.states.some(s=>s.id!==node.id&&s.name===v))throw new Error('Use a unique name.');node.name=v;})})] : []),
        ...(['ADD','PUSH'].includes(node.operation) ? [field('Character',node.value,()=>{}, {onInput:undefined,onChange:(e:Event)=>attempt(()=>{const v=input(e);if(!isSymbol(v))throw new Error('Enter one letter or digit.');node.value=v;pruneExcluded(props.model,props.kind);})})] : []),
        ...(props.kind==='2pda' && ['PUSH','POP'].includes(node.operation) ? [h('label',{class:'fa-field'},['Stack',h('select',{value:String(node.stack),onChange:(e:Event)=>{node.stack=input(e)==='2'?2:1;}},[h('option',{value:'1'},'Stack 1'),h('option',{value:'2'},'Stack 2')])])] : []),
        ...props.model.transitions.filter(edge=>edge.from===node.id).map(edgeEditor),
        button('Delete instruction',()=>deleteState(node.id),{class:'quiet-button delete-button'}),
      ];
      return selectedEdges.value.length ? selectedEdges.value.map(edgeEditor) : [h('p',{class:'fa-muted'},'Select a graph component.')];
    }
    function memoryDisplay(config:Configuration) {
      const pda = isPda(props.kind);
      return [
        pda?h(InputProgress,{symbols:config.tape,consumed:config.offset,previous:steps.value[step.value-1]?.offset??0,endSymbol:BLANK}):h(TapeStrip,{label:props.kind==='tm'?'Tape':'Store · front',cells:config.tape,active:props.kind==='tm'?config.offset:0,blank:true,indexed:props.kind==='tm'}),
        ...(pda?[h(TapeStrip,{label:'Stack 1 (top first)',cells:config.stack1,active:0,blank:true}),...(props.kind==='2pda'?[h(TapeStrip,{label:'Stack 2 (top first)',cells:config.stack2,active:0,blank:true})]:[])]:[]),
      ];
    }
    function tests() {
      const manualMode=mode.value==='manual';
      const outcome=status.value;
      const config=current.value;
      const next=possible.value;
      const label=issues.value.length?'Check graph':busy.value?'Testing…':outcome===undefined?'Ready':
        manualMode&&outcome==='rejected'?'Path rejected':statusLabel[outcome];
      const note=reason.value;
      return card('Test word',[
        h('input',{value:props.model.word,maxlength:MAX_INPUT*2,spellcheck:false,placeholder:'Λ','aria-label':'Test word',onInput:(e:Event)=>{props.model.word=[...input(e)].slice(0,MAX_INPUT).join('');}}),
        ...(nondeterministic.value?[h('select',{value:mode.value,'aria-label':'Execution mode',onChange:(e:Event)=>{mode.value=input(e)==='manual'?'manual':'automatic';}},[h('option',{value:'automatic'},'Automatic search'),h('option',{value:'manual'},'Manual choices')])]:[]),
        h('p',{class:['fl-result','fl-result-'+(outcome??'unknown')],role:'status'},label),
        ...(note&&!(outcome==='accepted'&&!manualMode)&&note!=='Reached REJECT or input remains.'?[h('p',{class:'fl-trace-note'},note)]:[]),
        ...(config?[
          h('p',{class:'fl-trace-current'},config.edge?name(config.edge.from)+' → '+name(config.state)+(config.edge.symbol?' · '+displayRule(props.kind,config.edge.symbol):''):'Start · '+name(config.state)),
          ...memoryDisplay(config),
          h(TraceControls,{index:step.value,last:steps.value.length-1,session:steps.value,manual:manualMode,canAdvance:next.length===1,restartable:manualMode,
            suspended:!!dialog.value||!!pending.value,onSeek:go,onAdvance:()=>{if(next.length===1)advance(next[0]!);},onRestart:()=>test()}),
          ...(manualMode&&next.length>1?[h('div',{class:'fl-branch-options'},[h('strong','Choose an exit'),...next.map((choice,i)=>button(name(choice.edge.to)+(choice.edge.symbol?' · '+displayRule(props.kind,choice.edge.symbol):'')+' ('+(i+1)+')',()=>advance(choice)))])]:[]),
          h(TraceHistory,{entries:traceEntries.value,index:step.value,onSeek:go}),
          button('Trace table',()=>{tracePage.value=Math.floor(step.value/50);dialog.value='trace';}),
        ]:[]),
      ]);
    }
    function overview() {
      return card('Graph overview',[
        h('p',{class:'fa-muted'},'Input alphabet'),
        h('p',{class:'fa-mono'},'Σ = {'+alphabet.value.input.join(', ')+'}'),
        h('p',{class:'fa-muted'},props.kind==='tm'?'Tape alphabet':props.kind==='pm'?'Store alphabet':'Stack alphabet'),
        h('p',{class:'fa-mono'},'{'+[...alphabet.value.memory,BLANK].join(', ')+'}'),
        ...(!isPda(props.kind)?alphabet.value.inferred.map(symbol=>h('label',{class:'fa-check'},[h('input',{type:'checkbox',checked:props.model.excluded.includes(symbol),onChange:(e:Event)=>{props.model.excluded=(e.target as HTMLInputElement).checked?[...props.model.excluded,symbol]:props.model.excluded.filter(v=>v!==symbol);}}),symbol+' — '+(props.kind==='tm'?'tape':'store')+' only'])):[]),

      ]);
    }
    function table(headers:string[],rows:string[][]) {return h('div',{class:'fa-table-scroll'},[h('table',{class:'fa-table'},[h('thead',[h('tr',headers.map(v=>h('th',{scope:'col'},v)))]),h('tbody',rows.map(row=>h('tr',row.map(v=>h('td',v)))) )])]);}
    function renderDialog() {
      const close=()=>{dialog.value=null;};
      if(dialog.value==='check')return h(PopupDialog,{title:'Check graph',headingId:'machine-check',width:600,onClose:close},{default:()=>issues.value.length?[...issues.value.map(issue=>h('div',{class:'machine-issue'},[h('span',issue.message),issue.id?button('Locate',()=>{locate.value={id:issue.id!,token:Date.now()};selection.value={kind:'state',id:issue.id!};close();}):null]))]:[h('p','All structural checks pass.')]});
      if(dialog.value==='properties')return h(PopupDialog,{title:'Properties',headingId:'machine-properties',width:480,onClose:close},{default:()=>[h('div',{class:'fa-properties-dialog'},properties()),error.value?h('p',{class:'fa-error',role:'alert'},message.value):null]});
      if(dialog.value==='table')return h(PopupDialog,{title:'Transition table',headingId:'machine-table',width:760,onClose:close},{default:()=>[props.kind==='tm'?table(['Source','Read','Write','Move','Destination'],props.model.transitions.map(edge=>{const rule=parseRule(edge.symbol);return [name(edge.from),rule?.read??'—',rule?.write??'—',rule?.move??'—',name(edge.to)];})):table(['From','Branch','To'],props.model.transitions.map(edge=>[name(edge.from),edge.symbol||'—',name(edge.to)]))]});
      if(dialog.value==='trace')return h(PopupDialog,{title:'Execution trace',headingId:'machine-trace',width:900,onClose:close},{default:()=>[
        h('p',status.value?statusLabel[status.value]+' · '+reason.value:''),
        table(['Step','Instruction','Action',...(isPda(props.kind)?['Remaining input','Stack 1',...(props.kind==='2pda'?['Stack 2']:[])]:[props.kind==='tm'?'Tape':'Store',...(props.kind==='tm'?['Head']:[])])],steps.value.slice(tracePage.value*50,tracePage.value*50+50).map((c,i)=>[String(tracePage.value*50+i),name(c.state),c.edge?displayRule(props.kind,c.edge.symbol)||'Unconditional':'Initial',...(isPda(props.kind)?[c.tape.slice(c.offset).join('')||BLANK,c.stack1.join('')||BLANK,...(props.kind==='2pda'?[c.stack2.join('')||BLANK]:[])]:[c.tape.join('')||BLANK,...(props.kind==='tm'?[String(c.offset)]:[])])])),
        h('div',{class:'fa-actions'},[button('Previous page',()=>tracePage.value--,{disabled:tracePage.value===0}),h('span','Page '+(tracePage.value+1)+' / '+Math.max(1,Math.ceil(steps.value.length/50))),button('Next page',()=>tracePage.value++,{disabled:(tracePage.value+1)*50>=steps.value.length})]),
      ]});
      return null;
    }
    return () => h('div',{class:'fl-page machine-page'},[
      h('input',{ref:file,type:'file',accept:'.json,application/json',hidden:true,onChange:load}),
      h('span',{class:'visually-hidden',role:'status'},error.value?'':message.value),
      props.variants.length?h('div',{class:'machine-variants',role:'group','aria-label':'PDA variant'},props.variants.map(v=>button(v.label,()=>emit('variant',v.value),{'aria-pressed':props.variant===v.value,class:['quiet-button',props.variant===v.value&&'fa-tool-active']}))):null,
      h('div',{class:['fl-workspace',!showTools.value&&'fl-no-left',!showDetails.value&&'fl-no-right']},[
        showTools.value?h('aside',{class:'fl-sidebar fl-left',tabindex:0,'aria-label':'Machine tools'},[
          card('Tools',[button('Select / move',()=>chooseTool('select'),{'aria-pressed':tool.value==='select',class:['quiet-button',tool.value==='select'&&'fa-tool-active']}),button(props.kind==='tm'?'Add state':'Add instruction',()=>chooseTool('state'),{'aria-pressed':tool.value==='state',class:['quiet-button',tool.value==='state'&&'fa-tool-active']}),h('label',{class:'fa-field'},[props.kind==='tm'?'State to place':'Instruction to place',h('select',{value:operation.value,onChange:(e:Event)=>{const op=operations(props.kind).find(v=>v===input(e));if(op)chooseTool('state',op);}},operations(props.kind).map(op=>h('option',{value:op,disabled:op==='START'&&!!starts.value.length},op)))]),...(['PUSH','ADD'].includes(operation.value)?[field('Character',placementValue.value,v=>{placementValue.value=v;})]:[]),...(props.kind==='2pda'&&['PUSH','POP'].includes(operation.value)?[h('label',{class:'fa-field'},['Stack',h('select',{value:String(placementStack.value),onChange:(e:Event)=>{placementStack.value=input(e)==='2'?2:1;}},[h('option',{value:'1'},'Stack 1'),h('option',{value:'2'},'Stack 2')])])]:[]),button('Add transition',()=>chooseTool('transition'),{'aria-pressed':tool.value==='transition',class:['quiet-button',tool.value==='transition'&&'fa-tool-active']}),button('Place automatically',()=>attempt(()=>{const point=freePoint(props.model);if(!point)throw new Error('No free position.');add(point,operation.value);}),{disabled:props.model.states.length>=MAX_STATES||(operation.value==='START'&&!!starts.value.length)})]),
          card('Workspace',[button('New',()=>request('New',()=>replaceDraft(emptyMachine()))),button('Import',()=>file.value?.click()),button('Export',()=>{void save();}),h('select',{value:'','aria-label':'Load example',onChange:(e:Event)=>{const i=Number(input(e));(e.target as HTMLSelectElement).value='';const example=machineExamples(props.kind)[i];if(example)request('Load example',()=>replaceDraft(example.build()));}},[h('option',{value:'',disabled:true},'Choose an example…'),...machineExamples(props.kind).map((ex,i)=>h('option',{value:String(i)},ex.label))])]),
          ...(tool.value==='transition'?[transitionOptions()]:[]),
        ]):null,
        h('section',{class:'fl-center fa-center'},[h(AutomataGraph,{model:props.model,starts:starts.value,graphLabel:props.appLabel,tool:tool.value,selection:selection.value,source:source.value,active:current.value?.state??null,activeEdge:current.value?.edge??null,traceIndex:step.value,visitedStates:steps.value.slice(0,step.value+1).map(c=>c.state),traversedEdges:steps.value.slice(0,step.value+1).flatMap(c=>c.edge?[c.edge]:[]),incomplete:issues.value.flatMap(issue=>issue.id?[issue.id]:[]),issueCount:issues.value.length,recenter:recenter.value,locate:locate.value,canUndo:history.canUndo.value,canRedo:history.canRedo.value,onUndo:history.undo,onRedo:history.redo,nodePresentation:presentation,edgeLabel:(label:string)=>displayRule(props.kind,label),stackEdgeLabels:props.kind==='tm',contextActions,toolsVisible:showTools.value,detailsVisible:showDetails.value,footerText:error.value?message.value:tool.value==='transition'?(source.value?'Select destination':'Select source'):tool.value==='state'?'Select a position':'',footerError:error.value,onToggleTools:()=>{showTools.value=!showTools.value;},onToggleDetails:()=>{showDetails.value=!showDetails.value;},onProperties:openProperties,onCheck:()=>{dialog.value='check';},onTable:()=>{dialog.value='table';},onDelete:(target:GraphSelection)=>{if(target.kind==='state')deleteState(target.id);else{const edges=props.model.transitions.filter(e=>e.from===target.from&&e.to===target.to);for(const edge of edges)removeEdge(props.model,props.kind,edge);selection.value=null;}},onState,onEdge,onBackground:(point:Point)=>{if(tool.value==='state')attempt(()=>add(point,operation.value));else{selection.value=null;source.value=null;}},onMove:(id:string,point:Point)=>{moveState(props.model,id,point);}})]),
        showDetails.value?h('aside',{class:'fl-sidebar fl-right',tabindex:0,'aria-label':'Machine details'},[overview(),tests(),...(selection.value&&dialog.value!=='properties'?[card('Properties',properties())]:[])]):null,
      ]),
      pending.value?h(PopupDialog,{title:'Replace workspace?',headingId:'machine-replace',onClose:()=>{pending.value=null;}},{default:()=>[h('p','Replace '+(pending.value?.label==='Import'?'the saved machine workspace':'the current machine draft')+'?'),h('div',{class:'fa-actions'},[button('Cancel',()=>{pending.value=null;}),button(pending.value?.label??'Replace',()=>{const action=pending.value;pending.value=null;if(action)attempt(()=>{action.apply();recenter.value++;resetTrace();selection.value=null;source.value=null;});},{class:'card-primary-button'})])]}):null,
      renderDialog(),
    ]);
  },
});
