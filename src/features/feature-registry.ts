import { h, type VNode } from 'vue';
import { lazyComponent, preloadLazyComponent } from '../components/lazy-component.ts';

import type { PushdownModel, MachineDraft } from './tools/formal-languages/shared/machine-model.ts';

import type { ContextFreeGrammarModel } from './tools/formal-languages/context-free-grammar/model.ts';

import type { TransitionGraphModel } from './tools/formal-languages/transition-graph/model.ts';

import type { FiniteAutomataModel } from './tools/formal-languages/finite-automata/model.ts';

import type { RegularExpressionModel } from './tools/formal-languages/regular-expression/model.ts';

import { featureDefinitions, type FeatureDefinition, type FeatureId } from './feature-definitions.ts';
import type { Notebook as NotebookModel } from './work/notebook/library-model.ts';
import type { IndexCards as IndexCardsModel } from './study/index-cards/tree-model.ts';
import type { WordSearch as WordSearchModel } from './study/word-search/library-model.ts';
import type { Crossword as CrosswordModel } from './study/crossword/library-model.ts';
import type { KnowledgeCheck as KnowledgeCheckModel } from './master/review/library-model.ts';
import type { GuideModel } from './master/guide/library-model.ts';
import type { TodoLists } from './work/todo-list/library-model.ts';
import type { SolveItGridModel } from './work/solve-it-grid/library-model.ts';

const PushdownAutomata = lazyComponent(() => import(/* webpackChunkName: "feature-pushdown-automata" */ './tools/formal-languages/pushdown-automata/pushdown-automata.ts').then(module => module.PushdownAutomata));
const TuringMachine = lazyComponent(() => import(/* webpackChunkName: "feature-turing-machine" */ './tools/formal-languages/turing-machine/turing-machine.ts').then(module => module.TuringMachine));
const PostMachine = lazyComponent(() => import(/* webpackChunkName: "feature-post-machine" */ './tools/formal-languages/post-machine/post-machine.ts').then(module => module.PostMachine));
const ContextFreeGrammar = lazyComponent(() => import(/* webpackChunkName: "feature-context-free-grammar" */ './tools/formal-languages/context-free-grammar/context-free-grammar.ts').then(module => module.ContextFreeGrammar));
const TransitionGraph = lazyComponent(() => import(/* webpackChunkName: "feature-transition-graph" */ './tools/formal-languages/transition-graph/transition-graph.ts').then(module => module.TransitionGraph));
const FiniteAutomata = lazyComponent(() => import(/* webpackChunkName: "feature-finite-automata" */ './tools/formal-languages/finite-automata/finite-automata.ts').then(module => module.FiniteAutomata));
const RegularExpression = lazyComponent(() => import(/* webpackChunkName: "feature-regular-expression" */ './tools/formal-languages/regular-expression/regular-expression.ts').then(module => module.RegularExpression));
const PeriodicTable = lazyComponent(() => import(/* webpackChunkName: "feature-periodic-table" */ './tools/chemistry/periodic-table/periodic-table.ts').then(module => module.PeriodicTable));
const AtomicEditor = lazyComponent(() => import(/* webpackChunkName: "feature-atomic-editor" */ './tools/chemistry/atomic-editor/atomic-editor.ts').then(module => module.AtomicEditor));
const Calculator = lazyComponent(() => import(/* webpackChunkName: "feature-calculator" */ './tools/calculator/calculator.ts').then(module => module.Calculator));
const Notebook = lazyComponent(() => import(/* webpackChunkName: "feature-notebook" */ './work/notebook/notebook.ts').then(module => module.Notebook));
const TodoList = lazyComponent(() => import(/* webpackChunkName: "feature-todo-list" */ './work/todo-list/todo-list.ts').then(module => module.TodoList));
const SolveItGrid = lazyComponent(() => import(/* webpackChunkName: "feature-solve-it-grid" */ './work/solve-it-grid/solve-it-grid.ts').then(module => module.SolveItGrid));
const IndexCards = lazyComponent(() => import(/* webpackChunkName: "feature-index-cards" */ './study/index-cards/index-cards.ts').then(module => module.IndexCards));
const WordSearch = lazyComponent(() => import(/* webpackChunkName: "feature-word-search" */ './study/word-search/word-search.ts').then(module => module.WordSearch));
const Crossword = lazyComponent(() => import(/* webpackChunkName: "feature-crossword" */ './study/crossword/crossword.ts').then(module => module.Crossword));
const Guide = lazyComponent(() => import(/* webpackChunkName: "feature-guide" */ './master/guide/guide.ts').then(module => module.Guide));
const KnowledgeCheck = lazyComponent(() => import(/* webpackChunkName: "feature-review" */ './master/review/knowledge-check.ts').then(module => module.KnowledgeCheck));

