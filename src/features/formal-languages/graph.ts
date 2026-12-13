import { computed, defineComponent, h, onBeforeUnmount, onActivated, onMounted, onDeactivated, ref, watch, useId, nextTick, type PropType } from 'vue';
import { WIDTH, HEIGHT, GRID, STATE_RADIUS, type GraphData, type Point, type Transition } from './graph-model.ts';
import { available, snap } from './graph-editing.ts';
import { connections } from './geometry.ts';

export type GraphTool = 'select' | 'state' | 'final' | 'transition';
export type GraphSelection = { kind: 'state'; id: string } | { kind: 'edge'; from: string; to: string };
export type GraphContextTarget = GraphSelection | { kind: 'background'; point: Point };
export interface NodePresentation { shape: 'circle' | 'oval' | 'diamond' | 'rectangle'; label: string; sublabel?: string }
export interface GraphContextAction { label: string; run: () => void; disabled?: boolean }
const VIEW_WIDTH = 960, VIEW_HEIGHT = 640;
type Drag = {
  pointer: number; state: string | null; start: Point; screen: Point; center: Point;
  scale: number; original: Point | null; moved: boolean;
};

export const AutomataGraph = defineComponent({
  name: 'AutomataGraph',
  props: {
    model: { type: Object as PropType<GraphData>, required: true },
    starts: { type: Array as PropType<readonly string[]>, required: true },
    contextActions: { type: Function as PropType<(target: GraphContextTarget) => GraphContextAction[]>, required: true },
    issueCount: { type: Number, default: 0 },
    toolsVisible: { type: Boolean, default: true },
    detailsVisible: { type: Boolean, default: true },
    footerText: { type: String, default: '' },
    footerError: { type: Boolean, default: false },
    nodePresentation: { type: Function as PropType<(id: string) => NodePresentation>, default: undefined },
    edgeLabel: { type: Function as PropType<(symbol: string) => string>, default: undefined },
    graphLabel: { type: String, default: 'State graph' },
    tool: { type: String as PropType<GraphTool>, required: true },
    selection: { type: Object as PropType<GraphSelection | null>, default: null },
    source: { type: String as PropType<string | null>, default: null },
    active: { type: String as PropType<string | null>, default: null },
    activeEdge: { type: Object as PropType<Transition | null>, default: null },
    traceIndex: { type: Number, default: 0 },
    visitedStates: { type: Array as PropType<readonly string[]>, default: () => [] },
    traversedEdges: { type: Array as PropType<readonly Transition[]>, default: () => [] },
    incomplete: { type: Array as PropType<string[]>, required: true },
    recenter: { type: Number, default: 0 },
    locate: { type: Object as PropType<{ id: string; token: number } | null>, default: null },
  },
  emits: {
    background: (_point: Point) => true,
    state: (_id: string) => true,
    edge: (_from: string, _to: string) => true,
    move: (_id: string, _point: Point) => true,
    properties: (_selection: GraphSelection) => true,
    check: () => true,
    table: () => true,
    toggleTools: () => true,
    toggleDetails: () => true,
  },
  setup(props, { emit }) {
    const uid = useId();
    const gridId = uid + '-grid';
    const arrowId = (tone: string) => uid + '-arrow-' + tone;
    const svg = ref<SVGSVGElement | null>(null);
    const viewport = ref({ width: VIEW_WIDTH, height: VIEW_HEIGHT });
    let observer: ResizeObserver | undefined, initialFit = true;
    const center = ref<Point>({ x: WIDTH / 2, y: HEIGHT / 2 });
    const zoom = ref(100);
    const motionStep = ref(-1);
    watch(() => props.traceIndex, (current, previous) => { motionStep.value = current === previous + 1 ? current : -1; });
    const visited = computed(() => new Set(props.visitedStates));
    const traversed = computed(() => new Set(props.traversedEdges.map(edge => JSON.stringify([edge.from,edge.to]))));
    const expanded = ref(false);
    const section = ref<HTMLElement | null>(null);
    const menuElement = ref<HTMLElement | null>(null);
    const menu = ref<{ x: number; y: number; actions: GraphContextAction[] } | null>(null);
    let menuFocus: HTMLElement | SVGElement | null = null;
    let lastStateClick: { id: string; time: number } | null = null;
    function closeMenu(restore = true) {
      menu.value = null;
      if (restore) void nextTick(() => menuFocus?.isConnected && menuFocus.focus());
    }
    function openMenu(target: GraphContextTarget, x: number, y: number, focus: Element | null) {
      const actions = props.contextActions(target);
      if (target.kind === 'background') actions.push({ label: 'Center graph', run: centerGraph }, { label: 'Reset zoom', run: () => changeZoom(100) });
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
    function targetAt(element: Element | null): GraphSelection | null {
      const state = element?.closest('[data-state]');
      const id = state?.getAttribute('data-state');
      if (id) return { kind: 'state', id };
      const edge = element?.closest('[data-edge-from]');
      const from = edge?.getAttribute('data-edge-from'), to = edge?.getAttribute('data-edge-to');
      return from && to ? { kind: 'edge', from, to } : null;
    }
    function contextMenu(event: MouseEvent) {
      event.preventDefault();
      const element = event.target instanceof Element ? event.target : null;
      const target = targetAt(element);
      if (target) openMenu(target, event.clientX, event.clientY, element?.closest('[data-state],[data-edge-from]') ?? null);
      else {
        const point = world(event);
        if (point) openMenu({ kind: 'background', point }, event.clientX, event.clientY, svg.value);
      }
    }
    function contextKey(event: KeyboardEvent, target: GraphSelection): boolean {
      if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return false;
      event.preventDefault(); event.stopPropagation();
      const element = event.currentTarget instanceof Element ? event.currentTarget : null;
      const rect = element?.getBoundingClientRect();
      if (rect) openMenu(target, rect.left + rect.width / 2, rect.top + rect.height / 2, element);
      return true;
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
    const drag = ref<Drag | null>(null);
    const position = ref<{ id: string; point: Point } | null>(null);
    const states = computed(() => props.model.states.map(state =>
      state.id === position.value?.id ? { ...state, ...position.value.point } : state));
    const edges = computed(() => connections(states.value, props.model.transitions, id => props.nodePresentation?.(id).shape ?? 'circle'));
    const view = computed(() => {
      const w = viewport.value.width * 100 / zoom.value, height = viewport.value.height * 100 / zoom.value;
      return { x: center.value.x - w / 2, y: center.value.y - height / 2, w, height };
    });
    function centerGraph() {
      if (!props.model.states.length) {
        center.value = { x: WIDTH / 2, y: HEIGHT / 2 }; zoom.value = 100; return;
      }
      const xs = props.model.states.flatMap(state => [state.x - (props.starts.includes(state.id) ? 80 : 38), state.x + 38]);
      const ys = props.model.states.flatMap(state => [state.y - 38, state.y + 54]);
      for (const edge of edges.value) {
        const points = edge.path.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
        for (let i = 0; i + 1 < points.length; i += 2) { xs.push(points[i]!); ys.push(points[i + 1]!); }
        const width = edge.symbols.map(symbol => props.edgeLabel ? props.edgeLabel(symbol) : symbol || 'Λ').join(', ').length * 9 / 2 + 10;
        xs.push(edge.label.x - width, edge.label.x + width); ys.push(edge.label.y - 14, edge.label.y + 14);
      }
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      center.value = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
      zoom.value = Math.max(25, Math.min(100, Math.floor(Math.min(viewport.value.width / (maxX - minX + 96),
        viewport.value.height / (maxY - minY + 96)) * 4) * 25));
    }
    centerGraph();
    function observeViewport() {
      if (observer || !svg.value) return;
      observer = new ResizeObserver(() => {
        // Use the CSS viewport, not the SVG content's bounding box.
        const width = svg.value?.clientWidth ?? 0, height = svg.value?.clientHeight ?? 0;
        if (width <= 0 || height <= 0) return;
        viewport.value = { width, height };
        if (initialFit) { initialFit = false; centerGraph(); }
      });
      observer.observe(svg.value);
    }
    onMounted(observeViewport); onActivated(observeViewport);
    function stopObserving() { observer?.disconnect(); observer = undefined; }
    onDeactivated(stopObserving); onBeforeUnmount(stopObserving);
    watch(() => props.recenter, centerGraph);
    watch(() => props.locate, request => {
      const state = props.model.states.find(state => state.id === request?.id);
      if (state) center.value = { x: state.x, y: state.y };
    });
    function world(event: MouseEvent | WheelEvent): Point | null {
      const matrix = svg.value?.getScreenCTM();
      if (!matrix) return null;
      const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      return { x: p.x, y: p.y };
    }
    function changeZoom(next: number, anchor?: Point | null) {
      const clamped = Math.max(25, Math.min(300, next));
      if (anchor) {
        const ratio = zoom.value / clamped;
        center.value = { x: anchor.x + (center.value.x - anchor.x) * ratio,
          y: anchor.y + (center.value.y - anchor.y) * ratio };
      }
      zoom.value = clamped;
    }
    function pointerDown(event: PointerEvent) {
      if (event.button !== 0 || !event.isPrimary) return;
      const target = event.target instanceof Element ? event.target : null;
      const edge = target?.closest('[data-edge-from]');
      if (edge) return;
      const id = target?.closest('[data-state]')?.getAttribute('data-state') ?? null;
      const point = world(event), matrix = svg.value?.getScreenCTM();
      if (!point || !matrix) return;
      const state = props.model.states.find(state => state.id === id);
      drag.value = { pointer: event.pointerId, state: id, start: point,
        screen: { x: event.clientX, y: event.clientY }, center: { ...center.value },
        scale: Math.hypot(matrix.a, matrix.b), original: state ? { x: state.x, y: state.y } : null, moved: false };
      svg.value?.setPointerCapture(event.pointerId);
    }
    function pointerMove(event: PointerEvent) {
      const d = drag.value;
      if (!d || d.pointer !== event.pointerId) return;
      const dx = event.clientX - d.screen.x, dy = event.clientY - d.screen.y;
      if (!d.moved && Math.hypot(dx, dy) < 5) return;
      d.moved = true;
      if (d.state && d.original && props.tool === 'select') {
        const point = snap({ x: d.original.x + dx / d.scale, y: d.original.y + dy / d.scale });
        if (available(props.model, point, d.state)) position.value = { id: d.state, point };
      } else if (!d.state) {
        center.value = { x: d.center.x - dx / d.scale, y: d.center.y - dy / d.scale };
      }
    }
    function endPointer(event: PointerEvent, cancelled = false) {
      const d = drag.value;
      if (!d || d.pointer !== event.pointerId) return;
      if (!cancelled) {
        if (d.moved && position.value) emit('move', position.value.id, position.value.point);
        else if (!d.moved) {
          if (d.state) {
            const now = performance.now();
            if (props.tool === 'select' && lastStateClick?.id === d.state && now - lastStateClick.time < 350) {
              lastStateClick = null; emit('properties', { kind: 'state', id: d.state });
            } else { lastStateClick = { id: d.state, time: now }; emit('state', d.state); }
          }
          else if (d.start.x >= 0 && d.start.x <= WIDTH && d.start.y >= 0 && d.start.y <= HEIGHT)
            emit('background', d.start);
        }
      }
      position.value = null; drag.value = null;
      if (svg.value?.hasPointerCapture(event.pointerId)) svg.value.releasePointerCapture(event.pointerId);
    }
    function resetInteraction() {
      if (drag.value && svg.value?.hasPointerCapture(drag.value.pointer)) svg.value.releasePointerCapture(drag.value.pointer);
      drag.value = null; position.value = null; expanded.value = false; closeMenu(false); lastStateClick = null;
    }
    onDeactivated(resetInteraction); onBeforeUnmount(resetInteraction);
    function keyState(event: KeyboardEvent, id: string) {
      if (contextKey(event, { kind: 'state', id })) return;
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); emit('state', id); return; }
      const offsets: Record<string, Point> = { ArrowLeft: { x: -GRID, y: 0 }, ArrowRight: { x: GRID, y: 0 },
        ArrowUp: { x: 0, y: -GRID }, ArrowDown: { x: 0, y: GRID } };
      const offset = offsets[event.key], state = props.model.states.find(s => s.id === id);
      if (offset && state && props.tool === 'select') {
        event.preventDefault(); emit('move', id, { x: state.x + offset.x, y: state.y + offset.y });
      }
    }
    const button = (label: string, action: () => void, extra: Record<string, unknown> = {}) =>
      h('button', { type: 'button', class: 'quiet-button', onClick: action, ...extra }, label);
    return () => h('section', { ref: section, class: ['fa-graph', expanded.value && 'fa-graph-expanded'],
      onKeydown: (event: KeyboardEvent) => {
        if (event.key === 'Escape' && expanded.value && !menu.value) { event.stopPropagation(); expanded.value = false; }
      } }, [
      expanded.value ? h('button', { type: 'button', tabindex: -1, class: 'fa-expanded-backdrop', 'aria-label': 'Restore graph', onClick: () => { expanded.value = false; } }) : null,
      h('div', { class: 'fl-header' }, [
        h('div', { class: 'fl-header-info' }, [h('strong', 'Graph'), h('span', { class: 'fl-muted' }, props.model.states.length + ' states · ' + props.model.transitions.length + ' transitions')]),
        h('div', { class: 'fl-header-actions' }, [
          button(props.issueCount ? '⚠ Check graph' : '✓ Valid', () => emit('check'), { class: ['quiet-button', props.issueCount ? 'fa-error' : 'fa-success'], title: props.issueCount ? props.issueCount + ' structural issue(s)' : 'All structural checks pass' }),
          button('Table', () => emit('table')),
          !expanded.value ? button(props.toolsVisible ? 'Hide tools' : 'Show tools', () => emit('toggleTools'), { 'aria-expanded': props.toolsVisible }) : null,
          !expanded.value ? button(props.detailsVisible ? 'Hide details' : 'Show details', () => emit('toggleDetails'), { 'aria-expanded': props.detailsVisible }) : null,
        ]),
      ]),
      h('div', { class: 'fa-graph-toolbar' }, [
        button('Center', centerGraph), button('−', () => changeZoom(zoom.value - 25), { 'aria-label': 'Zoom out' }),
        h('label', { class: 'fa-zoom' }, [
          h('span', zoom.value + '%'),
          h('input', { type: 'range', min: 25, max: 300, step: 25, value: zoom.value, 'aria-label': 'Graph zoom',
            onInput: (event: Event) => changeZoom(Number((event.target as HTMLInputElement).value)) }),
        ]),
        button('+', () => changeZoom(zoom.value + 25), { 'aria-label': 'Zoom in' }),
        button('100%', () => changeZoom(100), { title: 'Reset zoom' }),
        button(expanded.value ? 'Restore' : 'Expand', () => { expanded.value = !expanded.value; }, { class: 'quiet-button fa-expand' }),
      ]),
      h('svg', {
        ref: svg, class: ['fa-canvas', drag.value?.moved && 'fa-dragging', 'fa-tool-' + props.tool],
        viewBox: [view.value.x, view.value.y, view.value.w, view.value.height].join(' '),
        'aria-label': props.graphLabel, role: 'group', tabindex: 0, onContextmenu: contextMenu,
        onKeydown: (event: KeyboardEvent) => {
          if (event.target !== svg.value || (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10'))) return;
          event.preventDefault(); const rect = svg.value?.getBoundingClientRect();
          if (rect) openMenu({ kind: 'background', point: center.value }, rect.left + rect.width / 2, rect.top + rect.height / 2, svg.value);
        },
        onPointerdown: pointerDown, onPointermove: pointerMove,
        onPointerup: (event: PointerEvent) => endPointer(event),
        onPointercancel: (event: PointerEvent) => endPointer(event, true),
        onLostpointercapture: (event: PointerEvent) => endPointer(event, true),
        onWheel: (event: WheelEvent) => {
          if (event.ctrlKey || event.metaKey) return;
          event.preventDefault(); if (!drag.value && event.deltaY) changeZoom(zoom.value + (event.deltaY < 0 ? 25 : -25), world(event));
        },
      }, [
        h('defs', [
          h('pattern', { id: gridId, width: GRID, height: GRID, patternUnits: 'userSpaceOnUse' }, [
            h('circle', { cx: GRID / 2, cy: GRID / 2, r: 1.4, fill: 'var(--control-border)' }),
          ]),
          ...['normal', 'selected', 'active', 'visited'].map(kind => h('marker', { id: arrowId(kind),
            viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, [
            h('path', { d: 'M 0 0 L 10 5 L 0 10 Z', fill: kind === 'normal' ? 'var(--text-secondary)' : 'var(--brand)', opacity: kind === 'visited' ? .6 : 1 }),
          ])),
        ]),
        h('rect', { x: 0, y: 0, width: WIDTH, height: HEIGHT, fill: 'var(--surface-subtle)', stroke: 'var(--border-color)' }),
        h('rect', { x: 0, y: 0, width: WIDTH, height: HEIGHT, fill: 'url(#' + gridId + ')' }),
        ...edges.value.map(edge => {
          const picked = props.selection?.kind === 'edge' && props.selection.from === edge.from && props.selection.to === edge.to;
          const active = props.activeEdge?.from === edge.from && props.activeEdge.to === edge.to;
          const tone = active ? 'active' : picked ? 'selected' : traversed.value.has(JSON.stringify([edge.from,edge.to])) ? 'visited' : 'normal';
          const from = states.value.find(s => s.id === edge.from), to = states.value.find(s => s.id === edge.to);
          const label = edge.symbols.map(symbol => props.edgeLabel ? props.edgeLabel(symbol) : symbol || 'Λ').filter(Boolean).join(', ');
          return h('g', { key: edge.from + ':' + edge.to, class: ['fa-edge', 'fa-edge-' + tone],
            'data-edge-from': edge.from, 'data-edge-to': edge.to, tabindex: 0, role: 'button',
            'aria-label': (from?.name ?? '') + ' to ' + (to?.name ?? '') + ' on ' + label,
            onClick: () => emit('edge', edge.from, edge.to),
            onDblclick: () => emit('properties', { kind: 'edge', from: edge.from, to: edge.to }),
            onKeydown: (event: KeyboardEvent) => { if (contextKey(event, { kind: 'edge', from: edge.from, to: edge.to })) return; if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); emit('edge', edge.from, edge.to); } },
          }, [
            h('path', { d: edge.path, class: 'fa-edge-hit' }),
            h('path', { d: edge.path, class: 'fa-edge-line', 'marker-end': 'url(#' + arrowId(tone) + ')' }),
            active && motionStep.value === props.traceIndex ? h('path', { key: 'sweep-'+props.traceIndex, d: edge.path, pathLength: 1, class: 'fa-trace-sweep', 'aria-hidden': 'true' }) : null,
            h('text', { x: edge.label.x, y: edge.label.y, class: 'fa-edge-label', 'text-anchor': 'middle', 'dominant-baseline': 'central' },
              edge.symbols.filter(symbol=>!props.edgeLabel||props.edgeLabel(symbol)).flatMap((symbol,index)=>[
                index ? h('tspan',{class:'fa-edge-separator'},', ') : null,
                h('tspan',{class:active&&props.activeEdge?.symbol===symbol?'fa-label-active':undefined},props.edgeLabel?props.edgeLabel(symbol):symbol||'Λ'),
              ])),
          ]);
        }),
        ...states.value.map(state => {
          const presentation = props.nodePresentation?.(state.id);
          const picked = props.selection?.kind === 'state' && props.selection.id === state.id;
          return h('g', { key: state.id, class: ['fa-state', picked && 'fa-state-selected', props.source === state.id && 'fa-state-source',
            props.active === state.id && 'fa-state-active', visited.value.has(state.id) && 'fa-state-visited'], transform: `translate(${state.x} ${state.y})`,
            'data-state': state.id, tabindex: 0, role: 'button',
            'aria-label': (presentation?.label ?? state.name) + (props.starts.includes(state.id) ? ', start' : '') + (state.final ? ', final' : ''),
            onKeydown: (event: KeyboardEvent) => keyState(event, state.id),
          }, [
            !presentation && props.starts.includes(state.id) ? h('path', { d: 'M -75 0 H -35', class: 'fa-edge-line', 'marker-end': 'url(#' + arrowId('normal') + ')' }) : null,
            props.incomplete.includes(state.id) ? h('circle', { r: STATE_RADIUS + 7, class: 'fa-incomplete-ring' }) : null,
            presentation?.shape === 'diamond' ? h('path', { d: 'M0 -30 L45 0 L0 30 L-45 0 Z', class: 'fa-state-circle' }) :
              presentation?.shape === 'rectangle' ? h('rect', { x: -43, y: -27, width: 86, height: 54, rx: 3, class: 'fa-state-circle' }) :
              presentation?.shape === 'oval' ? h('ellipse', { rx: 45, ry: 25, class: 'fa-state-circle' }) :
              h('circle', { r: STATE_RADIUS, class: 'fa-state-circle' }),
            props.incomplete.includes(state.id) ? h('text', { x: STATE_RADIUS + 12, y: -STATE_RADIUS - 7, class: 'fa-incomplete-marker' }, '!') : null,
            !presentation && state.final ? h('circle', { r: STATE_RADIUS - 6, class: 'fa-final-ring' }) : null,
            props.active === state.id && motionStep.value === props.traceIndex ? h('circle', { key: 'arrival-'+props.traceIndex, r: presentation ? 49 : STATE_RADIUS+6, class: 'fa-trace-arrival', 'aria-hidden': 'true' }) : null,
            h('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'fa-state-name' },
              presentation ? presentation.label : state.name.length > 7 ? state.name.slice(0, 6) + '…' : state.name),
            h('text', { x: 0, y: STATE_RADIUS + 22, 'text-anchor': 'middle', class: 'fa-state-markers' },
              presentation ? presentation.sublabel ?? '' : (props.starts.includes(state.id) ? '−' : '') + (state.final ? '+' : '')),
          ]);
        }),
      ]),
      h('div', { class: 'fl-footer' }, [
        h('span', { class: props.footerError ? 'fa-error' : 'fl-muted', role: props.footerError ? 'alert' : undefined }, props.footerText),
        button('Properties', () => { if (props.selection) emit('properties', props.selection); }, { disabled: !props.selection }),
      ]),
      menu.value ? h('div', { class: 'fa-context-layer', onPointerdown: (event: PointerEvent) => { if (event.target === event.currentTarget) closeMenu(); }, onContextmenu: (event: MouseEvent) => { event.preventDefault(); closeMenu(); } }, [
        h('div', { ref: menuElement, class: 'fa-context-menu', role: 'menu', 'aria-label': 'Graph context actions',
          style: { left: menu.value.x + 'px', top: menu.value.y + 'px' }, onKeydown: menuKey },
          menu.value.actions.map(action => h('button', { type: 'button', role: 'menuitem', disabled: action.disabled,
            onClick: () => { const focus = menuFocus; closeMenu(false); if (focus?.isConnected) focus.focus(); action.run(); } }, action.label))),
      ]) : null,
    ]);
  },
});
