import { BLANK, type MachineDraft, type MachineKind, type Operation, type Instruction } from './machine-model.ts';
import { GRID, WIDTH, HEIGHT } from './graph-model.ts';

type Node = Operation | [Operation, string, (1 | 2)?];
type Edge = [number, number, string?];
export interface MachineExample { label: string; build: () => MachineDraft }
function build(nodes: Node[], edges: Edge[], word = '', excluded: string[] = []): MachineDraft {
  const cols = Math.min(5, Math.ceil(Math.sqrt(nodes.length))), rows = Math.ceil(nodes.length / cols);
  const states: Instruction[] = nodes.map((node, i) => {
    const [operation, value, stack] = typeof node === 'string' ? [node, '', 1] as const : node;
    const x = WIDTH / 2 + (i % cols - (cols - 1) / 2) * 240;
    const y = HEIGHT / 2 + (Math.floor(i / cols) - (rows - 1) / 2) * 192;
    return { id: 'q' + i, name: 'q' + i, x: Math.round(x / GRID) * GRID, y: Math.round(y / GRID) * GRID,
      final: operation === 'ACCEPT', operation, value: value || (operation === 'PUSH' || operation === 'ADD' ? 'X' : ''), stack: stack ?? 1 };
  });
  return { states, transitions: edges.map(([from,to,symbol = '']) => ({ from: 'q' + from, to: 'q' + to, symbol })), excluded, word };
}
const pdaExamples: MachineExample[] = [
  { label: 'aⁿbⁿ — Equal blocks', build: () => build(['START','READ',['PUSH','X'],'POP','READ','POP','ACCEPT'],
    [[0,1],[1,2,'a'],[2,1],[1,3,'b'],[3,4,'X'],[4,3,'b'],[4,5,BLANK],[1,5,BLANK],[5,6,BLANK]], 'aabb') },
  { label: 'Even number of a symbols', build: () => build(['START','READ','READ','ACCEPT','REJECT'],
    [[0,1],[1,2,'a'],[2,1,'a'],[1,3,BLANK],[2,4,BLANK]], 'aaaa') },
  { label: 'Push and pop a marker', build: () => build(['START',['PUSH','X'],'POP','ACCEPT'],[[0,1],[1,2],[2,3,'X']]) },
];
const nondeterministic: MachineExample = { label: 'Nondeterministic choice', build: () => build(['START','REJECT','ACCEPT'],[[0,1],[0,2]]) };
const twoStack: MachineExample[] = [
  { label: 'Transfer between stacks', build: () => build(['START',['PUSH','X'],'POP',['PUSH','X',2],['POP','',2],'ACCEPT'],[[0,1],[1,2],[2,3,'X'],[3,4],[4,5,'X']]) },
  { label: 'aⁿbⁿaⁿ — Equal three blocks', build: () => build(['START','READ',['PUSH','X'],'POP',['PUSH','X',2],'READ','POP',['POP','',2],'READ',['POP','',2],'POP','ACCEPT'],
    [[0,1],[1,2,'a'],[2,1],[1,3,'b'],[3,4,'X'],[4,5],[5,3,'b'],[5,6,'a'],[6,7,BLANK],[7,8,'X'],[8,7,'a'],[8,9,BLANK],[9,11,BLANK],[1,10,BLANK],[10,11,BLANK]], 'aabbaa') },
];
function equalBlocks(last: 'a' | 'c'): MachineDraft {
  // M marks the first a. Each pass crosses out one a, b and final-block
  // symbol. The final pass verifies only matched B and C remain.
  const edges: Edge[] = [[0,1,'a/M/R'],[0,7,'Δ/Δ/R'],[1,1,'a/a/R'],[1,1,'B/B/R'],[1,2,'b/B/R'],
    [2,2,'b/b/R'],[2,2,'C/C/R'],[2,3,last+'/C/L'],[3,4,'M/M/R'],[4,4,'A/A/R'],[4,1,'a/A/R'],
    [4,5,'B/B/R'],[5,5,'B/B/R'],[5,6,'C/C/R'],[6,6,'C/C/R'],[6,7,'Δ/Δ/R']];
  for (const symbol of new Set(['a','b',last,'A','B','C'])) edges.push([3,3,symbol+'/'+symbol+'/L']);
  return build(['START','STATE','STATE','STATE','STATE','STATE','STATE','ACCEPT'],edges,'aabb'+last+last,['M','A','B','C']);
}
const turing: MachineExample[] = [
  { label: 'Append a unary symbol', build: () => build(['START','ACCEPT'],[[0,0,'a/a/R'],[0,1,'Δ/a/R']],'aaa') },
  { label: 'Even unary length', build: () => build(['START','STATE','ACCEPT','REJECT'],[[0,1,'a/a/R'],[1,0,'a/a/R'],[0,2,'Δ/Δ/R'],[1,3,'Δ/Δ/R']],'aaaa') },
  { label: 'Binary complement', build: () => build(['START','ACCEPT'],[[0,0,'0/1/R'],[0,0,'1/0/R'],[0,1,'Δ/Δ/R']],'10110') },
  { label: 'Mark and return', build: () => build(['START','STATE','STATE','ACCEPT'],[[0,1,'a/X/R'],[1,1,'a/a/R'],[1,2,'Δ/Δ/L'],[2,2,'a/a/L'],[2,3,'X/a/R']],'aaa',['X']) },
  { label: 'aⁿbⁿcⁿ — Equal three blocks', build: () => equalBlocks('c') },
  { label: 'aⁿbⁿaⁿ — Equal three blocks', build: () => equalBlocks('a') },
  { label: 'Repeated configuration', build: () => build(['START','STATE'],[[0,1,'Δ/Δ/R'],[1,0,'Δ/Δ/L']]) },
  { label: 'Left boundary crash', build: () => build(['START','ACCEPT'],[[0,1,'Δ/Δ/L']]) },
];
const post: MachineExample[] = [
  { label: 'aⁿbⁿaⁿ — Equal three blocks', build: () => build(['START',['ADD','M'],'READ',['ADD','a'],['ADD','b'],'READ',['ADD','C'],'READ',['ADD','M'],'READ','READ',['ADD','a'],'READ',['ADD','b'],'READ',['ADD','C'],'ACCEPT'],
    [[0,1],[1,2],[2,3,'a'],[3,2],[2,4,'b'],[4,5],[2,8,'M'],[5,4,'b'],[5,6,'a'],[6,7],[5,8,'M'],[7,6,'a'],[7,8,'M'],
      [8,9],[9,16,'M'],[9,10,'a'],[10,11,'a'],[11,10],[10,12,'b'],[12,13,'b'],[13,12],[12,14,'C'],[14,15,'C'],[15,14],[14,8,'M']], 'aabbaa',['M','C']) },
  { label: 'Even unary length', build: () => build(['START','READ','READ','ACCEPT','REJECT'],[[0,1],[1,2,'a'],[2,1,'a'],[1,3,BLANK],[2,4,BLANK]],'aaaa') },
  { label: 'Append a work marker', build: () => build(['START',['ADD','X'],'READ','READ','ACCEPT'],[[0,1],[1,2],[2,3,'a'],[3,4,'X']],'a',['X']) },
  { label: 'Empty-store loop', build: () => build(['START','READ'],[[0,1],[1,1,BLANK]]) },
];
export function machineExamples(kind: MachineKind): MachineExample[] {
  return kind === 'tm' ? turing : kind === 'pm' ? post : kind === '2pda' ? [...pdaExamples, nondeterministic, ...twoStack] : kind === 'pda' ? [...pdaExamples, nondeterministic] : pdaExamples;
}
