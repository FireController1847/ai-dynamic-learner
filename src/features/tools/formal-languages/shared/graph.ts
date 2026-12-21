import { useViewer, type ViewerAction } from '../../../../components/viewer/use-viewer.ts';
import { Icon } from '../../../../components/icon.ts';
import { computed, defineComponent, h, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch, useId, type PropType } from 'vue';
import { WIDTH, HEIGHT, GRID, STATE_RADIUS, type GraphData, type Point, type Transition } from './graph-model.ts';
import { available, snap } from './graph-editing.ts';
import { connections } from './geometry.ts';

export type GraphTool = 'select' | 'state' | 'final' | 'transition';
export type GraphSelection = { kind: 'state'; id: string } | { kind: 'edge'; from: string; to: string };
export type GraphContextTarget = GraphSelection | { kind: 'background'; point: Point };
export interface NodePresentation { shape: 'circle' | 'oval' | 'diamond' | 'rectangle'; label: string; value?: string; sublabel?: string }
export type GraphContextAction = ViewerAction;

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
    stackEdgeLabels: { type: Boolean, default: false },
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
    canUndo: { type: Boolean, default: false },
    canRedo: { type: Boolean, default: false },
  },
  emits: {
    background: (_point: Point) => true,
    state: (_id: string) => true,
    edge: (_from: string, _to: string) => true,
    move: (_id: string, _point: Point) => true,
    properties: (_selection: GraphSelection) => true,
    delete: (_selection: GraphSelection) => true,
    undo: () => true,
    redo: () => true,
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
    const viewer = useViewer('Graph', svg, { x: WIDTH / 2, y: HEIGHT / 2 }, positionGraph);
    const { viewport, center, zoom, expanded, button } = viewer;
    const motionStep = ref(-1);
    watch(() => props.traceIndex, (current, previous) => { motionStep.value = current === previous + 1 ? current : -1; });
    const visited = computed(() => new Set(props.visitedStates));
    const traversed = computed(() => new Set(props.traversedEdges.map(edge => JSON.stringify([edge.from,edge.to]))));
    let lastStateClick: { id: string; time: number } | null = null;
    function openMenu(target: GraphContextTarget, x: number, y: number, focus: Element | null) {
      const actions = props.contextActions(target);
      if (target.kind === 'background') actions.push(...viewer.viewActions('graph'));
      viewer.openMenu(actions, x, y, focus);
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
      if (viewer.suppressGestureClick(event)) return;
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
    let drag: { state: string | null; original: Point | null; start: Point } | null = null;
    const position = ref<{ id: string; point: Point } | null>(null);
    const states = computed(() => props.model.states.map(state =>
      state.id === position.value?.id ? { ...state, ...position.value.point } : state));
    const edges = computed(() => connections(
      states.value,
      props.model.transitions,
      id => props.nodePresentation?.(id).shape ?? 'circle',
      { labelText: props.edgeLabel, stackLabels: props.stackEdgeLabels },
    ));
    const view = computed(() => {
      const w = viewport.value.width * 100 / zoom.value, height = viewport.value.height * 100 / zoom.value;
      return { x: center.value.x - w / 2, y: center.value.y - height / 2, w, height };
    });
    function positionGraph(fitZoom: boolean) {
      if (!props.model.states.length) {
        center.value = { x: WIDTH / 2, y: HEIGHT / 2 };
        if (fitZoom) zoom.value = 100;
        return;
      }
      const xs = props.model.states.flatMap(state => [state.x - (props.starts.includes(state.id) ? 80 : 38), state.x + 38]);
      const ys = props.model.states.flatMap(state => [state.y - 38, state.y + 54]);
      for (const edge of edges.value) {
        const points = edge.path.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
        for (let i = 0; i + 1 < points.length; i += 2) { xs.push(points[i]!); ys.push(points[i + 1]!); }
        const labels = edge.symbols.map(symbol => props.edgeLabel ? props.edgeLabel(symbol) : symbol || 'Λ').filter(Boolean);
        const width = props.stackEdgeLabels
          ? Math.max(0, ...labels.map(text => text.length)) * 9 / 2 + 10
          : labels.join(', ').length * 9 / 2 + 10;
        if (props.stackEdgeLabels && labels.length > 1) {
          const lineHeight = 20;
          const span = (labels.length - 1) * lineHeight;
          const selfState = edge.from === edge.to ? states.value.find(state => state.id === edge.from) : undefined;
          const minY = selfState
            ? (edge.label.y >= selfState.y ? edge.label.y - 12 : edge.label.y - span - 12)
            : edge.label.y - span / 2 - 12;
          const maxY = selfState
            ? (edge.label.y >= selfState.y ? edge.label.y + span + 12 : edge.label.y + 12)
            : edge.label.y + span / 2 + 12;
          xs.push(edge.label.x - width, edge.label.x + width);
          ys.push(minY, maxY);
        } else {
          xs.push(edge.label.x - width, edge.label.x + width);
          ys.push(edge.label.y - 14, edge.label.y + 14);
        }
      }
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      center.value = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
      if (!fitZoom) return;
      zoom.value = Math.max(25, Math.min(100, Math.floor(Math.min(viewport.value.width / (maxX - minX + 96),
        viewport.value.height / (maxY - minY + 96)) * 4) * 25));
    }
    positionGraph(false);
    watch(() => props.recenter, () => positionGraph(true));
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
    function pointerDown(event: PointerEvent) {
      if (viewer.touchStart(event, resetInteraction)) return;
      if (event.button !== 0 || !event.isPrimary) return;
      const target = event.target instanceof Element ? event.target : null;
      const edge = target?.closest('[data-edge-from]');
      if (edge) return;
      const id = target?.closest('[data-state]')?.getAttribute('data-state') ?? null;
      const point = world(event), canvas = svg.value, matrix = canvas?.getScreenCTM();
      if (!point || !canvas || !matrix) return;
      const state = props.model.states.find(state => state.id === id);
      drag = { state: id, start: point, original: state ? { x: state.x, y: state.y } : null };
      viewer.beginDrag(event, canvas, Math.hypot(matrix.a, matrix.b));
    }
    function pointerMove(event: PointerEvent) {
      if (viewer.touchMove(event)) return;
      const d = drag;
      viewer.moveDrag(event, d?.state ? (dx, dy) => {
        if (!d.state || !d.original || props.tool !== 'select') return;
        const point = snap({ x: d.original.x + dx, y: d.original.y + dy });
        if (available(props.model, point, d.state)) position.value = { id: d.state, point };
      } : undefined);
    }
    function endPointer(event: PointerEvent, cancelled = false) {
      const result = viewer.endDrag(event);
      if (!result || !drag) return;
      const d = { ...drag, ...result };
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
      position.value = null; drag = null;
    }
    function resetInteraction() {
      drag = null; position.value = null; lastStateClick = null;
    }
    onDeactivated(resetInteraction); onBeforeUnmount(resetInteraction);
    function deleteKey(event: KeyboardEvent, target: GraphSelection | null): boolean {
      if (!target || event.altKey || event.ctrlKey || event.metaKey) return false;
      if (event.key !== 'Delete' && event.key !== 'Backspace') return false;
      event.preventDefault(); event.stopPropagation();
      emit('delete', target);
      return true;
    }
    function historyKey(event: KeyboardEvent): boolean {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return false;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault(); event.stopPropagation();
        if (props.canUndo) emit('undo');
        return true;
      }
      if ((key === 'r' && !event.shiftKey) || (key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey)) {
        event.preventDefault(); event.stopPropagation();
        if (props.canRedo) emit('redo');
        return true;
      }
      return false;
    }
    function globalHistoryKey(event: KeyboardEvent) {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      historyKey(event);
    }
    function bindHistory() { window.addEventListener('keydown', globalHistoryKey, true); }
    function unbindHistory() { window.removeEventListener('keydown', globalHistoryKey, true); }
    onMounted(bindHistory); onActivated(bindHistory);
    onDeactivated(unbindHistory); onBeforeUnmount(unbindHistory);
    function keyState(event: KeyboardEvent, id: string) {
      if (contextKey(event, { kind: 'state', id })) return;
      if (historyKey(event)) return;
      if (deleteKey(event, { kind: 'state', id })) return;
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); emit('state', id); return; }
      const offsets: Record<string, Point> = { ArrowLeft: { x: -GRID, y: 0 }, ArrowRight: { x: GRID, y: 0 },
        ArrowUp: { x: 0, y: -GRID }, ArrowDown: { x: 0, y: GRID } };
      const offset = offsets[event.key], state = props.model.states.find(s => s.id === id);
      if (offset && state && props.tool === 'select') {
        event.preventDefault(); emit('move', id, { x: state.x + offset.x, y: state.y + offset.y });
      }
    }
    return () => viewer.frame(
      props.model.states.length + ' states · ' + props.model.transitions.length + ' transitions',
      [
        button(props.issueCount ? '⚠ Check graph' : '✓ Valid', () => emit('check'), { class: ['quiet-button', props.issueCount ? 'fa-error' : 'fa-success'], title: props.issueCount ? props.issueCount + ' structural issue(s)' : 'All structural checks pass' }),
        button('Table', () => emit('table')),
        !expanded.value ? button(props.toolsVisible ? 'Hide tools' : 'Show tools', () => emit('toggleTools'), { 'aria-expanded': props.toolsVisible }) : null,
        !expanded.value ? button(props.detailsVisible ? 'Hide details' : 'Show details', () => emit('toggleDetails'), { 'aria-expanded': props.detailsVisible }) : null,
      ],
      h('svg', {
        ref: svg, class: ['viewer-canvas', viewer.dragging.value && 'viewer-dragging', 'fa-tool-' + props.tool],
        viewBox: [view.value.x, view.value.y, view.value.w, view.value.height].join(' '),
        'aria-label': props.graphLabel, role: 'group', tabindex: 0, onContextmenu: contextMenu,
        onKeydown: (event: KeyboardEvent) => {
          if (historyKey(event)) return;
          if (event.target !== svg.value) return;
          if (deleteKey(event, props.selection)) return;
          if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
          event.preventDefault(); const rect = svg.value?.getBoundingClientRect();
          if (rect) openMenu({ kind: 'background', point: center.value }, rect.left + rect.width / 2, rect.top + rect.height / 2, svg.value);
        },
        onPointerdown: pointerDown, onPointermove: pointerMove,
        onPointerup: (event: PointerEvent) => { if (!viewer.touchEnd(event)) endPointer(event); },
        onPointercancel: (event: PointerEvent) => { if (!viewer.touchEnd(event)) endPointer(event, true); },
        onClickCapture: viewer.suppressGestureClick, onDblclickCapture: viewer.suppressGestureClick,
        onLostpointercapture: (event: PointerEvent) => endPointer(event, true),
        onWheel: (event: WheelEvent) => viewer.wheel(event, world(event)),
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
            onKeydown: (event: KeyboardEvent) => { if (contextKey(event, { kind: 'edge', from: edge.from, to: edge.to }) || historyKey(event) || deleteKey(event, { kind: 'edge', from: edge.from, to: edge.to })) return; if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); emit('edge', edge.from, edge.to); } },
          }, [
            h('path', { d: edge.path, class: 'fa-edge-hit' }),
            h('path', { d: edge.path, class: 'fa-edge-line', 'marker-end': 'url(#' + arrowId(tone) + ')' }),
            active && motionStep.value === props.traceIndex ? h('path', { key: 'sweep-'+props.traceIndex, d: edge.path, pathLength: 1, class: 'fa-trace-sweep', 'aria-hidden': 'true' }) : null,
            (() => {
              const visibleSymbols = edge.symbols.filter(symbol => !props.edgeLabel || props.edgeLabel(symbol));
              const lineHeight = 20;
              const span = (visibleSymbols.length - 1) * lineHeight;
              const selfState = edge.from === edge.to ? from : undefined;
              const startY = selfState
                ? (edge.label.y >= selfState.y ? edge.label.y + 4 : edge.label.y - span - 4)
                : edge.label.y - span / 2;
              if (props.stackEdgeLabels && visibleSymbols.length > 1) {
                return h('text', { x: edge.label.x, y: edge.label.y, class: 'fa-edge-label', 'text-anchor': 'middle', 'dominant-baseline': 'central' },
                  visibleSymbols.map((symbol, index) => h('tspan', {
                    x: edge.label.x,
                    y: startY + index * lineHeight,
                    class: active && props.activeEdge?.symbol === symbol ? 'fa-label-active' : undefined,
                  }, props.edgeLabel ? props.edgeLabel(symbol) : symbol || 'Λ')));
              }
              return h('text', { x: edge.label.x, y: edge.label.y, class: 'fa-edge-label', 'text-anchor': 'middle', 'dominant-baseline': 'central' },
                visibleSymbols.flatMap((symbol, index) => [
                  index ? h('tspan', { class: 'fa-edge-separator' }, ', ') : null,
                  h('tspan', { class: active && props.activeEdge?.symbol === symbol ? 'fa-label-active' : undefined }, props.edgeLabel ? props.edgeLabel(symbol) : symbol || 'Λ'),
                ]));
            })(),
          ]);
        }),
        ...states.value.map(state => {
          const presentation = props.nodePresentation?.(state.id);
          const picked = props.selection?.kind === 'state' && props.selection.id === state.id;
          const isStart = props.starts.includes(state.id);
          const innerNote = presentation
            ? presentation.sublabel ?? ''
            : isStart && state.final ? '±' : isStart ? '−' : state.final ? '+' : '';
          return h('g', { key: state.id, class: ['fa-state', picked && 'fa-state-selected', props.source === state.id && 'fa-state-source',
            props.active === state.id && 'fa-state-active', visited.value.has(state.id) && 'fa-state-visited'], transform: `translate(${state.x} ${state.y})`,
            'data-state': state.id, tabindex: 0, role: 'button',
            'aria-label': (presentation?.label ?? state.name) + (presentation?.value ? ' ' + presentation.value : '') + (presentation?.sublabel ? ' ' + presentation.sublabel : '') + (props.starts.includes(state.id) ? ', start' : '') + (state.final ? ', final' : ''),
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
            props.active === state.id && motionStep.value === props.traceIndex ? h('circle', { key: 'arrival-' + props.traceIndex, r: presentation ? 58 : STATE_RADIUS + 14, class: 'fa-trace-arrival', 'aria-hidden': 'true' }) : null,
            h('text', { y: innerNote ? -5 : 0, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'fa-state-name' }, [
              presentation ? presentation.label : state.name.length > 7 ? state.name.slice(0, 6) + '…' : state.name,
              presentation?.value ? h('tspan', { class: 'fa-state-value' }, ' ' + presentation.value) : null,
            ]),
            innerNote
              ? h('text', { x: 0, y: 8, 'text-anchor': 'middle', 'dominant-baseline': 'central', class: 'fa-state-markers fa-state-markers-inner' }, innerNote)
              : null,
          ]);
        }),
      ]),
      [
        h('span', { class: props.footerError ? 'fa-error' : 'fl-muted', role: props.footerError ? 'alert' : undefined }, props.footerText),
        button('Properties', () => { if (props.selection) emit('properties', props.selection); }, { disabled: !props.selection }),
      ],
      [
        h('button', { type: 'button', class: 'quiet-button', disabled: !props.canUndo, title: 'Undo (Ctrl/⌘+Z)', 'aria-label': 'Undo', onClick: () => emit('undo') }, [h(Icon, { name: 'undo' })]),
        h('button', { type: 'button', class: 'quiet-button', disabled: !props.canRedo, title: 'Redo (Ctrl/⌘+R)', 'aria-label': 'Redo', onClick: () => emit('redo') }, [h(Icon, { name: 'redo' })]),
      ],
    );
  },
});
