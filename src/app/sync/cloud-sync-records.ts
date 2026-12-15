import { singletonIsEmpty } from '../../features/singleton-models.ts';
import { AccountApiError, accountApiRequest } from '../account/auth-provider.ts';
import { parseWorkspace } from '../workspace/workspace-format.ts';
import { activityRepresentation, cloudRecordValue, cloudWorkspace } from '../data/cloud-preferences.ts';
import { workspaceRows, hydrateWorkspace, WORKSPACE_RECORD_STORES } from '../data/workspace-mapping.ts';
import type { DataStoreName, IndexedRow } from '../../core/data/indexeddb.ts';

type WireRecord = { key: string; digest: string; data: string };
type Change = WireRecord | { key: string; digest: null; data: null };
type Index = Map<string,string>;
type RecordHead = { revision: number; digest: string | null; protocol?: number; legacyRevision?: number; minRevision?: number };
const LOGICAL_WORKSPACE = '@cloud';
const MAX_RECORD_BYTES = 1536 * 1024;
const MAX_BODY = 1_900_000;
const MAX_BATCH = 40;
const HEX = /^[a-f0-9]{64}$/;

function ordered(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(ordered);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([key,item]) => [key,ordered(item)]));
  }
  return value;
}
function canonical(value: unknown): string { return JSON.stringify(ordered(value)); }
export async function sha256(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const result = await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(result)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
}
export function recordActivityDigest(json:string):Promise<string> { return sha256(activityRepresentation(parseWorkspace(json))); }
export async function recordWorkspaceDigest(json: string): Promise<string> {
  return indexDigest(indexOf(await encode(json)));
}
export async function legacyRecordDigest(json:string):Promise<string> { return indexDigest(indexOf(await encode(json,false))); }
async function encode(json: string, projected = true): Promise<Map<string,WireRecord>> {
  // An untouched singleton must not change legacy record digests or require a
  // new cloud record. Clearing the editor removes its authored cloud record.
  const rows = workspaceRows(LOGICAL_WORKSPACE,parseWorkspace(json)).filter(row =>
    !(row.store === 'featureState' && singletonIsEmpty(row.value.app, row.value)));
  const records = await Promise.all(rows.map(async row => {
    const parts = Array.isArray(row.key) ? row.key.slice(1) : [];
    const key = JSON.stringify([row.store,...parts]);
    const { workspaceId: _workspaceId, ...value } = row.value;
    const data = canonical(projected ? cloudRecordValue(row.store,value) : value);
    const digest = await sha256(data);
    return { key,digest,data };
  }));
  const map = new Map(records.map(row=>[row.key,row]));
  if (map.size !== records.length) throw new Error('Duplicate cloud record identity.');
  return map;
}
async function decode(records: Map<string,WireRecord>): Promise<string> {
  const stores = new Map<DataStoreName,IndexedRow[]>();
  for (const record of records.values()) {
    const key: unknown = JSON.parse(record.key);
    if (!Array.isArray(key) || !WORKSPACE_RECORD_STORES.includes(key[0] as DataStoreName)) {
      throw new Error('Unsupported cloud record collection.');
    }
    const value: unknown = JSON.parse(record.data);
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid cloud record.');
    const store = key[0] as DataStoreName;
    const rows = stores.get(store) ?? [];
    rows.push({ ...(value as IndexedRow),workspaceId:LOGICAL_WORKSPACE });
    stores.set(store,rows);
  }
  const workspace = await hydrateWorkspace({
    async all<T>(store: DataStoreName): Promise<T[]> { return (stores.get(store) ?? []) as T[]; },
  },LOGICAL_WORKSPACE);
  const json = JSON.stringify(workspace);
  // Hydration validates relationships. A round trip also detects orphan,
  // unknown or mismatched rows that would otherwise disappear during decoding.
  const roundTrip = await encode(json,false);
  if (roundTrip.size !== records.size || [...records].some(([key,row])=>roundTrip.get(key)?.digest!==row.digest)) {
    throw new Error('The cloud records could not be reconstructed without losing data.');
  }
  return json;
}
function pathFor(account: string,path: string,automatic: boolean): string {
  return path+(path.includes('?')?'&':'?')+'account='+encodeURIComponent(account)+(automatic?'&automatic=1':'');
}
function request<T>(account: string,path: string,automatic: boolean,payload?:Record<string,unknown>):Promise<T> {
  return accountApiRequest<T>(pathFor(account,path,automatic),payload);
}

