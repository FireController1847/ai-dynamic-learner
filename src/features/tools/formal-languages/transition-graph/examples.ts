import type { TransitionGraphModel } from './model.ts';

function graph(names: string[], positions: [number, number][], starts: number[], finals: number[],
  edges: [number, number, string][]): TransitionGraphModel {
  const states = names.map((name, index) => ({ id: 'q' + index, name, x: positions[index]![0], y: positions[index]![1], final: finals.includes(index) }));
  return { states, starts: starts.map(index => states[index]!.id), word: '',
    transitions: edges.map(([from, to, symbol]) => ({ from: states[from]!.id, to: states[to]!.id, symbol })) };
}
const pair: [number, number][] = [[552, 480], [888, 480]];
const triple: [number, number][] = [[408, 480], [720, 480], [1032, 480]];
export const examples = [
  { label: 'Ends in a (nondeterministic)', build: () => graph(['q0', 'q1'], pair, [0], [1], [[0,0,'a'],[0,0,'b'],[0,1,'a']]) },
  { label: 'Word-labeled (ab)*', build: () => graph(['q0'], [[720,480]], [0], [0], [[0,0,'ab']]) },
  { label: 'Null word or ab', build: () => graph(['q0','q1'], pair, [0], [1], [[0,1,''],[0,1,'ab']]) },
  { label: 'Multiple starts: a* or b*', build: () => graph(['a','b'], pair, [0,1], [0,1], [[0,0,'a'],[1,1,'b']]) },
  { label: 'Null cycle and word labels', build: () => graph(['q0','q1','q2'], triple, [0], [2], [[0,1,''],[1,0,''],[1,2,'ab']]) },
  { label: 'EVEN-EVEN', build: () => graph(['EE','OE','EO','OO'], [[552,336],[888,336],[552,624],[888,624]], [0], [0],
    [[0,1,'a'],[1,0,'a'],[2,3,'a'],[3,2,'a'],[0,2,'b'],[2,0,'b'],[1,3,'b'],[3,1,'b']]) },
];
