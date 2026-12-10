import { activeSession, db, now, rateLimit } from './auth/db';
import { checkPassword, normalizeEmail, randomToken, sha256, validToken } from './auth/crypto';
import { ApiError, expireSessionCookie, readJson, respond } from './auth/http';
import { configuredEmail, sendDeletionCode } from './auth/mail';
import type { RuntimeEnv } from './auth/types';

async function owner(request: Request, env: RuntimeEnv) {
  const session = await activeSession(env, request);
  if (!session) throw new ApiError(401, 'Sign in again to manage your account.');
  const input = await readJson(request);
  if (input.accountId !== session.account.id) throw new ApiError(403, 'The signed-in account changed.');
  return { session, input };
}
export async function requestDeletionCode(request: Request, env: RuntimeEnv): Promise<Response> {
  const { session } = await owner(request, env);
  const email = normalizeEmail(session.account.email);
  if (!email || !configuredEmail(env, request)) throw new ApiError(503, 'Confirmation email is unavailable for this account.');
  await rateLimit(env, request, 'account-delete-mail', session.account.id, 3, 3600);
  const token = randomToken();
  await db(env).prepare('INSERT INTO account_delete_challenges(account_id,session_hash,email,token_hash,expires_at) VALUES(?,?,?,?,?) ' +
    'ON CONFLICT(account_id) DO UPDATE SET session_hash=excluded.session_hash,email=excluded.email,token_hash=excluded.token_hash,expires_at=excluded.expires_at')
    .bind(session.account.id, session.tokenHash, email, await sha256(token), now()+900).run();
  await sendDeletionCode(env, request, email, token);
  return respond({ sent: true });
}
export async function deleteAccount(request: Request, env: RuntimeEnv): Promise<Response> {
  const { session, input } = await owner(request, env);
  if (input.confirm !== true) throw new ApiError(400, 'Confirm account deletion first.');
  const id = session.account.id;
  const database = db(env);
  await rateLimit(env, request, 'account-delete-confirm', id, 8, 900);
  let proof: D1PreparedStatement;
  const sessionCheck = 'EXISTS(SELECT 1 FROM auth_sessions WHERE account_id=accounts.id AND token_hash=? AND expires_at>?)';
  if (input.method === 'email' && validToken(input.code)) {
    proof = database.prepare('DELETE FROM accounts WHERE id=? AND '+sessionCheck+
      ' AND EXISTS(SELECT 1 FROM account_delete_challenges c WHERE c.account_id=accounts.id AND c.session_hash=? AND c.email=accounts.email COLLATE NOCASE AND c.token_hash=? AND c.expires_at>?)')
      .bind(id,session.tokenHash,now(),session.tokenHash,await sha256(input.code),now());
  } else if (input.method === 'password' && typeof input.password === 'string' && input.password.length > 0 && input.password.length <= 256) {
    const credential = await database.prepare('SELECT password_hash FROM password_credentials WHERE account_id=?')
      .bind(id).first<{password_hash:string}>();
    if (!credential || !await checkPassword(input.password,env.AUTH_PEPPER!,credential.password_hash)) throw new ApiError(400,'Incorrect password.');
    proof = database.prepare('DELETE FROM accounts WHERE id=? AND '+sessionCheck+
      ' AND EXISTS(SELECT 1 FROM password_credentials WHERE account_id=accounts.id AND password_hash=?)')
      .bind(id,session.tokenHash,now(),credential.password_hash);
  } else {
    throw new ApiError(400,'Provide your email confirmation code or current password.');
  }
  // A successful account DELETE atomically cascades through credentials,
  // sessions, profile, legacy chunks, record heads, rows and staging data.
  const result = await proof.run();
  if (!result.meta.changes) throw new ApiError(400,'Confirmation is invalid, expired, or your session changed.');
  return respond({ deleted:true },200,{'Set-Cookie':expireSessionCookie(env)});
}
export async function deleteWorkspaceData(request: Request, env: RuntimeEnv): Promise<Response> {
  const { session, input } = await owner(request, env);
  if (input.confirm !== true) throw new ApiError(400,'Confirm workspace data deletion first.');
  const id = session.account.id;
  await rateLimit(env,request,'workspace-delete',id,5,3600);
  const database = db(env);
  const token = crypto.randomUUID();
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('[]')));
  const digest = [...bytes].map(x=>x.toString(16).padStart(2,'0')).join('');
  // Keep a monotonic reset watermark; resetting to revision zero would let a
  // stale first upload or an older device silently recreate deleted data.
  const reset = database.prepare('INSERT INTO cloud_record_heads(account_id,revision,digest,last_batch,write_token,updated_at,legacy_revision,legacy_digest,migration_digest,deleted) '+
    'SELECT a.id,COALESCE((SELECT revision FROM cloud_sync_heads WHERE account_id=a.id),0)+1,?,?,?,?,COALESCE((SELECT revision FROM cloud_sync_heads WHERE account_id=a.id),0)+1,NULL,NULL,1 FROM accounts a WHERE a.id=? '+
    'AND EXISTS(SELECT 1 FROM auth_sessions WHERE account_id=a.id AND token_hash=? AND expires_at>?) '+
    'ON CONFLICT(account_id) DO UPDATE SET revision=max(cloud_record_heads.revision+1,excluded.revision),digest=excluded.digest,last_batch=excluded.last_batch,write_token=excluded.write_token,updated_at=excluded.updated_at,legacy_revision=max(cloud_record_heads.revision+1,excluded.revision),legacy_digest=NULL,migration_digest=NULL,deleted=1')
    .bind(digest,token,token,now(),id,session.tokenHash,now());
  const won = 'EXISTS(SELECT 1 FROM cloud_record_heads WHERE account_id=? AND write_token=?)';
  const tables = ['cloud_records','cloud_record_stages','cloud_sync_heads','cloud_sync_uploads','account_workspace_links'];
  const writes = tables.map(table=>database.prepare('DELETE FROM '+table+' WHERE account_id=? AND '+won).bind(id,id,token));
  const result = await database.batch([reset,...writes,
    database.prepare('INSERT INTO cloud_sync_preferences(account_id,automatic) SELECT ?,0 WHERE '+won+' ON CONFLICT(account_id) DO UPDATE SET automatic=0').bind(id,id,token),
    database.prepare('DELETE FROM auth_sessions WHERE account_id=? AND token_hash<>? AND '+won).bind(id,session.tokenHash,id,token)]);
  if (!result[0]?.meta.changes) throw new ApiError(401,'Your session changed. Sign in again.');
  return respond({ deleted:true });
}
