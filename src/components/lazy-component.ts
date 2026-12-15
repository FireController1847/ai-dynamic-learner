import { defineAsyncComponent, defineComponent, h, type Component } from 'vue';

const LoadError = defineComponent({
  name: 'AsyncViewLoadError',
  setup() {
    return () => h('section', { class: 'workspace-loading', role: 'alert' }, [
      h('h2', 'This view could not be loaded'),
      h('p', 'Check your connection. If Dynamic Learner has been updated, save any open work and reload the page.'),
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
