import { BLANK, MAX_INPUT, MAX_STACK, MAX_STEPS, MAX_STORAGE, alphabets, isPda, machineIssues, normalizeInput, parseRule, type MachineDraft, type MachineKind } from './machine-model.ts';
import type { Transition } from './graph-model.ts';

export interface Configuration { state: string; offset: number; tape: string[]; stack1: string[]; stack2: string[]; edge?: Transition }
export type Outcome = 'accepted' | 'rejected' | 'crashed' | 'loop' | 'unknown' | 'running';
export interface Execution { status: Outcome; reason: string; steps: Configuration[] }
export interface Choice { edge: Transition; next: Configuration | null; reason?: string }
export function initial(machine: MachineDraft, kind: MachineKind): Configuration {
  const start = machine.states.find(s => s.operation === 'START');
  if (machineIssues(machine, kind).length || !start) throw new Error('Check the machine before testing.');
  const word = [...normalizeInput(machine.word)];
  if (word.length > MAX_INPUT) throw new Error('Input exceeds the workspace limit.');
  if (word.some(symbol => !alphabets(machine, kind).input.includes(symbol))) throw new Error('Input contains a symbol outside the input alphabet.');
  return { state: start.id, offset: 0, tape: word, stack1: [], stack2: [] };
}
export function halt(machine: MachineDraft, kind: MachineKind, config: Configuration): Outcome {
  const op = machine.states.find(s => s.id === config.state)?.operation;
  if (op === 'ACCEPT') return isPda(kind) && config.offset !== config.tape.length ? 'rejected' : 'accepted';
  if (op === 'REJECT') return 'rejected';
  return 'running';
}
function copy(config: Configuration, edge: Transition): Configuration {
  return { state: edge.to, offset: config.offset, tape: [...config.tape], stack1: [...config.stack1], stack2: [...config.stack2], edge };
}
export function choices(machine: MachineDraft, kind: MachineKind, config: Configuration): Choice[] {
  if (halt(machine, kind, config) !== 'running') return [];
  const node = machine.states.find(s => s.id === config.state);
  if (!node) return [];
  const outgoing = machine.transitions.filter(edge => edge.from === node.id);
  const stack = node.stack === 2 ? config.stack2 : config.stack1;
  const symbol = kind === 'tm' ? config.tape[config.offset] ?? BLANK :
    node.operation === 'POP' ? stack[0] ?? BLANK :
    node.operation === 'READ' ? (kind === 'pm' ? config.tape[0] : config.tape[config.offset]) ?? BLANK : '';
  return outgoing.flatMap((edge): Choice[] => {
    if (kind === 'tm') {
      const rule = parseRule(edge.symbol);
      if (!rule || rule.read !== symbol) return [];
      const next = copy(config, edge);
      while (next.tape.length <= config.offset) next.tape.push(BLANK);
      next.tape[config.offset] = rule.write;
      while (next.tape.at(-1) === BLANK) next.tape.pop();
      next.offset += rule.move === 'L' ? -1 : 1;
      if (next.offset < 0) return [{ edge, next: null, reason: 'Moved left from cell zero.' }];
      if (next.offset >= MAX_STORAGE) return [{ edge, next: null, reason: 'Tape cell limit reached.' }];
      return [{ edge, next }];
    }
    if (edge.symbol !== symbol) return [];
    const next = copy(config, edge), targetStack = node.stack === 2 ? next.stack2 : next.stack1;
    if (node.operation === 'READ' && symbol !== BLANK) {
      if (kind === 'pm') next.tape.shift(); else next.offset++;
    }
    if (node.operation === 'POP' && symbol !== BLANK) targetStack.shift();
    if (node.operation === 'PUSH') targetStack.unshift(node.value);
    if (node.operation === 'ADD') next.tape.push(node.value);
    if (next.stack1.length > MAX_STACK || next.stack2.length > MAX_STACK || (kind === 'pm' && next.tape.length > MAX_STORAGE))
      return [{ edge, next: null, reason: 'Storage limit reached.' }];
    return [{ edge, next }];
  });
}
export function configKey(config: Configuration): string {
  return JSON.stringify([config.state, config.offset, config.tape, config.stack1, config.stack2]);
}
export function noExit(kind: MachineKind): Outcome { return kind === 'tm' ? 'crashed' : 'rejected'; }
export function failedChoice(choice: Choice): Outcome { return choice.reason?.startsWith('Moved left') ? 'crashed' : 'unknown'; }
export function execute(machine: MachineDraft, kind: MachineKind): Execution {
  let start: Configuration;
  if (!machineIssues(machine, kind).length && [...normalizeInput(machine.word)].some(symbol => !alphabets(machine,kind).input.includes(symbol))) return { status: 'rejected', reason: 'Input contains a symbol outside the input alphabet.', steps: [] };
  try { start = initial(machine, kind); } catch (err) { return { status: 'unknown', reason: err instanceof Error ? err.message : 'Invalid machine.', steps: [] }; }
  if (kind === 'pda' || kind === '2pda') {
    // Search configurations, not execution paths; retaining parent indices
    // avoids duplicating complete traces in the queue.
    const nodes: { config: Configuration; parent: number }[] = [{ config: start, parent: -1 }];
    const seen = new Set([configKey(start)]);
    let work = 0, capped = false, representative = 0, dead = false;
    const path = (index: number) => {
      const result: Configuration[] = [];
      for (let i = index; i >= 0; i = nodes[i]!.parent) result.push(nodes[i]!.config);
      return result.reverse();
    };
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]!, status = halt(machine, kind, node.config);
      if (status === 'accepted') return { status, reason: 'An accepting path exists.', steps: path(i) };
      const next = status === 'running' ? choices(machine, kind, node.config) : [];
      if (!next.length && !dead) { representative = i; dead = true; }
      for (const choice of next) {
        if (++work > 100000) return { status: 'unknown', reason: 'Search work limit reached.', steps: path(representative) };
        if (!choice.next) { capped = true; continue; }
        const key = configKey(choice.next);
        if (seen.has(key)) continue;
        if (nodes.length >= MAX_STEPS) { capped = true; continue; }
        seen.add(key); nodes.push({ config: choice.next, parent: i });
        if (!dead) representative = nodes.length - 1;
      }
    }
    return { status: capped ? 'unknown' : 'rejected', reason: capped ? 'Search or stack limit reached.' : 'No accepting path exists.', steps: path(representative) };
  }
  const steps = [start], seen = new Set<string>();
  for (let i = 0; i <= MAX_STEPS; i++) {
    const current = steps[steps.length - 1]!, status = halt(machine, kind, current);
    if (status !== 'running') return { status, reason: status === 'accepted' ? 'Reached ACCEPT.' : 'Reached REJECT or input remains.', steps };
    const key = configKey(current);
    if (seen.has(key)) return { status: 'loop', reason: 'A complete configuration repeated.', steps };
    seen.add(key);
    if (i === MAX_STEPS) return { status: 'unknown', reason: 'Execution step limit reached.', steps };
    const choice = choices(machine, kind, current)[0];
    if (!choice) return { status: noExit(kind), reason: 'No matching exit.', steps };
    if (!choice.next) return { status: failedChoice(choice), reason: choice.reason ?? 'Execution stopped.', steps };
    steps.push(choice.next);
  }
  return { status: 'unknown', reason: 'Execution limit reached.', steps };
}
