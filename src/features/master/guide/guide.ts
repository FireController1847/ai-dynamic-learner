import '../../../styles/library/index.css';
import '../../../styles/ai/prompt-exchange.css';
import './guide.css';
import './teaching-lesson.css';
import { EntryStatistics } from '../../../components/statistics/entry-statistics.ts';
import { useStatisticsVisits } from '../../../components/statistics/statistics-context.ts';
import { computed,defineComponent,h,nextTick,onBeforeUnmount,onDeactivated,ref,type PropType } from 'vue';
import { inputValue } from '../../../core/browser/dom.ts';
import { createId } from '../../../core/ids.ts';
import { Icon } from '../../../components/icon.ts';
import { LibraryEmptyState } from '../../../components/library/library-empty-state.ts';
import { useLibrarySelection } from '../../../components/library/use-library-selection.ts';
import { libraryHome, focusLibraryDetail } from '../../../components/library/library-home.ts';
import { usePersistedPanelResize } from '../../../components/library/use-persisted-panel-resize.ts';
import { GuideAiImportWorkspace,type SimpleMapGuideImport,type SimpleGuideImport } from './ai/import.ts';
import { lazyComponent } from '../../../components/lazy-component.ts';
import type { GuidePreset } from './discovery-catalog.ts';
import { GuideLibrary,type GuideLibraryHandle } from './library.ts';
import { canMove,createSection,findItem,groupOptions,insertGuide,moveItem,type GuideTarget,type LibraryItem,type MapGuideData,type GuideMode,type GuideModel } from './library-model.ts';
import { GuideModePicker } from './mode-picker.ts';
import { GuideListEditor } from './list-editor.ts';
import { GuideMapEditor } from './map-editor.ts';
import { layoutSpacedAiMap, GUIDE_AI_MAX_SPACED_TOPICS } from './ai/map-layout.ts';
import { layoutMapTopics } from './map-graph.ts';
import { GuideMapStudy } from './map-study.ts';
import { createTeachingBlocksDemo } from './teaching-debug.ts';

const GuideDiscovery = lazyComponent(() => import(/* webpackChunkName: "guide-discovery" */ './discovery.ts').then(module => module.GuideDiscovery));

const MIN_LIBRARY_WIDTH=248, LIBRARY_WIDTH_KEY='dynamic-learner.ui.guide.library-width';
const LEGACY_LIBRARY_WIDTH_KEY='dynamic-learner.ui.study-guide.library-width';

function importedMapData(value:SimpleMapGuideImport):MapGuideData{
  const ids=new Map(value.topics.map(topic=>[topic.key,createId()]));
  const startTopicId=ids.get(value.startTopic);
  if(!startTopicId)throw new Error('The imported Guide has an invalid starting topic.');
  const connections=value.connections.map(connection=>{
    const from=ids.get(connection.from),to=ids.get(connection.to);
    if(!from||!to)throw new Error('The imported Guide has an invalid topic connection.');
    return{id:createId(),from,to};
  });
  const useSuggestedPositions=value.topics.every(topic=>topic.position!==undefined);
  const suggested=useSuggestedPositions
    ? value.topics.map(topic=>({x:topic.position![0],y:topic.position![1]})) : undefined;
  // Preserve legacy v1 imports which could exceed the number of comfortably
  // spaced stops. New AI v2 maps are bounded and always use the safe layout.
  const generatedPositions=value.topics.length>GUIDE_AI_MAX_SPACED_TOPICS
    ? (suggested
      ? new Map([...ids.values()].map((id,index)=>[id,suggested[index]] as const))
      : layoutMapTopics([...ids.values()],connections,startTopicId))
    : layoutSpacedAiMap([...ids.values()],connections,startTopicId,suggested);
  const topics=value.topics.map(source=>{
    const id=ids.get(source.key);
    if(!id)throw new Error('The imported Guide has an invalid topic.');
    const position=generatedPositions.get(id)??{x:0,y:0};
    return{
      id,title:source.title,x:position.x,y:position.y,
      ...(source.description ? { description: source.description } : {}),
      ...(source.lesson?{lesson:source.lesson}:{}),
      guide:{sections:source.sections.map(section=>{
        const result=createSection();result.title=section.title;result.bullets=[...section.bullets];return result;
      })}
    };
  });
  return{topics,connections,startTopicId,background:value.background??'contours'};
}

