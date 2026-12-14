import { createId } from '../../../../core/ids.ts';
import { GRID, WIDTH, HEIGHT, MAX_STATES, STATE_RADIUS, type Point, type State, type GraphData } from './graph-model.ts';

export function snap(point: Point): Point {
  const bound = (n: number, max: number) => Math.max(GRID * 2, Math.min(max - GRID * 2, Math.round(n / GRID) * GRID));
  return { x: bound(point.x, WIDTH), y: bound(point.y, HEIGHT) };
}
export function available(model: Pick<GraphData, 'states'>, point: Point, except?: string): boolean {
  return model.states.every(state => state.id === except || Math.hypot(state.x - point.x, state.y - point.y) >= 96);
}
export function moveState(model: Pick<GraphData, 'states'>, id: string, point: Point): boolean {
  const state = model.states.find(state => state.id === id);
  const next = snap(point);
  if (!state || !available(model, next, id)) return false;
  Object.assign(state, next);
  return true;
}
export function nextName(model: Pick<GraphData, 'states'>): string {
  let index = 0;
  while (model.states.some(state => state.name === 'q' + index)) index++;
  return 'q' + index;
}
export function placeState(model: Pick<GraphData, 'states'>, point: Point, final = false, name = nextName(model)): State {
  if (model.states.length >= MAX_STATES) throw new Error('The graph is limited to ' + MAX_STATES + ' states.');
  const next = snap(point);
  if (!available(model, next)) throw new Error('Place states at least four grid spaces apart.');
  const state = { id: createId(), name, ...next, final };
  model.states.push(state);
  return state;
}
export function freePoint(model: Pick<GraphData, 'states'>): Point | null {
  const points: Point[] = [];
  for (let y = GRID * 4; y < HEIGHT - STATE_RADIUS; y += GRID * 4) {
    for (let x = GRID * 4; x < WIDTH - STATE_RADIUS; x += GRID * 4) points.push({ x, y });
  }
  points.sort((a, b) => Math.hypot(a.x - WIDTH / 2, a.y - HEIGHT / 2) - Math.hypot(b.x - WIDTH / 2, b.y - HEIGHT / 2));
  return points.find(point => available(model, point)) ?? null;
}
