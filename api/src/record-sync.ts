import { db, now } from './auth/db';
import { chargeUpload, MAX_RECORD_BYTES, quotaError, syncRate } from './sync-quotas';
import { ApiError, readJson, respond } from './auth/http';
import { syncAccountId } from './sync';
import type { RuntimeEnv } from './auth/types';

const MAX_REQUEST = 2_000_000;
const MAX_BATCH = 40; // bounded D1 batch and Worker subrequests
const MAX_STAGE = 100_000;
const PAGE_SIZE = 128;
const PAGE_BYTES = 2_000_000;
const HEX = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const KEY_FIELDS: Record<string, readonly string[]> = {
  featureState: ['app'], libraryNodes: ['app','id'], collections: ['app','parentId'],
  notebookDocuments: ['id'], indexCardSets: ['id'], indexCards: ['setId','id'],
  wordSearches: ['id'], wordSearchGames: ['id'], crosswords: ['id'], crosswordGames: ['id'],
  guides: ['id'], guideSessions: ['id'], reviewSets: ['id'], reviewQuestions: ['setId','id'],
  todoLists: ['id'], todoSections: ['listId','id'], todoTasks: ['listId','sectionId','id'],
  solveItTaskSets: ['id'], solveItTasks: ['setId','id'],
  statisticsMeta: [], statisticsApps: ['app'], statisticsEntries: ['app','id'],
};
type Head = { revision: number; digest: string; last_batch: string; updated_at: number; legacy_revision: number; legacy_digest: string | null; migration_digest: string | null; deleted: number; min_revision: number };
type Row = { record_key: string; collection: string; revision: number; digest: string | null; data: string | null; data_bytes: number };
type Change = { key: string; collection: string; digest: string | null; data: string | null; bytes: number };
type Batch = { expected: number; digest: string; id: string; count: number; automatic: boolean; legacyDigest: string | null };
function number(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER - 1): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new ApiError(400, 'Invalid record synchronization metadata.');
  }
  return value;
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ApiError(400,'Invalid record.');
  return value as Record<string, unknown>;
}
async function hash(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes));
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2,'0')).join('');
}
async function changes(value: unknown): Promise<Change[]> {
  if (!Array.isArray(value) || value.length > MAX_BATCH) throw new ApiError(400,'Invalid record batch size.');
  const seen = new Set<string>();
  return Promise.all(value.map(async item => {
    const row = object(item);
    if (typeof row.key !== 'string' || row.key.length > 4096 || seen.has(row.key)) {
      throw new ApiError(400,'Invalid or duplicate record key.');
    }
    const key = row.key;
    seen.add(key);
    let parts: unknown;
    try { parts = JSON.parse(key); } catch { throw new ApiError(400,'Invalid record key.'); }
    if (!Array.isArray(parts) || typeof parts[0] !== 'string' || !Object.hasOwn(KEY_FIELDS,parts[0]) ||
        JSON.stringify(parts) !== key) throw new ApiError(400,'Unknown record collection.');
    const collection = parts[0];
    const fields = KEY_FIELDS[collection]!;
    if (parts.length !== fields.length + 1 ||
        parts.slice(1).some(part => typeof part !== 'string' || !part || part.length > 1024)) {
      throw new ApiError(400,'Invalid record key fields.');
    }
    if (row.data === null && row.digest === null) return { key,collection,digest:null,data:null,bytes:0 };
    if (typeof row.data !== 'string' || typeof row.digest !== 'string' || !HEX.test(row.digest)) {
      throw new ApiError(400,'Invalid record data.');
    }
    const bytes = new TextEncoder().encode(row.data);
    if (bytes.length > MAX_RECORD_BYTES) throw new ApiError(413,collection==='notebookDocuments' ? 'A Notebook document exceeds the 1.5 MiB cloud limit. Back it up and split or reduce it before syncing.' : 'A workspace record exceeds the 1.5 MiB cloud limit. Back it up and reduce its size before syncing.');
    let data: Record<string,unknown>;
    try { data = object(JSON.parse(row.data)); } catch { throw new ApiError(400,'Invalid record JSON.'); }
    if (Object.hasOwn(data,'workspaceId') || fields.some((field,i) => data[field] !== parts[i+1]) ||
        await hash(bytes) !== row.digest) throw new ApiError(400,'Record identity or digest does not match.');
    return { key,collection,digest:row.digest,data:row.data,bytes:bytes.length };
  }));
}
function batch(input: Record<string, unknown>, request: Request): Batch {
  if (typeof input.batchId !== 'string' || !UUID.test(input.batchId) ||
      typeof input.digest !== 'string' || !HEX.test(input.digest)) throw new ApiError(400,'Invalid sync batch.');
  const source=input.legacyDigest ?? null;
  if(source!==null&&(typeof source!=='string'||!HEX.test(source))) throw new ApiError(400,'Invalid legacy conversion digest.');
  return { expected:number(input.expectedRevision),digest:input.digest,id:input.batchId,
    count:number(input.count,0,MAX_STAGE),automatic:new URL(request.url).searchParams.get('automatic') === '1',legacyDigest:source };
}
async function automaticEnabled(env: RuntimeEnv, account: string): Promise<boolean> {
  const row = await db(env).prepare('SELECT automatic FROM cloud_sync_preferences WHERE account_id=?')
    .bind(account).first<{automatic:number}>();
  return row?.automatic === 1;
}
async function guardAutomatic(request: Request, env: RuntimeEnv, account: string): Promise<void> {
  if (new URL(request.url).searchParams.get('automatic') === '1' && !await automaticEnabled(env,account)) {
    throw new ApiError(403,'Automatic synchronization is disabled for this account.');
  }
}
async function current(env: RuntimeEnv, account: string): Promise<Head | null> {
  return db(env).prepare('SELECT revision,digest,last_batch,updated_at,legacy_revision,legacy_digest,migration_digest,deleted,min_revision FROM cloud_record_heads WHERE account_id=?')
    .bind(account).first<Head>();
}
async function legacy(env: RuntimeEnv, account: string) {
  return db(env).prepare('SELECT h.revision,h.upload_id,h.updated_at,u.chunk_count,u.total_units,u.digest ' +
    'FROM cloud_sync_heads h LEFT JOIN cloud_sync_uploads u ON u.id=h.upload_id AND u.account_id=h.account_id WHERE h.account_id=?')
    .bind(account).first<{revision:number;upload_id:string|null;updated_at:number;chunk_count:number|null;total_units:number|null;digest:string|null}>();
}
export async function recordSyncSettings(request: Request, env: RuntimeEnv): Promise<Response> {
  const account = await syncAccountId(request,env);
  if (request.method === 'POST') {
    const input = await readJson(request);
    if (typeof input.automatic !== 'boolean') throw new ApiError(400,'Invalid automatic synchronization preference.');
    await syncRate(env,request,'record-sync-settings',account,60,600);
    const changed = await db(env).prepare('INSERT INTO cloud_sync_preferences(account_id,automatic) SELECT ?,? WHERE (?=0 OR NOT EXISTS(SELECT 1 FROM cloud_record_heads WHERE account_id=? AND deleted=1)) ' +
      'ON CONFLICT(account_id) DO UPDATE SET automatic=excluded.automatic').bind(account,input.automatic?1:0,input.automatic?1:0,account).run();
    if (!changed.meta.changes) throw new ApiError(409,'Manually synchronize a new workspace before enabling automatic synchronization.');
    return respond({accountId:account,automatic:input.automatic});
  }
  await syncRate(env,request,'record-sync-read',account,1200,12000);
  return respond({accountId:account,automatic:await automaticEnabled(env,account)});
}
export async function recordSyncManifest(request: Request, env: RuntimeEnv): Promise<Response> {
  const account = await syncAccountId(request,env);
  await syncRate(env,request,'record-sync-read',account,1200,12000);
  const auto = await automaticEnabled(env,account);
  const head = await current(env,account);
  if (head) return respond({accountId:account,automatic:auto,protocol:2,revision:head.revision,
    digest:head.digest,uploadId:head.last_batch,chunks:0,units:0,updatedAt:head.updated_at,
    legacyRevision:head.legacy_revision,legacyDigest:head.legacy_digest,migrationDigest:head.migration_digest,deleted:head.deleted===1,minRevision:head.min_revision});
  const old = await legacy(env,account);
  if (old && old.revision > 0) {
    if (!old.upload_id || !old.digest || !old.chunk_count || !old.total_units) throw new ApiError(503,'Legacy cloud snapshot is incomplete.');
    return respond({accountId:account,automatic:auto,protocol:1,revision:old.revision,uploadId:old.upload_id,
      digest:old.digest,chunks:old.chunk_count,units:old.total_units,updatedAt:old.updated_at});
  }
  return respond({accountId:account,automatic:auto,protocol:2,revision:0,uploadId:null,
    digest:null,chunks:0,units:0,updatedAt:0,legacyRevision:0});
}
export async function recordSyncPage(request: Request, env: RuntimeEnv): Promise<Response> {
  const account = await syncAccountId(request,env);
  await guardAutomatic(request,env,account);
  await syncRate(env,request,'record-sync-read',account,1200,12000);
  const url = new URL(request.url);
  const revision = number(Number(url.searchParams.get('revision')),1);
  const since = number(Number(url.searchParams.get('since') ?? 0),0,revision);
  const cursor = url.searchParams.get('cursor') ?? '';
  const cursorRevision = number(Number(url.searchParams.get('cursorRevision') ?? since),since,revision);
  if (cursor.length > 4096) throw new ApiError(400,'Invalid record cursor.');
  const indexOnly = url.searchParams.get('index') === '1';
  const head = await current(env,account);
  if (!head || head.revision !== revision) throw new ApiError(409,'The cloud workspace changed. Retry synchronization.');
  if (since > 0 && since < head.min_revision) throw new ApiError(409,'Cloud deletion history expired. Reload Dynamic Learner and perform a full synchronization.');
  if (since > 0 && since <= head.legacy_revision) throw new ApiError(409,'A full record download is required after migration.');
  // Limit response size before D1 returns record payloads. A page normally
  // contains up to 128 records; large documents reduce its size.
  const rows = await db(env).prepare(
    'WITH page AS (SELECT record_key,revision,digest,data_bytes FROM cloud_records ' +
    'WHERE account_id=? AND (revision,record_key)>(?,?) AND revision>? AND revision<=? AND (? > 0 OR data IS NOT NULL) ORDER BY revision,record_key LIMIT ?), ' +
    'sized AS (SELECT *, SUM(data_bytes) OVER (ORDER BY revision,record_key) AS total, ROW_NUMBER() OVER (ORDER BY revision,record_key) AS n FROM page) ' +
    'SELECT s.record_key,s.revision,s.digest,s.data_bytes,' +
    (indexOnly ? 'NULL AS data' : 'r.data AS data') +
    ' FROM sized s JOIN cloud_records r ON r.account_id=? AND r.record_key=s.record_key ' +
    'WHERE s.n<=? AND (?=1 OR s.total<=? OR s.n=1) ORDER BY s.revision,s.record_key'
  ).bind(account,cursorRevision,cursor,since,revision,since,PAGE_SIZE+1,account,PAGE_SIZE,indexOnly?1:0,PAGE_BYTES).all<Row>();
  const result = rows.results;
  // A second head check avoids presenting records from different revisions.
  const after = await current(env,account);
  if (after?.revision !== revision || (since>0 && since<after.min_revision)) throw new ApiError(409,'The cloud workspace changed or deletion history expired. Retry synchronization.');
  // Only a genuinely exhausted page terminates. For a byte-limited page,
  // determine whether there are further rows using its last key.
  const last = result.at(-1);
  const more = last && await db(env).prepare('SELECT 1 FROM cloud_records WHERE account_id=? AND (revision,record_key)>(?,?) AND revision<=? AND (? > 0 OR data IS NOT NULL) LIMIT 1')
    .bind(account,last.revision,last.record_key,revision,since).first();
  return respond({revision,records:result.map(row=>({key:row.record_key,revision:row.revision,digest:row.digest,
    ...(indexOnly?{}:{data:row.data})})),next:more&&last?{key:last.record_key,revision:last.revision}:null});
}
async function checkExpected(env: RuntimeEnv, account: string, b: Batch): Promise<Head|null> {
  const h = await current(env,account);
  if (h?.deleted === 1 && b.automatic) throw new ApiError(403,'Cloud data was deleted. Manual synchronization is required.');
  if (h?.last_batch === b.id && h.digest === b.digest && h.revision === b.expected+1) return h;
  const old=h?null:await legacy(env,account);
  const revision=h?.revision ?? old?.revision ?? 0;
  if (revision !== b.expected) throw new ApiError(409,'The cloud workspace changed. Retry synchronization.');
  if ((!h&&revision>0&&(!old?.digest||b.legacyDigest!==old.digest)) ||
      ((h||revision===0)&&b.legacyDigest!==null)) throw new ApiError(409,'The verified legacy snapshot must be converted before record synchronization.');
  return null;
}
export async function recordSyncStage(request: Request, env: RuntimeEnv): Promise<Response> {
  const account = await syncAccountId(request,env);
  await guardAutomatic(request,env,account);
  await syncRate(env,request,'record-sync-stage',account,3000,30000);
  const input = await readJson(request,MAX_REQUEST,bytes=>chargeUpload(env,account,bytes));
  const b = batch(input,request);
  const rows = await changes(input.changes);
  if (!rows.length || rows.length>b.count || b.count===0) throw new ApiError(400,'Invalid staged record count.');
  if (await checkExpected(env,account,b)) return respond({stored:true});
  const database = db(env);
  // Bound abandoned stages, retaining all published and legacy data.
  await database.prepare('DELETE FROM cloud_record_stages WHERE account_id=? AND created_at<?')
    .bind(account,now()-6*3600).run();
  const meta = database.prepare('INSERT OR IGNORE INTO cloud_record_stages(account_id,batch_id,expected_revision,digest,record_count,legacy_digest,automatic,created_at) ' +
    'VALUES(?,?,?,?,?,?,?,?)').bind(account,b.id,b.expected,b.digest,b.count,b.legacyDigest,b.automatic?1:0,now());
  const operations = rows.map(row=>database.prepare(
    'INSERT OR IGNORE INTO cloud_record_stage_rows(account_id,batch_id,record_key,collection,digest,data,data_bytes) ' +
    'SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cloud_record_stages WHERE account_id=? AND batch_id=? AND expected_revision=? AND digest=? AND record_count=? AND legacy_digest IS ? AND automatic=?)'
  ).bind(account,b.id,row.key,row.collection,row.digest,row.data,row.bytes,account,b.id,b.expected,b.digest,b.count,b.legacyDigest,b.automatic?1:0));
  try { await database.batch([meta,...operations]); } catch (error) { quotaError(error); }
  return respond({stored:true});
}
export async function recordSyncCommit(request: Request, env: RuntimeEnv): Promise<Response> {
  const account = await syncAccountId(request,env);
  await guardAutomatic(request,env,account);
  await syncRate(env,request,'record-sync-commit',account,120,1200);
  const input = await readJson(request,MAX_REQUEST,bytes=>chargeUpload(env,account,bytes));
  const b = batch(input,request);
  const prior = await checkExpected(env,account,b);
  if (prior) return respond({revision:prior.revision,batchId:b.id});
  const staged = input.staged === true;
  const rows = staged ? [] : await changes(input.changes);
  if ((!staged && rows.length !== b.count) || b.count===0) throw new ApiError(400,'Invalid commit record count.');
  const database = db(env);
  // The head CAS and record mutations are in one D1 batch/transaction. Every
  // record write is conditional on this unique batch winning the head CAS.
  const permission = '(?=0 OR EXISTS(SELECT 1 FROM cloud_sync_preferences WHERE account_id=? AND automatic=1))';
  const complete = staged ?
    ' AND EXISTS(SELECT 1 FROM cloud_record_stages s WHERE s.account_id=? AND s.batch_id=? AND s.expected_revision=? AND s.digest=? AND s.record_count=? AND s.legacy_digest IS ? AND s.automatic=? AND s.record_count=s.stored_count)' : '';
  const stageArgs = staged ? [account,b.id,b.expected,b.digest,b.count,b.legacyDigest,b.automatic?1:0] : [];
  const timestamp = now();
  const token = crypto.randomUUID();
  const update = database.prepare('UPDATE cloud_record_heads SET revision=revision+1,digest=?,last_batch=?,write_token=?,updated_at=?,deleted=0 ' +
    'WHERE account_id=? AND revision=? AND '+permission+complete)
    .bind(b.digest,b.id,token,timestamp,account,b.expected,b.automatic?1:0,account,...stageArgs);
  const insert = database.prepare('INSERT OR IGNORE INTO cloud_record_heads(account_id,revision,digest,last_batch,write_token,updated_at,legacy_revision,legacy_digest,migration_digest) ' +
    'SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM cloud_record_heads WHERE account_id=?) ' +
    'AND COALESCE((SELECT revision FROM cloud_sync_heads WHERE account_id=?),0)=? ' +
    'AND (?=0 OR EXISTS(SELECT 1 FROM cloud_sync_heads h JOIN cloud_sync_uploads u ON u.id=h.upload_id AND u.account_id=h.account_id WHERE h.account_id=? AND u.digest=?)) AND '+permission+complete)
    .bind(account,b.expected+1,b.digest,b.id,token,timestamp,b.expected,b.legacyDigest,b.legacyDigest?b.digest:null,account,account,b.expected,b.expected,account,b.legacyDigest,b.automatic?1:0,account,...stageArgs);
  const won = 'EXISTS(SELECT 1 FROM cloud_record_heads WHERE account_id=? AND write_token=? AND revision=?)';
  const upsert = ' ON CONFLICT(account_id,record_key) DO UPDATE SET collection=excluded.collection,revision=excluded.revision,digest=excluded.digest,data=excluded.data,data_bytes=excluded.data_bytes,changed_at=unixepoch()';
  const writes = staged ? [database.prepare('INSERT INTO cloud_records(account_id,record_key,collection,revision,digest,data,data_bytes) ' +
    'SELECT account_id,record_key,collection,?,digest,data,data_bytes FROM cloud_record_stage_rows WHERE account_id=? AND batch_id=? AND '+won+upsert)
    .bind(b.expected+1,account,b.id,account,token,b.expected+1)] : rows.map(row=>database.prepare(
    'INSERT INTO cloud_records(account_id,record_key,collection,revision,digest,data,data_bytes) SELECT ?,?,?,?,?,?,? WHERE '+won+upsert
  ).bind(account,row.key,row.collection,b.expected+1,row.digest,row.data,row.bytes,account,token,b.expected+1));
  const cleanup = staged ? [database.prepare('DELETE FROM cloud_record_stages WHERE account_id=? AND batch_id=? AND '+won)
    .bind(account,b.id,account,token,b.expected+1)] : [];
  const before = database.prepare('UPDATE cloud_sync_usage SET prior_bytes=stored_bytes,prior_live=live_count,prior_rows=row_count WHERE account_id=? AND '+won)
    .bind(account,account,token,b.expected+1);
  const check = database.prepare('UPDATE cloud_sync_usage SET checked=checked+1 WHERE account_id=? AND '+won)
    .bind(account,account,token,b.expected+1);
  const result = await database.batch([update,insert,before,...writes,check,...cleanup]).catch(quotaError);
  if (!result[0]?.meta.changes && !result[1]?.meta.changes) {
    const h = await current(env,account);
    if (h?.last_batch === b.id && h.digest === b.digest && h.revision === b.expected+1) return respond({revision:h.revision,batchId:b.id});
    throw new ApiError(409,'The workspace changed, the staged batch is incomplete, or automatic sync was disabled.');
  }
  return respond({revision:b.expected+1,batchId:b.id});
}

export async function recordSyncCancel(request: Request, env: RuntimeEnv): Promise<Response> {
  const account=await syncAccountId(request,env);
  await syncRate(env,request,'record-sync-cancel',account,120,1200);
  const input=await readJson(request);
  if(typeof input.batchId!=='string'||!UUID.test(input.batchId)) throw new ApiError(400,'Invalid sync batch.');
  await db(env).prepare('DELETE FROM cloud_record_stages WHERE account_id=? AND batch_id=?').bind(account,input.batchId).run();
  return respond({cancelled:true});
}
