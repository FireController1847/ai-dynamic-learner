import { defineComponent, h, onBeforeUnmount, onDeactivated, ref, watch, type PropType } from 'vue';
import { Icon } from '../../../../components/icon.ts';

export const TraceControls = defineComponent({
  name: 'TraceControls',
  props: {
    index: { type: Number, required: true },
    last: { type: Number, required: true },
    manual: { type: Boolean, default: false },
    canAdvance: { type: Boolean, default: false },
    restartable: { type: Boolean, default: false },
    session: { type: Object as PropType<object>, required: true },
    suspended: { type: Boolean, default: false },
  },
  emits: { seek: (_index: number) => true, advance: () => true, restart: () => true },
  setup(props, { emit }) {
    const playing = ref(false);
    let timer: ReturnType<typeof setInterval> | undefined;
    let expectedIndex: number | undefined;
    function stop() { if (timer !== undefined) clearInterval(timer); timer = undefined; expectedIndex = undefined; playing.value = false; }
    function seek(index:number) { stop(); emit('seek', Math.max(0, Math.min(props.last,index))); }
    function toggle() {
      if (playing.value) { stop(); return; }
      if (props.manual || props.last <= 0 || props.suspended) return;
      if (props.index >= props.last) { expectedIndex = 0; emit('seek',0); }
      playing.value = true;
      timer = setInterval(() => {
        if (props.index >= props.last || props.suspended) { stop(); return; }
        expectedIndex = props.index+1; emit('seek',expectedIndex);
      },750);
    }
    watch(() => [props.session,props.manual,props.suspended],stop);
    watch(() => props.index,index => {
      if (playing.value && (index !== expectedIndex || index >= props.last)) stop();
      expectedIndex = undefined;
    });
    onDeactivated(stop); onBeforeUnmount(stop);
    function control(label:string,icon:string,action:()=>void,disabled=false,pressed?:boolean) {
      return h('button',{type:'button',class:['quiet-button','fl-trace-button',pressed&&'fl-control-active'],title:label,'aria-label':label,'aria-pressed':pressed,disabled,onClick:action},[h(Icon,{name:icon})]);
    }
    return () => h('div',{class:'fl-trace-controls','aria-label':'Trace navigation'},[
      h('div',{class:'fl-trace-position'},[
        h('span','Step '+props.index+(props.manual?'':' / '+props.last)),
        !props.manual ? h('span',{class:'fl-muted'},props.index===props.last?'End':props.index===0?'Start':'') : null,
      ]),
      !props.manual ? h('input',{type:'range',min:0,max:Math.max(1,props.last),step:1,value:props.index,disabled:props.last===0,
        'aria-label':'Trace step','aria-valuetext':'Step '+props.index+' of '+props.last,onInput:(event:Event)=>seek(Number((event.target as HTMLInputElement).value))}) : null,
      h('div',{class:'fl-trace-buttons'},[
        control('Reset','trace-first',()=>{stop();if(props.manual)emit('restart');else emit('seek',0);},props.index===0&&!props.restartable),
        control('Previous step','arrow-left',()=>seek(props.index-1),props.index===0),
        ...(!props.manual?[control(playing.value?'Pause':'Play',playing.value?'pause':'play',toggle,props.last===0||props.suspended,playing.value)]:[]),
        control('Next step','arrow-right',()=>{if(props.manual)emit('advance');else seek(props.index+1);},props.manual?!props.canAdvance:props.index>=props.last),
        ...(!props.manual?[control('Final step','trace-last',()=>seek(props.last),props.index>=props.last)]:[]),
      ]),
    ]);
  },
});
