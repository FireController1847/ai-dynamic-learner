import { machineIsEmpty, pushdownIsEmpty } from './tools/formal-languages/shared/machine-model.ts';
import { contextFreeGrammarIsEmpty } from './tools/formal-languages/context-free-grammar/model.ts';
import { regularExpressionIsEmpty } from './tools/formal-languages/regular-expression/model.ts';
import { automataIsEmpty } from './tools/formal-languages/finite-automata/model.ts';

// Library-free editors own a single featureState row, not a collection root.
export const singletonFeatureIds = ['regular-expression', 'finite-automata', 'context-free-grammar', 'pushdown-automata', 'turing-machine', 'post-machine'] as const;
export type SingletonFeatureId = typeof singletonFeatureIds[number];
export function isSingletonFeature(app: unknown): app is SingletonFeatureId {
  return singletonFeatureIds.some(id => id === app);
}
export function singletonIsEmpty(app: unknown, value: unknown): boolean {
  switch (app) {
    case 'regular-expression': return regularExpressionIsEmpty(value);
    case 'finite-automata': return automataIsEmpty(value);
    case 'context-free-grammar': return contextFreeGrammarIsEmpty(value);
    case 'pushdown-automata': return pushdownIsEmpty(value);
    case 'turing-machine':
    case 'post-machine': return machineIsEmpty(value);
    default: return false;
  }
}