type CachedIndex = { id: string; account: string; revision: number; digest: string; rows: [string,string][]; contentRows?: [string,string][] };
const MEMORY = new Map<string,CachedIndex>();
const CACHE_GENERATIONS=4;
function indexId(account:string,revision:number):string { return account+':'+revision; }
function openIndex(): Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    const request = indexedDB.open('dynamic-learner-cloud-record-index',2);
    request.onupgradeneeded = ()=>{
      if(request.result.objectStoreNames.contains('indexes')) request.result.deleteObjectStore('indexes');
      request.result.createObjectStore('indexes',{keyPath:'id'}).createIndex('account','account');
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(new Error('Cloud index upgrade is blocked.'));
  });
}
export async function clearRecordIndexes(account: string): Promise<void> {
  for (const [key,value] of MEMORY) if (value.account===account) MEMORY.delete(key);
  try {
    const db=await openIndex();
    try {
      await new Promise<void>((resolve,reject)=>{
        const tx=db.transaction('indexes','readwrite');
        const store=tx.objectStore('indexes');
        const keys=store.index('account').getAllKeys(account);
        keys.onsuccess=()=>{for(const key of keys.result) store.delete(key);};
        tx.oncomplete=()=>resolve(); tx.onabort=()=>reject(tx.error); tx.onerror=()=>reject(tx.error);
      });
    } finally { db.close(); }
  } catch { /* Cached hashes are not authoritative and are never cloud data. */ }
}
async function getIndex(account: string,head: RecordHead):Promise<Index|null> {
  function validate(value: unknown): Index|null {
    if (!value || typeof value!=='object') return null;
    const v=value as Partial<CachedIndex>;
    if (v.account!==account || v.revision!==head.revision || v.digest!==head.digest ||
        !Array.isArray(v.rows) || !v.rows.every(row=>Array.isArray(row)&&row.length===2&&typeof row[0]==='string'&&typeof row[1]==='string'&&HEX.test(row[1]))) return null;
    return new Map(v.rows);
  }
  const id=indexId(account,head.revision);
  const memory=validate(MEMORY.get(id));
  if(memory && await indexDigest(memory)===head.digest) return memory;
  try {
    const db=await openIndex();
    try {
      const value=await new Promise<unknown>((resolve,reject)=>{
        const req=db.transaction('indexes').objectStore('indexes').get(id);
        req.onsuccess=()=>resolve(req.result);
        req.onerror=()=>reject(req.error);
      });
      const saved=validate(value);
      return saved && await indexDigest(saved)===head.digest ? saved : null;
    } finally { db.close(); }
  } catch { return null; }
}
async function getContentIndex(account:string,head:RecordHead,contentDigest:string):Promise<Index|null> {
  if(head.digest===contentDigest) return getIndex(account,head);
  const id=indexId(account,head.revision);
  function validate(value:unknown):Index|null {
    if(!value||typeof value!=='object')return null;
    const v=value as Partial<CachedIndex>;
    if(v.account!==account||v.revision!==head.revision||v.digest!==head.digest||!Array.isArray(v.contentRows)||
      !v.contentRows.every(row=>Array.isArray(row)&&row.length===2&&typeof row[0]==='string'&&typeof row[1]==='string'&&HEX.test(row[1])))return null;
    return new Map(v.contentRows);
  }
  const memory=validate(MEMORY.get(id));
  if(memory&&await indexDigest(memory)===contentDigest)return memory;
  try {
    const db=await openIndex();
    try {
      const value=await new Promise<unknown>((resolve,reject)=>{
        const req=db.transaction('indexes').objectStore('indexes').get(id);
        req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
      });
      const saved=validate(value);
      return saved&&await indexDigest(saved)===contentDigest?saved:null;
    }finally{db.close();}
  }catch{return null;}
}
export async function rememberRecordBase(account:string,head:RecordHead,json:string):Promise<void> {
  const raw=indexOf(await encode(json,false));
  if(head.digest&&await indexDigest(raw)===head.digest)
    await saveIndex(account,head.revision,head.digest,raw,indexOf(await encode(json)));
}
async function saveIndex(account:string,revision:number,digest:string,index:Index,content?:Index):Promise<void> {
  const id=indexId(account,revision);
  const value:CachedIndex={id,account,revision,digest,rows:[...index],contentRows:content?[...content]:undefined};
  MEMORY.set(id,value);
  const old=[...MEMORY.values()].filter(x=>x.account===account).sort((a,b)=>b.revision-a.revision).slice(CACHE_GENERATIONS);
  for(const row of old) MEMORY.delete(row.id);
  try {
    const db=await openIndex();
    try {
      await new Promise<void>((resolve,reject)=>{
        const tx=db.transaction('indexes','readwrite');
        const store=tx.objectStore('indexes');
        store.put(value);
        const read=store.index('account').getAllKeys(account);
        read.onsuccess=()=>{
          const keys=read.result.filter((key):key is string=>typeof key==='string')
            .sort((a,b)=>Number(b.slice(b.lastIndexOf(':')+1))-Number(a.slice(a.lastIndexOf(':')+1)));
          for(const key of keys.slice(CACHE_GENERATIONS)) store.delete(key);
        };
        tx.oncomplete=()=>resolve();
        tx.onabort=()=>reject(tx.error);
        tx.onerror=()=>reject(tx.error);
      });
    } finally { db.close(); }
  } catch { /* A missing cache costs a metadata-only index read, never data loss. */ }
}
function indexOf(records:Map<string,WireRecord>):Index {
  return new Map([...records].map(([key,row])=>[key,row.digest]));
}
function indexDigest(index:Index):Promise<string> {
  return sha256(JSON.stringify([...index].sort(([a],[b])=>a<b?-1:a>b?1:0)));
}
type PageRow={key:string;revision:number;digest:string|null;data?:string|null};
async function pages(account:string,head:RecordHead,since:number,indexOnly:boolean,automatic:boolean,
  guard:()=>void,visit:(row:PageRow)=>Promise<void>):Promise<void> {
  let cursor='';
  let cursorRevision=since;
  for (;;) {
    guard();
    const response=await request<{revision:number;records:PageRow[];next:{key:string;revision:number}|null}>(account,
      '/v2/sync/records?revision='+head.revision+'&since='+since+'&index='+(indexOnly?'1':'0')+'&cursorRevision='+cursorRevision+'&cursor='+encodeURIComponent(cursor),automatic);
    if(response.revision!==head.revision || !Array.isArray(response.records) || response.records.length>128) throw new Error('Invalid cloud record page.');
    const seen=new Set<string>();
    for(const row of response.records) {
      if(!row || typeof row.key!=='string'||row.key.length>4096||row.key===cursor||seen.has(row.key)||
          !Number.isSafeInteger(row.revision)||row.revision<=since||row.revision>head.revision||
          (row.digest!==null&&(typeof row.digest!=='string'||!HEX.test(row.digest)))) throw new Error('Invalid cloud record metadata.');
      seen.add(row.key);
      await visit(row);
    }
    if(response.next===null) break;
    const last=response.records.at(-1);
    if(!response.next || typeof response.next.key!=='string'||response.next.key!==last?.key||
        response.next.revision!==last.revision||response.next.revision<cursorRevision||
        (response.next.revision===cursorRevision&&response.next.key===cursor)) throw new Error('Invalid cloud record cursor.');
    cursor=response.next.key;
    cursorRevision=response.next.revision;
  }
}
async function remoteIndex(account:string,head:RecordHead,automatic:boolean,guard:()=>void):Promise<Index>{
  if(head.protocol!==2||!head.revision) return new Map();
  const saved=await getIndex(account,head);
  if(saved) return saved;
  const index:Index=new Map();
  await pages(account,head,0,true,automatic,guard,async row=>{
    if(!row.digest||index.has(row.key)) throw new Error('Invalid cloud record index.');
    index.set(row.key,row.digest);
  });
  if(await indexDigest(index)!==head.digest) throw new Error('Cloud record index failed integrity verification.');
  if(head.digest) await saveIndex(account,head.revision,head.digest,index);
  return index;
}
export async function uploadRecords(account:string,json:string,head:RecordHead,
  automatic:boolean,guard:()=>void,onProgress:(done:number,total:number)=>void):Promise<{revision:number;uploadId:string;digest:string}>{
  if(head.protocol===1&&head.revision>0&&await sha256(json)!==head.digest) {
    throw new Error('Legacy cloud data must be verified and converted before publishing local changes.');
  }
  const records=await encode(json);
  const digest=await indexDigest(indexOf(records));
  // Validate the complete candidate before sending any record mutations.
  // decode checks a record round trip; the canonical workspace comparison
  // additionally detects unsupported fields that the mapping could omit.
  if(canonical(parseWorkspace(await decode(records)))!==canonical(cloudWorkspace(parseWorkspace(json)))) throw new Error('Workspace record conversion failed.');
  const index=await remoteIndex(account,head,automatic,guard);
  const updates:Change[]=[];
  for(const [key,row] of records) if(index.get(key)!==row.digest) updates.push(row);
  for(const key of index.keys()) if(!records.has(key)) updates.push({key,digest:null,data:null});
  if(!updates.length) throw new Error('No record changes were found, but the cloud digest differs. Retry or review the cloud copy.');
  const batchId=crypto.randomUUID();
  const meta={batchId,expectedRevision:head.revision,digest,count:updates.length,
    legacyDigest:head.protocol===1&&head.revision>0?head.digest:null};
  const groups:Change[][]=[];
  let group:Change[]=[];
  let size=1024;
  const encoder=new TextEncoder();
  for(const row of updates){
    if(row.data!==null&&encoder.encode(row.data).length>MAX_RECORD_BYTES) throw new AccountApiError((JSON.parse(row.key) as string[])[0]==='notebookDocuments' ? 'A Notebook document exceeds the 1.5 MiB cloud limit. Back it up and split or reduce it before syncing.' : 'A workspace record exceeds the 1.5 MiB cloud limit. Back it up and reduce its size before syncing.',413);
    const bytes=encoder.encode(JSON.stringify(row)).length+1;
    if(bytes+1024>MAX_BODY) throw new AccountApiError('A workspace record exceeds the encoded cloud request size limit. Back it up and split or reduce it before syncing.',413);
    if(group.length>=MAX_BATCH||size+bytes>MAX_BODY){groups.push(group);group=[];size=1024;}
    group.push(row);size+=bytes;
  }
  if(group.length) groups.push(group);
  guard();
  let result: {revision:number;batchId:string};
  try {
    if(groups.length>1){
      let done=0;
      for(const changes of groups){
        guard();
        await request(account,'/v2/sync/stage',automatic,{...meta,changes});
        done+=changes.length;
        onProgress(done,updates.length);
      }
    }
    guard();
    result=await request<{revision:number;batchId:string}>(account,'/v2/sync',automatic,
      groups.length===1?{...meta,changes:groups[0]}:{...meta,staged:true});
  } catch (error) {
    if(groups.length>1) {
      try { await request(account,'/v2/sync/cancel',false,{batchId}); }
      catch { /* Unreachable stages expire automatically. */ }
    }
    throw error;
  }
  if(result.revision!==head.revision+1||result.batchId!==batchId) throw new Error('Invalid record publication result.');
  await saveIndex(account,result.revision,digest,indexOf(records));
  onProgress(updates.length,updates.length);
  return {revision:result.revision,uploadId:batchId,digest};
}
export async function downloadRecords(account:string,head:RecordHead,automatic:boolean,guard:()=>void,
  base?:{json:string;revision:number;digest:string}):Promise<string>{
  let incremental=base&&base.revision>(head.legacyRevision??0)&&base.revision>=(head.minRevision??0)&&base.revision<head.revision?base:undefined;
  let records=new Map<string,WireRecord>();
  if(incremental) {
    records=await encode(incremental.json);
    if(await indexDigest(indexOf(records))!==incremental.digest) records=await encode(incremental.json,false);
    if(await indexDigest(indexOf(records))!==incremental.digest) { incremental=undefined; records=new Map(); }
  }
  await pages(account,head,incremental?.revision??0,false,automatic,guard,async row=>{
    if(row.digest===null&&row.data===null){records.delete(row.key);return;}
    if(typeof row.data!=='string'||typeof row.digest!=='string'||await sha256(row.data)!==row.digest) throw new Error('Cloud record failed integrity verification.');
    records.set(row.key,{key:row.key,digest:row.digest,data:row.data});
  });
  const json=await decode(records);
  if(await indexDigest(indexOf(records))!==head.digest) throw new Error('Cloud workspace failed integrity verification; local data is unchanged.');
  await saveIndex(account,head.revision,head.digest!,indexOf(records),indexOf(await encode(json)));
  return json;
}

