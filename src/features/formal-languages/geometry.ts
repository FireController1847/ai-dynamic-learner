import { WIDTH, HEIGHT, STATE_RADIUS, type Point, type State, type Transition } from './graph-model.ts';

export interface Connection {
  from: string;
  to: string;
  symbols: string[];
  path: string;
  label: Point;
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
export function connections(states: State[], transitions: Transition[], shapeOf: (id: string) => Shape = () => 'circle'): Connection[] {
  const byId = new Map(states.map(state => [state.id, state]));
  const groups = new Map<string, { from: string; to: string; symbols: string[] }>();
  for (const { from, to, symbol } of transitions) {
    const key = JSON.stringify([from, to]);
    const group = groups.get(key);
    if (group) group.symbols.push(symbol);
    else groups.set(key, { from, to, symbols: [symbol] });
  }
  return [...groups.values()].flatMap(group => {
    const a = byId.get(group.from), b = byId.get(group.to);
    if (!a || !b) return [];
    const symbols = group.symbols.sort();
    if (a.id === b.id) {
      // Choose the less crowded vertical side for self loops.
      const above = states.filter(s => s.id !== a.id && s.y < a.y && Math.abs(s.x - a.x) < 120).length;
      const below = states.filter(s => s.id !== a.id && s.y > a.y && Math.abs(s.x - a.x) < 120).length;
      const sign = a.y < 130 || (below < above && a.y < 830) ? 1 : -1;
      return [{ ...group, symbols,
        path: `M ${a.x - 18} ${a.y + sign * 24} C ${a.x - 75} ${a.y + sign * 102} ${a.x + 75} ${a.y + sign * 102} ${a.x + 18} ${a.y + sign * 24}`,
        label: { x: a.x, y: a.y + sign * 94 } }];
    }
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy) || 1;
    const ux = dx / length, uy = dy / length, nx = -uy, ny = ux;
    const reciprocal = groups.has(JSON.stringify([b.id, a.id]));
    const candidates = reciprocal ? [42, 76, 108] : [0, 42, -42, 76, -76];
    let best = candidates[0]!, score = Infinity;
    for (const bend of candidates) {
      const control = { x: (a.x + b.x) / 2 + nx * bend * 2, y: (a.y + b.y) / 2 + ny * bend * 2 };
      let cost = Math.abs(bend);
      for (let i = 1; i < 10; i++) {
        const t = i / 10, v = 1 - t;
        const x = v * v * a.x + 2 * v * t * control.x + t * t * b.x;
        const y = v * v * a.y + 2 * v * t * control.y + t * t * b.y;
        cost += 4 * (Math.max(0, 24 - x) + Math.max(0, x - WIDTH + 24) + Math.max(0, 24 - y) + Math.max(0, y - HEIGHT + 24));
        for (const state of states) if (state.id !== a.id && state.id !== b.id)
          cost += Math.max(0, 65 - Math.hypot(x - state.x, y - state.y)) * 4;
      }
      if (cost < score) { score = cost; best = bend; }
    }
    const cx = (a.x + b.x) / 2 + nx * best * 2, cy = (a.y + b.y) / 2 + ny * best * 2;
    const startLength = Math.hypot(cx - a.x, cy - a.y) || 1;
    const endLength = Math.hypot(cx - b.x, cy - b.y) || 1;
    const ar = radius(shapeOf(a.id), cx - a.x, cy - a.y), br = radius(shapeOf(b.id), cx - b.x, cy - b.y) + 3;
    const start = { x: a.x + ar * (cx - a.x) / startLength, y: a.y + ar * (cy - a.y) / startLength };
    const end = { x: b.x + br * (cx - b.x) / endLength, y: b.y + br * (cy - b.y) / endLength };
    const offset = best < 0 ? -10 : 10;
    return [{ ...group, symbols, path: `M ${start.x} ${start.y} Q ${cx} ${cy} ${end.x} ${end.y}`,
      label: { x: (start.x + 2 * cx + end.x) / 4 + nx * offset,
        y: (start.y + 2 * cy + end.y) / 4 + ny * offset } }];
  });
}
