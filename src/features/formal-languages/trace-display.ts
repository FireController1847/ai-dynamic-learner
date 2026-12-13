import { defineComponent, h, nextTick, ref, watch, type PropType } from 'vue';

export interface TraceEntry { state: string; action?: string; detail?: string }
/** A bounded window keeps long traces responsive and preserves the current row. */
export const TraceHistory = defineComponent({
  name:'TraceHistory',
  props:{ entries:{type:Array as PropType<readonly TraceEntry[]>,required:true},index:{type:Number,required:true} },
  emits:{ seek:(_index:number)=>true },
  setup(props,{emit}){
    const list=ref<HTMLElement|null>(null);
    watch(()=>props.index,()=>{void nextTick(()=>{
      const root=list.value, row=root?.querySelector<HTMLElement>('[aria-current="step"]');
      if(!root||!row)return;
      const a=row.getBoundingClientRect(),b=root.getBoundingClientRect();
      if(a.top<b.top)root.scrollTop-=b.top-a.top;
      else if(a.bottom>b.bottom)root.scrollTop+=a.bottom-b.bottom;
    });});
    return ()=>{
      const count=props.entries.length,begin=Math.max(0,Math.min(props.index-12,count-25)),end=Math.min(count,begin+25);
      return h('div',{class:'fl-history',ref:list,role:'group','aria-label':'Execution history',tabindex:0},[
        begin>0?h('button',{class:'quiet-button fl-history-more',type:'button',onClick:()=>emit('seek',Math.max(0,begin-1))},'Earlier steps'):null,
        ...props.entries.slice(begin,end).map((entry,offset)=>{
          const i=begin+offset;return h('button',{key:i,type:'button',class:['fl-history-row',i===props.index&&'fl-history-current',i<props.index&&'fl-history-past'],
            'aria-current':i===props.index?'step':undefined,onClick:()=>emit('seek',i)},[
            h('span',{class:'fl-history-index'},String(i)),
            h('span',{class:'fl-history-main'},[h('strong',entry.state),entry.detail?h('small',entry.detail):null]),
            entry.action?h('code',{class:'fl-history-action'},entry.action):null,
          ]);
        }),
        end<count?h('button',{class:'quiet-button fl-history-more',type:'button',onClick:()=>emit('seek',end)},'Later steps'):null,
      ]);
    };
  },
});
export const InputProgress=defineComponent({
  name:'InputProgress',
  props:{symbols:{type:Array as PropType<readonly string[]>,required:true},consumed:{type:Number,required:true},previous:{type:Number,default:0},endSymbol:{type:String,default:'Λ'}},
  setup(props){
    const strip=ref<HTMLElement|null>(null);
    watch(()=>props.consumed,()=>{void nextTick(()=>{
      const root=strip.value,cell=root?.querySelector<HTMLElement>('[aria-current="true"]');if(!root)return;
      if(!cell){root.scrollLeft=root.scrollWidth;return;}
      const a=cell.getBoundingClientRect(),b=root.getBoundingClientRect();
      if(a.left<b.left)root.scrollLeft-=b.left-a.left;else if(a.right>b.right)root.scrollLeft+=a.right-b.right;
    });});
    return ()=>h('div',{class:'fl-input-progress'},[
      h('div',{class:'fl-trace-position'},[h('span','Input'),h('span',{class:'fl-muted'},props.consumed+' / '+props.symbols.length)]),
      h('div',{ref:strip,class:'fl-input-strip',role:'group',tabindex:0,'aria-label':props.consumed+' of '+props.symbols.length+' symbols consumed'},[
        ...props.symbols.map((symbol,i)=>h('span',{key:i,class:['fl-input-cell',i<props.consumed&&'fl-input-consumed',i>=props.previous&&i<props.consumed&&'fl-input-recent',i===props.consumed&&'fl-input-next'],'aria-current':i===props.consumed?'true':undefined},symbol)),
        h('span',{class:['fl-input-cell','fl-input-end',props.consumed===props.symbols.length&&'fl-input-next'],'aria-current':props.consumed===props.symbols.length?'true':undefined},props.endSymbol),
      ]),
    ]);
  },
});
