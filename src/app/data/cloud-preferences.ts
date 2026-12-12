import { regularExpressionIsEmpty } from '../../features/regular-expression/model.ts';
import type { DataStoreName } from '../../core/data/indexeddb.ts';
import { validateWorkspaceValue, type Workspace } from '../workspace-format.ts';

type Fields = Record<string, unknown>;
function fields(value: unknown): Fields {
  return value as Fields;
}
const localField = (key: string) => key === 'display' || key.startsWith('lastSelected');
// Keep behavioral settings (such as expiry and answer strictness) synchronized.
export function cloudRecordValue(store: DataStoreName, value: Fields): Fields {
  if (store === 'featureState') return Object.fromEntries(Object.entries(value).filter(([key]) => !localField(key)));
  if (store === 'wordSearches') {
    const { boardRotation: _rotation, ...content } = value;
    return content;
  }
  return value;
}
function entries(items: unknown[]): Fields[] {
  const result: Fields[] = [];
  for (const value of items) {
    const item = fields(value);
    result.push(item);
    if (Array.isArray(item.children)) result.push(...entries(item.children));
  }
  return result;
}
// Operate only on copies of validated workspace data. Local backups retain
// preferences; only cloud transport/comparison excludes them.
export function cloudWorkspace(workspace: Workspace): Workspace {
  const copy = JSON.parse(JSON.stringify(workspace)) as Workspace;
  for (const feature of Object.values(copy.features)) {
    const model = fields(feature);
    for (const key of Object.keys(model)) if (localField(key)) delete model[key];
  }
  for (const item of entries(copy.features['word-search'].items)) delete item.boardRotation;
  return copy;
}
// Cross-tab snapshots may have different object property insertion orders.
function ordered(value:unknown):unknown {
  if(Array.isArray(value))return value.map(ordered);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([key,item])=>[key,ordered(item)]));
  return value;
}
// Visits and their timestamps are passive. Keep them in the actual records
// and backups, but never let them make a workspace dirty by themselves.
export function meaningfulCounts(value:unknown):Fields {
  if(!value||typeof value!=='object')return {};
  return Object.fromEntries(Object.entries(value).filter(([key,count])=>key!=='views'&&typeof count==='number'&&count!==0));
}
export function cloudChangeEquals(store:DataStoreName, before:Fields|undefined, after:Fields|undefined):boolean {
  if (store === 'featureState' && (!before || !after)) {
    const row = before ?? after;
    if (row?.app === 'regular-expression' && regularExpressionIsEmpty(row)) return true;
  }
  if(store==='statisticsMeta')return true;
  if(store==='statisticsApps'||store==='statisticsEntries')
    return JSON.stringify(ordered(meaningfulCounts(before?.counts)))===JSON.stringify(ordered(meaningfulCounts(after?.counts)));
  if(!before||!after)return before===after;
  return JSON.stringify(ordered(cloudRecordValue(store,before)))===JSON.stringify(ordered(cloudRecordValue(store,after)));
}
export function activityRepresentation(workspace:Workspace):string {
  const copy=cloudWorkspace(workspace);
  const statistics=copy.statistics;
  const apps=Object.fromEntries(Object.entries(statistics?.apps??{}).flatMap(([app,record])=>{
    if(!record)return [];
    const counts=meaningfulCounts(record.counts);
    const entries=Object.fromEntries(Object.entries(record.entries).flatMap(([id,entry])=>{
      const counts=meaningfulCounts(entry.counts);
      return Object.keys(counts).length?[[id,counts]]:[];
    }));
    return Object.keys(counts).length||Object.keys(entries).length?[[app,{counts,entries}]]:[];
  }));
  const features: Record<string, unknown> = { ...copy.features };
  if (regularExpressionIsEmpty(copy.features['regular-expression'])) delete features['regular-expression'];
  return JSON.stringify(ordered({features,statistics:apps}));
}
export function cloudContentEquals(a:Workspace,b:Workspace):boolean {
  return activityRepresentation(a)===activityRepresentation(b);
}
export function learningContentEquals(a:Workspace,b:Workspace):boolean {
  return JSON.stringify(ordered(cloudWorkspace(a).features))===JSON.stringify(ordered(cloudWorkspace(b).features));
}
export function preserveDevicePreferences(incoming: Workspace, local: Workspace): Workspace {
  const copy = cloudWorkspace(incoming);
  for (const app of Object.keys(copy.features) as (keyof Workspace['features'])[]) {
    const target = fields(copy.features[app]);
    const source = fields(local.features[app]);
    const model = copy.features[app];
    const items = 'items' in model ? entries(model.items) : [];
    for (const [key,value] of Object.entries(source)) {
      if (!localField(key)) continue;
      if (key.startsWith('lastSelected') && value !== null &&
          !items.some(item => item.id === value && item.kind !== 'group')) continue;
      target[key] = value;
    }
  }
  const rotations = new Map(entries(local.features['word-search'].items).map(item => [item.id,item.boardRotation]));
  for (const item of entries(copy.features['word-search'].items)) {
    const rotation = rotations.get(item.id);
    if (rotation !== undefined && item.kind === 'word-search') item.boardRotation = rotation;
  }
  return validateWorkspaceValue(copy);
}
