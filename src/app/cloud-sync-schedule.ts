// Shared per-account browser budget; the server remains authoritative.
const PREFIX = 'dynamic-learner.cloud-sync.schedule.v1.';
export const AUTO_SYNC_DELAY = 30_000;
const HOUR = 3_600_000;
type Budget = { uploads: number[]; checkedAt: number };

function read(account: string): Budget {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(PREFIX + account) ?? 'null');
    if (!raw || typeof raw !== 'object') return { uploads: [], checkedAt: 0 };
    const value = raw as Record<string, unknown>;
    const now = Date.now();
    const uploads = Array.isArray(value.uploads) ? value.uploads.filter(
      (time): time is number => typeof time === 'number' && Number.isFinite(time) &&
        time > now - HOUR && time <= now,
    ).sort((a, b) => a - b) : [];
    const checkedAt = typeof value.checkedAt === 'number' && Number.isFinite(value.checkedAt) &&
      value.checkedAt <= now ? value.checkedAt : 0;
    return { uploads, checkedAt };
  } catch { return { uploads: [], checkedAt: 0 }; }
}
function write(account: string, budget: Budget): void {
  localStorage.setItem(PREFIX + account, JSON.stringify(budget));
}
export function nextUploadAt(account: string, chunks: number): number {
  const { uploads } = read(account);
  // Reserve capacity below the API's 20 starts/hour; larger complete snapshots
  // also need proportionally longer spacing to bound chunk traffic.
  const last = uploads.at(-1);
  const spacing = Math.max(AUTO_SYNC_DELAY, chunks * 5000);
  const limit = uploads.length >= 12 ? uploads[uploads.length - 12]! + HOUR + 1000 : 0;
  return Math.max(last === undefined ? 0 : last + spacing, limit);
}
export function recordUploadAttempt(account: string): void {
  const budget = read(account);
  budget.uploads.push(Date.now());
  write(account, budget);
}
export function nextRemoteCheckAt(account: string): number {
  return read(account).checkedAt + 60_000;
}
export function recordRemoteCheck(account: string): void {
  const budget = read(account);
  budget.checkedAt = Date.now();
  write(account, budget);
}
export function automaticSyncAvailable(): boolean {
  if (!navigator.locks) return false;
  try {
    const key = PREFIX + 'probe';
    localStorage.setItem(key, '1');
    localStorage.removeItem(key);
    return true;
  } catch { return false; }
}
export async function withSyncLock(account: string, task: () => Promise<void>,
  automatic = false): Promise<boolean> {
  if (!navigator.locks) {
    if (automatic) return false;
    await task();
    return true;
  }
  return navigator.locks.request(PREFIX + account, { ifAvailable: true }, async lock => {
    if (!lock) return false;
    await task();
    return true;
  });
}
