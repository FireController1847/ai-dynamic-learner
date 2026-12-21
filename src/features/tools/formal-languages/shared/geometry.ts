import { WIDTH, HEIGHT, STATE_RADIUS, type Point, type State, type Transition } from './graph-model.ts';

export interface Connection {
  from: string;
  to: string;
  symbols: string[];
  path: string;
  label: Point;
}

export interface LabelOptions {
  labelText?: (symbol: string) => string;
  stackLabels?: boolean;
}

const R = STATE_RADIUS;
type Shape = 'circle' | 'oval' | 'diamond' | 'rectangle';

function radius(shape: Shape, x: number, y: number): number {
  const length = Math.hypot(x, y) || 1, dx = Math.abs(x / length), dy = Math.abs(y / length);
  if (shape === 'diamond') return 1 / (dx / 45 + dy / 30);
  if (shape === 'rectangle') return Math.min(dx ? 43 / dx : Infinity, dy ? 27 / dy : Infinity);
  if (shape === 'oval') return 1 / Math.hypot(dx / 45, dy / 25);
  return R;
}

function sampleQuad(a: Point, c: Point, b: Point, steps = 12): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, v = 1 - t;
    pts.push({
      x: v * v * a.x + 2 * v * t * c.x + t * t * b.x,
      y: v * v * a.y + 2 * v * t * c.y + t * t * b.y,
    });
  }
  return pts;
}

