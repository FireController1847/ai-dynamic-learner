import { h, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, type Ref, type VNode, type VNodeChild } from 'vue';
import { Icon } from '../icon.ts';
import '../../styles/viewer/viewer.css';

interface Point { x: number; y: number }
export interface ViewerAction { label: string; run: () => void; disabled?: boolean }

export function useViewer(title: string, canvas: Readonly<Ref<HTMLElement | SVGSVGElement | null>>,
  initialCenter: Point, position: (fitZoom: boolean) => void) {
  const center = ref(initialCenter);
  const zoom = ref(125);
  const viewport = ref({ width: 960, height: 640 });
  let observer: ResizeObserver | undefined;
  const expanded = ref(false);
  const menuElement = ref<HTMLElement | null>(null);
  const menu = ref<{ x: number; y: number; actions: ViewerAction[] } | null>(null);
  let menuFocus: HTMLElement | SVGElement | null = null;
  function closeMenu(restore = true) {
    menu.value = null;
    if (restore) void nextTick(() => menuFocus?.isConnected && menuFocus.focus());
  }
  function openMenu(actions: ViewerAction[], x: number, y: number, focus: Element | null) {
    if (!actions.length) return;
    menuFocus = focus instanceof HTMLElement || focus instanceof SVGElement ? focus : null;
    menu.value = { x, y, actions };
    void nextTick(() => {
      const element = menuElement.value;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      if (menu.value) { menu.value.x = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8)); menu.value.y = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8)); }
      element.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    });
  }
  function menuKey(event: KeyboardEvent) {
    if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); event.stopPropagation(); closeMenu(); return; }
    const buttons = Array.from(menuElement.value?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
    const index = buttons.findIndex(button => button === document.activeElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
        (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next]?.focus();
    }
  }
  function observeViewport() {
    if (observer || !canvas.value) return;
    observer = new ResizeObserver(() => {
      const width = canvas.value?.clientWidth ?? 0, height = canvas.value?.clientHeight ?? 0;
      if (width <= 0 || height <= 0) return;
      viewport.value = { width, height };
    });
    observer.observe(canvas.value);
  }
  onMounted(observeViewport); onActivated(observeViewport);
  function stopObserving() { observer?.disconnect(); observer = undefined; }
  onDeactivated(stopObserving); onBeforeUnmount(stopObserving);
  function changeZoom(next: number, anchor?: Point | null) {
    const clamped = Math.max(25, Math.min(300, next));
    if (anchor) {
      const ratio = zoom.value / clamped;
      center.value = { x: anchor.x + (center.value.x - anchor.x) * ratio,
        y: anchor.y + (center.value.y - anchor.y) * ratio };
    }
    zoom.value = clamped;
  }

  const fit = () => position(true);
  const recenter = () => position(false);

  function viewActions(subject: string): ViewerAction[] {
    return [
      { label: 'Fit ' + subject, run: fit },
      { label: 'Center ' + subject, run: recenter },
      { label: 'Reset zoom', run: () => changeZoom(100) },
    ];
  }

  const dragging = ref(false);
  let drag: { pointer: number; screen: Point; origin: Point; scale: number; capture: Element } | null = null;

  function beginDrag(event: PointerEvent, capture: Element, scale = zoom.value / 100) {
    drag = { pointer: event.pointerId, screen: { x: event.clientX, y: event.clientY }, origin: center.value, scale, capture };
    capture.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent, moveItem?: (dx: number, dy: number) => void) {
    if (!drag || drag.pointer !== event.pointerId) return;
    const dx = event.clientX - drag.screen.x, dy = event.clientY - drag.screen.y;
    if (!dragging.value && Math.hypot(dx, dy) < 5) return;
    dragging.value = true;
    if (moveItem) moveItem(dx / drag.scale, dy / drag.scale);
    else center.value = { x: drag.origin.x - dx / drag.scale, y: drag.origin.y - dy / drag.scale };
  }

  function endDrag(event?: PointerEvent) {
    if (!drag || (event && event.pointerId !== drag.pointer)) return;
    const { capture, pointer } = drag;
    const moved = dragging.value;
    drag = null;
    dragging.value = false;
    if (capture.hasPointerCapture(pointer)) capture.releasePointerCapture(pointer);
    return { moved };
  }

  // Track touch contacts independently of a single-pointer drag. Once a pinch
  // starts, consume the entire contact sequence, including the last finger up.
  const touches = new Map<number, Point>();
  let pinching = false;
  let suppressTouchClick = false;
  let pinch: { ids: [number, number]; distance: number; anchor: Point; zoom: number } | null = null;

  function pinchGeometry(ids: [number, number]) {
    const a = touches.get(ids[0]), b = touches.get(ids[1]);
    const rect = canvas.value?.getBoundingClientRect();
    if (!a || !b || !rect) return null;
    return {
      offset: { x: (a.x + b.x) / 2 - rect.left - rect.width / 2,
        y: (a.y + b.y) / 2 - rect.top - rect.height / 2 },
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    };
  }

  function rebasePinch() {
    const [a, b] = touches.keys();
    if (a === undefined || b === undefined) { pinch = null; return; }
    const ids: [number, number] = [a, b];
    const geometry = pinchGeometry(ids);
    if (!geometry) { pinch = null; return; }
    const { offset, distance } = geometry;
    pinch = { ids, distance, zoom: zoom.value, anchor: {
      x: center.value.x + offset.x * 100 / zoom.value,
      y: center.value.y + offset.y * 100 / zoom.value,
    } };
  }

  function touchStart(event: PointerEvent, cancelItemDrag?: () => void): boolean {
    if (event.pointerType !== 'touch') {
      if (!touches.size) suppressTouchClick = false;
      return false;
    }
    if (!touches.size) suppressTouchClick = false;
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (touches.size < 2 && !pinching) return false;
    if (!pinching) {
      pinching = suppressTouchClick = true;
      cancelItemDrag?.();
      endDrag();
    }
    // Capture all contacts on the canvas, including contacts that began on a
    // tile or edge. A capture transfer is not the end of a touch sequence.
    for (const id of touches.keys()) canvas.value?.setPointerCapture(id);
    if (!pinch) rebasePinch();
    return true;
  }

  function touchMove(event: PointerEvent): boolean {
    if (event.pointerType !== 'touch' || !touches.has(event.pointerId)) return false;
    touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (!pinching) return false;
    const geometry = pinch && pinchGeometry(pinch.ids);
    if (pinch && geometry) {
      changeZoom(pinch.zoom * geometry.distance / pinch.distance);
      center.value = {
        x: pinch.anchor.x - geometry.offset.x * 100 / zoom.value,
        y: pinch.anchor.y - geometry.offset.y * 100 / zoom.value,
      };
    }
    return true;
  }

  function touchEnd(event: PointerEvent): boolean {
    if (event.pointerType !== 'touch' || !touches.delete(event.pointerId)) return false;
    const consumed = pinching;
    if (pinch?.ids.includes(event.pointerId)) rebasePinch();
    if (!touches.size) { pinching = false; pinch = null; }
    return consumed;
  }

  function suppressGestureClick(event: MouseEvent): boolean {
    if (!suppressTouchClick || (event.detail === 0 && !(event instanceof PointerEvent && event.pointerType === 'touch'))) return false;
    event.preventDefault();
    event.stopPropagation();
    return true;
  }

  // Trackpads send many small pixel deltas, including momentum after the gesture.
  let wheelDistance = 0;
  let lastWheel = -Infinity;
  let lastStep = -Infinity;
  function wheel(event: WheelEvent, anchor: Point | null) {
    if (event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const pixelMode = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL;
    const delta = event.deltaY;
    if (drag || pinching || !delta || Math.abs(event.deltaX) > Math.abs(delta)) return;

    if (pixelMode) {
      const now = performance.now();
      if (now - lastWheel > 180 || wheelDistance * delta < 0) wheelDistance = 0;
      lastWheel = now;
      wheelDistance += delta;
      if (Math.abs(wheelDistance) < 100 || now - lastStep < 100) return;
      lastStep = now;
    }
    wheelDistance = 0;
    changeZoom(zoom.value + (delta < 0 ? 25 : -25), anchor);
  }

  function reset() {
    wheelDistance = 0;
    endDrag();
    touches.clear(); pinch = null; pinching = suppressTouchClick = false;
    expanded.value = false;
    closeMenu(false);
  }
  onDeactivated(reset);
  onBeforeUnmount(reset);

  const button = (label: string, action: () => void, extra: Record<string, unknown> = {}) =>
    h('button', { type: 'button', class: 'quiet-button', onClick: action, ...extra }, label);
  function frame(summary: string, actions: VNodeChild[], content: VNode, footer: VNodeChild[], toolbarExtras: VNodeChild[] = []) {
    const expandLabel = expanded.value ? 'Restore' : 'Open in full';
    return h('section', { class: ['viewer-frame', expanded.value && 'viewer-frame-expanded'],
      onKeydown: (event: KeyboardEvent) => {
        if (event.key === 'Escape' && expanded.value && !menu.value) { event.stopPropagation(); expanded.value = false; }
      } }, [
      expanded.value ? h('button', { type: 'button', tabindex: -1, class: 'viewer-expanded-backdrop', 'aria-label': 'Restore ' + title.toLowerCase(), onClick: () => { expanded.value = false; } }) : null,
      h('div', { class: 'fl-header' }, [
        h('div', { class: 'fl-header-info' }, [h('strong', title), h('span', { class: 'viewer-summary' }, summary)]),
        actions.length ? h('div', { class: 'fl-header-actions' }, actions) : null,
      ]),
      h('div', { class: 'viewer-toolbar' }, [
        button('Fit', fit), button('Center', recenter),
        button('−', () => changeZoom(zoom.value - 25), { 'aria-label': 'Zoom out' }),
        h('label', { class: 'viewer-zoom' }, [
          h('span', Math.round(zoom.value) + '%'),
          h('input', { type: 'range', min: 25, max: 300, step: 1, value: Math.round(zoom.value), 'aria-label': title + ' zoom',
            onInput: (event: Event) => changeZoom(Number((event.target as HTMLInputElement).value)) }),
        ]),
        button('+', () => changeZoom(zoom.value + 25), { 'aria-label': 'Zoom in' }),
        button('100%', () => changeZoom(100), { title: 'Reset zoom' }),
        ...toolbarExtras,
        h('button', {
          type: 'button', class: 'quiet-button viewer-expand', title: expandLabel,
          'aria-label': expandLabel, 'aria-expanded': expanded.value,
          onClick: () => { expanded.value = !expanded.value; },
        }, [h(Icon, { name: expanded.value ? 'close-fullscreen' : 'open-in-full' })]),
      ]),
      content,
      h('div', { class: 'fl-footer' }, footer),
      menu.value ? h('div', { class: 'viewer-context-layer', onPointerdown: (event: PointerEvent) => { if (event.target === event.currentTarget) closeMenu(); }, onContextmenu: (event: MouseEvent) => { event.preventDefault(); closeMenu(); } }, [
        h('div', { ref: menuElement, class: 'viewer-context-menu', role: 'menu', 'aria-label': title + ' context actions',
          style: { left: menu.value.x + 'px', top: menu.value.y + 'px' }, onKeydown: menuKey },
          menu.value.actions.map(action => h('button', { type: 'button', role: 'menuitem', disabled: action.disabled,
            onClick: () => { const focus = menuFocus; closeMenu(false); if (focus?.isConnected) focus.focus(); action.run(); } }, action.label))),
      ]) : null,
    ]);
  }

  return { center, zoom, viewport, expanded, dragging, beginDrag, moveDrag, endDrag, wheel,
    touchStart, touchMove, touchEnd, suppressGestureClick, openMenu, viewActions, frame, button };
}
