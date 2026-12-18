import { defineComponent, h, ref, type PropType } from 'vue';
import { toolAnswerKey, toolQuestion } from '../embedded-question-view.ts';
import { MarkdownContent } from '../../../../components/markdown/markdown-content.ts';
import { parseFillBlankTemplate } from '../../../../core/study/fill-blank.ts';
import { questionTypeLabel } from './question-mix.ts';
import { questionDisplayPrompt, type Question } from '../question-model.ts';

// Mount only expanded worksheets. A catalog preview can contain dozens of tables.
const WorksheetPreview = defineComponent({
  props: { question: { type: Object as PropType<Question>, required: true } },
  setup(props) {
    const open = ref(false);
    const answers = ref(false);
    const values = ref<string[]>([]);
    return () => h('details', {
      onToggle: (event: Event) => {
        if (event.currentTarget instanceof HTMLDetailsElement) open.value = event.currentTarget.open;
      },
    }, [
      h('summary', 'Try worksheet'),
      open.value ? h('div', [
        answers.value ? toolAnswerKey(props.question) : toolQuestion(props.question, values.value, next => { values.value = next; }),
        h('button', { type: 'button', class: 'quiet-button', onClick: () => { answers.value = !answers.value; } },
          answers.value ? 'Return to worksheet' : 'Reveal answer'),
      ]) : null,
    ]);
  },
});

/** Identical, safe question previews for new sets and questions appended to a set. */
export function reviewAiQuestionPreview(question: Question, index: number) {
  const answers = question.type === 'parameterized'
    ? (question.parameters?.rules.answers ?? []).map(answer => `${answer.label}: ${answer.expression ?? `Solver output ${answer.solverKey}`}`)
    : question.type === 'dropdown' ? (question.matches ?? []).map(row => `${row.label}: ${row.answer}`)
    : question.type === 'fill-in-the-blanks' ? parseFillBlankTemplate(question.prompt).answers
    : question.type === 'statement' ? [] : question.correctAnswers ?? [question.answer];
  return h('li', { key: question.id }, [
    h('span', { class: 'study-ai-muted review-preview-question-meta' }, [
      h('span', { class: 'review-preview-question-number' }, String(index + 1)),
      h('span', { class: 'review-preview-question-separator' }, ' · '),
      h('span', { class: 'review-preview-question-type' }, questionTypeLabel(question.type)),
    ]),
    h('strong', questionDisplayPrompt(question)),
    question.context?.trim() ? h(MarkdownContent, { text: question.context, class: 'knowledge-question-context' }) : null,
    question.type === 'dropdown' ? h('ul', (question.matches ?? []).map(row => h('li', row.label))) : null,
    question.parameters?.rules.solver?.package ? h('p', { class: 'study-ai-muted' },
      `Includes uploaded solver: ${question.parameters.rules.solver.package.label}. Code runs only when previewing or reviewing a generated variant.`) : null,
    question.choices.length ? h('ul', question.choices.map(choice => h('li', choice))) : null,
    question.type === 'embedded-tool' ? h(WorksheetPreview, { question }) : question.type !== 'statement' ? h('details', [
      h('summary', 'Reveal answer'),
      h('p', answers.join(' · ')),
      question.explanation ? h('p', question.explanation) : null,
    ]) : null,
  ]);
}
