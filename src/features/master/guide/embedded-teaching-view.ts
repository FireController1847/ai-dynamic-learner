import type { ToolEmbed } from '../../../core/embeds/api.ts';
import { defineComponent, h, ref, watch, type PropType } from 'vue';
import { embeddedTools, resolveEmbed } from '../../embed-registry.ts';
import type { TeachingBlock } from './teaching-blocks.ts';
import { parseGuideToolResponses } from './embedded-teaching-model.ts';

type EmbeddedBlock = Extract<TeachingBlock, { kind: 'embedded-tool' }>;

export function guideToolEditor(block: EmbeddedBlock, replace: (document: ToolEmbed) => void) {
  const tool = resolveEmbed(block.embed);
  return h('div', { class: 'guide-tool-editor' }, [
    h('label', { class: 'guide-teach-field' }, [
      h('span', 'Tool'),
      h('select', {
        value: tool.document.tool,
        onChange: (event: Event) => {
          if (!(event.target instanceof HTMLSelectElement)) return;
          const next = embeddedTools.find(entry => entry.id === (event.target as HTMLSelectElement).value);
          if (next) replace(next.create());
        },
      }, embeddedTools.map(entry => h('option', { key: entry.id, value: entry.id }, entry.label))),
    ]),
    h('p', { class: 'guide-teach-hint' }, 'Use the tool as an interactive illustration or make fields editable for optional practice. Guide does not grade answers.'),
    tool.author?.(document => replace(resolveEmbed(document).document)),
  ]);
}

export const GuideEmbeddedTool = defineComponent({
  name: 'GuideEmbeddedTool',
  props: {
    block: { type: Object as PropType<EmbeddedBlock>, required: true },
    response: { type: String, required: true },
  },
  emits: { answer: (_response: string) => true },
  setup(props, { emit }) {
    const checked = ref(false);
    watch(() => props.response, () => { checked.value = false; });
    return () => {
      const tool = resolveEmbed(props.block.embed);
      const responses = parseGuideToolResponses(props.block.embed, props.response);
      const results = checked.value ? tool.evaluate(responses) : [];
      return h('div', { class: 'guide-embedded-tool' }, [
        tool.render({
          responses,
          onResponse: (id, value) => {
            const next = { ...responses, [id]: value };
            if (!value) delete next[id];
            const valid = tool.parseResponses(next);
            checked.value = false;
            emit('answer', JSON.stringify(valid));
          },
        }),
        tool.slots.length ? h('div', { class: 'guide-embedded-tool-actions' }, [
          h('button', { type: 'button', class: 'quiet-button', 'aria-expanded': checked.value,
            onClick: () => { checked.value = !checked.value; } }, checked.value ? 'Hide feedback' : 'Check answers'),
          h('button', { type: 'button', class: 'quiet-button',
            disabled: !Object.keys(responses).length,
            onClick: () => { checked.value = false; emit('answer', ''); } }, 'Clear answers'),
        ]) : null,
        checked.value && results.length ? h('div', { class: 'guide-lesson-feedback', role: 'status' }, [
          h('strong', 'Review your answers'),
          h('ol', { class: 'guide-embedded-tool-results' }, results.map((result, index) =>
            h('li', { key: result.id }, [
              h('strong', tool.slots[index].label + ' · '),
              result.correct ? 'Correct' : (result.answered ? 'Try again' : 'Unanswered') + ' · Answer: ' + tool.formatResponse(result.id, result.expected),
            ]))),
        ]) : null,
      ]);
    };
  },
});
