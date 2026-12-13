import { defineComponent, h, onBeforeUnmount, onMounted, ref, type PropType } from 'vue';
import { useViewer } from '../../components/use-viewer.ts';
import { elements } from './elements.ts';
import './periodic-table.css';

type Symbol = keyof typeof elements;
type Position = Symbol | number | 'series';

// Numbers span the empty groups between the s and p blocks.
const periods: Position[][] = [
  ['H', 16, 'He'],
  ['Li', 'Be', 10, 'B', 'C', 'N', 'O', 'F', 'Ne'],
  ['Na', 'Mg', 10, 'Al', 'Si', 'P', 'S', 'Cl', 'Ar'],
  ['K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr'],
  ['Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'In', 'Sn', 'Sb', 'Te', 'I', 'Xe'],
  ['Cs', 'Ba', 'series', 'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Tl', 'Pb', 'Bi', 'Po', 'At', 'Rn'],
  ['Fr', 'Ra', 'Rf', 'Db', 'Sg', 'Bh', 'Hs', 'Mt', 'Ds', 'Rg', 'Cn', 'Nh', 'Fl', 'Mc', 'Lv', 'Ts', 'Og'],
];

const series: Record<string, Symbol[]> = {
  Lanthanides: ['La', 'Ce', 'Pr', 'Nd', 'Pm', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Tm', 'Yb', 'Lu'],
  Actinides: ['Ac', 'Th', 'Pa', 'U', 'Np', 'Pu', 'Am', 'Cm', 'Bk', 'Cf', 'Es', 'Fm', 'Md', 'No', 'Lr'],
};

function cell(symbol: Position, selected: Symbol | null, select: (symbol: Symbol) => void) {
  if (typeof symbol === 'number') return h('td', { colspan: symbol });
  // Group 3 connects periods 6 and 7 to the two inset rows below.
  if (symbol === 'series') return h('td', { class: 'periodic-series', rowspan: 4 }, [
    h('span', { class: 'visually-hidden' }, 'Lanthanides 57–71 and actinides 89–103'),
    h('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, [
      h('polygon', { points: '0,0 100,52 100,75 0,23', fill: 'var(--lanthanide)' }),
      h('polygon', { points: '0,25 100,77 100,100 0,48', fill: 'var(--actinide)' }),
    ]),
  ]);

  const { number, name, weight, family, shells } = elements[symbol];
  return h('td', [h('button', {
    type: 'button', class: 'periodic-tile', 'data-family': family, 'data-name': name,
    'aria-pressed': selected === symbol, onClick: () => select(symbol),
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
    h('span', { class: 'periodic-family', title: family }, family),
  ])]);
}

const ElementGrid = defineComponent({
  name: 'ElementGrid',
  props: { selected: { type: String as PropType<Symbol | null>, default: null } },
  emits: { select: (_symbol: Symbol) => true },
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

    const renderCell = (symbol: Position) => cell(symbol, props.selected, value => emit('select', value));
    return () => h('table', { ref: grid, 'aria-label': 'Elements by period and group' }, [
      h('thead', h('tr', [
        h('th'),
        ...Array.from({ length: 18 }, (_, i) => h('th', { scope: 'col' }, i + 1)),
      ])),
      h('tbody', [
        ...periods.map((row, index) => h('tr', [
          h('th', { scope: 'row' }, index + 1),
          ...row.map(renderCell),
        ])),
        ...Object.entries(series).map(([name, row]) => h('tr', { class: 'periodic-series-row' }, [
          h('th', { scope: 'row', colspan: 3 }, name),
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
    const selected = ref<Symbol | null>(null);

    function summary() {
      if (!selected.value) return 'Drag to pan · Scroll to zoom · Select an element for details';
      const { name, number, weight, family, shells } = elements[selected.value];
      return `${name} (${selected.value}) · Atomic number ${number} · ${weight} u · ${family} · Electrons per shell: ${shells.join(', ')}`;
    }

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
      const tile = target.closest<HTMLButtonElement>('.periodic-tile');
      const actions = viewer.viewActions('table');
      if (tile) {
        const pressed = tile.getAttribute('aria-pressed') === 'true';
        actions.unshift({ label: (pressed ? 'Deselect ' : 'Select ') + tile.dataset.name, run: () => tile.click() });
      }
      viewer.openMenu(actions, x, y, tile ?? canvas.value);
    }

    function revealFocus(event: FocusEvent) {
      if (!(event.target instanceof HTMLButtonElement) || !event.target.matches(':focus-visible')) return;
      const tile = event.target.closest('.periodic-tile')?.getBoundingClientRect();
      const area = canvas.value?.getBoundingClientRect();
      if (!tile || !area) return;
      const dx = Math.min(0, tile.left - area.left) + Math.max(0, tile.right - area.right);
      const dy = Math.min(0, tile.top - area.top) + Math.max(0, tile.bottom - area.bottom);
      if (dx || dy) center.value = { x: center.value.x + dx * 100 / zoom.value, y: center.value.y + dy * 100 / zoom.value };
    }

    function keydown(event: KeyboardEvent) {
      if (!(event.target instanceof Element)) return;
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
      const tile = event.target instanceof Element ? event.target.closest('.periodic-tile') : null;
      viewer.beginDrag(event, tile ?? canvas.value);
    }

    function endPointer(event: PointerEvent) {
      const result = viewer.endDrag(event);
      if (result) suppressClick = result.moved;
    }

    return () => viewer.frame('118 elements', [], h('div', {
      ref: canvas, role: 'group', tabindex: 0, 'aria-label': 'Periodic table viewer',
      class: ['viewer-canvas', 'periodic-table', viewer.dragging.value && 'viewer-dragging'],
      onWheel: wheel, onKeydown: keydown, onFocusin: revealFocus,
      onContextmenu: (event: MouseEvent) => {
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
        selected: selected.value,
        onSelect: (symbol: Symbol) => { selected.value = selected.value === symbol ? null : symbol; },
      })]),
    ]), [h('span', { class: 'viewer-summary', role: 'status' }, summary())]);
  },
});
