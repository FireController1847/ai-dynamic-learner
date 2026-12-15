import { onBeforeUnmount, onMounted } from 'vue';

/** Safari may keep the layout viewport unchanged when the software keyboard
 * opens. Use the visible height only during text entry, never during zoom. */
export function useMobileViewport(): void {
  const viewport = window.visualViewport;
  if (!viewport) return;
  const touch = window.matchMedia('(pointer: coarse)');
  const root = document.documentElement;
  let frame = 0;

  function update() {
    frame = 0;
    const active = document.activeElement;
    const editing = active instanceof HTMLElement &&
      (active.isContentEditable || active.matches('textarea, input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="password"], input[type="url"], input[type="tel"], input[type="number"]'));
    const keyboard = touch.matches && editing && Math.abs(viewport!.scale - 1) < .01 &&
      window.innerHeight - viewport!.height > 100;
    root.toggleAttribute('data-app-keyboard', keyboard);
    if (keyboard) root.style.setProperty('--app-viewport-height', Math.floor(viewport!.height) + 'px');
    else root.style.removeProperty('--app-viewport-height');
  }
  function schedule() {
    if (!frame) frame = window.requestAnimationFrame(update);
  }
  onMounted(() => {
    viewport.addEventListener('resize', schedule);
    window.addEventListener('resize', schedule);
    document.addEventListener('focusin', schedule);
    document.addEventListener('focusout', schedule);
    schedule();
  });
  onBeforeUnmount(() => {
    viewport.removeEventListener('resize', schedule);
    window.removeEventListener('resize', schedule);
    document.removeEventListener('focusin', schedule);
    document.removeEventListener('focusout', schedule);
    if (frame) window.cancelAnimationFrame(frame);
    root.removeAttribute('data-app-keyboard');
    root.style.removeProperty('--app-viewport-height');
  });
}
