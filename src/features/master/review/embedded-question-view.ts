import { h } from 'vue';
import { embeddedTools, resolveEmbed } from '../../tools/embeds/index.ts';
import { toolActivity, toolResults } from './embedded-question.ts';
import type { Question, QuestionResponse } from './question-model.ts';

export function toolEditor(question: Question) {
  const tool = resolveEmbed(question.embed);
  return h('div', { class: 'knowledge-tool-editor' }, [
    h('label', { class: 'knowledge-field' }, ['Tool', h('select', {
      value: tool.document.tool,
      onChange: (event: Event) => {
        if (!(event.target instanceof HTMLSelectElement)) return;
        const next = embeddedTools[event.target.selectedIndex];
        if (next) question.embed = next.create();
      },
    }, embeddedTools.map(entry => h('option', { value: entry.id }, entry.label)))]),
    h('p', { class: 'knowledge-muted' }, 'Make at least one field editable. With partial credit enabled, each editable field is worth one point.'),
    tool.author?.(document => { question.embed = document; }),
  ]);
}

export function toolQuestion(question: Question, response: QuestionResponse, update?: (values: string[]) => void) {
  const { tool, responses } = toolActivity(question, response);
  const filled = tool.slots.filter(slot => responses[slot.id].trim()).length;
  return h('div', { key: question.id, class: 'knowledge-tool-question' }, [
    h('p', { class: 'knowledge-muted' }, filled + ' of ' + tool.slots.length + ' fields filled'),
    tool.render({ responses, onResponse: update && ((id, value) => {
      responses[id] = value;
      update(tool.slots.map(slot => responses[slot.id]));
    }) }),
  ]);
}

export function toolFeedback(question: Question, response: QuestionResponse, showAnswers: boolean) {
  const results = toolResults(question, response);
  return h('div', [
    h('p', results.filter(result => result.correct).length + ' of ' + results.length + ' fields correct.'),
    h('ol', { class: 'knowledge-fill-blank-feedback-list' }, results.map(result =>
      h('li', { key: result.id, class: result.correct ? 'is-correct' : 'is-incorrect' }, [
        h('strong', result.label + ' · ' + (result.correct ? 'Correct' : result.answered ? 'Incorrect' : 'Unanswered')),
        result.answered ? h('span', { class: 'knowledge-fill-blank-feedback-response' }, 'Your answer: ' + result.response) : null,
        showAnswers ? h('span', { class: 'knowledge-fill-blank-feedback-answer' }, 'Correct answer: ' + result.expected) : null,
      ]))),
  ]);
}

export function toolAnswerKey(question: Question) {
  const tool = resolveEmbed(question.embed);
  return tool.render({ responses: Object.fromEntries(tool.evaluate({}).map(result => [result.id, result.expected])) });
}
