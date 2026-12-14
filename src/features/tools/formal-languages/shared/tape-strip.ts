import { defineComponent, h, watch, nextTick, ref, type PropType } from 'vue';
import { BLANK } from './machine-model.ts';
export const TapeStrip = defineComponent({
  name:'TapeStrip',
  props:{label:{type:String,required:true},cells:{type:Array as PropType<string[]>,required:true},active:{type:Number,default:-1},blank:{type:Boolean,default:false},indexed:{type:Boolean,default:false}},
  setup(props){
    const strip=ref<HTMLElement|null>(null);
    watch(()=>[props.active,props.cells],()=>{void nextTick(()=>{const root=strip.value,cell=root?.querySelector<HTMLElement>('[aria-current="true"]');if(root&&cell){const a=cell.getBoundingClientRect(),b=root.getBoundingClientRect();if(a.left<b.left)root.scrollLeft-=b.left-a.left;else if(a.right>b.right)root.scrollLeft+=a.right-b.right;}});});
    return ()=>h('div',{class:'machine-tape-group'},[h('span',{class:'fl-muted'},props.label),h('div',{ref:strip,class:'machine-tape',tabindex:0,role:'group','aria-label':props.label},Array.from({length:Math.max(1,props.cells.length+(props.blank?1:0),props.active+1)},(_,i)=>h('div',{class:['machine-cell',props.active===i&&'machine-cell-active'],'aria-current':props.active===i?'true':undefined,key:i},[props.indexed?h('small',String(i)):null,h('span',{key:props.cells[i]??BLANK,class:'machine-cell-symbol'},props.cells[i]??BLANK)])))]);
  },
});
