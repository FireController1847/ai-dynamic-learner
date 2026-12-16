import { defineAsyncComponent, defineComponent, h, inject, ref, type Component, type InjectionKey } from 'vue';

export const reloadWorkspaceKey: InjectionKey<() => Promise<void>> = Symbol('reload-workspace');

export function contentLoadMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if ((error instanceof Error && error.name === 'ChunkLoadError') ||
      /loading (?:css )?chunk|failed to fetch dynamically imported module/i.test(message)) {
    return 'This content could not be downloaded. Check your connection or reload Dynamic Learner after saving your work.';
  }
  return message;
}

const LoadError = defineComponent({
  name: 'AsyncViewLoadError',
  setup() {
    const reload = inject(reloadWorkspaceKey, null);
    const busy = ref(false);
    const problem = ref('');
    async function recover() {
      if (!reload || busy.value) return;
      busy.value = true;
      problem.value = '';
      try { await reload(); }
      catch (error) { problem.value = contentLoadMessage(error); }
      finally { busy.value = false; }
    }
    return () => h('section', { class: 'workspace-loading', role: 'alert' }, [
      h('h2', 'This view could not be loaded'),
      h('p', 'Check your connection. Dynamic Learner may have been updated since this tab was opened.'),
      reload ? h('button', { type: 'button', class: 'quiet-button', disabled: busy.value,
        onClick: () => { void recover(); } }, busy.value ? 'Saving workspace…' : 'Save and reload') : null,
      problem.value ? h('p', { role: 'status' }, problem.value) : null,
    ]);
  },
});

const preloaders = new WeakMap<Component, () => Promise<unknown>>();

/** Begin only a selected lazy view's existing import. Mounting still owns
 * error reporting and retry, and shares any in-flight successful load. */
export function preloadLazyComponent(component: Component): void {
  void preloaders.get(component)?.().catch(() => { /* Mount will retry/report. */ });
}

// Keep component identity stable for KeepAlive; never reload a live workspace automatically.
export function lazyComponent<T extends Component>(loader: () => Promise<T>): T {
  let pending: Promise<T> | undefined;
  const load = (): Promise<T> => pending ??= loader().catch(error => {
    pending = undefined;
    throw error;
  });
  const component = defineAsyncComponent<T>({
    loader: load,
    errorComponent: LoadError,
    onError(_error, retry, fail, attempts) {
      if (attempts === 1) retry();
      else fail();
    },
  });
  preloaders.set(component, load);
  return component;
}
