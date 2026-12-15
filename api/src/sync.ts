import { activeSession, db } from './auth/db';
import { syncRate } from './sync-quotas';
import { ApiError, respond } from './auth/http';
import type { RuntimeEnv } from './auth/types';

// Snapshots are chunked so D1 never needs to hold an entire workspace in one
// row or Worker invocation. A manifest pointer is published only after all
// chunks are stored and checked. Earlier snapshots remain recoverable.
const MAX_CHUNKS = 2048;

function integer(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new ApiError(400, 'Invalid workspace synchronization metadata.');
  }
  return value;
}
function uploadId(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-f0-9-]{36}$/.test(value)) {
    throw new ApiError(400, 'Invalid upload identifier.');
  }
  return value;
}
export async function syncAccountId(request: Request, env: RuntimeEnv): Promise<string> {
  const session = await activeSession(env, request);
  if (!session) throw new ApiError(401, 'Sign in to synchronize your workspace.');
  const expected = new URL(request.url).searchParams.get('account');
  if (expected !== null && expected !== session.account.id) {
    throw new ApiError(403, 'The signed-in account changed. Sign in again before synchronizing.');
  }
  return session.account.id;
}
type Head = {
  revision: number; upload_id: string | null; updated_at: number;
};
type Upload = {
  account_id: string; expected_revision: number; chunk_count: number;
  total_units: number; digest: string; created_at: number; published_at: number | null;
};
async function head(env: RuntimeEnv, account: string): Promise<Head> {
  const found = await db(env).prepare(
    'SELECT revision,upload_id,updated_at FROM cloud_sync_heads WHERE account_id=?'
  ).bind(account).first<Head>();
  return found ?? { revision: 0, upload_id: null, updated_at: 0 };
}
export async function syncGetManifest(request: Request, env: RuntimeEnv): Promise<Response> {
  const account = await syncAccountId(request, env);
  await syncRate(env,request,'legacy-sync-read',account,3000,30000);
  if (await db(env).prepare('SELECT 1 FROM cloud_record_heads WHERE account_id=?').bind(account).first()) {
    throw new ApiError(409, 'Cloud synchronization was upgraded. Reload Dynamic Learner to continue.');
  }
  const current = await head(env, account);
  if (!current.upload_id) {
    return respond({ accountId: account, revision: current.revision, uploadId: null, chunks: 0, units: 0, digest: null,
      updatedAt: current.updated_at });
  }
  const upload = await db(env).prepare(
    'SELECT chunk_count,total_units,digest FROM cloud_sync_uploads WHERE id=? AND account_id=?'
  ).bind(current.upload_id, account).first<{ chunk_count: number; total_units: number; digest: string }>();
  if (!upload) throw new ApiError(503, 'The published cloud workspace is missing.');
  return respond({ accountId: account, revision: current.revision, uploadId: current.upload_id,
    chunks: upload.chunk_count, units: upload.total_units, digest: upload.digest, updatedAt: current.updated_at });
}
export async function syncGetChunk(request: Request, env: RuntimeEnv): Promise<Response> {
  const account = await syncAccountId(request, env);
  await syncRate(env,request,'legacy-sync-read',account,3000,30000);
  const url = new URL(request.url);
  const id = uploadId(url.searchParams.get('id'));
  const index = integer(Number(url.searchParams.get('index')), 0, MAX_CHUNKS - 1);
  // Access to old published snapshots remains possible briefly while another
  // device publishes a newer revision.
  const upload = await db(env).prepare(
    'SELECT account_id,expected_revision,chunk_count,total_units,digest,created_at,published_at ' +
    'FROM cloud_sync_uploads WHERE id=? AND account_id=?'
  ).bind(id, account).first<Upload>();
  if (!upload || upload.published_at === null || index >= upload.chunk_count) {
    throw new ApiError(404, 'Cloud workspace chunk not found.');
  }
  const chunk = await db(env).prepare(
    'SELECT data FROM cloud_sync_chunks WHERE upload_id=? AND chunk_index=?'
  ).bind(id, index).first<{ data: string }>();
  if (!chunk) throw new ApiError(503, 'A cloud workspace chunk is missing.');
  return respond({ data: chunk.data });
}
