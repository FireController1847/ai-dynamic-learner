import { watch, type Ref } from 'vue';

/** Reveal the first real route only after Vue has rendered it, including its
 * asynchronous component and styles. A failed view or storage recovery panel
 * is also a valid first render, so the splash cannot hide those errors. */
export function useStartupSplash(main: Ref<HTMLElement | null>, ready: () => boolean,
  expectsView: () => boolean): void {
  if (!document.documentElement.hasAttribute('data-app-starting')) return;

  let finished = false;
  watch([main, ready, expectsView], ([element, canReveal, hasView], _previous, onCleanup) => {
    if (finished || !element || !canReveal) return;
    const reveal = () => {
      if (finished || (hasView && !element.firstElementChild)) return;
      finished = true;
      observer.disconnect();
      window.dispatchEvent(new Event('dynamic-learner:startup-ready'));
    };
    const observer = new MutationObserver(reveal);
    observer.observe(element, { childList: true });
    onCleanup(() => observer.disconnect());
    reveal();
  }, { immediate: true, flush: 'post' });
}
