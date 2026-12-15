import { defineComponent, h, nextTick, onBeforeUnmount, onMounted, ref, Transition, useId, type PropType } from 'vue';
import { useViewer } from '../../../../components/viewer/use-viewer.ts';
import { elements, type ElementSymbol as Symbol } from './elements.ts';
import { useExplorer, type Display } from './explorer.ts';
import { blankColor, colorName, paintTextColor, useColoring, type ColoringDisplay } from './coloring.ts';
import { familyColors, label, title } from './properties.ts';
import { ionsForElement } from './ions.ts';
import '../../formal-languages/shared/workspace.css';
import { periods, series, type Position } from './layout.ts';
import './periodic-table.css';
import { useTableEmbed, type TableBinding } from './embed-view.ts';

interface GridEmbed {
  tile: ReturnType<typeof useTableEmbed>['tile'];
  colors: boolean;
  hideSeries: boolean;
  matches: ReadonlySet<Symbol>;
}

function cell(symbol: Position, display: Display, select: (symbol: Symbol, event: MouseEvent) => void, expand: (symbol: Symbol) => void, embed?: GridEmbed, coloring?: ColoringDisplay) {
  if (typeof symbol === 'number') return h('td', { colspan: symbol });
  // Each connector follows the filter state of its detached series.
  if (symbol === 'series') {
    const matches = embed?.matches ?? display.matches;
    const neutral = Boolean(coloring || (embed && (!embed.colors || embed.hideSeries)));
    function band(row: Symbol[], points: string, fill: string) {
      return h('polygon', { points, fill,
        class: neutral || !row.some(s => matches.has(s)) ? 'pt-band-muted' : undefined });
    }
    return h('td', { class: 'periodic-series', rowspan: 4 }, [
      embed ? null : h('span', { class: 'visually-hidden' }, 'Lanthanides 57–71 and actinides 89–103'),
      h('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, [
        band(series.Lanthanides, '0,0 100,52 100,75 0,23', familyColors.Lanthanide),
        band(series.Actinides, '0,25 100,77 100,100 0,48', familyColors.Actinide),
      ]),
    ]);
  }

  if (embed) return embed.tile(symbol);
  const { number, name, weight, shells } = elements[symbol];
  const painted = coloring?.[symbol];
  const formulas = !coloring && display.ionLabels ? ionsForElement(symbol).map(ion => ion.formula) : [];
  return h('td', [h('button', {
    type: 'button', class: ['periodic-tile', !coloring && !display.matches.has(symbol) && 'pt-dim'],
    'data-name': name, 'data-symbol': symbol,
    style: { backgroundColor: coloring ? (painted ?? blankColor) : display.color(symbol),
      color: coloring && painted ? paintTextColor(painted) : undefined },
    ...(coloring ? { 'aria-label': name + ', atomic number ' + number + ', ' + (painted ? colorName(painted) : 'uncolored') }
      : { 'aria-pressed': display.selected.includes(symbol), onDblclick: () => expand(symbol) }),
    onClick: (event: MouseEvent) => select(symbol, event),
  }, [
    h('span', { class: 'periodic-values' }, [
      h('span', { title: 'Atomic number' }, [
        h('span', { class: 'visually-hidden' }, 'Atomic number '), number,
      ]),
      h('span', { title: `Atomic weight: ${weight} u` }, [
        h('span', { class: 'visually-hidden' }, 'Atomic weight '), weight,
      ]),
    ]),
    formulas.length ? h('strong', { class: ['pt-tile-ions', formulas.length > 1 && 'pt-tile-ions-multiple'],
      title: 'Common monatomic ions: ' + formulas.join(', ') }, formulas.map(formula => h('span', { key: formula }, formula)))
      : h('strong', { title: `Electrons per shell: ${shells.join(', ')}` }, symbol),
    h('span', { class: 'periodic-name', title: name }, name),
    coloring ? h('span', { class: 'periodic-family' }, painted ? colorName(painted) : '')
      : h('span', { class: 'periodic-family', title: title(display.mode) + ': ' + label(symbol, display.mode) }, label(symbol, display.mode)),
  ])]);
}

const ElementGrid = defineComponent({
  name: 'ElementGrid',
  props: { embed: Object as PropType<GridEmbed>, coloring: Object as PropType<ColoringDisplay>, display: { type: Object as PropType<Display>, required: true } },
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
      (value, event) => emit('select', value, event), value => emit('expand', value), props.embed, props.coloring);
    function axisButton(kind: 'group' | 'period', index: number) {
      if (props.embed || props.coloring) return String(index);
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
            props.embed?.hideSeries ? 'Period ' + (index + 6) : name),
          ...row.map(renderCell),
        ])),
      ]),
    ]);
  },
});

