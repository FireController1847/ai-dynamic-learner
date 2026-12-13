import { contextFreeGrammarIsEmpty } from './context-free-grammar/model.ts';
import { transitionGraphIsEmpty } from './transition-graph/model.ts';
import { regularExpressionIsEmpty } from './regular-expression/model.ts';
import { finiteAutomataIsEmpty } from './finite-automata/model.ts';

// Library-free editors own a single featureState row, not a collection root.
export const singletonFeatureIds = ['regular-expression', 'finite-automata', 'transition-graph', 'context-free-grammar'] as const;
export type SingletonFeatureId = typeof singletonFeatureIds[number];
export function isSingletonFeature(app: unknown): app is SingletonFeatureId {
  return singletonFeatureIds.some(id => id === app);
}
export function singletonIsEmpty(app: unknown, value: unknown): boolean {
  switch (app) {
    case 'regular-expression': return regularExpressionIsEmpty(value);
    case 'finite-automata': return finiteAutomataIsEmpty(value);
    case 'transition-graph': return transitionGraphIsEmpty(value);
    case 'context-free-grammar': return contextFreeGrammarIsEmpty(value);
    default: return false;
  }
}
