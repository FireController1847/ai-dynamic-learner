import { defineComponent, h, nextTick, onBeforeUnmount, onMounted, ref, type PropType } from 'vue';
import { useViewer } from '../../components/use-viewer.ts';
import { elements, type ElementSymbol as Symbol } from './elements.ts';
import { useExplorer, type Display } from './explorer.ts';
import { label, title } from './properties.ts';
import { periods, series, type Position } from './layout.ts';
import './periodic-table.css';
import { usePractice, type Practice } from './practice.ts';
import { practiceCell, practiceFooter, practicePanel } from './practice-view.ts';

function cell(symbol: Position, display: Display, select: (symbol: Symbol, event: MouseEvent) => void, expand: (symbol: Symbol) => void, practice?: Practice) {
  if (typeof symbol === 'number') return h('td', { colspan: symbol });
  // Group 3 connects periods 6 and 7 to the two inset rows below.
  if (symbol === 'series') return h('td', { class: 'periodic-series', rowspan: 4 }, [
    practice?.running.value ? null : h('span', { class: 'visually-hidden' }, 'Lanthanides 57–71 and actinides 89–103'),
    h('svg', { class: practice && !practice.options.value.colors ? 'pt-muted-bands' : undefined, viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, [
      h('polygon', { points: '0,0 100,52 100,75 0,23', fill: 'var(--lanthanide)' }),
      h('polygon', { points: '0,25 100,77 100,100 0,48', fill: 'var(--actinide)' }),
    ]),
  ]);

  if (practice) return practiceCell(practice, symbol);
  const { number, name, weight, shells } = elements[symbol];
  return h('td', [h('button', {
    type: 'button', class: ['periodic-tile', !display.matches.has(symbol) && 'pt-dim'],
    'data-name': name, 'data-symbol': symbol, style: { backgroundColor: display.color(symbol) },
    'aria-pressed': display.selected.includes(symbol), onClick: (event: MouseEvent) => select(symbol, event), onDblclick: () => expand(symbol),
  }, [
    h('span', { class: 'periodic-values' }, [
      h('span', { title: 'Atomic number' }, [
        h('span', { class: 'visually-hidden' }, 'Atomic number '), number,
      ]),
      h('span', { title: `Atomic weight: ${weight} u` }, [
        h('span', { class: 'visually-hidden' }, 'Atomic weight '), weight,
      ]),
    ]),
    h('strong', { title: `Electrons per shell: ${shells.join(', ')}` }, symbol),
    h('span', { class: 'periodic-name', title: name }, name),
    h('span', { class: 'periodic-family', title: title(display.mode) + ': ' + label(symbol, display.mode) }, label(symbol, display.mode)),
  ])]);
}

const ElementGrid = defineComponent({
  name: 'ElementGrid',
  props: { practice: Object as PropType<Practice>, display: { type: Object as PropType<Display>, required: true } },
  emits: { axis: (_kind: 'period' | 'group', _index: number) => true, select: (_symbol: Symbol, _event: MouseEvent) => true, expand: (_symbol: Symbol) => true },
  setup(props, { emit }) {
    const grid = ref<HTMLTableElement | null>(null);
    let names: ResizeObserver | undefined;
    onMounted(() => {
      // Measure unscaled text so zooming and fitting never feed back into each other.
      names = new ResizeObserver(entries => {
        for (const { target, contentRect } of entries) {
          if (!(target instanceof HTMLElement) || !contentRect.width) continue;
          const width = target.parentElement?.clientWidth ?? 0;
          if (width) target.style.scale = String(Math.min(1, width * 0.92 / contentRect.width));
        }
      });
      grid.value?.querySelectorAll('.periodic-name').forEach(name => names?.observe(name));
    });
    onBeforeUnmount(() => names?.disconnect());

    const renderCell = (symbol: Position) => cell(symbol, props.display,
      (value, event) => emit('select', value, event), value => emit('expand', value), props.practice);
    function axisButton(kind: 'group' | 'period', index: number) {
      if (props.practice) return String(index);
      return h('button', { type: 'button', class: 'pt-axis', 'aria-label': 'Highlight ' + kind + ' ' + index,
        'aria-pressed': props.display[kind] === index, onClick: () => emit('axis', kind, index) }, index);
    }
    return () => h('table', { ref: grid, 'aria-label': 'Elements by period and group' }, [
      h('thead', h('tr', [
        h('th'),
        ...Array.from({ length: 18 }, (_, i) => h('th', { scope: 'col' }, [axisButton('group', i + 1)])),
      ])),
      h('tbody', [
        ...periods.map((row, index) => h('tr', [
          h('th', { scope: 'row' }, [axisButton('period', index + 1)]),
          ...row.map(renderCell),
        ])),
        ...Object.entries(series).map(([name, row], index) => h('tr', { class: 'periodic-series-row' }, [
          h('th', { scope: 'row', colspan: 3 },
            props.practice?.running.value && props.practice.options.value.fields.includes('family') ? 'Period ' + (index + 6) : name),
          ...row.map(renderCell),
        ])),
      ]),
    ]);
  },
});

export const PeriodicTable = defineComponent({
  name: 'PeriodicTable',
  setup() {
    const canvas = ref<HTMLElement | null>(null);
    const sheet = ref<HTMLElement | null>(null);
    const viewer = useViewer('Periodic Table', canvas, { x: 0, y: 0 }, positionTable);
    const { center, zoom, viewport } = viewer;
    const explorer = useExplorer(symbol => {
      void nextTick(() => {
        const tile = sheet.value?.querySelector(`[data-symbol="${symbol}"]`)?.getBoundingClientRect();
        const area = canvas.value?.getBoundingClientRect();
        if (!tile || !area) return;
        center.value = {
          x: center.value.x + (tile.left + tile.width / 2 - area.left - area.width / 2) * 100 / zoom.value,
          y: center.value.y + (tile.top + tile.height / 2 - area.top - area.height / 2) * 100 / zoom.value,
        };
      });
    });
    const practice = usePractice(index => {
      const target = sheet.value?.querySelector<HTMLElement>(`[data-slot="${index}"]`);
      if (!target) return;
      target.focus({ preventScroll: true });
      if (target instanceof HTMLInputElement) target.select();
      if (!target.matches(':focus-visible')) reveal(target);
    });
    let suppressClick = false;

    function positionTable(fitZoom: boolean) {
      center.value = { x: 0, y: 0 };
      if (!fitZoom || !sheet.value) return;
      const scale = Math.min(viewport.value.width / sheet.value.offsetWidth,
        viewport.value.height / sheet.value.offsetHeight);
      zoom.value = Math.max(25, Math.min(100, Math.floor(scale * 4) * 25));
    }

    function wheel(event: WheelEvent) {
      const rect = canvas.value?.getBoundingClientRect();
      if (!rect) return;
      viewer.wheel(event, {
        x: center.value.x + (event.clientX - rect.left - rect.width / 2) * 100 / zoom.value,
        y: center.value.y + (event.clientY - rect.top - rect.height / 2) * 100 / zoom.value,
      });
    }

    function openMenu(target: Element, x: number, y: number) {
      const tile = practice.mode.value === 'Explore' ? target.closest<HTMLButtonElement>('.periodic-tile') : null;
      const actions = viewer.viewActions('table');
      if (tile) {
        const symbol = explorer.display.value.selected.find(s => s === tile.dataset.symbol);
        if (symbol) actions.unshift({ label: 'Expand details', run: () => explorer.expand(symbol) });
        const pressed = tile.getAttribute('aria-pressed') === 'true';
        actions.unshift({ label: (pressed ? 'Deselect ' : 'Select ') + tile.dataset.name, run: () => tile.click() });
      }
      viewer.openMenu(actions, x, y, tile ?? canvas.value);
    }

    function revealFocus(event: FocusEvent) {
      if (event.target instanceof HTMLElement && event.target.matches(':focus-visible')) reveal(event.target);
    }

    function reveal(target: HTMLElement) {
      const tile = (target.closest('.periodic-tile') ?? target).getBoundingClientRect();
      const area = canvas.value?.getBoundingClientRect();
      if (!tile || !area) return;
      const dx = Math.min(0, tile.left - area.left) + Math.max(0, tile.right - area.right);
      const dy = Math.min(0, tile.top - area.top) + Math.max(0, tile.bottom - area.bottom);
      if (dx || dy) center.value = { x: center.value.x + dx * 100 / zoom.value, y: center.value.y + dy * 100 / zoom.value };
    }

    function keydown(event: KeyboardEvent) {
      if (!(event.target instanceof Element) || event.target instanceof HTMLInputElement) return;
      if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
        event.preventDefault();
        const rect = event.target.getBoundingClientRect();
        openMenu(event.target, rect.left + rect.width / 2, rect.top + rect.height / 2);
      } else if (event.target === canvas.value && !event.altKey && !event.ctrlKey && !event.metaKey) {
        const step = 48 / (zoom.value / 100);
        const { x, y } = center.value;
        switch (event.key) {
          case 'ArrowLeft': center.value = { x: x - step, y }; break;
          case 'ArrowRight': center.value = { x: x + step, y }; break;
          case 'ArrowUp': center.value = { x, y: y - step }; break;
          case 'ArrowDown': center.value = { x, y: y + step }; break;
          default: return;
        }
        event.preventDefault();
      }
    }

    function pointerDown(event: PointerEvent) {
      if (event.button !== 0 || !event.isPrimary || !canvas.value) return;
      suppressClick = false;
      if (event.target instanceof HTMLInputElement) return;
      const tile = event.target instanceof Element ? event.target.closest('button') : null;
      viewer.beginDrag(event, tile ?? canvas.value);
    }

    function endPointer(event: PointerEvent) {
      const result = viewer.endDrag(event);
      if (result) suppressClick = result.moved;
    }

    function renderCanvas() {
      return h('div', {
        ref: canvas, inert: practice.mode.value === 'Explore' && explorer.expanded.value, role: 'group', tabindex: 0, 'aria-label': 'Periodic table viewer',
        class: ['viewer-canvas', 'periodic-table', viewer.dragging.value && 'viewer-dragging'],
        onWheel: wheel, onKeydown: keydown, onFocusin: revealFocus,
        onContextmenu: (event: MouseEvent) => {
          if (event.target instanceof HTMLInputElement) return;
          event.preventDefault();
          if (event.target instanceof Element) openMenu(event.target, event.clientX, event.clientY);
        },
        onPointerdown: pointerDown,
        onPointermove: (event: PointerEvent) => viewer.moveDrag(event),
        onPointerup: endPointer, onPointercancel: endPointer, onLostpointercapture: endPointer,
        onClickCapture: (event: MouseEvent) => {
          if (suppressClick && event.detail > 0) {
            event.preventDefault();
            event.stopPropagation();
          }
        },
      }, [
        h('div', { ref: sheet, class: 'periodic-sheet', style: {
          transform: `translate(-50%, -50%) scale(${zoom.value / 100}) translate(${-center.value.x}px, ${-center.value.y}px)`,
        } }, [h(ElementGrid, {
          key: practice.mode.value + practice.phase.value, practice: practice.mode.value === 'Explore' ? undefined : practice,
          display: explorer.display.value, onSelect: explorer.click, onExpand: explorer.expand, onAxis: explorer.axis,
        })]),
      ]);
    }

    return () => {
      const explore = practice.mode.value === 'Explore';
      const modes = h('div', { class: 'pt-modes', role: 'group', 'aria-label': 'Table mode' },
        (['Explore', 'Learn', 'Test'] as const).map(mode => viewer.button(mode, () => {
          if (practice.mode.value === mode) return;
          explorer.cancelClick();
          explorer.expanded.value = false;
          practice.configure(mode);
        }, { 'aria-pressed': practice.mode.value === mode })));
      return viewer.frame('118 elements', [modes, ...(explore && !explorer.expanded.value ? explorer.controls() : [])],
        h('div', { class: 'pt-workspace' }, [renderCanvas(), explore ? explorer.panel() : practicePanel(practice)]),
        explore ? explorer.footer() : practiceFooter(practice));
    };
  },
});
