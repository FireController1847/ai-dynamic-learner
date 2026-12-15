import { db, now, rateLimit } from './auth/db';
import { ApiError } from './auth/http';
import type { RuntimeEnv } from './auth/types';

export const MAX_RECORD_BYTES = 1536 * 1024;
const DAILY_BYTES = 250_000_000;
const DAY = 86400;

export async function syncRate(env: RuntimeEnv, request: Request, category: string,
  account: string, limit: number, ipLimit: number): Promise<void> {
  try {
    await rateLimit(env, request, category, account, limit, 3600, 'account');
    await rateLimit(env, request, category, '', ipLimit, 3600, 'ip');
  } catch (error) {
    if (error instanceof ApiError && error.status === 429) {
      throw new ApiError(429, 'Cloud synchronization frequency limit reached. Wait an hour and retry.');
    }
    throw error;
  }
}
export async function chargeUpload(env: RuntimeEnv, account: string, bytes: number): Promise<void> {
  const day = Math.floor(now()/DAY);
  const result = await db(env).prepare(
    'INSERT INTO cloud_upload_budget(account_id,day,bytes) VALUES(?,?,?) ' +
    'ON CONFLICT(account_id) DO UPDATE SET day=excluded.day,bytes=CASE WHEN day=excluded.day THEN bytes+excluded.bytes ELSE excluded.bytes END ' +
    'WHERE day<>excluded.day OR bytes+excluded.bytes<=? RETURNING bytes'
  ).bind(account,day,bytes,DAILY_BYTES).first<{bytes:number}>();
  if (!result) throw new ApiError(429, 'Daily cloud upload limit reached. Retry after midnight UTC; keep a local backup.');
}
export function quotaError(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes('DL_WORKSPACE_BYTES')) throw new ApiError(413,'Cloud workspace storage limit reached. Download a local backup, then remove or reduce large entries and retry.');
  if (message.includes('DL_WORKSPACE_COUNT')) throw new ApiError(413,'Cloud workspace record limit reached. Download a local backup, remove unused entries and retry.');
  if (message.includes('DL_WORKSPACE_ROWS')) throw new ApiError(413,'Cloud deletion history limit reached. Keep a local backup and retry after older deletion history is cleaned up (up to 30 days).');
  if (message.includes('DL_STAGE_BYTES')) throw new ApiError(413,'Cloud upload staging limit reached. Back up your workspace and synchronize smaller groups of changes.');
  if (message.includes('DL_STAGE_BUSY')) throw new ApiError(429,'Another cloud upload is pending. Finish it on the other device or retry after the abandoned upload expires (up to six hours).');
  throw error;
}
export async function cleanupSync(env: RuntimeEnv): Promise<void> {
  const database = db(env);
  const timestamp = now();
  await database.batch([
    database.prepare('DELETE FROM cloud_record_stages WHERE (account_id,batch_id) IN (SELECT account_id,batch_id FROM cloud_record_stages WHERE created_at<? ORDER BY created_at LIMIT 20)').bind(timestamp-21600),
    database.prepare('DELETE FROM cloud_records WHERE (account_id,record_key) IN (SELECT account_id,record_key FROM cloud_records WHERE data IS NULL AND changed_at<? ORDER BY changed_at LIMIT 5000)').bind(timestamp-30*DAY),
    database.prepare('DELETE FROM cloud_sync_uploads WHERE id IN (SELECT u.id FROM cloud_sync_uploads u WHERE (u.published_at IS NULL AND u.created_at<?) OR (u.published_at IS NOT NULL AND u.published_at<? AND NOT EXISTS(SELECT 1 FROM cloud_sync_heads h WHERE h.upload_id=u.id)) OR EXISTS(SELECT 1 FROM cloud_record_heads r WHERE r.account_id=u.account_id AND r.legacy_cleanup_after>0 AND r.legacy_cleanup_after<=?) LIMIT 20)').bind(timestamp-21600,timestamp-7*DAY,timestamp),
    database.prepare('DELETE FROM cloud_sync_heads WHERE account_id IN (SELECT r.account_id FROM cloud_record_heads r WHERE r.legacy_cleanup_after>0 AND r.legacy_cleanup_after<=? AND NOT EXISTS(SELECT 1 FROM cloud_sync_uploads u WHERE u.account_id=r.account_id) LIMIT 100)').bind(timestamp),
    database.prepare('DELETE FROM cloud_upload_budget WHERE day<?').bind(Math.floor(timestamp/DAY)-1),
    database.prepare('DELETE FROM auth_rate_limits WHERE reset_at<?').bind(timestamp-DAY),
  ]);
}
