import { onUnmounted, ref } from 'vue';
import { requestLeave } from '../../core/browser/leave-guards.ts';
import { isRecord } from '../../core/validation.ts';
import { canonicalFeatureRoute } from '../../features/feature-definitions.ts';

// The generated HTML supplies the site root, including a Pages repository prefix.
const basePath = new URL(document.baseURI).pathname;
export function pageHref(path: string): string {
  return `${basePath}${canonicalFeatureRoute(path).slice(1)}`;
}

function localPath() {
  const pathname = window.location.pathname;
  const path = pathname.startsWith(basePath) ? `/${pathname.slice(basePath.length)}` : pathname;
  const canonical = canonicalFeatureRoute(path);
  if (canonical !== path) {
    // Replace legacy bookmarks without adding an extra history entry.
    window.history.replaceState(window.history.state, '', pageHref(canonical) + window.location.search + window.location.hash);
  }
  return canonical;
}

export function useNavigation(onNavigate: () => void, openLandingDocument: (href: string) => Promise<void>) {
  const currentPath = ref(localPath());
  let position = 0;
  let currentHref = window.location.href;
  let reverting = false;
  function writePosition(replace: boolean, href: string) {
    const state: unknown = window.history.state;
    const next = { ...(isRecord(state) ? state : {}), dynamicLearnerPosition: position };
    if (replace) window.history.replaceState(next, '', href);
    else window.history.pushState(next, '', href);
  }
  const initialState: unknown = window.history.state;
  if (isRecord(initialState) && typeof initialState.dynamicLearnerPosition === 'number') position = initialState.dynamicLearnerPosition;
  writePosition(true, currentHref);

  function handlePopState(event: PopStateEvent) {
    if (reverting) { reverting = false; return; }
    const state: unknown = event.state;
    const nextPosition = isRecord(state) && typeof state.dynamicLearnerPosition === 'number' ? state.dynamicLearnerPosition : null;
    if (!requestLeave()) {
      if (nextPosition !== null && nextPosition !== position) {
        reverting = true;
        window.history.go(position - nextPosition);
      } else writePosition(false, currentHref);
      return;
    }
    position = nextPosition ?? position;
    syncLocation();
  }

  function syncLocation() {
    currentPath.value = localPath();
    currentHref = window.location.href;
    onNavigate();
  }

  function navigate(event: MouseEvent, path: string) {
    // Preserve native open-in-new-tab/window and modified-click behavior.
    if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
        event.ctrlKey || event.shiftKey || event.altKey) return;

    event.preventDefault();
    const canonical = canonicalFeatureRoute(path);
    const href = pageHref(canonical);
    if (currentPath.value !== canonical && !requestLeave()) return;
    if (canonical === '/landing/') {
      void openLandingDocument(href);
      return;
    }
    if (window.location.pathname !== href || window.location.search || window.location.hash) {
      position += 1;
      writePosition(false, href);
    }
    syncLocation();
  }

  window.addEventListener('popstate', handlePopState);
  onUnmounted(() => window.removeEventListener('popstate', handlePopState));

  // Initial landing-page routing replaces the entry instead of adding a
  // redundant history step. In-app links still use normal navigation.
  function replaceRoute(path: string) {
    const canonical = canonicalFeatureRoute(path);
    if (currentPath.value !== canonical && !requestLeave()) return;
    // The initial welcome redirect has no editor to preserve. Replace the
    // hub document rather than mounting the public page in the workspace.
    if (canonical === '/landing/') {
      window.location.replace(pageHref(canonical));
      return;
    }
    writePosition(true, pageHref(canonical));
    syncLocation();
  }

  return { currentPath, navigate, replaceRoute };
}
