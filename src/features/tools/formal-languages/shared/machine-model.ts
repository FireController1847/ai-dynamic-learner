import { isRecord } from '../../../../core/validation.ts';
import { isValidId } from '../../../../core/ids.ts';
import { MAX_STATES, WIDTH, HEIGHT, coord, hasOnly, validSymbol, type State, type Transition } from './graph-model.ts';

export const BLANK = 'Δ';
export const MAX_INPUT = 128;
export const MAX_STEPS = 12000;
export const MAX_STACK = 128;
export const MAX_STORAGE = 512;
export const MAX_EDGES = 1024;
export type MachineKind = 'pda' | 'dpda' | '2pda' | 'tm' | 'pm';
export type Operation = 'START' | 'STATE' | 'READ' | 'POP' | 'PUSH' | 'ADD' | 'ACCEPT' | 'REJECT';
export interface Instruction extends State { operation: Operation; value: string; stack: 1 | 2 }
export interface MachineDraft { states: Instruction[]; transitions: Transition[]; excluded: string[]; word: string }
export interface PushdownModel { mode: 'pda' | 'dpda' | '2pda'; variants: Record<'pda' | 'dpda' | '2pda', MachineDraft> }
export const modes = ['pda', 'dpda', '2pda'] as const;
export const operations = (kind: MachineKind): Operation[] => kind === 'tm' ? ['START','STATE','ACCEPT','REJECT'] :
  kind === 'pm' ? ['START','READ','ADD','ACCEPT','REJECT'] : ['START','READ','PUSH','POP','ACCEPT','REJECT'];