export const Guide=defineComponent({
  name:'Guide',
  props:{title:{type:String,required:true},model:{type:Object as PropType<GuideModel>,required:true}},
  setup(props){
    try {
      if (localStorage.getItem(LIBRARY_WIDTH_KEY) === null) {
        const previous = localStorage.getItem(LEGACY_LIBRARY_WIDTH_KEY);
        if (previous !== null) localStorage.setItem(LIBRARY_WIDTH_KEY, previous);
      }
    } catch { /* Storage can be restricted; resizing still works without a saved width. */ }
    const discoveryOpen=ref(false);
    const creationTarget=ref<GuideTarget|null>(null);
    const aiTarget=ref<GuideTarget|null>(null),aiStage=ref<'choose'|'import'|null>(null),aiMode=ref<GuideMode|null>(null),aiDirect=ref(false);
    const { selectedId, recentItem, remember } = useLibrarySelection({
      app: 'guide',
      lookup: (id) => findItem(props.model.items, id)?.item ?? null,
      enabled: () => creationTarget.value === null && aiStage.value === null,
      onHome: () => { discoveryOpen.value=false; if (overlay.value) collapsed.value = true; },
    });
    const selection=computed(()=>findItem(props.model.items,selectedId.value));
    const landingActive=computed(()=>!selection.value&&!creationTarget.value&&!aiTarget.value);
    useStatisticsVisits('guide',()=>selection.value?.item.id??null,()=>!creationTarget.value&&!aiTarget.value);
    const query=window.matchMedia('(max-width: 700px), (max-width: 1100px) and (pointer: coarse)');
    const overlay=ref(query.matches),collapsed=ref(query.matches),layout=ref<HTMLElement|null>(null),library=ref<GuideLibraryHandle|null>(null),showLibrary=ref<HTMLButtonElement|null>(null),message=ref('');
    const editingMapId=ref<string|null>(null);
    const mapMotionPaused=ref(false);
    function toggleMapMotion(){mapMotionPaused.value=!mapMotionPaused.value;}
    const panel=usePersistedPanelResize({preferenceKey:LIBRARY_WIDTH_KEY,container:layout,panelSelector:'.directory-panel',minWidth:MIN_LIBRARY_WIDTH,maxWidth:640,minRemainingWidth:320,fallbackWidth:280,disabled:()=>overlay.value||collapsed.value});

    function media(e:MediaQueryListEvent){overlay.value=e.matches;panel.resizing.value=false;if(e.matches)collapsed.value=true;}
    query.addEventListener('change',media);
    onBeforeUnmount(()=>query.removeEventListener('change',media));
    onDeactivated(()=>{
      aiTarget.value=null;aiStage.value=null;aiMode.value=null;
      editingMapId.value=null;
    });

    async function setCollapsed(v:boolean){collapsed.value=v;await nextTick();if(v)showLibrary.value?.focus();else library.value?.focusToggle();}
    function target():GuideTarget{const s=selection.value;if(s?.item.kind==='group')return{parentId:s.item.id,parentName:s.item.name,selectedId:s.item.id};if(s)return{parentId:s.parentId,parentName:s.parentId?findItem(props.model.items,s.parentId)?.item.name??'Selected group':'Top level',selectedId:s.item.id};return{parentId:null,parentName:'Top level',selectedId:null};}

    function begin(){aiTarget.value=null;aiStage.value=null;aiMode.value=null;creationTarget.value=target();message.value='';if(overlay.value)collapsed.value=true;}
    async function cancel(){creationTarget.value=null;await nextTick();if(collapsed.value)showLibrary.value?.focus();else library.value?.focusNewGuide();}
    function create(mode:GuideMode){if(!creationTarget.value)return;try{const item=insertGuide(props.model.items,creationTarget.value,mode);select(item.id);library.value?.reveal(item.id);message.value='Created '+item.name+'.';nextTick(()=>library.value?.beginRename(item.id));}catch(error){message.value=error instanceof Error?error.message:String(error);}}

    function createDebugGuide(){
      try {
        const item=insertGuide(props.model.items,target(),'map');
        if(item.mode!=='map')throw new Error('The debug guide could not be created.');
        item.name='Teaching Blocks — Demo';
        item.data=createTeachingBlocksDemo();
        select(item.id);
        library.value?.reveal(item.id);message.value='Created '+item.name+'.';
        if(overlay.value)collapsed.value=true;
      }catch(error){message.value=error instanceof Error?error.message:String(error);}
    }

    function beginAi(){creationTarget.value=null;aiTarget.value=target();aiStage.value='choose';aiMode.value=null;aiDirect.value=false;message.value='';if(overlay.value)collapsed.value=true;}
    function cancelAi(){aiTarget.value=null;aiStage.value=null;aiMode.value=null;message.value='';}
    function chooseAiMode(mode:GuideMode){if(!aiTarget.value)return;aiDirect.value=false;aiMode.value=mode;aiStage.value='import';}
    function importExistingAi(){if(!aiTarget.value)return;aiDirect.value=true;aiMode.value='list';aiStage.value='import';}
    function insertImportedGuide(destination:GuideTarget,value:SimpleGuideImport){
      const mapData=value.mode==='map'?importedMapData(value):null;
      const item=insertGuide(props.model.items,destination,value.mode);
      item.name=value.title;
      if(value.mode==='list'&&item.mode==='list'){
        item.data.sections=value.sections.map(source=>{
          const section=createSection();section.title=source.title;section.bullets=[...source.bullets];return section;
        });
      }else if(value.mode==='map'&&item.mode==='map'&&mapData){
        item.data=mapData;
      }else throw new Error('The imported Guide could not be created in the selected mode.');
      return item;
    }
    function addDiscoveryPreset(preset:GuidePreset){
      const item=insertImportedGuide({parentId:null,parentName:'Top level'},preset.createGuide());
      library.value?.reveal(item.id);
    }
    function openDiscovery(){
      select(null);
      discoveryOpen.value=true;
      if(overlay.value)collapsed.value=true;
      focusLibraryDetail(layout.value,'.guide-detail');
    }
    function importAi(value:SimpleGuideImport){
      if(!aiTarget.value)return;
      try{
        const item=insertImportedGuide(aiTarget.value,value);
        select(item.id);library.value?.reveal(item.id);message.value='Imported '+item.name+'.';if(overlay.value)collapsed.value=true;
      }catch(error){message.value=error instanceof Error?error.message:String(error);}
    }

    function select(id:string|null){discoveryOpen.value=false;selectedId.value=id;remember(id);creationTarget.value=null;aiTarget.value=null;aiStage.value=null;aiMode.value=null;editingMapId.value=null;message.value='';}
    function moveGroup(e:Event){if(!selectedId.value||!selection.value)return;const id=inputValue(e)||null;if(moveItem(props.model.items,selectedId.value,id,'inside')){library.value?.reveal(selectedId.value);message.value='Moved '+selection.value.item.name+'.';}}
    function reorder(offset:number){if(!selection.value)return;const s=selection.value,n=s.siblings[s.index+offset];if(n&&moveItem(props.model.items,s.item.id,n.id,offset<0?'before':'after'))message.value='Moved '+s.item.name+(offset<0?' up.':' down.');}
    function organization(item:LibraryItem){if(!selection.value)return null;return h('details',{key:'guide-organization-'+item.id,class:['item-organization',{'library-group-organization':item.kind==='group'}],open:item.kind==='group'},[
      h('summary',{class:'organization-summary'},'Location and order'),item.kind==='group'?h(EntryStatistics,{app:'guide',id:item.id}):null,
      h('div',{class:'item-location'},[h('label',{for:'guide-parent'},'Move to group'),h('select',{id:'guide-parent',value:selection.value.parentId??'',onChange:moveGroup},[
        h('option',{value:''},'Top level'),...groupOptions(props.model.items,selectedId.value).map(g=>h('option',{key:g.id,value:g.id,disabled:!canMove(props.model.items,item.id,g.id,'inside')},g.label))
      ])]),
      h('div',{class:'item-order-actions'},[h('button',{type:'button',class:'quiet-button',disabled:selection.value.index===0,onClick:()=>reorder(-1)},'Move up'),
        h('button',{type:'button',class:'quiet-button',disabled:selection.value.index===selection.value.siblings.length-1,onClick:()=>reorder(1)},'Move down')])
    ]);}

    async function createHomeGroup() {
      collapsed.value = false;
      await nextTick();
      library.value?.createGroup();
    }
    function returnToRecent(id: string) {
      select(id);
      library.value?.reveal(id);
      if (overlay.value) collapsed.value = true;
      focusLibraryDetail(layout.value, '.guide-detail');
    }
    function detail(){
      if(aiTarget.value&&aiStage.value==='choose')return h('section',{class:'guide-detail guide-builder-detail',inert:overlay.value&&!collapsed.value},[
        h(GuideModePicker,{destination:aiTarget.value.parentName,allowAiResponseImport:true,
          onCreate:chooseAiMode,onImportAiResponse:importExistingAi,onCancel:cancelAi}),
        h('p',{class:'visually-hidden',role:'status'},message.value)
      ]);
      if(aiTarget.value&&aiStage.value==='import'&&aiMode.value)return h('section',{'data-ai-scroll-region':'',class:'guide-detail guide-builder-detail',inert:overlay.value&&!collapsed.value},[
        h(GuideAiImportWorkspace,{destination:aiTarget.value.parentName,mode:aiMode.value,direct:aiDirect.value,onBack:()=>{aiMode.value=null;aiDirect.value=false;aiStage.value='choose';},onCancel:cancelAi,onImport:importAi}),
        h('p',{class:'visually-hidden',role:'status'},message.value)
      ]);
      if(creationTarget.value)return h('section',{class:'guide-detail guide-builder-detail',inert:overlay.value&&!collapsed.value},[
        h(GuideModePicker,{destination:creationTarget.value.parentName,onCreate:create,onCancel:cancel}),h('p',{class:'visually-hidden',role:'status'},message.value)
      ]);
      const item=selection.value?.item;
      if(!item&&discoveryOpen.value)return h('section',{class:'guide-detail is-discovery',inert:overlay.value&&!collapsed.value,'aria-label':'Discovery'},[
        h(GuideDiscovery,{addPreset:addDiscoveryPreset})
      ]);
      if(!item)return h('section',{class:'guide-detail',inert:overlay.value&&!collapsed.value,'aria-label':'Home'},[libraryHome({
          title: 'Guide', description: 'Explore ideas through interactive map lessons, Teaching Blocks, or simple lists.',
          actions: [
            { icon: 'ai', label: 'Create with AI', description: 'Generate a guide from your study materials.', run: beginAi },
            { icon: 'document', label: 'New guide', description: 'Create an interactive map or a simple list.', run: begin },
            { icon: 'folder', label: 'New group', description: 'Organize your guides into groups.', run: createHomeGroup },
          ],
          recent: recentItem.value, onReturn: returnToRecent,
        })]);
      if(item.kind==='group')return h('section',{class:'guide-detail',inert:overlay.value&&!collapsed.value,'aria-label':item?'Selected group':'Guide workspace'},[
        h(LibraryEmptyState,{class:{'has-organization':item!==undefined},icon:'document',title:item?.name??'Build your guide library',
          description:item?'Create a guide in this group, or select one from the Library.':'Make a simple list or map your topics out visually.',actionLabel:'New guide',onCreate:begin}),
        item?organization(item):null
      ]);
      return h('section',{class:'guide-detail is-guide',inert:overlay.value&&!collapsed.value,'aria-label':'Selected guide'},[
        h('header',{class:'item-heading guide-item-heading'},[h('h2',item.name),h(EntryStatistics,{app:'guide',id:item.id,metric:item.mode==='list'?'views':undefined}),h('p',{class:'item-summary'},item.mode==='list'?'List mode':editingMapId.value===item.id?'Map editor':'Map adventure')]),
        item.mode==='list'
          ? h('div',{class:'guide-list-workspace'},[h(GuideListEditor,{data:item.data})])
          : editingMapId.value===item.id
            ? h(GuideMapEditor,{data:item.data,motionPaused:mapMotionPaused.value,onToggleMotion:toggleMapMotion,onStudy:()=>{editingMapId.value=null;}})
            : h(GuideMapStudy,{key:'study-'+item.id,data:item.data,guideName:item.name,statisticsId:item.id,motionPaused:mapMotionPaused.value,onToggleMotion:toggleMapMotion,onEdit:()=>{editingMapId.value=item.id;}}),
        organization(item),h('p',{class:'visually-hidden',role:'status'},message.value)
      ]);
    }

    return ()=>h('section',{class:'guide-page','aria-label':props.title,onKeydown:(e:KeyboardEvent)=>{if(e.key==='Escape'&&overlay.value&&!collapsed.value&&!(e.target instanceof Element&&e.target.closest('dialog'))){e.preventDefault();void setCollapsed(true);}}},[
      h('div',{ref:layout,class:['library-layout',{'library-collapsed':collapsed.value,'library-resizing':panel.resizing.value}],style:panel.width.value===null?null:{'--library-width':panel.width.value+'px'}},[
        collapsed.value?h('button',{ref:showLibrary,type:'button',class:'icon-button library-floating-toggle',title:'Show library','aria-label':'Show library','aria-expanded':false,'aria-controls':'guide-library',onClick:()=>setCollapsed(false)},[h(Icon,{name:'panel-open'})]):null,
        overlay.value&&!collapsed.value?h('button',{type:'button',class:'library-scrim','aria-label':'Close library',onClick:()=>setCollapsed(true)}):null,
        h(GuideLibrary,{ref:library,items:props.model.items,selectedId:selectedId.value,homeActive:landingActive.value&&!discoveryOpen.value,discoveryActive:landingActive.value&&discoveryOpen.value,onDiscovery:openDiscovery,collapsed:collapsed.value,onSelect:select,onOpenItem:()=>{if(overlay.value)void setCollapsed(true);},onToggleLibrary:()=>setCollapsed(true),onNewGuide:begin,onOpenAiImport:beginAi,onCreateDebugGuide:createDebugGuide}),
        !overlay.value&&!collapsed.value?h('div',{class:'library-resizer',role:'separator',tabindex:0,'aria-label':'Resize library','aria-orientation':'vertical','aria-valuemin':MIN_LIBRARY_WIDTH,'aria-valuemax':panel.maxWidth(),'aria-valuenow':Math.round(panel.currentWidth()),onPointerdown:panel.beginResize,onPointermove:panel.resizeFromPointer,onPointerup:panel.endResize,onPointercancel:panel.endResize,onKeydown:panel.resizeFromKeyboard,onDblclick:panel.resetWidth}):null,
        detail()
      ])
    ]);
  }
});
