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

// Keep component identity stable for KeepAlive; never reload a live workspace automatically.
export function lazyComponent<T extends Component>(loader: () => Promise<T>): T {
  return defineAsyncComponent<T>({
    loader,
    errorComponent: LoadError,
    onError(_error, retry, fail, attempts) {
      if (attempts === 1) retry();
      else fail();
    },
  });
}
