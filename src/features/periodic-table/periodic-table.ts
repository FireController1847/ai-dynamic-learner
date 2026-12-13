import { defineComponent, h, ref } from 'vue';
import { useViewer } from '../../components/use-viewer.ts';
import { elements } from './elements.ts';
import './periodic-table.css';

type Symbol = keyof typeof elements;
type Position = Symbol | number | '57–71' | '89–103';

// Numbers span the empty groups between the s and p blocks.
const periods: Position[][] = [
  ['H', 16, 'He'],
  ['Li', 'Be', 10, 'B', 'C', 'N', 'O', 'F', 'Ne'],
  ['Na', 'Mg', 10, 'Al', 'Si', 'P', 'S', 'Cl', 'Ar'],
  ['K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr'],
  ['Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'In', 'Sn', 'Sb', 'Te', 'I', 'Xe'],
  ['Cs', 'Ba', '57–71', 'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Tl', 'Pb', 'Bi', 'Po', 'At', 'Rn'],
  ['Fr', 'Ra', '89–103', 'Rf', 'Db', 'Sg', 'Bh', 'Hs', 'Mt', 'Ds', 'Rg', 'Cn', 'Nh', 'Fl', 'Mc', 'Lv', 'Ts', 'Og'],
];

const series: Record<string, Symbol[]> = {
  Lanthanides: ['La', 'Ce', 'Pr', 'Nd', 'Pm', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Tm', 'Yb', 'Lu'],
  Actinides: ['Ac', 'Th', 'Pa', 'U', 'Np', 'Pu', 'Am', 'Cm', 'Bk', 'Cf', 'Es', 'Fm', 'Md', 'No', 'Lr'],
};

function cell(symbol: Position) {
  if (typeof symbol === 'number') return h('td', { colspan: symbol });
  if (symbol === '57–71' || symbol === '89–103') return h('td', { class: 'periodic-range' }, symbol);

  const { number, name, weight, family, shells } = elements[symbol];
  return h('td', [h('div', { class: 'periodic-tile', 'data-family': family }, [
    h('div', { class: 'periodic-values' }, [
      h('span', { title: 'Atomic number' }, [
        h('span', { class: 'visually-hidden' }, 'Atomic number '), number,
      ]),
      h('span', { title: `Atomic weight: ${weight} u` }, [
        h('span', { class: 'visually-hidden' }, 'Atomic weight '), weight,
      ]),
    ]),
    h('strong', { title: `Electrons per shell: ${shells.join(', ')}` }, symbol),
    h('a', {
      draggable: false,
      href: `https://pubchem.ncbi.nlm.nih.gov/element/${number}`,
      target: '_blank', rel: 'noopener noreferrer',
      title: `Open ${name} on PubChem in a new tab`,
      style: { fontSize: `${Math.min(15, 150 / name.length)}cqi` },
    }, name),
    h('span', { class: 'periodic-family' }, family),
  ])]);
}

const ElementGrid = defineComponent({
  name: 'ElementGrid',
  setup() {
    return () => h('table', { 'aria-label': 'Elements by period and group' }, [
      h('thead', h('tr', [
        h('th'),
        ...Array.from({ length: 18 }, (_, i) => h('th', { scope: 'col' }, i + 1)),
      ])),
      h('tbody', periods.map((row, index) => h('tr', [
        h('th', { scope: 'row' }, index + 1),
        ...row.map(cell),
      ]))),
      h('tbody', Object.entries(series).map(([name, row]) => h('tr', [
        h('th', { scope: 'row', colspan: 4 }, name),
        ...row.map(cell),
      ]))),
    ]);
  },
});

export const PeriodicTable = defineComponent({
  name: 'PeriodicTable',
  setup() {
    const canvas = ref<HTMLElement | null>(null);
    const sheet = ref<HTMLElement | null>(null);
    const viewer = useViewer('Periodic Table', canvas, { x: 0, y: 0 }, fit);
    const { center, zoom, viewport } = viewer;
    let suppressClick = false;

    function fit() {
      if (!sheet.value) return;
      const scale = Math.min(viewport.value.width / sheet.value.offsetWidth,
        viewport.value.height / sheet.value.offsetHeight);
      center.value = { x: 0, y: 0 };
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
      const link = target.closest('.periodic-tile')?.querySelector('a');
      const actions = viewer.viewActions('table');
      if (link) actions.unshift({ label: 'Open ' + link.textContent + ' on PubChem', run: () => link.click() });
      viewer.openMenu(actions, x, y, link ?? canvas.value);
    }

    function revealFocus(event: FocusEvent) {
      if (!(event.target instanceof HTMLAnchorElement) || !event.target.matches(':focus-visible')) return;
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
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      viewer.beginDrag(event, link ?? canvas.value);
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
        if (suppressClick && event.detail > 0) event.preventDefault();
      },
    }, [
      h('div', { ref: sheet, class: 'periodic-sheet', style: {
        transform: `translate(-50%, -50%) scale(${zoom.value / 100}) translate(${-center.value.x}px, ${-center.value.y}px)`,
      } }, [h(ElementGrid)]),
    ]), [h('span', { class: 'viewer-summary' }, 'Drag to pan · Scroll to zoom · Right-click for options')]);
  },
});
