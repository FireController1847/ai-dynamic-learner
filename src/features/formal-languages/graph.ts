import { computed, defineComponent, h, onBeforeUnmount, onDeactivated, ref, watch, useId, type PropType } from 'vue';
import { WIDTH, HEIGHT, GRID, STATE_RADIUS, type GraphData, type Point } from './graph-model.ts';
import { available, snap } from './graph-editing.ts';
import { connections } from './geometry.ts';

export type GraphTool = 'select' | 'state' | 'final' | 'transition';
export type GraphSelection = { kind: 'state'; id: string } | { kind: 'edge'; from: string; to: string };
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
    graphLabel: { type: String, default: 'State graph' },
    tool: { type: String as PropType<GraphTool>, required: true },
    selection: { type: Object as PropType<GraphSelection | null>, default: null },
    source: { type: String as PropType<string | null>, default: null },
    active: { type: String as PropType<string | null>, default: null },
    activeEdge: { type: Object as PropType<{ from: string; to: string; symbol: string } | null>, default: null },
    incomplete: { type: Array as PropType<string[]>, required: true },
    recenter: { type: Number, default: 0 },
    locate: { type: Object as PropType<{ id: string; token: number } | null>, default: null },
  },
  emits: {
    background: (_point: Point) => true,
    state: (_id: string) => true,
    edge: (_from: string, _to: string) => true,
    move: (_id: string, _point: Point) => true,
  },
  setup(props, { emit }) {
    const uid = useId();
    const gridId = uid + '-grid';
    const arrowId = (tone: string) => uid + '-arrow-' + tone;
    const svg = ref<SVGSVGElement | null>(null);
    const center = ref<Point>({ x: WIDTH / 2, y: HEIGHT / 2 });
    const zoom = ref(100);
    const expanded = ref(false);
    const drag = ref<Drag | null>(null);
    const position = ref<{ id: string; point: Point } | null>(null);
    const states = computed(() => props.model.states.map(state =>
      state.id === position.value?.id ? { ...state, ...position.value.point } : state));
    const edges = computed(() => connections(states.value, props.model.transitions));
    const view = computed(() => {
      const w = VIEW_WIDTH * 100 / zoom.value, height = VIEW_HEIGHT * 100 / zoom.value;
      return { x: center.value.x - w / 2, y: center.value.y - height / 2, w, height };
    });
    function centerGraph() {
      if (!props.model.states.length) {
        center.value = { x: WIDTH / 2, y: HEIGHT / 2 }; zoom.value = 100; return;
      }
      const xs = props.model.states.map(state => state.x), ys = props.model.states.map(state => state.y);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      center.value = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
      zoom.value = Math.max(25, Math.min(100, Math.floor(Math.min(VIEW_WIDTH / (maxX - minX + 240),
        VIEW_HEIGHT / (maxY - minY + 240)) * 4) * 25));
    }
    centerGraph();
    watch(() => props.recenter, centerGraph);
    watch(() => props.locate, request => {
      const state = props.model.states.find(state => state.id === request?.id);
      if (state) center.value = { x: state.x, y: state.y };
    });
    function world(event: PointerEvent | WheelEvent): Point | null {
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
          if (d.state) emit('state', d.state);
          else if (d.start.x >= 0 && d.start.x <= WIDTH && d.start.y >= 0 && d.start.y <= HEIGHT)
            emit('background', d.start);
        }
      }
      position.value = null; drag.value = null;
      if (svg.value?.hasPointerCapture(event.pointerId)) svg.value.releasePointerCapture(event.pointerId);
    }
    function resetInteraction() {
      if (drag.value && svg.value?.hasPointerCapture(drag.value.pointer)) svg.value.releasePointerCapture(drag.value.pointer);
      drag.value = null; position.value = null; expanded.value = false;
    }
    onDeactivated(resetInteraction); onBeforeUnmount(resetInteraction);
    function keyState(event: KeyboardEvent, id: string) {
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
    return () => h('section', { class: ['fa-graph', expanded.value && 'fa-graph-expanded'],
      onKeydown: (event: KeyboardEvent) => { if (event.key === 'Escape' && expanded.value) expanded.value = false; } }, [
      h('div', { class: 'fa-graph-toolbar' }, [
        button('Center', centerGraph), button('−', () => changeZoom(zoom.value - 25), { 'aria-label': 'Zoom out' }),
        h('label', { class: 'fa-zoom' }, [
          h('span', zoom.value + '%'),
          h('input', { type: 'range', min: 25, max: 300, step: 25, value: zoom.value, 'aria-label': 'Graph zoom',
            onInput: (event: Event) => changeZoom(Number((event.target as HTMLInputElement).value)) }),
        ]),
        button('+', () => changeZoom(zoom.value + 25), { 'aria-label': 'Zoom in' }),
        button('100%', () => changeZoom(100), { title: 'Reset zoom' }),
        button(expanded.value ? 'Restore' : 'Expand', () => { expanded.value = !expanded.value; }),
      ]),
      h('svg', {
        ref: svg, class: ['fa-canvas', drag.value?.moved && 'fa-dragging', 'fa-tool-' + props.tool],
        viewBox: [view.value.x, view.value.y, view.value.w, view.value.height].join(' '),
        'aria-label': props.graphLabel, role: 'group',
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
          ...['normal', 'selected', 'active'].map(kind => h('marker', { id: arrowId(kind),
            viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, [
            h('path', { d: 'M 0 0 L 10 5 L 0 10 Z', fill: kind === 'normal' ? 'var(--text-secondary)' : 'var(--brand)' }),
          ])),
        ]),
        h('rect', { x: 0, y: 0, width: WIDTH, height: HEIGHT, fill: 'var(--surface-subtle)', stroke: 'var(--border-color)' }),
        h('rect', { x: 0, y: 0, width: WIDTH, height: HEIGHT, fill: 'url(#' + gridId + ')' }),
        ...edges.value.map(edge => {
          const picked = props.selection?.kind === 'edge' && props.selection.from === edge.from && props.selection.to === edge.to;
          const active = props.activeEdge?.from === edge.from && props.activeEdge.to === edge.to;
          const tone = active ? 'active' : picked ? 'selected' : 'normal';
          const from = states.value.find(s => s.id === edge.from), to = states.value.find(s => s.id === edge.to);
          const label = edge.symbols.map(symbol => symbol || 'Λ').join(', ');
          return h('g', { key: edge.from + ':' + edge.to, class: ['fa-edge', 'fa-edge-' + tone],
            'data-edge-from': edge.from, tabindex: 0, role: 'button',
            'aria-label': (from?.name ?? '') + ' to ' + (to?.name ?? '') + ' on ' + label,
            onClick: () => emit('edge', edge.from, edge.to),
            onKeydown: (event: KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); emit('edge', edge.from, edge.to); } },
          }, [
            h('path', { d: edge.path, class: 'fa-edge-hit' }),
            h('path', { d: edge.path, class: 'fa-edge-line', 'marker-end': 'url(#' + arrowId(tone) + ')' }),
            h('text', { x: edge.label.x, y: edge.label.y, class: 'fa-edge-label', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, label),
          ]);
        }),
        ...states.value.map(state => {
          const picked = props.selection?.kind === 'state' && props.selection.id === state.id;
          return h('g', { key: state.id, class: ['fa-state', picked && 'fa-state-selected', props.source === state.id && 'fa-state-source',
            props.active === state.id && 'fa-state-active'], transform: `translate(${state.x} ${state.y})`,
            'data-state': state.id, tabindex: 0, role: 'button',
            'aria-label': state.name + (props.starts.includes(state.id) ? ', start' : '') + (state.final ? ', final' : ''),
            onKeydown: (event: KeyboardEvent) => keyState(event, state.id),
          }, [
            props.starts.includes(state.id) ? h('path', { d: 'M -75 0 H -35', class: 'fa-edge-line', 'marker-end': 'url(#' + arrowId('normal') + ')' }) : null,
            props.incomplete.includes(state.id) ? h('circle', { r: STATE_RADIUS + 7, class: 'fa-incomplete-ring' }) : null,
            h('circle', { r: STATE_RADIUS, class: 'fa-state-circle' }),
            state.final ? h('circle', { r: STATE_RADIUS - 6, class: 'fa-final-ring' }) : null,
            h('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'fa-state-name' },
              state.name.length > 7 ? state.name.slice(0, 6) + '…' : state.name),
            h('text', { x: 0, y: STATE_RADIUS + 22, 'text-anchor': 'middle', class: 'fa-state-markers' },
              (props.starts.includes(state.id) ? '−' : '') + (state.final ? '+' : '')),
          ]);
        }),
      ]),
    ]);
  },
});
