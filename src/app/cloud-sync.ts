import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { AccountApiError, accountApiRequest } from './auth-provider.ts';
import { AUTO_SYNC_DELAY, automaticSyncAvailable, nextRemoteCheckAt, nextUploadAt,
  recordRemoteCheck, recordUploadAttempt, withSyncLock } from './cloud-sync-schedule.ts';
import type { AccountSessionController } from './auth-session.ts';
import { emptyWorkspace, parseWorkspace } from './workspace-format.ts';
import type { WorkspaceController } from './workspace.ts';

// Snapshots are immutable after publication. The server advances a per-account
// revision with CAS; a conflicting device never silently overwrites another.
const CHUNK_UNITS = 64 * 1024;
const MAX_CHUNKS = 2048;
const LINK_PREFIX = 'dynamic-learner.cloud-sync.v1.';
const PENDING_PREFIX = 'dynamic-learner.cloud-sync.pending.v1.';

export type CloudSyncStatus = 'loading' | 'off' | 'pending' | 'checking' | 'syncing' | 'synced' | 'conflict' | 'error';

type RemoteManifest = {
  accountId?: string;
  revision: number;
  uploadId: string | null;
  chunks: number;
  units: number;
  digest: string | null;
  updatedAt: number;
};
type LocalLink = { remoteRevision: number; digest: string };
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
    return { remoteRevision: value.remoteRevision, digest: value.digest };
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
  if (Object.values(data.features).some(feature => feature.items.length > 0)) return false;
  return JSON.stringify(data.statistics) === JSON.stringify(emptyWorkspace().statistics);
}
async function digest(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const result = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(result)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
function validManifest(value: RemoteManifest): void {
  if (!Number.isSafeInteger(value.revision) || value.revision < 0 ||
    (value.revision > 0 && (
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
  const manifest = await syncRequest<RemoteManifest>(id, '/v1/sync/manifest');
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
  let autoTimer: number | undefined;
  let dirtyDue = 0;
  let retryAt = 0;
  let retryCount = 0;
  let retryNeeded = false;
  let autoPaused = false;
  let checkRequested = false;
  let lockPending = false;
  let remoteDeferred = false;
  let cachedManifest: RemoteManifest | null = null;
  let conflictManifest: RemoteManifest | null = null;
  let baseline: (SavedSnapshot & { digest: string; viewRevision: number }) | null = null;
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
  function updateBaseline(snapshot: SavedSnapshot, fingerprint: string): void {
    baseline = { ...snapshot, digest: fingerprint, viewRevision: workspace.revision.value };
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
  function recordSynced(id: string, snapshot: SavedSnapshot, fingerprint: string,
    manifest: RemoteManifest, messageText: string): void {
    if (manifest.revision < 1) throw new Error('The cloud workspace does not have a published revision.');
    writeLink(id, snapshot.workspaceId, { remoteRevision: manifest.revision, digest: fingerprint });
    clearPending(id);
    session.autoSyncAccountId.value = null;
    cachedManifest = manifest;
    updateBaseline(snapshot, fingerprint);
    noTransfer(messageText);
    updatePassiveStatus();
  }
  function isLocallyDirty(): boolean {
    return !!baseline && (
      workspace.committedRevision.value !== baseline.commitSequence ||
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
    if (isLocallyDirty()) {
      status.value = 'pending';
      message.value = link && autoSupported && cloud.accountId === id
        ? 'Local changes saved. Waiting for automatic synchronization.'
        : 'Local changes saved. Press Sync to synchronize this workspace.';
    } else if (cloud.revision === 0) {
      status.value = 'pending';
      message.value = 'No cloud workspace yet. Press Sync to upload this device’s data.';
    } else if (baseline.digest === cloud.digest) {
      status.value = 'synced';
      message.value = 'Workspace matched the cloud at the last check.';
    } else if (!link || link.remoteRevision !== cloud.revision ||
               link.digest !== baseline.digest) {
      status.value = 'pending';
      message.value = remoteDeferred
        ? 'Cloud changes are available. Sync now or return Home to load them automatically.'
        : link && autoSupported && cloud.accountId === id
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
      const remote = await getManifest(id);
      ensureStillSignedIn(id);
      const local = await workspace.cloudSnapshot();
      const fingerprint = await digest(local.json);
      if (current !== generation) return;
      ensureStillSignedIn(id);
      cachedManifest = remote;
      updateBaseline(local, fingerprint);
      status.value = 'pending';
      if (remote.revision > 0 && remote.digest === fingerprint) {
        recordSynced(id, local, fingerprint, remote, 'Workspace matched the cloud.');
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
  function resetForAccount(id: string | null): void {
    generation += 1;
    cancelAutoTimer();
    dirtyDue = retryAt = retryCount = 0;
    retryNeeded = autoPaused = checkRequested = remoteDeferred = false;
    activeAccount = id;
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
    const publishedResult = await upload(id, local.json, remote.revision, fingerprint, (done, total) => {
      message.value = 'Uploading workspace (' + done + '/' + total + ' parts)…';
    }, () => ensureStillSignedIn(id));
    ensureStillSignedIn(id);
    // The server's published revision is authoritative; we already know all
    // other manifest fields for the immutable snapshot we just uploaded.
    const published: RemoteManifest = {
      accountId: remote.accountId,
      revision: publishedResult.revision, uploadId: publishedResult.uploadId,
      chunks: Math.ceil(local.json.length / CHUNK_UNITS),
      units: local.json.length, digest: fingerprint, updatedAt: Math.floor(Date.now() / 1000),
    };
    recordSynced(id, local, fingerprint, published, 'Workspace uploaded. Cloud sync is up to date as of this check.');
  }
  async function downloadSnapshot(id: string, local: SavedSnapshot,
    remote: RemoteManifest, localFingerprint: string, automatic = false): Promise<void> {
    status.value = 'syncing';
    message.value = 'Downloading cloud workspace…';
    const json = await download(id, remote, done => {
      message.value = 'Downloading cloud workspace (' + done + '/' + remote.chunks + ' parts)…';
    }, () => ensureStillSignedIn(id));
    ensureStillSignedIn(id);
    // After downloading, recheck the live head before local replacement.
    const latest = await getManifest(id);
    ensureStillSignedIn(id);
    if (latest.revision !== remote.revision ||
        latest.digest !== remote.digest || latest.uploadId !== remote.uploadId) {
      showConflict(latest, 'The cloud workspace changed while downloading. Choose which copy to keep.');
      return;
    }
    const current = await workspace.cloudSnapshot();
    if (current.workspaceId !== local.workspaceId ||
        current.commitSequence !== local.commitSequence ||
        (await digest(current.json)) !== localFingerprint) {
      showConflict(latest, 'Local changes appeared during download. Choose which copy to keep.');
      return;
    }
    if (automatic && !canAutoPull()) {
      deferRemote();
      return;
    }
    ensureStillSignedIn(id);
    await workspace.useCloudWorkspace(parseWorkspace(json), local);
    const restored = await workspace.cloudSnapshot();
    const restoredDigest = await digest(restored.json);
    ensureStillSignedIn(id);
    recordSynced(id, restored, restoredDigest, latest,
      'Cloud workspace loaded on this device. Up to date as of this check.');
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
    retryAt = Date.now() + (code === 429 ? 3_600_000 :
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
    return !!link && (isLocallyDirty() || baseline.digest !== link.digest);
  }
  function scheduleAuto(): void {
    cancelAutoTimer();
    const id = accountId();
    if (!id || disposed || running || lockPending || !autoSupported || !online.value ||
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
    if (cachedManifest?.accountId !== id || !readLink(id, baseline.workspaceId)) return;
    const dirty = autoDirty(id);
    if (dirty && !dirtyDue) dirtyDue = now + AUTO_SYNC_DELAY;
    if (!dirty) dirtyDue = 0;
    const check = checkRequested || (remoteDeferred && canAutoPull());
    if (!dirty && !check && !retryNeeded) return;
    let due = dirty ? Math.max(dirtyDue, nextUploadAt(id, Math.ceil(baseline.json.length / CHUNK_UNITS))) :
      Math.max(now, nextRemoteCheckAt(id));
    due = Math.max(due, retryAt);
    autoTimer = window.setTimeout(() => {
      autoTimer = undefined;
      void sync(true);
    }, Math.max(0, due - now));
  }
  function checkSoon(): void {
    if (!online.value || document.visibilityState !== 'visible' || !accountId()) return;
    if (!initialLoadStarted && activeAccount) { void initialize(activeAccount); return; }
    checkRequested = true;
    scheduleAuto();
  }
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
        if (automatic && (autoPaused || handoffRequired.value || cachedManifest?.accountId !== id ||
            !baseline || !readLink(id, baseline.workspaceId))) return;
        if (automatic && baseline) {
          const dirty = autoDirty(id);
          if (dirty && nextUploadAt(id, Math.ceil(baseline.json.length / CHUNK_UNITS)) > Date.now()) return;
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
  async function performSync(id: string, automatic: boolean): Promise<void> {
    running = true;
    if (!automatic) {
      startCooldown(id);
      autoPaused = retryNeeded = false;
      retryAt = 0;
    }
    checkRequested = false;
    status.value = 'checking';
    message.value = 'Checking the latest cloud workspace…';
    try {
      const remote = await getManifest(id);
      ensureStillSignedIn(id);
      cachedManifest = remote;
      // For clean devices, identical manifests require no full snapshot read.
      if (automatic && baseline && !autoDirty(id) && !isLocallyDirty() &&
          remote.accountId === id && remote.digest === baseline.digest) {
        recordSynced(id, baseline, baseline.digest, remote, 'Workspace matched the cloud.');
        return;
      }
      const local = await workspace.cloudSnapshot();
      const fingerprint = await digest(local.json);
      ensureStillSignedIn(id);
      const linked = readLink(id, local.workspaceId);
      if (automatic && (!linked || remote.accountId !== id)) {
        updateBaseline(local, fingerprint);
        status.value = 'pending';
        message.value = 'Press Sync to link this workspace to your account.';
        return;
      }
      updateBaseline(local, fingerprint);
      if (remote.revision > 0 && remote.digest === fingerprint) {
        recordSynced(id, local, fingerprint, remote, 'No changes needed. Checked just now.');
      } else if (remote.revision === 0 || (linked && linked.remoteRevision === remote.revision &&
          linked.digest === remote.digest)) {
        if (automatic && !dirtyDue) dirtyDue = Date.now() + AUTO_SYNC_DELAY;
        if (automatic && Math.max(dirtyDue, nextUploadAt(id, Math.ceil(local.json.length / CHUNK_UNITS))) > Date.now()) {
          status.value = 'pending';
          message.value = 'Local changes saved. Waiting for the next automatic upload window.';
          return;
        }
        await uploadSnapshot(id, local, fingerprint, remote, automatic);
      } else if ((linked && remote.revision > linked.remoteRevision &&
                  fingerprint === linked.digest) ||
                (!linked && emptyLearningData(local.json))) {
        if (automatic && !canAutoPull()) deferRemote();
        else await downloadSnapshot(id, local, remote, fingerprint, automatic);
      } else {
        showConflict(remote, 'Local and cloud workspaces differ. Choose which copy to keep.');
      }
      if (!handoffRequired.value) {
        retryCount = retryAt = 0;
        retryNeeded = false;
      }
    } catch (cause) {
      if (id === accountId()) {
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
      const fingerprint = await digest(local.json);
      const latest = await getManifest(id);
      ensureStillSignedIn(id);
      if (latest.revision !== expected.revision ||
          latest.digest !== expected.digest || latest.uploadId !== expected.uploadId) {
        showConflict(latest, 'Another device changed the cloud copy. Review your choice and confirm again.');
        return;
      }
      if (latest.revision > 0 && latest.digest === fingerprint) {
        recordSynced(id, local, fingerprint, latest, 'Both copies match. No upload needed.');
        return;
      }
      await uploadSnapshot(id, local, fingerprint, latest);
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
      const fingerprint = await digest(local.json);
      const latest = await getManifest(id);
      ensureStillSignedIn(id);
      if (latest.revision !== expected.revision ||
          latest.digest !== expected.digest || latest.uploadId !== expected.uploadId) {
        showConflict(latest, 'Another device changed the cloud copy. Review your choice and confirm again.');
        return;
      }
      const json = await download(id, latest, done => {
        message.value = 'Downloading cloud workspace (' + done + '/' + latest.chunks + ' parts)…';
      }, () => ensureStillSignedIn(id));
      ensureStillSignedIn(id);
      const afterDownload = await getManifest(id);
      if (afterDownload.revision !== latest.revision ||
          afterDownload.digest !== latest.digest ||
          afterDownload.uploadId !== latest.uploadId) {
        showConflict(afterDownload, 'The cloud workspace changed during download. Review your choice again.');
        return;
      }
      ensureStillSignedIn(id);
      await workspace.useCloudWorkspace(parseWorkspace(json), local);
      localReplaced = true;
      const restored = await workspace.cloudSnapshot();
      const restoredDigest = await digest(restored.json);
      ensureStillSignedIn(id);
      recordSynced(id, restored, restoredDigest, afterDownload,
        'Cloud workspace loaded on this device. Up to date as of this check.');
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

  // Local durable commits drive batching; focus and reconnect request a
  // throttled manifest check rather than a periodic network poll.
  watch(accountId, id => {
    if (activeAccount === id && initialLoadStarted) return;
    resetForAccount(id);
  }, { immediate: true });
  watch(() => [
    workspace.ready.value, workspace.committedRevision.value,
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
  return {
    status, message, lastSyncedAt, handoffRequired, cooldownSeconds, online, checkSoon,
    sync, downloadLocal, keepLocalWorkspace, useCloudWorkspace,
  };
}
export type CloudSyncController = ReturnType<typeof useCloudSync>;