// Merge only independently modified record identities. A shared record with
// different final values (including a delete vs edit) is a genuine conflict.
// Structural merges must also survive the canonical workspace validators.
export async function mergeDisjointRecords(account:string,localJson:string,base:RecordHead & {contentDigest:string},remote:RecordHead,
  automatic:boolean,guard:()=>void):Promise<{json:string;contentDigest:string}|null>{
  if(base.protocol!==2||base.revision<=(remote.legacyRevision??0)||base.revision<(remote.minRevision??0)||base.revision>=remote.revision) return null;
  const original=await getIndex(account,base);
  const originalContent=await getContentIndex(account,base,base.contentDigest);
  if(!original||!originalContent) return null;
  const local=await encode(localJson);
  const localIndex=indexOf(local);
  const remoteIndex=new Map(original);
  const remoteContent=new Map(originalContent);
  let overlap=false;
  await pages(account,remote,base.revision,false,automatic,guard,async row=>{
    const before=originalContent.get(row.key)??null;
    const localDigest=localIndex.get(row.key)??null;
    let projected:WireRecord|null=null;
    if(row.digest===null&&row.data===null) { remoteIndex.delete(row.key); remoteContent.delete(row.key); }
    else {
      if(typeof row.data!=='string'||typeof row.digest!=='string'||await sha256(row.data)!==row.digest) throw new Error('Cloud record failed integrity verification.');
      remoteIndex.set(row.key,row.digest);
      const key=JSON.parse(row.key) as unknown[];
      const value=JSON.parse(row.data) as IndexedRow;
      const data=canonical(cloudRecordValue(key[0] as DataStoreName,value));
      projected={key:row.key,data,digest:await sha256(data)};
      remoteContent.set(row.key,projected.digest);
    }
    const next=projected?.digest??null;
    if(next===before)return;
    // Statistics are advisory; the server wins overlapping statistics rows.
    // All learning records retain the ordinary three-way conflict check.
    const statistics=(JSON.parse(row.key) as string[])[0]?.startsWith('statistics');
    if(localDigest!==before&&localDigest!==next&&!statistics){overlap=true;return;}
    if(!projected) local.delete(row.key);
    else local.set(row.key,projected);
  });
  if(await indexDigest(remoteIndex)!==remote.digest) throw new Error('Cloud change index failed integrity verification.');
  if(remote.digest) await saveIndex(account,remote.revision,remote.digest,remoteIndex,remoteContent);
  if(overlap) return null;
  const contentDigest=await indexDigest(remoteContent);
  try { return {json:await decode(local),contentDigest}; } catch {
    // An app/entry statistics deletion can leave an orphan after a row-wise
    // union. Retry with verified cloud statistics, not a workspace conflict.
    const remoteJson=await downloadRecords(account,remote,automatic,guard);
    const remoteRows=await encode(remoteJson);
    const isStatistics=(key:string)=>(JSON.parse(key) as string[])[0]?.startsWith('statistics');
    for(const key of local.keys()) if(isStatistics(key))local.delete(key);
    for(const [key,row] of remoteRows) if(isStatistics(key))local.set(key,row);
    try { return {json:await decode(local),contentDigest}; } catch { return null; }
  }
}
