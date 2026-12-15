import { gradingDescription } from './session-settings.ts';
import type { AnswerStrictness } from '../../../../packages/@dynamic-learner/answer-matching/src/index.ts';
import { defineComponent, h, type PropType } from 'vue';
import { AnswerStrictnessField } from '../../../components/study/answer-strictness-field.ts';
import { inputValue } from '../../../core/browser/dom.ts';
import { MAX_TEXT } from './question-model.ts';
import { DEFAULT_SESSION_QUESTION_LIMIT, DEFAULT_TEST_QUESTION_LIMIT, type QuestionOrder, type QuestionPresentation, type SetOptions } from './set-options.ts';

export const SetOptionsEditor = defineComponent({
  name: 'KnowledgeSetOptions',
  props: {
    options: { type: Object as PropType<SetOptions>, required: true },
    questionCount: { type: Number, required: true },
  },
  setup(props) {
    function questionLimitControls(key: 'quizQuestionLimit' | 'testQuestionLimit', label: string) {
      return [
        h('label', { class: 'knowledge-option-toggle' }, [h('input', {
          type: 'checkbox',
          checked: props.options[key] !== null,
          onChange: (event: Event) => {
            props.options[key] = (event.target as HTMLInputElement).checked
              ? (key === 'testQuestionLimit' ? DEFAULT_TEST_QUESTION_LIMIT : DEFAULT_SESSION_QUESTION_LIMIT) : null;
          },
        }), `Limit ${label} questions`]),
        props.options[key] !== null ? h('label', { class: 'knowledge-field' }, [
          `Maximum ${label} questions`,
          h('input', {
            type: 'number', min: 1, step: 1, required: true,
            value: props.options[key],
            onInput: (event: Event) => { props.options[key] = Number(inputValue(event)); },
          }),
        ]) : null,
      ];
    }

    return () => h('section', { class: 'knowledge-options', 'aria-label': 'Set options' }, [
      h('h3', 'Set options'),
      h('label', { class: 'knowledge-field' }, ['Description (optional)', h('textarea', {
        rows: 4, maxlength: MAX_TEXT, value: props.options.description,
        onInput: (event: Event) => { props.options.description = inputValue(event); },
      })]),
      h('p', { class: 'knowledge-muted' }, 'Shown before starting a Quiz or Test. Explain the topic or what to expect.'),

      h('h3', 'Answer matching'),
      h(AnswerStrictnessField, {
        id: 'knowledge-short-answer-strictness',
        label: 'Short Answer strictness',
        value: props.options.shortAnswerStrictness,
        onChange: (value: AnswerStrictness) => { props.options.shortAnswerStrictness = value; },
      }),
      h(AnswerStrictnessField, {
        id: 'knowledge-fill-blank-strictness',
        label: 'Fill in the Blanks strictness',
        value: props.options.fillBlankAnswerStrictness,
        onChange: (value: AnswerStrictness) => { props.options.fillBlankAnswerStrictness = value; },
      }),
      h('p', { class: 'knowledge-muted' },
        'These are independent. Level 1 requires normalized exact answers; higher levels add spelling tolerance, linguistic equivalents, and then conservative semantic equivalents.'),

      h('h3', 'Quiz & Test defaults'),
      h('label', { class: 'knowledge-option-toggle' }, [h('input', {
        type: 'checkbox', checked: props.options.partialCredit,
        onChange: (event: Event) => { props.options.partialCredit = (event.target as HTMLInputElement).checked; },
      }), 'Allow partial credit']),
      h('p', { class: 'knowledge-muted' }, gradingDescription(props.options.partialCredit)),
      h('label', { class: 'knowledge-field' }, ['Question order', h('select', {
        value: props.options.assessmentOrder,
        onChange: (event: Event) => { props.options.assessmentOrder = inputValue(event) as QuestionOrder; },
      }, [
        h('option', { value: 'forward' }, 'In order'),
        h('option', { value: 'backward' }, 'Reverse order'),
        h('option', { value: 'shuffle' }, 'Shuffle'),
      ])]),

      h('label', { class: 'knowledge-option-toggle' }, [h('input', {
        type: 'checkbox', checked: props.options.shuffleChoices,
        onChange: (event: Event) => { props.options.shuffleChoices = (event.target as HTMLInputElement).checked; },
      }), 'Shuffle multiple-choice choices']),
      h('p', { class: 'knowledge-muted' }, 'Dropdown answer options are always shuffled independently of their matching rows. These defaults are fixed for Test; Quiz can customize them before starting.'),

      h('h3', 'Quiz settings'),
      ...questionLimitControls('quizQuestionLimit', 'Quiz/Study'),
      h('p', { class: 'knowledge-muted' }, 'Study uses this limit and samples questions evenly across the set. Quiz applies the limit after ordering. If fewer questions are available, all are used.'),
      h('label', { class: 'knowledge-field' }, ['Question layout', h('select', {
        value: props.options.quizPresentation,
        onChange: (event: Event) => { props.options.quizPresentation = inputValue(event) as QuestionPresentation; },
      }, [
        h('option', { value: 'scroll' }, 'All questions (vertical scroll)'),
        h('option', { value: 'one-at-a-time' }, 'One at a time'),
      ])]),
      props.options.quizPresentation === 'one-at-a-time' ? h('label', { class: 'knowledge-option-toggle' }, [h('input', {
        type: 'checkbox', checked: props.options.quizAllowBack,
        onChange: (event: Event) => { props.options.quizAllowBack = (event.target as HTMLInputElement).checked; },
      }), 'Allow going back to earlier questions']) : null,
      h('label', { class: 'knowledge-field' }, ['Allowed attempts per question', h('input', {
        type: 'number', min: 1, step: 1, required: true, value: props.options.quizAttempts,
        onInput: (event: Event) => { props.options.quizAttempts = Number(inputValue(event)); },
      })]),
      h('p', { class: 'knowledge-muted' }, 'Quiz uses these defaults unless the learner chooses Customize Settings. In scrolling mode each question keeps its own Check answer button.'),

      h('h3', 'Test settings'),
      ...questionLimitControls('testQuestionLimit', 'Test'),
      h('p', { class: 'knowledge-muted' }, 'Test applies this independent limit after ordering. If fewer questions are available, all are used.'),
      h('label', { class: 'knowledge-field' }, ['Question layout', h('select', {
        value: props.options.testPresentation,
        onChange: (event: Event) => { props.options.testPresentation = inputValue(event) as QuestionPresentation; },
      }, [
        h('option', { value: 'scroll' }, 'All questions (vertical scroll)'),
        h('option', { value: 'one-at-a-time' }, 'One at a time'),
      ])]),
      props.options.testPresentation === 'one-at-a-time' ? h('label', { class: 'knowledge-option-toggle' }, [h('input', {
        type: 'checkbox', checked: props.options.testAllowBack,
        onChange: (event: Event) => { props.options.testAllowBack = (event.target as HTMLInputElement).checked; },
      }), 'Allow going back to earlier questions']) : null,
      h('label', { class: 'knowledge-option-toggle' }, [h('input', {
        type: 'checkbox', checked: props.options.timeLimitMinutes !== null,
        onChange: (event: Event) => { props.options.timeLimitMinutes = (event.target as HTMLInputElement).checked ? 15 : null; },
      }), 'Use a time limit']),
      props.options.timeLimitMinutes !== null ? h('label', { class: 'knowledge-field' }, ['Time limit (minutes)', h('input', {
        type: 'number', min: 1, max: 1440, step: 1, required: true, value: props.options.timeLimitMinutes,
        onInput: (event: Event) => { props.options.timeLimitMinutes = Number(inputValue(event)); },
      })]) : null,
      h('p', { class: 'knowledge-muted' }, 'The clock starts when you press Start test. When time runs out, your current answers are submitted.'),
      h('label', { class: 'knowledge-option-toggle' }, [h('input', {
        type: 'checkbox', checked: props.options.showTestAnswers,
        onChange: (event: Event) => { props.options.showTestAnswers = (event.target as HTMLInputElement).checked; },
      }), 'Show correct/wrong answers after the Test']),
      h('p', { class: 'knowledge-muted' }, 'Turn this off for score-only Test results. Test layout and navigation are fixed by the creator.'),
    ]);
  },
});