function orient(o: Point, p: Point, q: Point): number {
  return (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
}

function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = orient(a, b, c), d2 = orient(a, b, d);
  const d3 = orient(c, d, a), d4 = orient(c, d, b);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function pointSegDist(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function labelBoxSize(symbols: string[], options?: LabelOptions): { halfW: number; halfH: number } {
  const fmt = options?.labelText ?? ((symbol: string) => symbol || 'Λ');
  const labels = symbols.map(fmt).filter(Boolean);
  if (!labels.length) return { halfW: 0, halfH: 0 };
  if (options?.stackLabels && labels.length > 1) {
    const maxLen = Math.max(...labels.map(text => text.length));
    return { halfW: maxLen * 5.6 + 4, halfH: labels.length * 10 };
  }
  return { halfW: labels.join(', ').length * 5.6 + 4, halfH: 10 };
}

function boxHitsPoint(center: Point, halfW: number, halfH: number, p: Point, pad = 0): boolean {
  return Math.abs(center.x - p.x) < halfW + pad && Math.abs(center.y - p.y) < halfH + pad;
}

function boxesOverlap(a: Point, aw: number, ah: number, b: Point, bw: number, bh: number, pad = 6): boolean {
  return Math.abs(a.x - b.x) < aw + bw + pad && Math.abs(a.y - b.y) < ah + bh + pad;
}

interface RoutedEdge {
  from: string;
  to: string;
  pts: Point[];
  label: Point;
  halfW: number;
  halfH: number;
  isSelf: boolean;
}

export function connections(
  states: State[],
  transitions: Transition[],
  shapeOf: (id: string) => Shape = () => 'circle',
  labelOptions?: LabelOptions,
): Connection[] {
  const byId = new Map(states.map(state => [state.id, state]));
  const groups = new Map<string, { from: string; to: string; symbols: string[] }>();
  for (const { from, to, symbol } of transitions) {
    const key = JSON.stringify([from, to]);
    const group = groups.get(key);
    if (group) group.symbols.push(symbol);
    else groups.set(key, { from, to, symbols: [symbol] });
  }

  const allGroups = [...groups.values()].flatMap(group => {
    const a = byId.get(group.from), b = byId.get(group.to);
    if (!a || !b) return [];
    const dist = a.id === b.id ? 0 : Math.hypot(b.x - a.x, b.y - a.y);
    return [{ ...group, a, b, dist }];
  });

  // Route self-loops first, then shorter edges so long return edges bend around them.
  allGroups.sort((x, y) => x.dist - y.dist);

  const routed: RoutedEdge[] = [];
  const results = new Map<string, Connection>();

  for (const group of allGroups) {
    const { a, b } = group;
    const key = JSON.stringify([group.from, group.to]);
    const symbols = group.symbols.sort();
    const { halfW, halfH } = labelBoxSize(symbols, labelOptions);

    if (a.id === b.id) {
      // Choose the less crowded vertical side for self loops.
      const above = states.filter(s => s.id !== a.id && s.y < a.y && Math.abs(s.x - a.x) < 120).length;
      const below = states.filter(s => s.id !== a.id && s.y > a.y && Math.abs(s.x - a.x) < 120).length;
      const sign = a.y < 130 || (below < above && a.y < 830) ? 1 : -1;
      const label = { x: a.x, y: a.y + sign * 94 };
      const c1 = { x: a.x - 75, y: a.y + sign * 102 };
      const c2 = { x: a.x + 75, y: a.y + sign * 102 };
      const pts: Point[] = [
        { x: a.x - 18, y: a.y + sign * 24 },
        { x: a.x - 42, y: a.y + sign * 70 },
        { x: a.x, y: a.y + sign * 90 },
        { x: a.x + 42, y: a.y + sign * 70 },
        { x: a.x + 18, y: a.y + sign * 24 },
      ];
      // For self-loops, shift the bounding box center outward to match stacked rendering in graph.ts.
      const stackCenter = labelOptions?.stackLabels && halfH > 10
        ? { x: label.x, y: label.y + sign * (halfH - 6) }
        : label;
      routed.push({ from: a.id, to: b.id, pts, label: stackCenter, halfW, halfH, isSelf: true });
      results.set(key, {
        from: group.from, to: group.to, symbols,
        path: `M ${a.x - 18} ${a.y + sign * 24} C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${a.x + 18} ${a.y + sign * 24}`,
        label,
      });
      continue;
    }

    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy) || 1;
    const ux = dx / length, uy = dy / length, nx = -uy, ny = ux;
    const reciprocal = groups.has(JSON.stringify([b.id, a.id]));
    const candidates = reciprocal
      ? [42, 76, 112, 160]
      : [0, 42, -42, 76, -76, 112, -112, 160, -160];

    let best = candidates[0]!, score = Infinity;
    for (const bend of candidates) {
      const control = { x: (a.x + b.x) / 2 + nx * bend * 2, y: (a.y + b.y) / 2 + ny * bend * 2 };
      const pts = sampleQuad(a, control, b, 12);
      const mid = pts[6]!;
      let cost = Math.abs(bend) * 0.9;

      for (let i = 1; i < pts.length - 1; i++) {
        const p = pts[i]!;
        cost += 4 * (Math.max(0, 24 - p.x) + Math.max(0, p.x - WIDTH + 24) + Math.max(0, 24 - p.y) + Math.max(0, p.y - HEIGHT + 24));
        for (const state of states) {
          if (state.id !== a.id && state.id !== b.id) {
            cost += Math.max(0, 68 - Math.hypot(p.x - state.x, p.y - state.y)) * 5;
          }
        }
      }

      // Penalize crossing or crowding already-routed arrows and their labels.
      for (const other of routed) {
        const share = a.id === other.from || a.id === other.to || b.id === other.from || b.id === other.to;
        const isPair = a.id === other.to && b.id === other.from;
        if (isPair) continue;

        let crossed = false;
        for (let i = 0; i < pts.length - 1 && !crossed; i++) {
          for (let j = 0; j < other.pts.length - 1 && !crossed; j++) {
            if (share && (i === 0 || i === pts.length - 2) && (j === 0 || j === other.pts.length - 2)) continue;
            if (segmentsCross(pts[i]!, pts[i + 1]!, other.pts[j]!, other.pts[j + 1]!)) {
              crossed = true;
            }
          }
        }
        if (crossed) cost += 600;

        // Leave breathing room when an edge exits or enters on the same side as a self-loop.
        if (other.isSelf && share) {
          const loopNode = byId.get(other.from)!;
          const selfSign = Math.sign(other.label.y - loopNode.y) || -1;
          const check = a.id === other.from ? [pts[1]!, pts[2]!] : [pts[pts.length - 3]!, pts[pts.length - 2]!];
          for (const p of check) {
            if ((p.y - loopNode.y) * selfSign <= 6) continue;
            for (let j = 0; j < other.pts.length - 1; j++) {
              const d = pointSegDist(p, other.pts[j]!, other.pts[j + 1]!);
              if (d < 34) cost += (34 - d) * 4;
            }
          }
        }

        // Avoid passing right over another arrow's label.
        for (let i = 1; i < pts.length - 1; i++) {
          if (boxHitsPoint(other.label, other.halfW, other.halfH, pts[i]!, 8)) {
            cost += 120;
          }
        }
        // Keep our own midpoint clear of other arrow segments.
        for (let j = 1; j < other.pts.length - 2; j++) {
          const d = pointSegDist(mid, other.pts[j]!, other.pts[j + 1]!);
          if (d < 22) cost += (22 - d) * 4;
        }
      }

      if (cost < score) { score = cost; best = bend; }
    }

    const cx = (a.x + b.x) / 2 + nx * best * 2, cy = (a.y + b.y) / 2 + ny * best * 2;
    const startLength = Math.hypot(cx - a.x, cy - a.y) || 1;
    const endLength = Math.hypot(cx - b.x, cy - b.y) || 1;
    const ar = radius(shapeOf(a.id), cx - a.x, cy - a.y), br = radius(shapeOf(b.id), cx - b.x, cy - b.y) + 3;
    const start = { x: a.x + ar * (cx - a.x) / startLength, y: a.y + ar * (cy - a.y) / startLength };
    const end = { x: b.x + br * (cx - b.x) / endLength, y: b.y + br * (cy - b.y) / endLength };
    const edgePts = sampleQuad(start, { x: cx, y: cy }, end, 12);
    const mid = {
      x: (start.x + 2 * cx + end.x) / 4,
      y: (start.y + 2 * cy + end.y) / 4,
    };

    // Place the label cleanly outside the edge line using its bounding box projection.
    // For non-reciprocal edges, normalize the preferred side so horizontal labels sit
    // consistently below (and vertical labels consistently to the right) regardless of
    // edge direction. Tighter padding keeps horizontal text closer to the line.
    const isMostlyHorizontal = Math.abs(dx) >= Math.abs(dy);
    const pref = reciprocal
      ? (best < 0 ? -1 : 1)
      : isMostlyHorizontal
        ? (ny < 0 ? -1 : 1)
        : (nx < 0 ? -1 : 1);
    const pad = Math.abs(ny) > 0.7 ? 4 : 6;
    const clearDist = Math.abs(nx) * halfW + Math.abs(ny) * halfH + pad;
    const labelOffsets = [
      { dist: pref * clearDist, penalty: 0 },
      { dist: -pref * clearDist, penalty: 8 },
      { dist: pref * 10, penalty: 80 },
      { dist: -pref * 10, penalty: 84 },
    ];

    let label: Point = { x: mid.x + nx * pref * clearDist, y: mid.y + ny * pref * clearDist };
    let bestLabelCost = Infinity;
    for (const candidate of labelOffsets) {
      const pos = { x: mid.x + nx * candidate.dist, y: mid.y + ny * candidate.dist };
      let labelCost = candidate.penalty;

      // Stay inside canvas margins.
      labelCost += Math.max(0, 12 - (pos.x - halfW)) * 5;
      labelCost += Math.max(0, (pos.x + halfW) - (WIDTH - 12)) * 5;
      labelCost += Math.max(0, 12 - (pos.y - halfH)) * 5;
      labelCost += Math.max(0, (pos.y + halfH) - (HEIGHT - 12)) * 5;

      // Avoid overlapping any non-endpoint state/instruction shape.
      for (const state of states) {
        if (state.id === a.id || state.id === b.id) continue;
        const r = radius(shapeOf(state.id), pos.x - state.x, pos.y - state.y) + 8;
        if (boxHitsPoint(pos, halfW, halfH, state, r)) {
          labelCost += 500;
        }
      }

      // Avoid overlapping already-routed edge labels.
      for (const other of routed) {
        if (boxesOverlap(pos, halfW, halfH, other.label, other.halfW, other.halfH, 6)) {
          labelCost += 300;
        }
        // Avoid sitting right on top of another arrow's stroke.
        for (let j = 0; j < other.pts.length - 1; j++) {
          const d = pointSegDist(pos, other.pts[j]!, other.pts[j + 1]!);
          if (d < Math.min(halfW, halfH) + 6) {
            labelCost += 120;
            break;
          }
        }
      }

      if (labelCost < bestLabelCost) {
        bestLabelCost = labelCost;
        label = pos;
      }
    }

    routed.push({ from: a.id, to: b.id, pts: edgePts, label, halfW, halfH, isSelf: false });
    results.set(key, {
      from: group.from, to: group.to, symbols,
      path: `M ${start.x} ${start.y} Q ${cx} ${cy} ${end.x} ${end.y}`,
      label,
    });
  }

  // Preserve original transition-group order for deterministic DOM/SVG rendering.
  return [...groups.values()].flatMap(group => {
    const conn = results.get(JSON.stringify([group.from, group.to]));
    return conn ? [conn] : [];
  });
}
