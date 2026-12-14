import { h, type VNode } from 'vue';
import { PushdownAutomata } from './tools/formal-languages/pushdown-automata/pushdown-automata.ts';
import { TuringMachine } from './tools/formal-languages/turing-machine/turing-machine.ts';
import { PostMachine } from './tools/formal-languages/post-machine/post-machine.ts';
import type { PushdownModel, MachineDraft } from './tools/formal-languages/shared/machine-model.ts';
import { ContextFreeGrammar } from './tools/formal-languages/context-free-grammar/context-free-grammar.ts';
import type { ContextFreeGrammarModel } from './tools/formal-languages/context-free-grammar/model.ts';
import { TransitionGraph } from './tools/formal-languages/transition-graph/transition-graph.ts';
import type { TransitionGraphModel } from './tools/formal-languages/transition-graph/model.ts';
import { FiniteAutomata } from './tools/formal-languages/finite-automata/finite-automata.ts';
import type { FiniteAutomataModel } from './tools/formal-languages/finite-automata/model.ts';
import { RegularExpression } from './tools/formal-languages/regular-expression/regular-expression.ts';
import type { RegularExpressionModel } from './tools/formal-languages/regular-expression/model.ts';
import { PeriodicTable } from './tools/chemistry/periodic-table/periodic-table.ts';
import { Calculator } from './tools/calculator/calculator.ts';
import { Notebook } from './work/notebook/notebook.ts';
import { TodoList } from './work/todo-list/todo-list.ts';
import { SolveItGrid } from './work/solve-it-grid/solve-it-grid.ts';
import { IndexCards } from './study/index-cards/index-cards.ts';
import { WordSearch } from './study/word-search/word-search.ts';
import { Crossword } from './study/crossword/crossword.ts';
import { Guide } from './master/guide/guide.ts';
import { KnowledgeCheck } from './master/review/knowledge-check.ts';
import { featureDefinitions, type FeatureDefinition, type FeatureId } from './feature-definitions.ts';
import type { Notebook as NotebookModel } from './work/notebook/library-model.ts';
import type { IndexCards as IndexCardsModel } from './study/index-cards/tree-model.ts';
import type { WordSearch as WordSearchModel } from './study/word-search/library-model.ts';
import type { Crossword as CrosswordModel } from './study/crossword/library-model.ts';
import type { KnowledgeCheck as KnowledgeCheckModel } from './master/review/library-model.ts';
import type { GuideModel } from './master/guide/library-model.ts';
import type { TodoLists } from './work/todo-list/library-model.ts';
import type { SolveItGridModel } from './work/solve-it-grid/library-model.ts';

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

export const features = featureDefinitions.map((definition) => ({
  ...definition,
  render: (models: FeatureModels) => renderers[definition.id](definition, models),
}));