export interface FeatureModels {
  'pushdown-automata': PushdownModel;
  'turing-machine': MachineDraft;
  'post-machine': MachineDraft;
  'context-free-grammar': ContextFreeGrammarModel;
  'transition-graph': TransitionGraphModel;
  'finite-automata': FiniteAutomataModel;
  'regular-expression': RegularExpressionModel;
  'guide': GuideModel;
  'knowledge-check': KnowledgeCheckModel;
  notebook: NotebookModel;
  'todo-list': TodoLists;
  'solve-it-grid': SolveItGridModel;
  'index-cards': IndexCardsModel;
  'word-search': WordSearchModel;
  crossword: CrosswordModel;
}

// Each renderer keeps the component and its model paired at the typed boundary.
const renderers: Record<FeatureId, (definition: FeatureDefinition, models: FeatureModels) => VNode> = {
  'pushdown-automata': (definition, models) => h(PushdownAutomata, { key: definition.id, model: models['pushdown-automata'] }),
  'turing-machine': (definition, models) => h(TuringMachine, { key: definition.id, model: models['turing-machine'] }),
  'post-machine': (definition, models) => h(PostMachine, { key: definition.id, model: models['post-machine'] }),
  'context-free-grammar': (definition, models) => h(ContextFreeGrammar, { key: definition.id, model: models['context-free-grammar'] }),
  'transition-graph': (definition, models) => h(TransitionGraph, { key: definition.id, model: models['transition-graph'] }),
  'finite-automata': (definition, models) => h(FiniteAutomata, { key: definition.id, model: models['finite-automata'] }),
  'regular-expression': (definition, models) => h(RegularExpression, { key: definition.id, model: models['regular-expression'] }),
  'periodic-table': (definition) => h(PeriodicTable, { key: definition.id }),
  'atomic-editor': (definition) => h(AtomicEditor, { key: definition.id, title: definition.label }),
  calculator: (definition) => h(Calculator, { key: definition.id, title: definition.label }),
  notebook: (definition, models) => h(Notebook, { key: definition.id, title: definition.label, model: models.notebook }),
  'todo-list': (definition, models) => h(TodoList, { key: definition.id, title: definition.label, model: models['todo-list'] }),
  'solve-it-grid': (definition, models) => h(SolveItGrid, { key: definition.id, title: definition.label, model: models['solve-it-grid'] }),
  'index-cards': (definition, models) => h(IndexCards, { key: definition.id, title: definition.label, model: models['index-cards'] }),
  'word-search': (definition, models) => h(WordSearch, { key: definition.id, title: definition.label, model: models['word-search'] }),
  crossword: (definition, models) => h(Crossword, { key: definition.id, title: definition.label, model: models.crossword }),
  'guide': (definition, models) => h(Guide, { key: definition.id, title: definition.label, model: models['guide'] }),
  'knowledge-check': (definition, models) => h(KnowledgeCheck, {
    key: definition.id,
    title: definition.label,
    model: models['knowledge-check'],
    indexCards: models['index-cards'],
  }),
};

// Use the same lazy component instances for startup and normal navigation.
const routeComponents = {
  'pushdown-automata': PushdownAutomata,
  'turing-machine': TuringMachine,
  'post-machine': PostMachine,
  'context-free-grammar': ContextFreeGrammar,
  'transition-graph': TransitionGraph,
  'finite-automata': FiniteAutomata,
  'regular-expression': RegularExpression,
  'periodic-table': PeriodicTable,
  'atomic-editor': AtomicEditor,
  calculator: Calculator,
  notebook: Notebook,
  'todo-list': TodoList,
  'solve-it-grid': SolveItGrid,
  'index-cards': IndexCards,
  'word-search': WordSearch,
  crossword: Crossword,
  guide: Guide,
  'knowledge-check': KnowledgeCheck,
} satisfies Record<FeatureId, Parameters<typeof preloadLazyComponent>[0]>;

export const features = featureDefinitions.map((definition) => ({
  ...definition,
  preload: () => preloadLazyComponent(routeComponents[definition.id]),
  render: (models: FeatureModels) => renderers[definition.id](definition, models),
}));
