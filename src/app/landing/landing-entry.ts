import { ref, watch, type Ref } from 'vue';
import type { AccountSessionState } from '../account/auth-session.ts';

const preferenceKey = 'dynamic-learner.ui.landing.v1';
const guestKey = preferenceKey + '.guest';

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function accountKey(id: string): string {
  return preferenceKey + '.account.' + encodeURIComponent(id);
}

function hasExplored(state: AccountSessionState): boolean {
  try {
    return state.status === 'authenticated'
      ? localStorage.getItem(accountKey(state.account.id)) === currentMonth()
      : sessionStorage.getItem(guestKey) === '1';
  } catch { return false; }
}

/** Only the initial bare hub entry is eligible. Neither route changes nor
 * sign-out during an active visit may interrupt the workspace. */
export function useLandingEntry(
  currentPath: Ref<string>,
  accountState: Readonly<Ref<AccountSessionState>>,
  replaceRoute: (path: string) => void,
) {
  const url = new URL(window.location.href);
  const explicitExplore = currentPath.value === '/' && url.search === '?explore=1' && !url.hash;
  const pending = ref(currentPath.value === '/' && !url.search && !url.hash);
  let recordWhenRestored = false;

  function recordExploration() {
    const state = accountState.value;
    recordWhenRestored = state.status === 'checking';
    try { sessionStorage.setItem(guestKey, '1'); }
    catch { /* Welcome preferences are optional. */ }
    if (state.status === 'authenticated') {
      try { localStorage.setItem(accountKey(state.account.id), currentMonth()); }
      catch { /* Never block entry if storage is unavailable. */ }
    }
  }

  // Native modified-click navigation and reloads of the explicit Explore link
  // can enter the hub even if the visitor has not yet been identified.
  if (explicitExplore) {
    recordExploration();
    replaceRoute('/');
  }

  watch(accountState, state => {
    if (recordWhenRestored && state.status !== 'checking') recordExploration();
  });

  watch([currentPath, accountState], ([path, state]) => {
    if (!pending.value) return;
    if (path !== '/') {
      pending.value = false;
      return;
    }
    if (state.status === 'checking') return;
    if (!hasExplored(state)) replaceRoute('/landing/');
    else pending.value = false;
  }, { immediate: true });

  return { pending, recordExploration };
}
