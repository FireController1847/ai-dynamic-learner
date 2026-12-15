import { h, type VNode } from 'vue';
import { defineTool } from '../../../../core/embeds/api.ts';
import { lazyComponent } from '../../../../components/lazy-component.ts';
import { answerRules, defaults, parseConfig, type TableConfig } from './embed-model.ts';

// Workspace validation and answer evaluation remain synchronous. Only the
// authoring and rendering views require the graphical tool implementation.
const Editor = lazyComponent(() => import(/* webpackChunkName: "periodic-table-embed" */ './embed.ts').then(module => module.PeriodicTableEmbedEditor));
const View = lazyComponent(() => import(/* webpackChunkName: "periodic-table-embed" */ './embed.ts').then(module => module.PeriodicTableEmbedView));

export const periodicTableTool = defineTool<TableConfig, VNode>({
  id: 'periodic-table', version: 1, label: 'Periodic Table',
  parse: parseConfig, defaults, answers: answerRules,
  author: (config, replace) => h(Editor, { config, onReplace: replace }),
  render: (config, host) => h(View, { config, host }),
});
