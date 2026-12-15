import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { AccountApiError, accountApiRequest } from '../account/auth-provider.ts';
import { AUTO_SYNC_DELAY, automaticSyncAvailable, nextRemoteCheckAt, nextUploadAt,
  recordRemoteCheck, recordUploadAttempt, withSyncLock } from './cloud-sync-schedule.ts';
import type { AccountSessionController } from '../account/auth-session.ts';
import { parseWorkspace, hasWorkspaceContent } from '../workspace/workspace-format.ts';
import { learningContentEquals, meaningfulCounts } from '../data/cloud-preferences.ts';
import type { WorkspaceController } from '../workspace/workspace.ts';
import { clearRecordIndexes, downloadRecords, legacyRecordDigest, mergeDisjointRecords, recordActivityDigest, recordWorkspaceDigest, rememberRecordBase, uploadRecords } from './cloud-sync-records.ts';

// Snapshots are immutable after publication. The server advances a per-account
// revision with CAS; a conflicting device never silently overwrites another.
const CHUNK_UNITS = 64 * 1024;
const MAX_CHUNKS = 2048;
const LINK_PREFIX = 'dynamic-learner.cloud-sync.v1.';
const PENDING_PREFIX = 'dynamic-learner.cloud-sync.pending.v1.';

export type CloudSyncStatus = 'loading' | 'off' | 'pending' | 'checking' | 'syncing' | 'synced' | 'conflict' | 'error';

type RemoteManifest = {
  accountId?: string;
  protocol?: number;
  automatic?: boolean;
  deleted?: boolean;
  legacyRevision?: number;
  minRevision?: number;
  legacyDigest?: string | null;
  migrationDigest?: string | null;
  revision: number;
  uploadId: string | null;
  chunks: number;
  units: number;
  digest: string | null;
  updatedAt: number;
};
type LocalLink = { remoteRevision: number; digest: string; protocol?: number; contentDigest?: string; activityDigest?: string };
const linkContent = (link:LocalLink) => link.contentDigest ?? link.digest;
type SavedSnapshot = {
  json: string; workspaceId: string; authoredRevision: number; commitSequence: number
};

