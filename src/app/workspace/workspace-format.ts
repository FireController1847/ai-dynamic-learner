import { emptyPushdown, validatePushdown, emptyMachine, validateMachine, type PushdownModel, type MachineDraft } from '../../features/tools/formal-languages/shared/machine-model.ts';
import { emptyContextFreeGrammar, validateContextFreeGrammar, type ContextFreeGrammarModel } from '../../features/tools/formal-languages/context-free-grammar/model.ts';
import { emptyAutomata, emptyFiniteAutomata, finiteAutomataIsEmpty, validateAutomata, validateFiniteAutomata, type AutomataModel } from '../../features/tools/formal-languages/finite-automata/model.ts';
import { emptyTransitionGraph, transitionGraphIsEmpty, validateTransitionGraph } from '../../features/tools/formal-languages/transition-graph/model.ts';
import { singletonFeatureIds, singletonIsEmpty } from '../../features/singleton-models.ts';
import { emptyRegularExpression, validateRegularExpression, type RegularExpressionModel } from '../../features/tools/formal-languages/regular-expression/model.ts';
import { validateKnowledgeCheck, type KnowledgeCheck } from '../../features/master/review/library-model.ts';
import { validateGuide, type GuideModel } from '../../features/master/guide/library-model.ts';
import { isRecord } from '../../core/validation.ts';
import type { Notebook } from '../../features/work/notebook/library-model.ts';
import type { IndexCards } from '../../features/study/index-cards/tree-model.ts';
import type { WordSearch } from '../../features/study/word-search/library-model.ts';
import type { Crossword } from '../../features/study/crossword/library-model.ts';
import { validateTodoLists, type TodoLists } from '../../features/work/todo-list/library-model.ts';
import { emptyStatistics, validateStatistics, type StatisticsData } from '../../core/library/statistics.ts';
import { validateSolveItGrid, type SolveItGridModel } from '../../features/work/solve-it-grid/library-model.ts';

export interface Workspace {
  format: 'dynamic-learner';
  version: 1;
  statistics?: StatisticsData;
  features: { 'pushdown-automata': PushdownModel; 'turing-machine': MachineDraft; 'post-machine': MachineDraft; 'context-free-grammar': ContextFreeGrammarModel; 'finite-automata': AutomataModel; 'regular-expression': RegularExpressionModel; notebook: Notebook; 'todo-list': TodoLists; 'solve-it-grid': SolveItGridModel; 'index-cards': IndexCards; 'word-search': WordSearch; crossword: Crossword; 'guide': GuideModel; 'knowledge-check': KnowledgeCheck };
}

import { validateNotebook } from '../../features/work/notebook/library-model.ts';
import { validateIndexCards } from '../../features/study/index-cards/tree-model.ts';
import { validateWordSearch } from '../../features/study/word-search/library-model.ts';
import { validateCrossword } from '../../features/study/crossword/library-model.ts';

// Limit import file size independently of IndexedDB's live storage quota.
export const MAX_BACKUP_BYTES = 128 * 1024 * 1024;

export function emptyWorkspace(): Workspace {
  return {
    format: 'dynamic-learner',
    version: 1,
    statistics: emptyStatistics(),
    features: {
      'regular-expression': emptyRegularExpression(),
      'finite-automata': emptyAutomata(),
      'context-free-grammar': emptyContextFreeGrammar(),
      'pushdown-automata': emptyPushdown(),
      'turing-machine': emptyMachine(),
      'post-machine': emptyMachine(),
      notebook: { items: [] },
      'todo-list': { items: [] },
      'solve-it-grid': { items: [] },
      'index-cards': { items: [] },
      'word-search': { items: [] },
      crossword: { items: [] },
      'guide': { items: [] },
      'knowledge-check': { items: [] },
    },
  };
}

export function hasWorkspaceContent(workspace: Workspace): boolean {
  return singletonFeatureIds.some(app => !singletonIsEmpty(app, workspace.features[app])) ||
    Object.values(workspace.features).some(feature => 'items' in feature && feature.items.length > 0);
}

export function parseWorkspace(text: string): Workspace {
  if (new Blob([text]).size > MAX_BACKUP_BYTES) throw new Error('Backups must be smaller than 128 MiB.');
  let value: unknown;
  try { value = JSON.parse(text); }
  catch { throw new Error('This file is not valid JSON.'); }
  return validateWorkspaceValue(value);
}

