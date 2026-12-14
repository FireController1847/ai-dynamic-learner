export const WIDTH = 1440;
export const HEIGHT = 960;
export const GRID = 24;
export const MAX_STATES = 64;
export const MAX_SYMBOLS = 16;
export const MAX_WORD = 512;
export const STATE_RADIUS = 30;
export interface Point { x: number; y: number }
export interface State extends Point { id: string; name: string; final: boolean }
export interface Transition { from: string; to: string; symbol: string }
export const validSymbol = (value: unknown): value is string => typeof value === 'string' &&
  /^[\p{L}\p{N}]$/u.test(value) && value !== 'Λ' && value !== 'ʌ';
export const hasOnly = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).every(key => keys.includes(key));
export const coord = (value: unknown, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= STATE_RADIUS && value <= max - STATE_RADIUS;
export interface GraphData { states: State[]; transitions: Transition[] }