export const PeriodicTable = defineComponent({
  name: 'PeriodicTable',
  props: { binding: Object as PropType<TableBinding> },
  setup(props) {
    const embed = props.binding ? useTableEmbed(() => props.binding!) : null;
    const navigation = props.binding?.config.navigation ?? true;
    const canvas = ref<HTMLElement | null>(null);
    const sheet = ref<HTMLElement | null>(null);
    const viewer = useViewer('Periodic Table', canvas, { x: 0, y: 0 }, positionTable);
    const { center, zoom } = viewer;
    const coloring = useColoring();
    const settingsOpen = ref(!window.matchMedia('(max-width: 830px)').matches);
    const settingsId = useId();
    const settingsToggle = ref<HTMLButtonElement | null>(null);
    const toggleSettings = () => { settingsOpen.value = !settingsOpen.value; };
    const explorer = useExplorer(symbol => {
      void nextTick(() => {
        const tile = sheet.value?.querySelector(`[data-symbol="${symbol}"]`)?.getBoundingClientRect();
        const area = visibleArea();
        if (!tile || !area) return;
        center.value = {
          x: center.value.x + (tile.left + tile.width / 2 - area.left - area.width / 2) * 100 / zoom.value,
          y: center.value.y + (tile.top + tile.height / 2 - area.top - area.height / 2) * 100 / zoom.value,
        };
      });
    }, () => viewer.viewport.value.width <= 680);
    let suppressClick = false;
    onMounted(() => { if (!embed && !settingsOpen.value) positionTable(true); });

    // The canvas stays fixed behind the details panel. Only explicit positioning
    // actions and focus navigation need to account for the covered edge.
    function visibleArea() {
      const bounds = canvas.value?.getBoundingClientRect();
      const panel = explorer.panelElement.value?.getBoundingClientRect();
      if (!bounds || !panel || explorer.expanded.value || explorer.mobileDetail.value || coloring.active.value) return bounds;
      if (panel.width >= bounds.width) {
        return new DOMRect(bounds.left, panel.top <= bounds.top ? panel.bottom : bounds.top,
          bounds.width, bounds.height - panel.height);
      }
      return new DOMRect(panel.left <= bounds.left ? panel.right : bounds.left, bounds.top,
        bounds.width - panel.width, bounds.height);
    }

    function positionTable(fitZoom: boolean) {
      const bounds = canvas.value?.getBoundingClientRect();
      const area = visibleArea();
      if (!bounds || !area || !sheet.value) return;
      if (fitZoom) {
        const scale = Math.min(area.width / sheet.value.offsetWidth, area.height / sheet.value.offsetHeight);
        zoom.value = Math.max(25, Math.min(100, Math.floor(scale * 100)));
      }
      center.value = {
        x: (bounds.left + bounds.width / 2 - area.left - area.width / 2) * 100 / zoom.value,
        y: (bounds.top + bounds.height / 2 - area.top - area.height / 2) * 100 / zoom.value,
      };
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
      const tile = !embed ? target.closest<HTMLButtonElement>('.periodic-tile') : null;
      const actions = viewer.viewActions('table');
      if (tile && coloring.active.value) {
        actions.unshift({ label: (coloring.brush.value === 'erase' ? 'Erase ' : 'Color ') + tile.dataset.name, run: () => tile.click() });
      } else if (tile) {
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
      const area = visibleArea();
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
      if (viewer.touchStart(event)) return;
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
        ref: canvas, inert: !embed && !coloring.active.value && (explorer.expanded.value || explorer.mobileDetail.value), role: 'group', tabindex: 0, 'aria-label': 'Periodic table viewer',
        class: ['viewer-canvas', 'periodic-table', !embed && coloring.active.value && 'pt-coloring', viewer.dragging.value && 'viewer-dragging'],
        ...(navigation ? {
          onWheel: wheel, onKeydown: keydown, onFocusin: revealFocus,
          onContextmenu: (event: MouseEvent) => {
            if (event.target instanceof HTMLInputElement) return;
            if (viewer.suppressGestureClick(event)) return;
            event.preventDefault();
            if (event.target instanceof Element) openMenu(event.target, event.clientX, event.clientY);
          },
          onPointerdown: pointerDown,
          onPointermove: (event: PointerEvent) => { if (!viewer.touchMove(event)) viewer.moveDrag(event); },
          onPointerup: (event: PointerEvent) => { if (!viewer.touchEnd(event)) endPointer(event); },
          onPointercancel: (event: PointerEvent) => { if (!viewer.touchEnd(event)) endPointer(event); },
          onLostpointercapture: endPointer,
          onDblclickCapture: viewer.suppressGestureClick,
          onClickCapture: (event: MouseEvent) => {
            if (viewer.suppressGestureClick(event)) return;
            if (suppressClick && event.detail > 0) {
              event.preventDefault();
              event.stopPropagation();
            }
          },
        } : {}),
      }, [
        h('div', { ref: sheet, class: 'periodic-sheet', style: navigation ? {
          transform: `translate(-50%, -50%) scale(${zoom.value / 100}) translate(${-center.value.x}px, ${-center.value.y}px)`,
        } : undefined }, [h(ElementGrid, {
          embed: embed && props.binding ? {
            tile: embed.tile, colors: props.binding.config.colors,
            hideSeries: Object.values(props.binding.config.masks).some(mask => mask.family),
            matches: new Set(props.binding.config.visible.filter(s =>
              !props.binding!.config.highlighted.length || props.binding!.config.highlighted.includes(s))),
          } : undefined,
          coloring: !embed && coloring.active.value ? coloring.painting.value : undefined,
          display: explorer.display.value,
          onSelect: (symbol: Symbol, event: MouseEvent) => {
            if (!embed && coloring.active.value) coloring.paint(symbol);
            else void explorer.click(symbol, event);
          }, onExpand: explorer.expand, onAxis: explorer.axis,
        })]),
      ]);
    }

    return () => {
      const actions = embed ? embed.controls() : [
        coloring.toggle(active => {
          if (active) {
            settingsOpen.value = true;
            viewer.expanded.value = false;
          }
        }),
        !viewer.expanded.value ? h('button', {
          ref: settingsToggle, type: 'button', class: 'quiet-button', 'aria-expanded': settingsOpen.value,
          'aria-controls': settingsId, onClick: toggleSettings,
        }, settingsOpen.value ? 'Hide settings' : 'Show settings') : null,
      ];
      const workspace = h('div', { class: ['pt-workspace', !embed && 'pt-explorer'] },
        [renderCanvas(), h(Transition, {
          name: 'pt-panel-motion',
          // A leaving panel stays mounted for its animation, but must not keep
          // focus or intercept input on the table underneath.
          onBeforeLeave: (element: Element) => {
            if (!(element instanceof HTMLElement)) return;
            const restoreFocus = element.contains(document.activeElement);
            element.inert = true;
            if (restoreFocus) void nextTick(() => {
              if (!explorer.panelElement.value &&
                  (!document.activeElement || document.activeElement === document.body || element.contains(document.activeElement))) {
                canvas.value?.focus({ preventScroll: true });
              }
            });
          },
        }, { default: () => embed ? embed.panel() : coloring.active.value ? null : explorer.panel() })]);
      if (embed && !navigation) return h('div', { class: 'pt-static' }, [...actions, workspace]);
      const frame = viewer.frame(embed ? title(embed.mode.value) : coloring.active.value ? 'Coloring mode' : '118 elements', actions, workspace,
        embed ? [h('span', { class: 'viewer-summary' }, 'Drag to pan · Pinch or scroll to zoom')]
          : coloring.active.value ? coloring.footer() : explorer.footer());
      if (embed) return frame;

      const [find, property, grouping, labels, legend, compare] = explorer.controls();
      const card = (title: string, children: (ReturnType<typeof h> | null)[]) => h('section', { class: 'fl-card' }, [h('h3', title), ...children]);
      return h('div', { class: 'fl-page pt-page' }, [
        h('div', { class: ['fl-workspace', 'fl-no-right', !settingsOpen.value && 'fl-no-left'] }, [
          settingsOpen.value ? h('aside', { id: settingsId, class: 'fl-sidebar fl-left pt-settings', tabindex: 0, 'aria-label': 'Periodic Table settings' },
            coloring.active.value ? [card('Coloring', coloring.controls())] : [
              card('Find', [find]),
              card('Display', [h('label', ['Tile labels', labels]), legend, compare]),
              card('Properties', [h('label', ['Color property', property]), h('label', ['Grouping', grouping]), explorer.referenceControl()]),
            ]) : null,
          h('section', { class: 'fl-center fa-center' }, [frame]),
        ]),
      ]);
    };
  },
});