function linkKey(accountId: string, workspaceId: string): string {
  return LINK_PREFIX + accountId + '.' + workspaceId;
}
function pendingKey(accountId: string): string {
  return PENDING_PREFIX + accountId;
}
function validDigest(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}
function readLink(accountId: string, workspaceId: string): LocalLink | null {
  try {
    const saved = localStorage.getItem(linkKey(accountId, workspaceId));
    if (!saved) return null;
    const parsed: unknown = JSON.parse(saved);
    if (!parsed || typeof parsed !== 'object') return null;
    const value = parsed as Record<string, unknown>;
    if (typeof value.remoteRevision !== 'number' ||
      !Number.isSafeInteger(value.remoteRevision) || value.remoteRevision < 1 ||
      !validDigest(value.digest)) return null;
    return { remoteRevision: value.remoteRevision, digest: value.digest, protocol: value.protocol === 2 ? 2 : 1, contentDigest: validDigest(value.contentDigest) ? value.contentDigest : undefined, activityDigest: validDigest(value.activityDigest) ? value.activityDigest : undefined };
  } catch { return null; }
}
function writeLink(accountId: string, workspaceId: string, link: LocalLink): void {
  // A failure to persist a link means the device cannot track remote conflicts
  // reliably. Do not claim that synchronization is enabled in that case.
  localStorage.setItem(linkKey(accountId, workspaceId), JSON.stringify(link));
}
function isPending(accountId: string): boolean {
  try { return localStorage.getItem(pendingKey(accountId)) === '1'; }
  catch { return false; }
}
function markPending(accountId: string): void {
  localStorage.setItem(pendingKey(accountId), '1');
}
function clearPending(accountId: string): void {
  localStorage.removeItem(pendingKey(accountId));
}
function emptyLearningData(text: string): boolean {
  // Never replace a non-empty guest workspace or statistics with cloud data.
  const data = parseWorkspace(text);
  if (hasWorkspaceContent(data)) return false;
  return !Object.values(data.statistics?.apps??{}).some(app=>app&&(Object.keys(meaningfulCounts(app.counts)).length||Object.values(app.entries).some(entry=>Object.keys(meaningfulCounts(entry.counts)).length)));
}
function activityDigest(text:string,protocol=1):Promise<string> { return protocol===2?recordActivityDigest(text):digest(text,protocol); }
async function digest(text: string, protocol = 1): Promise<string> {
  if (protocol === 2) return recordWorkspaceDigest(text);
  const bytes = new TextEncoder().encode(text);
  const result = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(result)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
function validManifest(value: RemoteManifest): void {
  if (!Number.isSafeInteger(value.revision) || value.revision < 0 ||
    (value.revision > 0 && value.protocol === 2 && (!validDigest(value.digest) || !value.uploadId ||
      !/^[a-f0-9-]{36}$/.test(value.uploadId))) ||
    (value.revision > 0 && value.protocol !== 2 && (
      !value.uploadId || !/^[a-f0-9-]{36}$/.test(value.uploadId) ||
      !Number.isSafeInteger(value.chunks) || value.chunks < 1 || value.chunks > MAX_CHUNKS ||
      !Number.isSafeInteger(value.units) || value.units < 1 ||
      value.units > MAX_CHUNKS * CHUNK_UNITS || !validDigest(value.digest)
    ))) {
    throw new Error('The cloud service returned invalid workspace metadata.');
  }
}
function syncRequest<T>(id: string, path: string, payload?: Record<string, unknown>): Promise<T> {
  return accountApiRequest<T>(path + (path.includes('?') ? '&' : '?') +
    'account=' + encodeURIComponent(id), payload);
}
async function getManifest(id: string): Promise<RemoteManifest> {
  let manifest: RemoteManifest;
  try { manifest = await syncRequest<RemoteManifest>(id, '/v2/sync/manifest'); }
  catch (cause) {
    if (!(cause instanceof AccountApiError) || cause.status !== 404) throw cause;
    manifest = await syncRequest<RemoteManifest>(id, '/v1/sync/manifest');
  }
  validManifest(manifest);
  if (manifest.accountId !== undefined && manifest.accountId !== id) {
    throw new Error('The signed-in account changed during synchronization.');
  }
  try { recordRemoteCheck(id); } catch { /* Manual sync remains available. */ }
  return manifest;
}
async function download(id: string, manifest: RemoteManifest, onProgress: (index: number) => void, guard: () => void): Promise<string> {
  validManifest(manifest);
  if (manifest.revision === 0 || !manifest.uploadId || !manifest.digest) {
    throw new Error('No cloud workspace is available.');
  }
  const chunks: string[] = [];
  for (let index = 0; index < manifest.chunks; index++) {
    guard();
    const response = await syncRequest<{ data: unknown }>(id,
      '/v1/sync/chunk?id=' + encodeURIComponent(manifest.uploadId) + '&index=' + index,
    );
    if (typeof response.data !== 'string' || !response.data.length ||
      response.data.length > CHUNK_UNITS) throw new Error('The cloud workspace contains an invalid chunk.');
    chunks.push(response.data);
    onProgress(index + 1);
  }
  const json = chunks.join('');
  if (json.length !== manifest.units || (await digest(json)) !== manifest.digest) {
    throw new Error('The cloud workspace failed integrity verification; your local copy is unchanged.');
  }
  parseWorkspace(json);
  return json;
}
async function upload(id: string, json: string, expectedRevision: number,
  fingerprint: string, onProgress: (index: number, total: number) => void, guard: () => void): Promise<{ revision: number; uploadId: string }> {
  const count = Math.ceil(json.length / CHUNK_UNITS);
  if (!count || count > MAX_CHUNKS) {
    throw new Error('This workspace exceeds the cloud snapshot size limit. Local data has not been changed.');
  }
  guard();
  const created = await syncRequest<{ uploadId: string }>(id, '/v1/sync/start', {
    expectedRevision, chunks: count, units: json.length, digest: fingerprint,
  });
  if (!/^[a-f0-9-]{36}$/.test(created.uploadId)) {
    throw new Error('The cloud service returned an invalid upload identifier.');
  }
  for (let index = 0; index < count; index += 4) {
    guard();
    const batch = [];
    for (let part = index; part < Math.min(index + 4, count); part++) {
      batch.push(syncRequest(id, '/v1/sync/chunk', {
        uploadId: created.uploadId, index: part,
        data: json.slice(part * CHUNK_UNITS, (part + 1) * CHUNK_UNITS),
      }));
    }
    await Promise.all(batch);
    onProgress(Math.min(index + 4, count), count);
  }
  guard();
  const result = await syncRequest<{ revision: number }>(id, '/v1/sync/publish', {
    uploadId: created.uploadId,
  });
  if (!Number.isSafeInteger(result.revision) || result.revision !== expectedRevision + 1) {
    throw new Error('The server returned an unexpected cloud revision.');
  }
  return { revision: result.revision, uploadId: created.uploadId };
}

export function useCloudSync(session: AccountSessionController, workspace: WorkspaceController,
  canAutoPull: () => boolean = () => false) {
  // Only previously linked workspaces transfer automatically; first-time
  // handoff is explicit and local persistence never waits for the network.
  const status = ref<CloudSyncStatus>('loading');
  const message = ref('Checking account…');
  const lastSyncedAt = ref<string | null>(null);
  const handoffRequired = ref(false);
  const cooldownSeconds = ref(0);
  const online = ref(navigator.onLine);
  const autoSupported = automaticSyncAvailable();
  const automaticEnabled = ref(false);
  const automaticRequiresSync = ref(false);
  const settingsAvailable = ref(false);
  const settingsBusy = ref(false);
  const settingsError = ref('');
  let autoTimer: number | undefined;
  let dirtyDue = 0;
  let retryAt = 0;
  let retryCount = 0;
  let retryNeeded = false;
  let autoPaused = false;
  let checkRequested = false;
  let lockPending = false;
  let remoteDeferred = false;
  let preferenceCheckedAt = 0;
  let preferenceChecking = false;
  let preferenceEpoch = 0;
  let cachedManifest: RemoteManifest | null = null;
  let conflictManifest: RemoteManifest | null = null;
  let baseline: (SavedSnapshot & { digest: string; activity: string; viewRevision: number }) | null = null;
  let activeAccount: string | null = null;
  let initialLoadStarted = false;
  let generation = 0;
  let running = false;
  let disposed = false;
  let cooldownUntil = 0;
  let cooldownTimer: number | undefined;

  function accountId(): string | null {
    const state = session.state.value;
    return state.status === 'authenticated' ? state.account.id : null;
  }
  function ensureStillSignedIn(id: string): void {
    if (disposed || id !== accountId() || id !== activeAccount || session.busy.value) {
      throw new Error('The signed-in account changed during synchronization.');
    }
  }
  async function readManifest(id: string): Promise<RemoteManifest> {
    const epoch=preferenceEpoch;
    const remote = await getManifest(id);
    ensureStillSignedIn(id);
    if(epoch===preferenceEpoch&&!settingsBusy.value) {
      preferenceCheckedAt = Date.now();
      settingsAvailable.value = typeof remote.automatic === 'boolean' && remote.accountId === id;
      automaticRequiresSync.value = remote.deleted === true;
      automaticEnabled.value = settingsAvailable.value && !automaticRequiresSync.value && remote.automatic === true;
    }
    return remote;
  }
  async function setAutomatic(enabled: boolean): Promise<void> {
    const id = accountId();
    if (!id || !settingsAvailable.value || settingsBusy.value || !online.value || (enabled&&(running||lockPending||automaticRequiresSync.value))) return;
    settingsBusy.value = true;
    preferenceEpoch++;
    settingsError.value = '';
    cancelAutoTimer();
    try {
      const result = await syncRequest<{accountId:string;automatic:boolean}>(id,'/v2/sync/settings',{automatic:enabled});
      ensureStillSignedIn(id);
      if (result.accountId !== id || result.automatic !== enabled) throw new Error('Invalid synchronization preference.');
      automaticEnabled.value = enabled;
      preferenceCheckedAt=Date.now();
      if (enabled) { autoPaused = false; checkRequested = true; }
      updatePassiveStatus();
    } catch (cause) {
      if (id === accountId()) settingsError.value = cause instanceof Error ? cause.message : 'Could not save synchronization preference.';
    } finally {
      settingsBusy.value = false;
      scheduleAuto();
    }
  }
  function cooldownKey(id: string): string {
    return 'dynamic-learner.cloud-sync.cooldown.v1.' + id;
  }
  function loadCooldown(id: string): void {
    try {
      const value = Number(sessionStorage.getItem(cooldownKey(id)));
      cooldownUntil = Number.isFinite(value) && value > Date.now() ? value : 0;
    } catch { cooldownUntil = 0; }
    updateCooldown();
  }
  function updateCooldown(): void {
    cooldownSeconds.value = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
  }
  function startCooldown(id: string): void {
    cooldownUntil = Date.now() + 30_000;
    try { sessionStorage.setItem(cooldownKey(id), String(cooldownUntil)); }
    catch { /* Still enforce cooldown in memory. */ }
    updateCooldown();
  }
  function updateBaseline(snapshot: SavedSnapshot, fingerprint: string, activity: string): void {
    baseline = { ...snapshot, digest: fingerprint, activity, viewRevision: workspace.revision.value };
  }
  function noTransfer(messageText: string): void {
    handoffRequired.value = false;
    conflictManifest = null;
    retryCount = retryAt = dirtyDue = 0;
    retryNeeded = autoPaused = remoteDeferred = false;
    status.value = 'synced';
    lastSyncedAt.value = new Date().toISOString();
    message.value = messageText;
  }
  async function recordSynced(id: string, snapshot: SavedSnapshot, fingerprint: string,
    manifest: RemoteManifest, messageText: string, contentDigest = manifest.digest ?? fingerprint, remoteActivity?:string): Promise<void> {
    const activity=await activityDigest(snapshot.json,manifest.protocol);
    const linkedActivity=remoteActivity??activity;
    ensureStillSignedIn(id);
    if (manifest.revision < 1) throw new Error('The cloud workspace does not have a published revision.');
    // The link represents the published remote content, not edits that may
    // have arrived immediately after a local pull/merge completed.
    const linkedDigest=manifest.protocol===2?manifest.digest!:fingerprint;
    writeLink(id, snapshot.workspaceId, { remoteRevision: manifest.revision, digest: linkedDigest, protocol: manifest.protocol === 2 ? 2 : 1, contentDigest, activityDigest:linkedActivity });
    clearPending(id);
    session.autoSyncAccountId.value = null;
    cachedManifest = manifest;
    automaticRequiresSync.value = manifest.deleted === true;
    updateBaseline(snapshot, fingerprint, activity);
    noTransfer(messageText);
    if(manifest.protocol===2&&activity!==linkedActivity) {
      status.value='pending';
      message.value='Cloud changes loaded. New local changes are waiting to synchronize.';
    }
    updatePassiveStatus();
  }
  function isLocallyDirty(): boolean {
    return !!baseline && (
      workspace.cloudContentSequence.value > baseline.commitSequence ||
      workspace.revision.value !== baseline.viewRevision ||
      !workspace.ready.value || workspace.needsReconcile.value
    );
  }
  function updatePassiveStatus(): void {
    const id = accountId();
    if (!id || !cachedManifest || !baseline || running ||
      status.value === 'loading' || status.value === 'checking' ||
      status.value === 'conflict' || status.value === 'error') return;
    if (workspace.needsReconcile.value || workspace.compatibility.value?.mode !== 'normal') {
      status.value = 'error';
      message.value = 'Local changes need attention before cloud synchronization.';
      return;
    }
    const cloud = cachedManifest;
    const link = readLink(id, baseline.workspaceId);
    if (cloud.deleted) {
      status.value = 'pending';
      message.value = 'Cloud workspace data was deleted. Automatic sync is off. Press Sync only to upload a new copy.';
    } else if (isLocallyDirty()) {
      status.value = 'pending';
      message.value = link?.protocol === 2 && autoSupported && automaticEnabled.value && cloud.protocol === 2 && cloud.accountId === id
        ? 'Local changes saved. Waiting for automatic synchronization.'
        : 'Local changes saved. Press Sync to synchronize this workspace.';
    } else if (cloud.revision === 0) {
      status.value = 'pending';
      message.value = 'No cloud workspace yet. Press Sync to upload this device’s data.';
    } else if (baseline.digest === cloud.digest || (link?.remoteRevision===cloud.revision && link.digest===cloud.digest && baseline.activity===(link.activityDigest??linkContent(link)))) {
      status.value = 'synced';
      message.value = 'Workspace matched the cloud at the last check.';
    } else if (!link || link.remoteRevision !== cloud.revision ||
               (link.activityDigest??linkContent(link)) !== baseline.activity) {
      status.value = 'pending';
      message.value = remoteDeferred
        ? 'Cloud changes are available. Sync now or return Home to load them automatically.'
        : link?.protocol === 2 && autoSupported && automaticEnabled.value && cloud.protocol === 2 && cloud.accountId === id
          ? 'Workspace changes waiting to sync. You can also press Sync.'
          : 'Local and cloud copies may differ. Press Sync to review.';
    } else {
      status.value = 'pending';
      message.value = 'Changes may need synchronization. Press Sync to check.';
    }
  }
  async function initialize(id: string): Promise<void> {
    if (initialLoadStarted || disposed || id !== activeAccount || !workspace.ready.value ||
        session.busy.value || !online.value) return;
    initialLoadStarted = true;
    const current = generation;
    retryNeeded = false;
    status.value = 'loading';
    message.value = 'Loading cloud sync status…';
    try {
      // Only one cloud GET and one local durable snapshot per account load.
      const remote = await readManifest(id);
      ensureStillSignedIn(id);
      const local = await workspace.cloudSnapshot();
      const fingerprint = await digest(local.json, remote.protocol);
      const activity=await activityDigest(local.json,remote.protocol);
      if (current !== generation) return;
      ensureStillSignedIn(id);
      cachedManifest = remote;
      const linked = await verifiedLink(id,local,remote,fingerprint,activity);
      ensureStillSignedIn(id);
      updateBaseline(local, fingerprint,activity);
      status.value = 'pending';
      if (!remote.deleted && remote.revision > 0 && (remote.digest === fingerprint || (linked?.remoteRevision===remote.revision && linked.digest===remote.digest && (linked.activityDigest===activity||linkContent(linked)===fingerprint)))) {
        await recordSynced(id, local, fingerprint, remote, 'Workspace matched the cloud.', linked && linked.digest===remote.digest?linkContent(linked):fingerprint,activity);
      } else {
        updatePassiveStatus();
        if (readLink(id, local.workspaceId)) checkRequested = true;
      }
      scheduleAuto();
    } catch (cause) {
      if (current === generation && id === accountId()) {
        status.value = 'error';
        message.value = (cause instanceof Error ? cause.message : 'Could not load cloud sync status.') +
          ' Local data remains available. Press Sync to retry.';
        scheduleRetry(cause);
        scheduleAuto();
      }
    }
  }
  function resetForAccount(id: string | null, deleted = false): void {
    generation += 1;
    cancelAutoTimer();
    dirtyDue = retryAt = retryCount = 0;
    retryNeeded = autoPaused = checkRequested = remoteDeferred = false;
    activeAccount = id;
    automaticEnabled.value = false;
    automaticRequiresSync.value = deleted;
    settingsAvailable.value = deleted;
    settingsError.value = '';
    preferenceCheckedAt = 0;
    preferenceEpoch++;
    initialLoadStarted = false;
    cachedManifest = null;
    conflictManifest = null;
    baseline = null;
    handoffRequired.value = false;
    lastSyncedAt.value = null;
    if (!id) {
      cooldownUntil = 0;
      updateCooldown();
      status.value = session.state.value.status === 'checking' ? 'loading' : 'off';
      message.value = session.state.value.status === 'checking'
        ? 'Checking account…' : 'Sign in to synchronize this workspace.';
      return;
    }
    loadCooldown(id);
    status.value = 'loading';
    message.value = 'Loading cloud sync status…';
    if (workspace.ready.value && online.value && !session.busy.value) void initialize(id);
  }
  function showConflict(remote: RemoteManifest, reason: string): void {
    cancelAutoTimer();
    retryNeeded = remoteDeferred = false;
    conflictManifest = remote;
    cachedManifest = remote;
    handoffRequired.value = true;
    status.value = 'conflict';
    message.value = reason;
  }
  async function uploadSnapshot(id: string, local: SavedSnapshot,
    fingerprint: string, remote: RemoteManifest, automatic = false): Promise<void> {
    status.value = 'syncing';
    message.value = 'Uploading workspace…';
    ensureStillSignedIn(id);
    try { recordUploadAttempt(id); }
    catch (cause) { if (automatic) throw cause; }
    startCooldown(id);
    const guard = () => {
      ensureStillSignedIn(id);
      if (automatic && !automaticEnabled.value) throw new Error('Automatic synchronization is disabled.');
    };
    const progress = (done:number,total:number) => {
      message.value = 'Uploading workspace (' + done + '/' + total + ' records or parts)…';
    };
    const recordMode = remote.protocol === 2 || typeof remote.automatic === 'boolean';
    const result = recordMode
      ? await uploadRecords(id,local.json,remote,automatic,guard,progress)
      : await upload(id,local.json,remote.revision,fingerprint,progress,guard);
    ensureStillSignedIn(id);
    const published: RemoteManifest = {
      accountId: remote.accountId, protocol: recordMode ? 2 : 1, automatic: remote.automatic,
      legacyRevision: remote.protocol === 1 ? remote.revision : remote.legacyRevision,
      minRevision: remote.minRevision,
      legacyDigest:remote.legacyDigest,migrationDigest:remote.migrationDigest,
      revision: result.revision, uploadId: result.uploadId,
      chunks: recordMode ? 0 : Math.ceil(local.json.length / CHUNK_UNITS),
      units: recordMode ? 0 : local.json.length,
      digest: 'digest' in result ? result.digest as string : fingerprint, updatedAt: Math.floor(Date.now()/1000),
    };
    fingerprint = published.digest!;
    await recordSynced(id, local, fingerprint, published, 'Workspace uploaded. Cloud sync is up to date as of this check.');
  }
  async function downloadSnapshot(id: string, local: SavedSnapshot,
    remote: RemoteManifest, localFingerprint: string, automatic = false, verifiedJson?:string): Promise<void> {
    status.value = 'syncing';
    message.value = 'Downloading cloud workspace…';
    const link = readLink(id,local.workspaceId);
    const guard = () => {
      ensureStillSignedIn(id);
      if (automatic && !automaticEnabled.value) throw new Error('Automatic synchronization is disabled.');
    };
    const json = verifiedJson ?? (remote.protocol === 2
      ? await downloadRecords(id,remote,automatic,guard,
        link?.protocol === 2 && linkContent(link) === localFingerprint
          ? {json:local.json,revision:link.remoteRevision,digest:link.digest} : undefined)
      : await download(id,remote,done=>{
        message.value = 'Downloading cloud workspace ('+done+'/'+remote.chunks+' parts)…';
      },guard));
    ensureStillSignedIn(id);
    // After downloading, recheck the live head before local replacement.
    const latest = await readManifest(id);
    ensureStillSignedIn(id);
    if (latest.revision !== remote.revision ||
        latest.digest !== remote.digest || latest.uploadId !== remote.uploadId) {
      throw new AccountApiError('The cloud workspace changed while downloading. Retry synchronization.',409);
    }
    const current = await workspace.cloudSnapshot();
    if (current.workspaceId !== local.workspaceId ||
        (await activityDigest(current.json, remote.protocol)) !== (await activityDigest(local.json,remote.protocol))) {
      showConflict(latest, 'Local changes appeared during download. Choose which copy to keep.');
      return;
    }
    if (automatic && (!canAutoPull() || !automaticEnabled.value)) {
      deferRemote();
      return;
    }
    const contentDigest=await digest(json,latest.protocol);
    const remoteActivity=await activityDigest(json,latest.protocol);
    const currentFingerprint=await digest(current.json,latest.protocol);
    ensureStillSignedIn(id);
    if(contentDigest===currentFingerprint) {
      await recordSynced(id,current,currentFingerprint,latest,'Learning data matches the cloud. Device preferences were kept.',contentDigest,remoteActivity);
      return;
    }
    await workspace.useCloudWorkspace(parseWorkspace(json), current, remote.protocol === 2);
    const restored = await workspace.cloudSnapshot();
    const restoredDigest = await digest(restored.json,latest.protocol);
    ensureStillSignedIn(id);
    await recordSynced(id, restored, restoredDigest, latest,
      'Cloud workspace loaded on this device. Up to date as of this check.', contentDigest,remoteActivity);
  }
  function cancelAutoTimer(): void {
    if (autoTimer !== undefined) window.clearTimeout(autoTimer);
    autoTimer = undefined;
  }
  function scheduleRetry(cause: unknown): void {
    const code = cause instanceof AccountApiError ? cause.status : 0;
    if (code !== 0 && code !== 408 && code !== 409 && code !== 429 && code < 500) {
      autoPaused = true;
      retryNeeded = false;
      return;
    }
    retryNeeded = true;
    retryCount++;
    retryAt = cause instanceof AccountApiError && cause.message.startsWith('Daily cloud upload limit')
      ? (Math.floor(Date.now()/86_400_000)+1)*86_400_000+1000
      : Date.now() + (code === 429 ? 3_600_000 :
      Math.min(900_000, AUTO_SYNC_DELAY * 2 ** Math.min(retryCount - 1, 5)));
  }
  function deferRemote(): void {
    remoteDeferred = true;
    status.value = 'pending';
    message.value = 'Cloud changes are available. Sync now or return Home to load them automatically.';
  }
  function autoDirty(id: string): boolean {
    if (!baseline) return false;
    const link = readLink(id, baseline.workspaceId);
    return !!link && (isLocallyDirty() || baseline.activity !== (link.activityDigest??linkContent(link)));
  }
  function scheduleAuto(): void {
    cancelAutoTimer();
    const id = accountId();
    if (!id || disposed || running || lockPending || !autoSupported || !online.value ||
        !automaticEnabled.value || settingsBusy.value ||
        session.busy.value || autoPaused || handoffRequired.value ||
        !workspace.ready.value || workspace.needsReconcile.value ||
        workspace.compatibility.value?.mode !== 'normal') return;
    const now = Date.now();
    if (!baseline) {
      if (retryNeeded) autoTimer = window.setTimeout(() => {
        initialLoadStarted = false;
        void initialize(id);
      }, Math.max(0, retryAt - now));
      return;
    }
    if (cachedManifest?.deleted || cachedManifest?.accountId !== id || cachedManifest.protocol !== 2 || readLink(id, baseline.workspaceId)?.protocol !== 2) return;
    const dirty = autoDirty(id);
    if (dirty && !dirtyDue) dirtyDue = now + AUTO_SYNC_DELAY;
    if (!dirty) dirtyDue = 0;
    const check = checkRequested || (remoteDeferred && canAutoPull());
    if (remoteDeferred && !canAutoPull()) return;
    if (!dirty && !check && !retryNeeded) return;
    let due = dirty ? Math.max(dirtyDue, nextUploadAt(id, 1)) :
      Math.max(now, nextRemoteCheckAt(id));
    due = Math.max(due, retryAt);
    autoTimer = window.setTimeout(() => {
      autoTimer = undefined;
      void sync(true);
    }, Math.max(0, due - now));
  }
  async function refreshPreference(id: string): Promise<void> {
    if (!settingsAvailable.value || preferenceChecking || settingsBusy.value ||
        Date.now()-preferenceCheckedAt<60_000) return;
    preferenceChecking=true;
    const epoch=preferenceEpoch;
    preferenceCheckedAt=Date.now();
    try {
      const result=await syncRequest<{accountId:string;automatic:boolean}>(id,'/v2/sync/settings');
      if(id!==accountId()||disposed||settingsBusy.value||epoch!==preferenceEpoch||result.accountId!==id||typeof result.automatic!=='boolean') return;
      if (automaticRequiresSync.value) return;
      if (result.automatic && !automaticEnabled.value) { autoPaused=false; checkRequested=true; }
      automaticEnabled.value=result.automatic;
      updatePassiveStatus();
      scheduleAuto();
    } catch { /* No transfers are enabled from an unverified preference. */ }
    finally { preferenceChecking=false; }
  }
  function checkSoon(): void {
    if (!online.value || document.visibilityState !== 'visible' || !accountId()) return;
    if (!initialLoadStarted && activeAccount) { void initialize(activeAccount); return; }
    checkRequested = true;
    if (activeAccount) void refreshPreference(activeAccount);
    scheduleAuto();
  }
  function resumeDeferred(): void { if(remoteDeferred&&canAutoPull()) scheduleAuto(); }
  function connectionChanged(): void {
    online.value = navigator.onLine;
    if (online.value) checkSoon();
    else cancelAutoTimer();
  }
  async function sync(automatic = false): Promise<void> {
    const id = accountId();
    if (!id || disposed || running || lockPending || handoffRequired.value ||
        session.busy.value || !online.value) return;
    updateCooldown();
    if (!automatic && cooldownSeconds.value > 0) return;
    if (!workspace.ready.value || workspace.needsReconcile.value ||
        workspace.compatibility.value?.mode !== 'normal') {
      status.value = 'error';
      message.value = 'Local changes need to be saved before synchronizing.';
      return;
    }
    lockPending = true;
    cancelAutoTimer();
    try {
      const acquired = await withSyncLock(id, async () => {
        if (id !== accountId() || disposed || session.busy.value || !online.value) return;
        if (automatic && (!automaticEnabled.value || autoPaused || handoffRequired.value || cachedManifest?.accountId !== id ||
            !baseline || !readLink(id, baseline.workspaceId))) return;
        if (automatic && baseline) {
          const dirty = autoDirty(id);
          if (dirty && nextUploadAt(id, 1) > Date.now()) return;
          if (!dirty && nextRemoteCheckAt(id) > Date.now()) return;
        }
        await performSync(id, automatic);
      }, automatic);
      if (!acquired) {
        if (automatic) retryAt = Math.max(retryAt, Date.now() + AUTO_SYNC_DELAY);
        else message.value = 'Another tab is synchronizing this account. Try again shortly.';
      }
    } catch (cause) {
      if (id === accountId()) {
        status.value = 'error';
        message.value = cause instanceof Error ? cause.message : 'Cloud synchronization could not start.';
        if (automatic) scheduleRetry(cause);
      }
    } finally {
      lockPending = false;
      scheduleAuto();
    }
  }
  function migratedLink(id:string,local:SavedSnapshot,remote:RemoteManifest):LocalLink|null {
    const existing=readLink(id,local.workspaceId);
    if(existing?.protocol===1&&remote.protocol===2&&existing.remoteRevision===remote.legacyRevision&&
        existing.digest===remote.legacyDigest&&validDigest(remote.migrationDigest)&&
        typeof remote.legacyRevision==='number'&&remote.legacyRevision>0) {
      const link={protocol:2,remoteRevision:remote.legacyRevision+1,digest:remote.migrationDigest};
      writeLink(id,local.workspaceId,link);
      return link;
    }
    return existing;
  }
  // Upgrade older links without interpreting a legacy wire hash as a
  // content hash. Verify the old snapshot before trusting its projection.
  async function verifiedLink(id:string,local:SavedSnapshot,remote:RemoteManifest,fingerprint:string,activity:string):Promise<LocalLink|null> {
    const link=migratedLink(id,local,remote);
    if(!link||link.protocol!==2||remote.protocol!==2||link.activityDigest||remote.deleted)return link;
    let content=link.contentDigest;
    let linkedActivity:string|undefined;
    if(link.digest===fingerprint||content===fingerprint) {
      content=fingerprint; linkedActivity=activity;
    } else if(await legacyRecordDigest(local.json)===link.digest) {
      content=fingerprint; linkedActivity=activity;
      await rememberRecordBase(id,{protocol:2,revision:link.remoteRevision,digest:link.digest},local.json);
    } else if(link.remoteRevision===remote.revision&&link.digest===remote.digest) {
      const json=await downloadRecords(id,remote,false,()=>ensureStillSignedIn(id));
      content=await recordWorkspaceDigest(json);
      linkedActivity=await activityDigest(json,2);
    }
    ensureStillSignedIn(id);
    if(!content||!linkedActivity)return link;
    const updated={...link,contentDigest:content,activityDigest:linkedActivity};
    writeLink(id,local.workspaceId,updated);
    return updated;
  }
  async function migrateLegacy(id:string,remote:RemoteManifest):Promise<RemoteManifest> {
    if(remote.protocol!==1||typeof remote.automatic!=='boolean') return remote;
    status.value='syncing';
    message.value='Converting the existing cloud workspace to individual records…';
    const json=await download(id,remote,()=>{},()=>ensureStillSignedIn(id));
    const converted=await uploadRecords(id,json,remote,false,()=>ensureStillSignedIn(id),()=>{});
    const next=await readManifest(id);
    if(next.revision!==converted.revision||next.digest!==converted.digest||next.protocol!==2||
        next.legacyDigest!==remote.digest||next.migrationDigest!==converted.digest) {
      throw new Error('The cloud workspace changed during conversion. Retry synchronization.');
    }
    cachedManifest=next;
    return next;
  }
  async function performSync(id: string, automatic: boolean): Promise<void> {
    running = true;
    if (!automatic) {
      startCooldown(id);
      autoPaused = retryNeeded = false;
      retryAt = 0;
    }
    const requestedCheck=checkRequested;
    checkRequested = false;
    status.value = 'checking';
    message.value = 'Checking the latest cloud workspace…';
    try {
      // A dirty linked record workspace can publish against its cached head
      // in one request. The server CAS doubles as a fresh revision check.
      const cached=cachedManifest;
      if (cached?.protocol===2 && autoDirty(id) && baseline) {
        const local=await workspace.cloudSnapshot();
        const link=readLink(id,local.workspaceId);
        if(link?.protocol===2 && link.remoteRevision===cached.revision && link.digest===cached.digest) {
          const fingerprint=await digest(local.json,2);
          const activity=await activityDigest(local.json,2);
          ensureStillSignedIn(id);
          if(automatic&&!requestedCheck&&!remoteDeferred&&link.activityDigest===activity) {
            await recordSynced(id,local,fingerprint,cached,'No learning changes to synchronize.',linkContent(link),activity);
            return;
          }
          if(!remoteDeferred&&link.activityDigest && activity!==link.activityDigest) {
            try {
              await uploadSnapshot(id,local,fingerprint,cached,automatic);
              return;
            } catch(cause) {
              if(!(cause instanceof AccountApiError)||cause.status!==409) throw cause;
              // Another device won the revision. Read its head and reconcile.
            }
          }
        }
      }
      let remote = await readManifest(id);
      ensureStillSignedIn(id);
      cachedManifest = remote;
      if (remote.deleted && automatic) {
        status.value = 'pending';
        message.value = 'Cloud workspace data was deleted. Automatic synchronization is off.';
        return;
      }
      if (automatic && (!automaticEnabled.value || remote.protocol !== 2)) {
        status.value = 'pending';
        message.value = 'Automatic synchronization is disabled or requires an initial manual sync.';
        return;
      }
      // For clean devices, identical manifests require no full snapshot read.
      if (automatic && baseline && !autoDirty(id) && !isLocallyDirty() &&
          remote.accountId === id && !remoteDeferred && (remote.digest === baseline.digest || (readLink(id,baseline.workspaceId)?.remoteRevision===remote.revision && readLink(id,baseline.workspaceId)?.digest===remote.digest))) {
        await recordSynced(id, baseline, baseline.digest, remote, 'Workspace matched the cloud.', linkContent(readLink(id,baseline.workspaceId)!),baseline.activity);
        return;
      }
      const local = await workspace.cloudSnapshot();
      let fingerprint = await digest(local.json,remote.protocol);
      let activity=await activityDigest(local.json,remote.protocol);
      ensureStillSignedIn(id);
      // Only the verified legacy cloud copy is migrated; old local link
      // provenance can be translated on every previously linked device.
      if(!automatic&&remote.protocol===1&&typeof remote.automatic==='boolean') {
        remote=await migrateLegacy(id,remote);
        fingerprint=await digest(local.json,2);
        activity=await activityDigest(local.json,2);
      }
      const linked=await verifiedLink(id,local,remote,fingerprint,activity);
      if (automatic && (!linked || linked.protocol !== 2 || remote.accountId !== id)) {
        updateBaseline(local, fingerprint,activity);
        status.value = 'pending';
        message.value = 'Press Sync to link this workspace to your account.';
        return;
      }
      updateBaseline(local, fingerprint,activity);
      // An unlinked device may already have identical learning content, with
      // only old cloud UI preferences differing. Verify before showing conflict.
      if(!linked && !automatic && remote.protocol===2 && remote.revision>0 && !remote.deleted && remote.digest!==fingerprint && !emptyLearningData(local.json)) {
        const json=await downloadRecords(id,remote,false,()=>ensureStillSignedIn(id));
        if(learningContentEquals(parseWorkspace(local.json),parseWorkspace(json))) {
          await downloadSnapshot(id,local,remote,fingerprint,false,json);
          return;
        }
      }
      if (remote.revision > 0 && (remote.digest === fingerprint || (linked?.remoteRevision===remote.revision && linked.digest===remote.digest && linkContent(linked)===fingerprint))) {
        await recordSynced(id, local, fingerprint, remote, 'No changes needed. Checked just now.', fingerprint);
      } else if(remote.protocol===2&&!remote.deleted&&linked?.remoteRevision===remote.revision&&linked.digest===remote.digest&&linked.activityDigest===activity) {
        // Only passive statistics differ. A manual check adopts cloud counters;
        // a background check of an unchanged head need not fetch or write them.
        if(automatic) await recordSynced(id,local,fingerprint,remote,'Learning data matches the cloud.',linkContent(linked),activity);
        else await downloadSnapshot(id,local,remote,fingerprint,false);
      } else if (remote.deleted || remote.revision === 0 || (linked && linked.remoteRevision === remote.revision &&
          linked.digest === remote.digest)) {
        if (automatic && !dirtyDue) dirtyDue = Date.now() + AUTO_SYNC_DELAY;
        if (automatic && Math.max(dirtyDue, nextUploadAt(id, 1)) > Date.now()) {
          status.value = 'pending';
          message.value = 'Local changes saved. Waiting for the next automatic upload window.';
          return;
        }
        await uploadSnapshot(id, local, fingerprint, remote, automatic);
      } else if ((linked && remote.revision > linked.remoteRevision &&
                  (linked.activityDigest===activity||fingerprint === linkContent(linked))) ||
                (!linked && emptyLearningData(local.json))) {
        if (automatic && !canAutoPull()) deferRemote();
        else await downloadSnapshot(id, local, remote, fingerprint, automatic);
      } else if (remote.protocol===2 && linked?.protocol===2 && remote.revision>linked.remoteRevision) {
        if (automatic && !canAutoPull()) {
          deferRemote();
          // No repeated transfers while an active editor is open.
          dirtyDue=Date.now()+AUTO_SYNC_DELAY;
        } else {
          status.value='syncing';
          message.value='Checking for independent record changes…';
          const guard=()=>{
            ensureStillSignedIn(id);
            if(automatic&&(!automaticEnabled.value||!canAutoPull())) throw new Error('Automatic merge deferred until Home or Profile.');
          };
          const merged=linked.contentDigest ? await mergeDisjointRecords(id,local.json,{
            protocol:2,revision:linked.remoteRevision,digest:linked.digest,contentDigest:linkContent(linked),
          },remote,automatic,guard) : null;
          if(merged===null) {
            // A missing merge base or incompatible statistics rows must not
            // turn identical learning data into a whole-workspace conflict.
            const json=await downloadRecords(id,remote,automatic,guard);
            if(learningContentEquals(parseWorkspace(local.json),parseWorkspace(json))) {
              await downloadSnapshot(id,local,remote,fingerprint,automatic,json);
            } else showConflict(remote,'Both workspaces changed the same record or incompatible structure. Choose which copy to keep.');
          } else {
            guard();
            const current=await workspace.cloudSnapshot();
            if(current.workspaceId!==local.workspaceId||await activityDigest(current.json,2)!==activity) {
              showConflict(remote,'Local changes appeared while merging. Choose which copy to keep.');
            } else {
              // Apply the validated union locally first with a durable CAS.
              // If the subsequent cloud publication loses its CAS, the merged
              // local copy remains saved and the newer remote head is not erased.
              await workspace.useCloudWorkspace(parseWorkspace(merged.json),current,true);
              const installed=await workspace.cloudSnapshot();
              const mergedDigest=await digest(installed.json,2);
              ensureStillSignedIn(id);
              writeLink(id,installed.workspaceId,{protocol:2,remoteRevision:remote.revision,digest:remote.digest!,contentDigest:merged.contentDigest});
              updateBaseline(installed,mergedDigest,await activityDigest(installed.json,2));
              if(mergedDigest===merged.contentDigest) await recordSynced(id,installed,mergedDigest,remote,'Independent changes merged.',merged.contentDigest);
              else await uploadSnapshot(id,installed,mergedDigest,remote,automatic);
            }
          }
        }
      } else {
        showConflict(remote, 'Local and cloud workspaces differ. Choose which copy to keep.');
      }
      if (!handoffRequired.value) {
        retryCount = retryAt = 0;
        retryNeeded = false;
      }
    } catch (cause) {
      if (id === accountId()) {
        if (automatic && cause instanceof AccountApiError && cause.status === 403) {
          automaticEnabled.value = false;
          void refreshPreference(id);
        }
        status.value = 'error';
        message.value = (cause instanceof Error ? cause.message : 'Cloud synchronization failed.') +
          ' Your local work remains available.';
        scheduleRetry(cause);
      }
    } finally {
      running = false;
      updatePassiveStatus();
    }
  }
  async function downloadLocal(): Promise<void> {
    try {
      await workspace.downloadBackup();
      if (status.value === 'conflict') {
        message.value = 'Local backup download started. Confirm the file is saved before replacing anything.';
      }
    } catch (cause) {
      message.value = (cause instanceof Error ? cause.message : 'Could not export local workspace.') +
        ' Local work was not changed.';
      throw cause;
    }
  }
  /**
   * Explicit choice during a manually discovered conflict.
   * Keeping local data publishes a new complete snapshot, never force-writes
   * without the server's expected-revision CAS check.
   */
  async function keepLocalWorkspaceLocked(): Promise<void> {
    const id = accountId();
    if (!id || running || status.value !== 'conflict' || !conflictManifest) return;
    running = true;
    status.value = 'syncing';
    message.value = 'Checking cloud revision before replacing it…';
    try {
      const expected = conflictManifest;
      const local = await workspace.cloudSnapshot();
      const latest = await readManifest(id);
      const fingerprint = await digest(local.json,latest.protocol);
      ensureStillSignedIn(id);
      if (latest.revision !== expected.revision ||
          latest.digest !== expected.digest || latest.uploadId !== expected.uploadId) {
        showConflict(latest, 'Another device changed the cloud copy. Review your choice and confirm again.');
        return;
      }
      if (latest.revision > 0 && latest.digest === fingerprint) {
        await recordSynced(id, local, fingerprint, latest, 'Both copies match. No upload needed.');
        return;
      }
      const converted=await migrateLegacy(id,latest);
      await uploadSnapshot(id,local,await digest(local.json,converted.protocol),converted);
    } catch (cause) {
      if (id === accountId()) {
        status.value = 'conflict';
        handoffRequired.value = true;
        message.value = (cause instanceof Error ? cause.message : 'Could not replace cloud data.') +
          ' Your local workspace has not been erased.';
      }
    } finally {
      running = false;
      updatePassiveStatus();
    }
  }
  /** Explicit choice to replace the selected local data with cloud contents. */
  async function useCloudWorkspaceLocked(): Promise<void> {
    const id = accountId();
    if (!id || running || status.value !== 'conflict' || !conflictManifest) return;
    running = true;
    const expected = conflictManifest;
    status.value = 'syncing';
    message.value = 'Checking cloud revision before replacing local data…';
    let localReplaced = false;
    try {
      const local = await workspace.cloudSnapshot();
      const latest = await readManifest(id);
      const fingerprint = await digest(local.json,latest.protocol);
      ensureStillSignedIn(id);
      if (latest.revision !== expected.revision ||
          latest.digest !== expected.digest || latest.uploadId !== expected.uploadId) {
        showConflict(latest, 'Another device changed the cloud copy. Review your choice and confirm again.');
        return;
      }
      const converted=await migrateLegacy(id,latest);
      const json = converted.protocol === 2
        ? await downloadRecords(id,converted,false,()=>ensureStillSignedIn(id))
        : await download(id,converted,done=>{
          message.value='Downloading cloud workspace ('+done+'/'+converted.chunks+' parts)…';
        },()=>ensureStillSignedIn(id));
      ensureStillSignedIn(id);
      const afterDownload = await readManifest(id);
      if (afterDownload.revision !== converted.revision ||
          afterDownload.digest !== converted.digest ||
          afterDownload.uploadId !== converted.uploadId) {
        showConflict(afterDownload, 'The cloud workspace changed during download. Review your choice again.');
        return;
      }
      ensureStillSignedIn(id);
      await workspace.useCloudWorkspace(parseWorkspace(json), local);
      localReplaced = true;
      const restored = await workspace.cloudSnapshot();
      const restoredDigest = await digest(restored.json,afterDownload.protocol);
      ensureStillSignedIn(id);
      await recordSynced(id, restored, restoredDigest, afterDownload,
        'Cloud workspace loaded on this device. Up to date as of this check.', await digest(json,afterDownload.protocol),await activityDigest(json,afterDownload.protocol));
    } catch (cause) {
      if (id === accountId()) {
        status.value = localReplaced ? 'error' : 'conflict';
        handoffRequired.value = !localReplaced;
        message.value = (cause instanceof Error ? cause.message : 'Could not replace local workspace.') +
          (localReplaced ? ' Local replacement may have completed. Reload before retrying.'
            : ' Local workspace replacement was not completed.');
      }
    } finally {
      running = false;
      updatePassiveStatus();
    }
  }
  async function resolveWithLock(action: () => Promise<void>): Promise<void> {
    const id = accountId();
    if (!id || lockPending || running || !online.value || session.busy.value) return;
    lockPending = true;
    try {
      if (!await withSyncLock(id, async () => {
        if (id === accountId() && !disposed) await action();
      })) message.value = 'Another tab is synchronizing this account. Try again shortly.';
    } catch (cause) {
      message.value = cause instanceof Error ? cause.message : 'Cloud synchronization could not start.';
    } finally {
      lockPending = false;
      scheduleAuto();
    }
  }
  function keepLocalWorkspace(): Promise<void> { return resolveWithLock(keepLocalWorkspaceLocked); }
  function useCloudWorkspace(): Promise<void> { return resolveWithLock(useCloudWorkspaceLocked); }

  async function eraseAccountData(kind: 'account' | 'data', proof: Record<string, unknown> = {}): Promise<void> {
    const id=accountId();
    if (!id || disposed || running || lockPending || settingsBusy.value || session.busy.value || !online.value ||
        status.value==='loading' || status.value==='checking') throw new Error('Wait until the current account operation finishes.');
    if (kind==='data' && (!workspace.ready.value || workspace.needsReconcile.value || workspace.compatibility.value?.mode!=='normal'))
      throw new Error('Resolve local workspace storage issues before deleting data.');
    lockPending=true;
    session.busy.value=true;
    cancelAutoTimer();
    let erased=false;
    try {
      const acquired=await withSyncLock(id,async()=>{
        if (id!==accountId() || disposed) throw new Error('The signed-in account changed.');
        const result=await accountApiRequest<{deleted:boolean}>('/v1/account/delete'+(kind==='data'?'-data':''),{...proof,accountId:id,confirm:true});
        if (result.deleted!==true) throw new Error('Deletion could not be confirmed.');
        erased=true;
        preferenceEpoch++;
        automaticEnabled.value=false;
        automaticRequiresSync.value=kind==='data';
        autoPaused=true;
        session.autoSyncAccountId.value=null;
        // Clear only this account's synchronization metadata; never touch other accounts.
        try {
          for(let i=localStorage.length-1;i>=0;i--){
            const key=localStorage.key(i);
            if(key?.startsWith(LINK_PREFIX+id+'.')||key===pendingKey(id)||key==='dynamic-learner.cloud-sync.schedule.v1.'+id) localStorage.removeItem(key);
          }
          sessionStorage.removeItem(cooldownKey(id));
        } catch { /* The server reset watermark remains authoritative. */ }
        await clearRecordIndexes(id);
        if(kind==='account') {
          session.accountDeleted(id);
        } else {
          resetForAccount(id,true);
          await workspace.clearWorkspace();
        }
      });
      if(!acquired) throw new Error('Another tab is synchronizing. Try again shortly.');
    } catch(cause) {
      if(erased&&kind==='data') throw new Error('Cloud data was deleted, but clearing this device could not finish. '+(cause instanceof Error?cause.message:'Reload and clear the local workspace.'));
      throw cause;
    } finally {
      lockPending=false;
      session.busy.value=false;
      scheduleAuto();
    }
  }

  // Local durable commits drive batching; focus and reconnect request a
  // throttled manifest check rather than a periodic network poll.
  watch(accountId, id => {
    if (activeAccount === id && initialLoadStarted) return;
    resetForAccount(id);
  }, { immediate: true });
  watch(() => [
    workspace.ready.value, workspace.cloudContentSequence.value,
    workspace.needsReconcile.value, workspace.revision.value,
    workspace.compatibility.value?.mode, session.busy.value,
  ], () => {
    if (disposed || !activeAccount) return;
    if (!initialLoadStarted && workspace.ready.value && online.value && !session.busy.value) {
      void initialize(activeAccount);
    } else updatePassiveStatus();
    scheduleAuto();
  });
  function onStorage(event: StorageEvent): void {
    if (event.key?.startsWith(LINK_PREFIX)) {
      updatePassiveStatus();
      scheduleAuto();
    }
  }
  onMounted(() => {
    cooldownTimer = window.setInterval(updateCooldown, 1000);
    window.addEventListener('focus', checkSoon);
    window.addEventListener('online', connectionChanged);
    window.addEventListener('offline', connectionChanged);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', checkSoon);
  });
  onBeforeUnmount(() => {
    disposed = true;
    generation++;
    cancelAutoTimer();
    window.removeEventListener('focus', checkSoon);
    window.removeEventListener('online', connectionChanged);
    window.removeEventListener('offline', connectionChanged);
    window.removeEventListener('storage', onStorage);
    document.removeEventListener('visibilitychange', checkSoon);
    if (cooldownTimer !== undefined) clearInterval(cooldownTimer);
  });
  function canReload(): boolean {
    return !running && !lockPending && !settingsBusy.value && !session.busy.value &&
      !['loading', 'checking', 'syncing'].includes(status.value);
  }

  return {
    status, message, lastSyncedAt, handoffRequired, cooldownSeconds, online, checkSoon, resumeDeferred, canReload,
    automaticEnabled, automaticRequiresSync, settingsAvailable, settingsBusy, settingsError, setAutomatic,
    sync, downloadLocal, keepLocalWorkspace, useCloudWorkspace, eraseAccountData,
  };
}
export type CloudSyncController = ReturnType<typeof useCloudSync>;
