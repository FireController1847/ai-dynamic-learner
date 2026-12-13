import { resolveEmbed } from '../tool-embeds/index.ts';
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
    ...result, label: tool.slots[index].label, response: responses[result.id],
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

// Navigation and retries use whole questions. Assessment totals count each
// editable field as one point, including partial credit on incomplete tables.
export function assessmentPoints(questions: readonly Question[], responses: Record<string, QuestionResponse>,
  correctIds: ReadonlySet<string>) {
  let score = 0, scoredCount = 0;
  for (const question of questions) {
    if (question.type === 'statement') continue;
    if (question.type === 'embedded-tool') {
      const results = toolResults(question, responses[question.id]);
      scoredCount += results.length;
      score += results.filter(result => result.correct).length;
    } else {
      scoredCount++;
      if (correctIds.has(question.id)) score++;
    }
  }
  return { score, scoredCount };
}