export function migrateLegacyAutomata(rawFa: unknown, hasFa: boolean, rawTg: unknown, hasTg: boolean): AutomataModel {
  if (hasFa && isRecord(rawFa) && Object.hasOwn(rawFa, 'variants')) {
    validateAutomata(rawFa);
    if (!hasTg) return rawFa;
    validateTransitionGraph(rawTg);
    if (transitionGraphIsEmpty(rawTg)) return rawFa;
    if (!transitionGraphIsEmpty(rawFa.variants.tg)) {
      throw new Error('A workspace cannot contain both legacy and current Transition Graph data.');
    }
    return {
      mode: finiteAutomataIsEmpty(rawFa.variants.fa) ? 'tg' : rawFa.mode,
      variants: { fa: rawFa.variants.fa, tg: rawTg },
    };
  }
  const fa = hasFa ? rawFa : emptyFiniteAutomata();
  validateFiniteAutomata(fa);
  const tg = hasTg ? rawTg : emptyTransitionGraph();
  validateTransitionGraph(tg);
  const mode = finiteAutomataIsEmpty(fa) && !transitionGraphIsEmpty(tg) ? 'tg' : 'fa';
  return { mode, variants: { fa, tg } };
}

/** Validate an in-memory IDB snapshot without imposing the legacy JSON file-size limit. */
export function validateWorkspaceValue(value: unknown): Workspace {
  if (!isRecord(value) || value.format !== 'dynamic-learner' || value.version !== 1 ||
      Object.keys(value).some((key) => !['format', 'version', 'features', 'statistics'].includes(key)) ||
      !isRecord(value.features) || !value.features['index-cards'] ||
      Object.keys(value.features).some((key) => !['notebook', 'todo-list', 'solve-it-grid', 'index-cards', 'word-search', 'crossword', 'guide', 'study-guide', 'knowledge-check', 'transition-graph', ...singletonFeatureIds].includes(key))) {
    throw new Error('This is not a supported Dynamic Learner workspace backup (version 1).');
  }
  if (Object.hasOwn(value.features, 'guide') && Object.hasOwn(value.features, 'study-guide')) {
    throw new Error('A workspace cannot contain both the legacy and current Guide feature keys.');
  }
  const notebook = value.features.notebook || { items: [] };
  const indexCards = value.features['index-cards'];
  const wordSearch = value.features['word-search'] || { items: [] };
  const todoLists = Object.hasOwn(value.features, 'todo-list') ? value.features['todo-list'] : { items: [] };
  const solveItGrid = Object.hasOwn(value.features, 'solve-it-grid') ? value.features['solve-it-grid'] : { items: [] };
  const crossword = value.features.crossword || { items: [] };
  const guide = Object.hasOwn(value.features, 'guide') ? value.features['guide']
    : Object.hasOwn(value.features, 'study-guide') ? value.features['study-guide'] : { items: [] };
  const knowledgeCheck = Object.hasOwn(value.features, 'knowledge-check') ? value.features['knowledge-check'] : { items: [] };
  const regularExpression = Object.hasOwn(value.features, 'regular-expression') ? value.features['regular-expression'] : emptyRegularExpression();
  validateRegularExpression(regularExpression);
  const finiteAutomata = migrateLegacyAutomata(
    value.features['finite-automata'], Object.hasOwn(value.features, 'finite-automata'),
    value.features['transition-graph'], Object.hasOwn(value.features, 'transition-graph'),
  );
  const contextFreeGrammar = Object.hasOwn(value.features, 'context-free-grammar') ? value.features['context-free-grammar'] : emptyContextFreeGrammar();
  validateContextFreeGrammar(contextFreeGrammar);
  const pushdown = Object.hasOwn(value.features, 'pushdown-automata') ? value.features['pushdown-automata'] : emptyPushdown();
  validatePushdown(pushdown);
  const turing = Object.hasOwn(value.features, 'turing-machine') ? value.features['turing-machine'] : emptyMachine();
  validateMachine(turing, 'tm');
  const post = Object.hasOwn(value.features, 'post-machine') ? value.features['post-machine'] : emptyMachine();
  validateMachine(post, 'pm');
  validateGuide(guide);
  validateKnowledgeCheck(knowledgeCheck);
  validateNotebook(notebook);
  validateIndexCards(indexCards);
  validateWordSearch(wordSearch);
  validateTodoLists(todoLists);
  validateSolveItGrid(solveItGrid);
  validateCrossword(crossword);
  const statistics = Object.hasOwn(value, 'statistics') ? value.statistics : emptyStatistics();
  validateStatistics(statistics);
  return { format: 'dynamic-learner', version: 1,
    statistics,
    features: { 'regular-expression': regularExpression, 'finite-automata': finiteAutomata, 'context-free-grammar': contextFreeGrammar, 'pushdown-automata': pushdown, 'turing-machine': turing, 'post-machine': post, notebook, 'todo-list': todoLists, 'solve-it-grid': solveItGrid, 'index-cards': indexCards, 'word-search': wordSearch, crossword, 'guide': guide, 'knowledge-check': knowledgeCheck } };

}
