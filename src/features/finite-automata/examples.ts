import type { FiniteAutomataModel, Transition } from './model.ts';

function machine(names: string[], finals: number[], positions: [number, number][],
  table: Record<string, number[]>): FiniteAutomataModel {
  const states = names.map((name, i) => ({ id: 'q' + i, name, x: positions[i]![0], y: positions[i]![1], final: finals.includes(i) }));
  const transitions: Transition[] = [];
  for (const [symbol, targets] of Object.entries(table)) {
    targets.forEach((to, from) => transitions.push({ from: states[from]!.id, to: states[to]!.id, symbol }));
  }
  return { states, start: states[0]!.id, transitions, word: '' };
}
const pair: [number, number][] = [[552, 480], [888, 480]];
export const examples = [
  { label: 'Ends in a', build: () => machine(['q0', 'q1'], [1], pair, { a: [1, 1], b: [0, 0] }) },
  { label: 'Even number of a', build: () => machine(['even', 'odd'], [0], pair, { a: [1, 0], b: [0, 1] }) },
  { label: 'EVEN-EVEN', build: () => machine(['EE', 'OE', 'EO', 'OO'], [0],
    [[552, 336], [888, 336], [552, 624], [888, 624]], { a: [1, 0, 3, 2], b: [2, 3, 0, 1] }) },
  { label: 'Contains ab', build: () => machine(['q0', 'q1', 'q2'], [2],
    [[408, 480], [720, 480], [1032, 480]], { a: [1, 1, 2], b: [0, 2, 2] }) },
  { label: 'Binary multiple of 3', build: () => machine(['r0', 'r1', 'r2'], [0],
    [[720, 288], [504, 624], [936, 624]], { '0': [0, 2, 1], '1': [1, 0, 2] }) },
];