export const isHalt = (op: Operation) => op === 'ACCEPT' || op === 'REJECT';
export const isPda = (kind: MachineKind) => kind !== 'tm' && kind !== 'pm';
export const isSymbol = (value: unknown): value is string => validSymbol(value) && value !== BLANK;
export const readSymbol = (value: unknown): value is string => value === BLANK || isSymbol(value);
export const normalizeInput = (word: string) => ['Λ','ʌ','Δ'].includes(word) ? '' : word;
export function emptyMachine(): MachineDraft { return { states: [], transitions: [], excluded: [], word: '' }; }
export function emptyPushdown(): PushdownModel { return { mode: 'pda', variants: { pda: emptyMachine(), dpda: emptyMachine(), '2pda': emptyMachine() } }; }
export function machineIsEmpty(value: unknown): boolean {
  return isRecord(value) && Array.isArray(value.states) && !value.states.length && Array.isArray(value.transitions) && !value.transitions.length &&
    Array.isArray(value.excluded) && !value.excluded.length && value.word === '';
}
export function pushdownIsEmpty(value: unknown): boolean {
  return isRecord(value) && value.mode === 'pda' && isRecord(value.variants) && modes.every(mode => machineIsEmpty(value.variants && (value.variants as Record<string, unknown>)[mode]));
}
export interface TuringRule { read: string; write: string; move: 'L' | 'R' }
export function parseRule(label: string): TuringRule | null {
  const [read, write, move, ...extra] = label.split('/');
  return !extra.length && readSymbol(read) && readSymbol(write) && (move === 'L' || move === 'R') ? { read, write, move } : null;
}
export function displayRule(kind: MachineKind, symbol: string): string {
  if (kind === 'tm') { const rule = parseRule(symbol); return rule ? rule.read + '→' + rule.write + ',' + rule.move : symbol; }
  return symbol;
}
export function edgeKey(kind: MachineKind, edge: Transition): string {
  return kind === 'tm' ? parseRule(edge.symbol)?.read ?? edge.symbol : edge.symbol;
}
export function validateEdge(machine: MachineDraft, kind: MachineKind, edge: Transition, previous?: Transition): void {
  const from = machine.states.find(s => s.id === edge.from), to = machine.states.find(s => s.id === edge.to);
  if (!from || !to) throw new Error('Select existing instructions.');
  if (isHalt(from.operation)) throw new Error('Halt instructions cannot have outgoing edges.');
  if (kind !== 'tm' && to.operation === 'START') throw new Error('START cannot have incoming edges.');
  if (kind === 'tm' ? !parseRule(edge.symbol) :
      from.operation === 'READ' || from.operation === 'POP' ? !readSymbol(edge.symbol) : edge.symbol !== '')
    throw new Error('Invalid transition label for this instruction.');
  const others = machine.transitions.filter(other => other !== previous && other.from === edge.from);
  const nondeterministic = isPda(kind) && kind !== 'dpda' && ['START','READ','POP'].includes(from.operation);
  if (others.some(other => other.to === edge.to && other.symbol === edge.symbol)) throw new Error('This transition already exists.');
  if (!nondeterministic && others.some(other => edgeKey(kind, other) === edgeKey(kind, edge)))
    throw new Error('This instruction already has an exit for that symbol.');
  if (!previous && machine.transitions.length >= MAX_EDGES) throw new Error('Transition limit reached.');
}
export function setEdge(machine: MachineDraft, kind: MachineKind, edge: Transition, previous?: Transition) {
  validateEdge(machine, kind, edge, previous);
  if (previous) { const index = machine.transitions.indexOf(previous); if (index < 0) throw new Error('Transition no longer exists.'); machine.transitions.splice(index, 1, edge); }
  else machine.transitions.push(edge);
  pruneExcluded(machine, kind);
}
export function removeEdge(machine: MachineDraft, kind: MachineKind, edge: Transition) {
  machine.transitions = machine.transitions.filter(other => other !== edge);
  pruneExcluded(machine, kind);
}
export function alphabets(machine: MachineDraft, kind: MachineKind) {
  const input = new Set<string>(), memory = new Set<string>();
  for (const state of machine.states) if (['PUSH','ADD'].includes(state.operation) && isSymbol(state.value)) memory.add(state.value);
  for (const edge of machine.transitions) {
    const source = machine.states.find(s => s.id === edge.from);
    if (kind === 'tm') {
      const rule = parseRule(edge.symbol);
      if (rule) { if (isSymbol(rule.read)) { input.add(rule.read); memory.add(rule.read); } if (isSymbol(rule.write)) memory.add(rule.write); }
    } else if (isSymbol(edge.symbol)) {
      if (source?.operation === 'READ') input.add(edge.symbol);
      if (source?.operation === 'POP' || kind === 'pm') memory.add(edge.symbol);
    }
  }
  return { inferred: [...input].sort(), input: [...input].filter(s => !machine.excluded.includes(s)).sort(), memory: [...memory].sort() };
}
export function pruneExcluded(machine: MachineDraft, kind: MachineKind) {
  const inferred = alphabets(machine, kind).inferred;
  machine.excluded = machine.excluded.filter(s => inferred.includes(s));
}
export interface MachineIssue { message: string; id?: string }
export function machineIssues(machine: MachineDraft, kind: MachineKind): MachineIssue[] {
  const issues: MachineIssue[] = [];
  if (machine.states.filter(s => s.operation === 'START').length !== 1) issues.push({ message: 'Place exactly one START instruction.' });
  for (const state of machine.states) {
    if (['PUSH','ADD'].includes(state.operation)) {
      if (!isSymbol(state.value)) issues.push({ id: state.id, message: state.name + ': choose a character.' });
      if (machine.transitions.filter(e => e.from === state.id).length !== 1) issues.push({ id: state.id, message: state.name + ': exactly one outgoing transition is required.' });
    }
    if (kind !== 'tm' && state.operation === 'START' && !machine.transitions.some(e => e.from === state.id))
      issues.push({ id: state.id, message: 'START needs an outgoing transition.' });
  }
  return issues;
}
export function validateMachine(value: unknown, kind: MachineKind): asserts value is MachineDraft {
  if (!isRecord(value) || !hasOnly(value, ['states','transitions','excluded','word']) ||
      !Array.isArray(value.states) || value.states.length > MAX_STATES || !Array.isArray(value.transitions) || value.transitions.length > MAX_EDGES ||
      !Array.isArray(value.excluded) || value.excluded.length > MAX_EDGES || typeof value.word !== 'string' || [...value.word].length > MAX_INPUT)
    throw new Error('Invalid machine workspace.');
  const states: Instruction[] = [], ids = new Set<string>(), names = new Set<string>();
  for (const node of value.states) {
    if (!isRecord(node) || !hasOnly(node, ['id','name','x','y','final','operation','value','stack']) ||
      !isValidId(node.id) || ids.has(node.id) || typeof node.name !== 'string' || !node.name.trim() || node.name.length > 24 || names.has(node.name) ||
      !coord(node.x, WIDTH) || !coord(node.y, HEIGHT) || typeof node.operation !== 'string' || !operations(kind).some(op => op === node.operation) ||
      typeof node.final !== 'boolean' || node.final !== (node.operation === 'ACCEPT') ||
      typeof node.value !== 'string' || (['PUSH','ADD'].includes(node.operation) ? !isSymbol(node.value) : node.value !== '') ||
      (node.stack !== 1 && node.stack !== 2) || (node.stack === 2 && (kind !== '2pda' || !['PUSH','POP'].includes(node.operation))))
      throw new Error('Invalid instruction.');
    const instruction = node as unknown as Instruction;
    states.push(instruction); ids.add(instruction.id); names.add(instruction.name);
  }
  if (states.filter(s => s.operation === 'START').length > 1) throw new Error('Only one START is allowed.');
  const machine: MachineDraft = { states, transitions: [], excluded: [], word: value.word };
  for (const edge of value.transitions) {
    if (!isRecord(edge) || !hasOnly(edge, ['from','to','symbol']) || typeof edge.from !== 'string' || typeof edge.to !== 'string' || typeof edge.symbol !== 'string' || edge.symbol.length > 12)
      throw new Error('Invalid transition.');
    const candidate = { from: edge.from, to: edge.to, symbol: edge.symbol };
    validateEdge(machine, kind, candidate); machine.transitions.push(candidate);
  }
  const inferred = alphabets(machine, kind).inferred, exclusions = new Set<string>();
  for (const symbol of value.excluded) {
    if (isPda(kind) || !isSymbol(symbol) || !inferred.includes(symbol) || exclusions.has(symbol)) throw new Error('Invalid input alphabet exclusion.');
    exclusions.add(symbol);
  }
}
export function validatePushdown(value: unknown): asserts value is PushdownModel {
  if (!isRecord(value) || !hasOnly(value, ['mode','variants']) || !modes.some(mode => mode === value.mode) ||
      !isRecord(value.variants) || !hasOnly(value.variants, [...modes])) throw new Error('Invalid Pushdown Automata workspace.');
  for (const mode of modes) validateMachine(value.variants[mode], mode);
}
export function exportMachine(app: string, state: unknown): string {
  return JSON.stringify({ format: 'dynamic-learner-' + app, version: 1, state }, null, 2);
}
export function importMachine(text: string, app: string): unknown {
  let value: unknown; try { value = JSON.parse(text); } catch { throw new Error('Invalid JSON.'); }
  if (!isRecord(value) || !hasOnly(value, ['format','version','state']) || value.format !== 'dynamic-learner-' + app || value.version !== 1)
    throw new Error('This is not a supported ' + app + ' export.');
  return value.state;
}
