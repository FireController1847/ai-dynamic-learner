import { h, type VNode } from 'vue';
import { lazyComponent } from '../../../../components/lazy-component.ts';
import { defineTool } from '../../../../core/embeds/api.ts';
import { answerRules, defaults, parseConfig, type AtomicEditorConfig } from './embed-model.ts';

const Editor = lazyComponent(() => import(/* webpackChunkName: "atomic-editor-embed" */ './embed.ts').then(module => module.AtomicEditorEmbedEditor));
const View = lazyComponent(() => import(/* webpackChunkName: "atomic-editor-embed" */ './embed.ts').then(module => module.AtomicEditorEmbedView));

export const atomicEditorTool = defineTool<AtomicEditorConfig, VNode>({
  id: 'atomic-editor',
  version: 1,
  label: 'Atomic Editor',
  parse: parseConfig,
  defaults,
  answers: answerRules,
  author: (config, replace) => h(Editor, { config, onReplace: replace }),
  render: (config, host) => h(View, { config, host }),
});
