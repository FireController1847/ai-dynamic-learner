import { resolveEmbed } from '../../embed-registry.ts';
import type { Question, QuestionResponse } from './question-model.ts';

// Review stores multi-part responses in order. Each tool version defines that
// order for the frozen document, regardless of the order fields were edited.
export function toolActivity(question: Question, response?: QuestionResponse) {
  const tool = resolveEmbed(question.embed);
  const values = Array.isArray(response) ? response : [];
  const responses = Object.fromEntries(tool.slots.map(({ id }, index) => [id, values[index] ?? '']));
  return { tool, responses };
}

export function toolResults(question: Question, response?: QuestionResponse) {
  const { tool, responses } = toolActivity(question, response);
  return tool.evaluate(responses).map((result, index) => ({
    ...result, label: tool.slots[index].label, response: tool.formatResponse(result.id, responses[result.id]),
    expected: tool.formatResponse(result.id, result.expected),
  }));
}

export function validateToolResponses(questions: readonly Question[], entries: Record<string, unknown>) {
  for (const question of questions) {
    if (question.type !== 'embedded-tool' || !Object.hasOwn(entries, question.id)) continue;
    const values = entries[question.id];
    const tool = resolveEmbed(question.embed);
    if (!Array.isArray(values) || values.length !== tool.slots.length) throw new Error('Invalid embedded answer count.');
    tool.parseResponses(Object.fromEntries(tool.slots.map(({ id }, index) => [id, values[index]])));
  }
}
