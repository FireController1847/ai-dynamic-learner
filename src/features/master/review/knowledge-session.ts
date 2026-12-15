import { canCheckResponse, questionPoints } from './assessment-scoring.ts';
import { toolAnswerKey, toolFeedback, toolQuestion } from './embedded-question-view.ts';
import { generatedAnswerCorrect } from '../../../core/parameterized/answers.ts';
import { useStudySession } from '../../../components/study/use-study-session.ts';
import { maskFillBlankAnswers, parseFillBlankTemplate } from '../../../core/study/fill-blank.ts';
import type { CheckItem } from './library-model.ts';
import type { CheckModeId } from './check-types.ts';
import { answerCorrect, fillBlankCorrectness, questionScored, type Question, type QuestionResponse } from './question-model.ts';
import { inputValue } from '../../../core/browser/dom.ts';
import { Icon } from '../../../components/icon.ts';
import { MarkdownContent } from '../../../components/markdown/markdown-content.ts';
import { SessionIntro } from './session-intro.ts';
import { SessionQuestionCoverage } from './session-question-coverage.ts';
import { StudySessionReview } from './study-session-review.ts';
import { reviewedStudyQuestions } from './last-study-session.ts';
import type { ReviewAttempt } from './attempt-history.ts';
import { answerStrictnessForQuestion, gradingDescription } from './session-settings.ts';
import { useKnowledgeSession } from './session-state.ts';
import { dropdownCorrectness } from './dropdown-model.ts';
import { enterReviewPanel, leaveReviewPanel, restoreReviewPanel } from './review-motion.ts';
import { computed, defineComponent, h, nextTick, onMounted, ref, Transition, watch, type PropType } from 'vue';

export const KnowledgeSession = defineComponent({
  name: 'KnowledgeSession',
  props: {
    item: { type: Object as PropType<CheckItem>, required: true },
    mode: { type: String as PropType<CheckModeId>, required: true },
    settings: { type: Object as PropType<import('./session-settings.ts').SessionSettings>, required: true },
    statisticsEnabled: { type: Boolean, default: true },
    autoResume: Boolean,
    historyAttempt: { type: Object as PropType<ReviewAttempt | null>, default: null },
  },
  emits: { back: () => true, build: () => true, paused: () => true },
  setup(props, { emit }) {
    const state = useKnowledgeSession(props.item, props.mode, props.settings,
      props.statisticsEnabled && !props.historyAttempt);
    const { questions, questionCount, options, position, responses, feedbackResponses, checked, revealed, hints, submitted, started, expired, ended,
      answered, resolved, grade, scoredCount, remaining, celebrating, attempts, flagged, studyChecks, studyCorrectChecks,
      start, end, check, submit, tick } = state;
    useStudySession(computed(() => started.value && !submitted.value && !ended.value));
    const fillBlankPrimaryButton = ref<HTMLButtonElement | null>(null);
    const backward = ref(false);
    const scrollSession = ref<HTMLElement | null>(null);
    const restartingStudy = ref(false);
    const reviewingStudy = ref(false);
    const viewingLastStudy = ref(false);
    type ResultFilter = 'all' | 'correct' | 'partial' | 'incorrect';
    const resultFilter = ref<ResultFilter>('all');
    watch(submitted, (isSubmitted) => {
      if (!isSubmitted) resultFilter.value = 'all';
    });
    onMounted(() => {
      if (props.historyAttempt) state.showHistory(props.historyAttempt);
      else if (props.autoResume) void state.resume();
    });

    function resetResultsScroll(element: Element) {
      if (!(element instanceof HTMLElement) || !element.classList.contains('knowledge-session-results')) return;
      // The workspace scrolls above the fixed organization footer. Reset before the entrance animation.
      element.closest<HTMLElement>('.knowledge-set-workspace')?.scrollTo({ top: 0, behavior: 'instant' });
    }

    function onSessionViewEntered(element: Element) {
      enterReviewPanel(element);
      resetResultsScroll(element);
    }

    function changeResultsTab(event: KeyboardEvent) {
      const tabs: ResultFilter[] = ['all', 'correct', 'partial', 'incorrect'];
      const current = tabs.indexOf(resultFilter.value);
      const next = event.key === 'ArrowRight' ? (current + 1) % tabs.length
        : event.key === 'ArrowLeft' ? (current + tabs.length - 1) % tabs.length
          : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
      if (next < 0) return;
      event.preventDefault();
      resultFilter.value = tabs[next]!;
      (event.currentTarget as HTMLButtonElement).parentElement
        ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
    }


    function pauseSession() {
      if (state.pause()) emit('paused');
    }

    function doneReviewingButton() {
      return h('button', {
        type: 'button', class: 'card-primary-button',
        onClick: () => {
          if (props.historyAttempt) emit('back');
          else started.value = false;
        },
      }, 'Done reviewing');
    }

    const canPause = computed(() => props.statisticsEnabled && (props.mode === 'study' ||
      (props.mode === 'quiz' && options.value.timeLimitMinutes === null)));
    function sessionEndControls() {
      const endButton = h('button', { type: 'button', class: 'quiet-button',
        onClick: props.mode === 'study' ? end : state.leave },
      props.mode === 'study' ? 'End studying' : props.mode === 'quiz' ? 'End quiz' : 'End test');
      return h('div', { class: 'knowledge-session-end-actions', 'aria-label': 'Session actions' }, [
        canPause.value ? h('button', { type: 'button', class: 'quiet-button',
          onClick: pauseSession }, props.mode === 'study' ? 'Pause Studying' : 'Pause Quiz') : null,
        endButton,
      ]);
    }

    function scrollStudyToTop(scroller: HTMLElement | null) {
      scroller?.scrollTo({
        top: 0,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
    }

    async function reviewStudySession(event: MouseEvent) {
      if (props.mode !== 'study' || !started.value || reviewingStudy.value ||
          state.generating.value || state.submitting.value) return;
      const scroller = (event.currentTarget as HTMLElement).closest<HTMLElement>('.knowledge-set-workspace');
      if (options.value.presentation === 'scroll') state.completeStudyScrollPass();
      else state.finishStudyPass();
      state.saveStudyReview();
      reviewingStudy.value = true;
      await nextTick();
      scrollStudyToTop(scroller);
    }

    async function keepStudying(event: MouseEvent) {
      if (props.mode !== 'study' || !reviewingStudy.value || !started.value ||
          restartingStudy.value || state.generating.value || state.submitting.value) return;
      const scroller = (event.currentTarget as HTMLElement).closest<HTMLElement>('.knowledge-set-workspace');
      restartingStudy.value = true;
      try {
        // start() chooses fresh questions and clears all old round responses.
        await start();
        reviewingStudy.value = false;
        backward.value = false;
        await nextTick();
        scrollStudyToTop(scroller);
      } finally {
        restartingStudy.value = false;
      }
    }

    async function returnToStudyQuestions(event: MouseEvent) {
      const scroller = (event.currentTarget as HTMLElement).closest<HTMLElement>('.knowledge-set-workspace');
      reviewingStudy.value = false;
      await nextTick();
      scrollStudyToTop(scroller);
    }

    function studyFooterActions() {
      return h('div', { class: 'knowledge-study-finish-actions' }, [
        h('button', { type: 'button', class: 'quiet-button', onClick: end }, 'End studying'),
        h('button', {
          type: 'button', class: 'card-primary-button',
          disabled: state.generating.value,
          onClick: reviewStudySession,
        }, 'Review study session'),
      ]);
    }

    function moveQuestion(next: number) {
      tick();
      if (submitted.value || state.generating.value || state.submitting.value || next < 0 || next >= questions.value.length) return;
      if (next < position.value && props.mode !== 'study' && options.value.presentation === 'one-at-a-time' && !options.value.allowBack) return;
      backward.value = next < position.value;
      position.value = next;
    }

    function canJumpToFlag(index: number): boolean {
      if (index < 0 || index >= questions.value.length || submitted.value ||
          state.generating.value || state.submitting.value) return false;
      if (options.value.presentation === 'scroll' || props.mode === 'study') return true;
      if (index < position.value && !options.value.allowBack) return false;
      // Do not bypass the Quiz's per-question Check answer requirement.
      const current = questions.value[position.value];
      if (props.mode === 'quiz' && index > position.value && current &&
          questionScored(current) && !checked.value.has(current.id)) return false;
      return true;
    }

    function jumpToFlag(index: number) {
      if (!canJumpToFlag(index)) return;
      if (options.value.presentation === 'one-at-a-time') {
        moveQuestion(index);
        return;
      }
      const card = scrollSession.value?.querySelector<HTMLElement>(
        `[data-review-question-index="${index}"]`,
      );
      if (!card) return;
      card.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        block: 'start',
      });
      card.focus({ preventScroll: true });
    }

    function flagRail() {
      // Set insertion order reflects when the learner marked each question.
      // Removing and re-adding a flag intentionally moves it to the end.
      const indices = new Map(questions.value.map((question, index) => [question.id, index]));
      const entries = [...flagged.value].flatMap((id) => {
        const index = indices.get(id);
        return index === undefined ? [] : [{ question: questions.value[index]!, index }];
      });
      if (!entries.length) return null;
      return h('nav', { class: 'knowledge-flag-rail', 'aria-label': 'Flagged questions' }, [
        h('div', { class: 'knowledge-flag-rail-items' }, entries.map(({ question, index }) => {
          const accessible = canJumpToFlag(index);
          return h('button', {
            type: 'button', key: question.id,
            class: ['knowledge-flag-jump', { 'is-current': options.value.presentation === 'one-at-a-time' && index === position.value }],
            disabled: !accessible,
            title: accessible ? `Go to flagged question ${index + 1}` :
              `Question ${index + 1} cannot be revisited in this mode`,
            'aria-label': accessible ? `Go to flagged question ${index + 1}` :
              `Flagged question ${index + 1} (navigation unavailable)`,
            'aria-current': options.value.presentation === 'one-at-a-time' && index === position.value ? 'true' : undefined,
            onClick: () => jumpToFlag(index),
          }, [h(Icon, { name: 'bookmark' }), h('span', { class: 'knowledge-flag-jump-number' }, String(index + 1))]);
        })),
      ]);
    }

    function reveal(id: string, content: ReturnType<typeof h> | null) {
      return h(Transition, { name: 'knowledge-reveal', onBeforeLeave: leaveReviewPanel, onLeaveCancelled: restoreReviewPanel }, {
        default: () => content ? h('div', { key: id, class: 'knowledge-reveal' }, [
          h('div', { class: 'knowledge-reveal-inner' }, [content]),
        ]) : null,
      });
    }

    function currentResponse(question: Question): QuestionResponse {
      return responses.value[question.id] ?? (question.type === 'embedded-tool' || question.type === 'fill-in-the-blanks' || question.type === 'dropdown' ||
        question.type === 'parameterized' || (question.type === 'multiple-choice' && question.correctAnswers !== undefined) ? [] : '');
    }

    function textResponse(question: Question): string {
      const value = currentResponse(question);
      return typeof value === 'string' ? value : '';
    }

    function blankResponses(question: Question): string[] {
      const value = currentResponse(question);
      return Array.isArray(value) ? value : [];
    }

    function feedbackResponse(question: Question): QuestionResponse {
      return props.mode === 'quiz' && !checked.value.has(question.id)
        ? feedbackResponses.value[question.id] ?? currentResponse(question) : currentResponse(question);
    }

    function prepareAnswerEdit(question: Question) {
      if (props.mode === 'study') {
        checked.value.delete(question.id);
      } else if (props.mode === 'quiz' && options.value.presentation === 'one-at-a-time' &&
          options.value.allowBack && checked.value.has(question.id)) {
        // Once a completed Quiz answer changes, it is no longer checked. Give
        // the revised response a fresh attempt window rather than silently
        // regrading it or showing stale correctness feedback.
        checked.value.delete(question.id);
        delete attempts.value[question.id];
        delete feedbackResponses.value[question.id];
      }
    }

    function response(question: Question, value: string) {
      tick(); if (submitted.value || state.submitting.value || state.generating.value) return;
      if (textResponse(question) === value) return;
      prepareAnswerEdit(question);
      responses.value[question.id] = value;
    }

    function toggleChoiceResponse(question: Question, choice: string, selected: boolean) {
      tick();
      if (submitted.value || state.submitting.value || state.generating.value) return;
      const existing = blankResponses(question);
      if (existing.includes(choice) === selected) return;
      prepareAnswerEdit(question);
      responses.value[question.id] = selected
        ? [...existing, choice]
        : existing.filter(value => value !== choice);
    }

    function blankResponse(question: Question, index: number, value: string) {
      tick(); if (submitted.value || state.submitting.value || state.generating.value) return;
      const next = [...blankResponses(question)];
      if (next[index] === value) return;
      prepareAnswerEdit(question);
      // Keep skipped fields as strings when a partial response is saved as JSON.
      while (next.length < index) next.push('');
      next[index] = value;
      responses.value[question.id] = next;
    }

    function fillBlankAnswerKey(question: Question) {
      const answers = parseFillBlankTemplate(question.prompt).answers;
      return h('ol', { class: 'knowledge-fill-blank-feedback-list' },
        answers.map((answer, index) => h('li', { key: `${index}-${answer}` }, [
          h('strong', `Blank ${index + 1}:`), ' ', answer,
        ])));
    }

    function feedback(question: Question, showAnswer = true) {
      const submittedResponse = feedbackResponse(question);
      const { earned, possible } = questionPoints(question, submittedResponse, options.value,
        props.historyAttempt?.correctIds.includes(question.id));
      const correct = possible > 0 && earned === possible;
      const partial = props.mode !== 'study' && !correct && earned > 0;
      const attemptCount = attempts.value[question.id] ?? 0;
      const quizRetry = props.mode === 'quiz' && !correct && !checked.value.has(question.id) && attemptCount > 0;
      const attemptsRemaining = Math.max(0, options.value.quizAttempts - attemptCount);
      const content = [
        h('strong', correct ? props.mode === 'test' ? 'Correct' : 'Correct — well done!' :
          props.mode === 'study' ? 'Not quite. Give it another try.' :
            partial ? (quizRetry ? `Partial credit — ${attemptsRemaining} ${attemptsRemaining === 1 ? 'attempt' : 'attempts'} remaining.` : 'Partial credit') :
            props.mode === 'test' ? 'Incorrect' :
              quizRetry ? `Not quite — ${attemptsRemaining} ${attemptsRemaining === 1 ? 'attempt' : 'attempts'} remaining.` :
                question.type === 'multiple-choice' ? 'Not quite.' : 'Not quite — here’s the answer.'),
      ];

      if (props.mode !== 'study' && possible > 1) content.push(h('p', `${earned} / ${possible} points`));
      if (showAnswer && question.correctAnswers && props.mode !== 'study') {
        content.push(h('p', 'Correct answers: ' + question.correctAnswers.join(', ')));
      }
      if (question.type === 'embedded-tool') {
        content.push(toolFeedback(question, submittedResponse, showAnswer));
      } else if (question.type === 'parameterized') {
        const values = Array.isArray(submittedResponse) ? submittedResponse : [];
        content.push(h('ol', { class: 'knowledge-fill-blank-feedback-list' }, (question.generated?.answers ?? []).map((answer, index) => h('li', { key: answer.key }, [
          h('strong', `${answer.label}: ${generatedAnswerCorrect(answer, values[index] ?? '') ? 'Correct' : 'Incorrect'}`),
          showAnswer ? ` · Correct answer: ${answer.text}` : null,
        ]))));
      } else if (question.type === 'dropdown') {
        const rows = question.matches ?? [];
        const correctness = dropdownCorrectness(rows, submittedResponse);
        content.push(h('p', `${correctness.filter(Boolean).length} of ${rows.length} matches correct.`));
        content.push(h('ol', { class: 'knowledge-fill-blank-feedback-list' }, rows.map((row, index) => h('li', {
          key: index, class: correctness[index] ? 'is-correct' : 'is-incorrect',
        }, [h('strong', `${row.label}: ${correctness[index] ? 'Correct' : 'Incorrect'}`),
          showAnswer ? h('span', { class: 'knowledge-fill-blank-feedback-answer' }, `Correct answer: ${row.answer}`) : null]))));
      } else if (question.type === 'fill-in-the-blanks') {
        const template = parseFillBlankTemplate(question.prompt);
        const values = Array.isArray(submittedResponse) ? submittedResponse : [];
        const correctness = fillBlankCorrectness(
          question,
          values,
          options.value.fillBlankAnswerStrictness,
        );
        const correctCount = correctness.filter(Boolean).length;
        content.push(h('p', `${correctCount} of ${template.answers.length} ${template.answers.length === 1 ? 'blank' : 'blanks'} correct.`));
        content.push(h('ol', { class: 'knowledge-fill-blank-feedback-list' }, template.answers.map((answer, index) => {
          const value = values[index] ?? '';
          const blankCorrect = correctness[index] ?? false;
          return h('li', { key: `${index}-${answer}`, class: blankCorrect ? 'is-correct' : 'is-incorrect' }, [
            h('strong', `Blank ${index + 1}: ${blankCorrect ? 'Correct' : 'Incorrect'}`),
            showAnswer ? h('span', {}, [
              h('span', { class: 'knowledge-fill-blank-feedback-answer' }, `Correct answer: ${answer}`),
              !blankCorrect ? h('span', { class: 'knowledge-fill-blank-feedback-response' }, `Your answer: ${value || 'No answer'}`) : null,
            ]) : null,
          ]);
        })));
      } else if (showAnswer && question.type !== 'multiple-choice') {
        content.push(h('p', `Correct answer: ${question.answer}`));
      }

      if (showAnswer && question.explanation) content.push(h('p', question.explanation));
      if (showAnswer && question.generated?.trace.length) content.push(h('details', [h('summary', 'Calculation trace'),
        h('ol', question.generated.trace.map(line => h('li', line))),
      ]));
      if (celebrating.value === question.id) {
        content.push(...[0, 1, 2].map(index => h('span', {
          class: 'knowledge-success-spark', 'aria-hidden': 'true',
          style: { right: `${14 + index * 16}px`, animationDelay: `${index * 55}ms` },
        }, index === 1 ? '✧' : '✦')));
      }
      return h('div', { class: ['knowledge-feedback', correct ? 'is-correct' : partial ? 'is-partial' : 'is-incorrect',
        { 'is-celebrating': celebrating.value === question.id }], role: 'status' }, content);
    }

    /** Submit text-based answers with Enter, using the same enabled Check answer control as a click. */
    function handleTypedAnswerEnter(event: KeyboardEvent, locked: boolean) {
      if (locked || props.mode === 'test' || event.key !== 'Enter' || event.isComposing ||
          event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const card = (event.currentTarget as HTMLElement).closest('.knowledge-prompt');
      card?.querySelector<HTMLButtonElement>('[data-review-primary]:not(:disabled)')?.click();
    }

    function handleFillBlankEnter(event: KeyboardEvent, blankIndex: number, blankCount: number, locked: boolean) {
      if (locked || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.key !== 'Enter') return;
      event.preventDefault();

      const prompt = (event.currentTarget as HTMLElement).closest('.knowledge-fill-blank-prompt');
      const inputs = prompt ? [...prompt.querySelectorAll<HTMLInputElement>('input.knowledge-fill-blank-input')] : [];
      if (event.shiftKey) {
        inputs[Math.max(0, blankIndex - 1)]?.focus();
      } else if (blankIndex < blankCount - 1) {
        inputs[blankIndex + 1]?.focus();
      } else {
        const card = (event.currentTarget as HTMLElement).closest('.knowledge-prompt');
        const cardAction = card?.querySelector<HTMLButtonElement>('[data-review-primary]');
        if (cardAction) cardAction.click();
        else if (options.value.presentation === 'one-at-a-time') fillBlankPrimaryButton.value?.click();
        else (card?.nextElementSibling as HTMLElement | null)?.focus();
      }
    }

    function fillBlankPrompt(question: Question, locked: boolean, showFeedback: boolean) {
      const template = parseFillBlankTemplate(question.prompt);
      const values = blankResponses(question);
      const correctness = showFeedback ? fillBlankCorrectness(question, feedbackResponse(question), options.value.fillBlankAnswerStrictness) : [];
      return h('div', {
        class: 'knowledge-fill-blank-prompt',
        'aria-label': `Fill in ${template.answers.length} ${template.answers.length === 1 ? 'blank' : 'blanks'}`,
      }, template.segments.map((segment) => {
        if (segment.type === 'text') return h('span', { class: 'knowledge-fill-blank-text' }, segment.text);
        const value = values[segment.index] ?? '';
        return h('span', { class: 'knowledge-fill-blank-response', key: `blank-${segment.index}` }, [
          h('sub', { class: 'knowledge-fill-blank-number', 'aria-hidden': 'true' }, String(segment.index + 1)),
          h('input', {
            class: ['knowledge-fill-blank-input', {
              'is-correct': showFeedback && correctness[segment.index],
              'is-incorrect': showFeedback && !correctness[segment.index],
            }],
            type: 'text',
            value,
            readonly: locked,
            autocomplete: 'off',
            spellcheck: false,
            maxlength: 2000,
            style: { '--blank-width': `${Math.max(6, Math.min(28, value.length + 1))}ch` },
            'aria-label': `Blank ${segment.index + 1} of ${template.answers.length}`,
            onInput: (event: Event) => blankResponse(question, segment.index, inputValue(event)),
            onKeydown: (event: KeyboardEvent) =>
              handleFillBlankEnter(event, segment.index, template.answers.length, locked),
          }),
        ]);
      }));
    }

    function responseSummary(question: Question) {
      if (!questionScored(question)) return null;
      const value = currentResponse(question);
      if (question.type === 'embedded-tool') return toolQuestion(question, value);
      if (!Array.isArray(value)) return h('p', `Your answer: ${value || 'No answer'}`);
      if (question.type === 'multiple-choice' && question.correctAnswers !== undefined) {
        return h('p', `Your answers: ${value.length ? value.join(', ') : 'No answer'}`);
      }
      const answers = question.type === 'parameterized' ? (question.generated?.answers ?? []).map(answer => answer.label) : question.type === 'dropdown' ? (question.matches ?? []).map(row => row.label) : parseFillBlankTemplate(question.prompt).answers;
      return h('div', { class: 'knowledge-fill-blank-result-responses' }, [
        h('p', 'Your answers:'),
        h('ol', answers.map((answer, index) => h('li', { key: index }, `${['dropdown','parameterized'].includes(question.type) ? answer + ': ' : ''}${value[index] || 'No answer'}`))),
      ]);
    }

    function submitTest() {
      tick(); if (submitted.value || state.submitting.value || state.generating.value) return;
      const unanswered = scoredCount.value - answered.value;
      if (unanswered && !window.confirm(`Submit with ${unanswered} incomplete ${unanswered === 1 ? 'question' : 'questions'}? Missing answers will count as incorrect.`)) return;
      tick(); if (!submitted.value) submit();
    }

    function renderQuestion(question: Question, index: number, scroll: boolean) {
      const study = props.mode === 'study';
      const wasChecked = checked.value.has(question.id);
      const attemptCount = attempts.value[question.id] ?? 0;
      const quizRetrying = props.mode === 'quiz' && attemptCount > 0 && !wasChecked;
      const showFeedback = wasChecked || quizRetrying;
      const revisableQuiz = props.mode === 'quiz' && options.value.presentation === 'one-at-a-time' &&
        options.value.allowBack;
      const locked = props.mode === 'quiz' && wasChecked && !revisableQuiz;
      const scored = questionScored(question);
      const correct = scored && answerCorrect(
        question,
        currentResponse(question),
        answerStrictnessForQuestion(options.value, question.type),
      );
      const choices = question.type === 'true-false' ? ['True', 'False'] : question.choices.filter(choice => choice.trim());
      const canCheck = scored && canCheckResponse(question, currentResponse(question),
        props.mode === 'quiz' && options.value.partialCredit);
      const multiChoice = question.type === 'multiple-choice' && question.correctAnswers !== undefined;
      const currentSelections = multiChoice ? blankResponses(question) : [textResponse(question)];
      const checkedSelections = multiChoice && Array.isArray(feedbackResponse(question))
        ? feedbackResponse(question) as string[] : [feedbackResponse(question)];

          return h('article', { class: 'knowledge-prompt', key: question.id, tabindex: -1,
            'data-review-question-index': index,
            'data-review-focus': '',
            'aria-label': `Question ${index + 1} of ${questions.value.length}` }, [
          scroll ? h('p', { class: 'knowledge-question-number' },
            `Question ${index + 1} of ${questions.value.length}`) : null,
          h('button', {
            type: 'button',
            class: ['knowledge-flag-toggle', { 'is-flagged': flagged.value.has(question.id) }],
            'aria-label': flagged.value.has(question.id)
              ? `Remove bookmark from question ${index + 1}` : `Bookmark question ${index + 1}`,
            'aria-pressed': flagged.value.has(question.id),
            title: flagged.value.has(question.id) ? 'Remove bookmark' : 'Bookmark for later',
            onClick: () => state.toggleFlag(question.id),
          }, h(Icon, { name: 'bookmark' })),
          question.type === 'fill-in-the-blanks' && question.context?.trim()
            ? h(MarkdownContent, { text: question.context, class: 'knowledge-question-context' }) : null,
          question.type === 'fill-in-the-blanks'
            ? fillBlankPrompt(question, locked, showFeedback)
            : h('h3', question.prompt),
          question.type !== 'fill-in-the-blanks' && question.context?.trim()
            ? h(MarkdownContent, { text: question.context, class: 'knowledge-question-context' }) : null,
          question.type === 'parameterized' ? h('div', { class: 'knowledge-parameterized-answers' }, (question.generated?.answers ?? []).map((answer, index) => h('label', { class: 'knowledge-field', key: answer.key }, [
            answer.label, h('input', { type: 'text', inputmode: answer.matching === 'numeric' ? 'decimal' : undefined,
              value: blankResponses(question)[index] ?? '', readonly: locked, autocomplete: 'off', maxlength: 2000,
              onInput: (event: Event) => blankResponse(question, index, inputValue(event)),
              onKeydown: (event: KeyboardEvent) => handleTypedAnswerEnter(event, locked),
            }),
          ]))) : null,
          question.type === 'embedded-tool' ? toolQuestion(question, currentResponse(question), locked ? undefined : values => {
            tick();
            if (submitted.value || state.submitting.value || state.generating.value) return;
            prepareAnswerEdit(question);
            responses.value[question.id] = values;
          }) : question.type === 'parameterized' ? null : question.type === 'statement' ? null : question.type === 'fill-in-the-blanks' ? null
            : question.type === 'dropdown' ? h('fieldset', { class: 'knowledge-dropdown-rows', disabled: locked }, [
              h('legend', { class: 'visually-hidden' }, 'Match each row to an answer'),
              ...(question.matches ?? []).map((row, index) => h('label', { class: 'knowledge-dropdown-row', key: index }, [
                h('strong', row.label), h('select', {
                  value: blankResponses(question)[index] ?? '', 'aria-label': `Answer for ${row.label}`,
                  onChange: (event: Event) => blankResponse(question, index, inputValue(event)),
                }, [h('option', { value: '', disabled: true }, 'Choose an answer'),
                  ...choices.map(choice => h('option', { value: choice }, choice))]),
              ])),
            ]) : question.type === 'short-answer' ? h('label', { class: 'knowledge-field' }, ['Your answer', h('textarea', {
              rows: 3, value: textResponse(question), readonly: locked, maxlength: 2000,
              onInput: (event: Event) => response(question, inputValue(event)),
              onKeydown: (event: KeyboardEvent) => handleTypedAnswerEnter(event, locked),
            })]) : h('fieldset', { class: 'knowledge-answer-choices', disabled: locked }, [
              h('legend', multiChoice ? 'Select all that apply' : 'Your answer'),
              ...choices.map((choice, index) => {
                const selected = currentSelections.includes(choice);
                const expected = multiChoice ? question.correctAnswers!.includes(choice) : question.answer === choice;
                return h('label', { class: ['knowledge-answer-choice', {
                  'is-selected': selected,
                  'is-correct': showFeedback && !quizRetrying && expected,
                  'is-incorrect': showFeedback && !expected && checkedSelections.includes(choice),
                }], key: index, style: { '--review-delay': `${Math.min(index, 6) * 34}ms` } }, [
                  h('input', {
                    type: multiChoice ? 'checkbox' : 'radio',
                    name: `response-${question.id}`, checked: selected,
                    onChange: (event: Event) => {
                      if (multiChoice) toggleChoiceResponse(question, choice, (event.target as HTMLInputElement).checked);
                      else response(question, choice);
                    },
                  }),
                  h('span', choice),
                  h('span', { class: 'knowledge-choice-marker', 'aria-hidden': 'true' }, selected ? '✓' : ''),
                ]);
              }),
            ]),
          !scored ? null : props.mode !== 'test' ? h('div', {}, [
            h(Transition, { name: 'knowledge-feedback', mode: 'out-in', onBeforeLeave: leaveReviewPanel, onLeaveCancelled: restoreReviewPanel }, {
              default: () => showFeedback ? h('div', {
                key: `${question.id}-${attemptCount}`, class: 'knowledge-feedback-frame',
              }, [
                h('div', { class: 'knowledge-feedback-frame-inner' }, [
                  feedback(question, study ? correct : !quizRetrying),
                ]),
              ]) : null,
            }),
            !(props.mode === 'quiz' && wasChecked) ? h('button', {
              ref: question.type === 'fill-in-the-blanks' && !scroll ? fillBlankPrimaryButton : undefined,
              type: 'button', class: 'card-primary-button',
              disabled: !canCheck, 'data-review-primary': '', onClick: () => check(index),
            }, 'Check answer') : null,
          ]) : null,
          study && scored ? h('div', { class: 'knowledge-study-tools' }, [
            question.explanation || question.generated?.trace.length ? h('button', { type: 'button', class: 'quiet-button', onClick: () => {
              if (hints.value.has(question.id)) hints.value.delete(question.id); else hints.value.add(question.id);
            }, 'aria-expanded': hints.value.has(question.id), 'aria-controls': `hint-${question.id}` }, hints.value.has(question.id) ? 'Hide explanation' : 'Use explanation as a hint') : null,
            reveal(`hint-${question.id}`, hints.value.has(question.id) ? h('div', { id: `hint-${question.id}`, class: 'knowledge-study-answer' }, [
              question.explanation ? h('p', question.explanation) : null,
              question.generated?.trace.length ? h('ol', question.generated.trace.map(line => h('li', line))) : null,
            ]) : null),
            h('button', { type: 'button', class: 'quiet-button', onClick: () => {
              state.toggleStudyAnswer(question.id);
            }, 'aria-expanded': revealed.value.has(question.id), 'aria-controls': `answer-${question.id}` }, revealed.value.has(question.id) ? 'Hide answer' : 'Show answer'),
            reveal(`answer-${question.id}`, revealed.value.has(question.id) ? h('div', { id: `answer-${question.id}`, class: 'knowledge-study-answer' },
              question.type === 'embedded-tool' ? [toolAnswerKey(question)] :
              question.type === 'parameterized' ? [h('p', 'Answers:'), h('ul', (question.generated?.answers ?? []).map(answer => h('li', `${answer.label}: ${answer.text}`)))] :
              question.type === 'dropdown' ? [h('p', 'Answers:'), h('ul', (question.matches ?? []).map(row => h('li', `${row.label}: ${row.answer}`)))] :
                question.type === 'fill-in-the-blanks' ? [h('p', 'Answers:'), fillBlankAnswerKey(question)] :
                multiChoice ? [h('p', 'Correct answers:'), h('ul', question.correctAnswers!.map(answer => h('li', answer)))] :
                [h('p', `Answer: ${question.answer}`)]) : null),
          ]) : null,
      ]);
    }

    function renderSession() {
      if (state.generating.value || state.submitting.value) return h('section', { key: 'generating', class: 'knowledge-session', 'aria-busy': 'true' }, [
        h('p', { role: 'status' }, state.submitting.value ? 'Preparing results…' : 'Generating your question…'),
        h('button', { type: 'button', class: 'quiet-button', onClick: end }, 'End session'),
      ]);
      if (state.generationError.value) return h('section', { key: 'generation-error', class: 'knowledge-session' }, [
        h('h3', 'This question could not be generated'), h('p', { role: 'alert' }, state.generationError.value),
        h('p', 'Check its ranges, constraints, computed choices, or registered solver in the builder.'),
        h('button', { type: 'button', class: 'quiet-button', onClick: end }, 'Return to overview'),
      ]);
      if (!props.historyAttempt && !questionCount.value && !state.resumable.value) return h('section', { key: 'empty', class: 'knowledge-session knowledge-builder-empty' }, [
        h('h3', 'Add questions to get started'), h('p', 'Complete a question and its correct answer in the builder.'),
        h('button', { type: 'button', class: 'card-primary-button', onClick: () => emit('build') },
          [h(Icon, { name: 'pencil' }), 'Build']),
      ]);
      if (!started.value && props.mode === 'study' && viewingLastStudy.value && props.item.lastStudy) {
        const saved = props.item.lastStudy;
        return h(StudySessionReview, {
          key: 'last-study-review',
          questions: reviewedStudyQuestions(saved), attempts: saved.attempts,
          feedbackResponses: saved.feedbackResponses,
          hints: new Set(saved.hints), revealed: new Set(saved.revealed),
          studyChecks: saved.studyChecks, studyCorrectChecks: saved.studyCorrectChecks,
          studyUncreditedChecks: saved.studyUncreditedChecks ?? 0,
          settings: saved.settings, readOnly: true, completedAt: saved.completedAt,
          onBack: () => { viewingLastStudy.value = false; },
        });
      }
      if (!started.value) return h(SessionIntro, { key: 'intro', item: props.item, mode: props.mode, settings: props.settings,
        count: questionCount.value, ended: ended.value, resumable: state.resumable.value,
        savedCompleted: state.savedCompleted.value,
        lastStudyAvailable: Boolean(props.item.lastStudy),
        message: state.storageMessage.value,
        onReviewLastStudy: () => { viewingLastStudy.value = true; },
        onResume: state.resume, onBack: () => emit('back'), onStart: start });
      if (props.mode === 'study' && reviewingStudy.value) {
        return h(StudySessionReview, {
          key: 'study-review',
          bank: props.item.questions, questions: questions.value, attempts: attempts.value,
          feedbackResponses: feedbackResponses.value,
          hints: hints.value, revealed: state.studyAnswersSeen.value,
          studyChecks: studyChecks.value, studyCorrectChecks: studyCorrectChecks.value,
          studyUncreditedChecks: state.studyUncreditedChecks.value,
          settings: options.value, restarting: restartingStudy.value,
          onBack: returnToStudyQuestions,
          onEnd: () => { reviewingStudy.value = false; end(); },
          onContinue: keepStudying,
        });
      }
      const question = questions.value[position.value];
      if (submitted.value) {
        const showAnswers = props.mode !== 'test' || options.value.showTestAnswers;
        const allResults = questions.value.map((entry, index) => {
          const { earned, possible } = questionPoints(entry, responses.value[entry.id], options.value,
            props.historyAttempt?.correctIds.includes(entry.id));
          const status = !possible ? 'unscored' : earned === possible ? 'correct' : earned ? 'partial' : 'incorrect';
          return { entry, index, status };
        });
        const visibleResults = allResults.filter(result =>
          resultFilter.value === 'all' || resultFilter.value === result.status);
        const tabs: { id: ResultFilter; label: string; count: number }[] = [
          { id: 'all', label: 'All', count: allResults.length },
          { id: 'correct', label: 'Correct', count: allResults.filter(result => result.status === 'correct').length },
          { id: 'partial', label: 'Partial credit', count: allResults.filter(result => result.status === 'partial').length },
          { id: 'incorrect', label: 'Incorrect', count: allResults.filter(result => result.status === 'incorrect').length },
        ];
        const finalScore = props.historyAttempt?.score ?? grade.value.score;
        const finalScored = props.historyAttempt?.scoredCount ?? grade.value.scoredCount;
        return h('section', { key: 'results', class: 'knowledge-session knowledge-session-results', 'aria-label': 'Results' }, [
          h('header', { class: 'knowledge-results-heading' }, [
            h('h3', props.historyAttempt
              ? (props.mode === 'test' ? 'Test results' : 'Quiz results')
              : (props.mode === 'test' ? 'Test complete' : 'Quiz complete')),
            props.historyAttempt ? h('p', { class: 'knowledge-muted' },
              new Date(props.historyAttempt.completedAt).toLocaleString()) : null,
            finalScored
              ? h('p', { class: 'knowledge-score' }, `${finalScore} / ${finalScored}`)
              : h('p', { class: 'knowledge-score' }, 'No scored questions'),
            finalScored ? h('p', `${Math.round(finalScore / finalScored * 100)}% correct`) : null,
            showAnswers && finalScored ? h('p', gradingDescription(options.value.partialCredit)) : null,
            expired.value ? h('p', { role: 'status' }, 'Time ran out. Your entered answers were submitted automatically.') : null]),
          !props.historyAttempt ? h(SessionQuestionCoverage, { questions: props.item.questions, selected: questions.value.length }) : null,
          h('div', { class: 'knowledge-results-top-actions' }, [doneReviewingButton()]),
          showAnswers ? [
            h('div', { class: 'knowledge-results-tabs', role: 'tablist', 'aria-label': 'Filter reviewed responses' },
              tabs.map(tab => h('button', {
                key: tab.id,
                id: `knowledge-results-tab-${tab.id}`,
                type: 'button',
                role: 'tab',
                class: ['knowledge-results-tab', { 'is-selected': resultFilter.value === tab.id }],
                'aria-selected': resultFilter.value === tab.id,
                'aria-controls': 'knowledge-results-list',
                tabindex: resultFilter.value === tab.id ? 0 : -1,
                onClick: () => { resultFilter.value = tab.id; },
                onKeydown: changeResultsTab,
              }, `${tab.label} (${tab.count})`))),
            h('div', {
              id: 'knowledge-results-list', role: 'tabpanel', class: 'knowledge-results-list',
              'aria-labelledby': `knowledge-results-tab-${resultFilter.value}`,
              tabindex: 0,
            }, visibleResults.length
              ? visibleResults.map(({ entry, index }) => h('article', { class: 'knowledge-result', key: entry.id,
                style: { '--review-delay': `${Math.min(index, 8) * 42 + 100}ms` } }, [
                h('h4', `${index + 1}. ${entry.type === 'fill-in-the-blanks' ? maskFillBlankAnswers(entry.prompt) : entry.prompt}`),
                entry.context?.trim() ? h(MarkdownContent, { text: entry.context, class: 'knowledge-question-context' }) : null,
                questionScored(entry) ? [responseSummary(entry), feedback(entry)] :
                  h('p', { class: 'knowledge-muted' }, 'Statement · Not scored'),
              ]))
              : h('p', { class: 'knowledge-results-empty' },
                resultFilter.value === 'correct' ? 'No correct responses to show.' :
                resultFilter.value === 'partial' ? 'No questions earned partial credit.' :
                resultFilter.value === 'incorrect' ? 'No incorrect responses to show.' : 'No responses to show.')),
          ] : h('p', 'This set is configured to show the score only.'),
          doneReviewingButton(),
        ]);
      }
      if (!question) return null;
      if (options.value.presentation === 'scroll') {
        return h('section', {
          key: 'questions', ref: scrollSession,
          class: 'knowledge-session knowledge-scroll-session knowledge-session-with-rail',
          'data-mode': props.mode, 'aria-label': `${props.mode} questions`,
        }, [
          h('div', { class: 'knowledge-session-body' }, [
          state.storageMessage.value ? h('p', { role: 'status', class: 'knowledge-message' }, state.storageMessage.value) : null,
          h('div', { class: 'knowledge-session-progress' }, [
            h('div', { class: 'knowledge-session-progress-details' }, [
            h('p', `${questions.value.length} ${questions.value.length === 1 ? 'question' : 'questions'} in this session`),
            props.mode === 'study'
              ? h('p', 'Practice freely — hints and retries welcome')
              : h('p', `${props.mode === 'quiz' ? resolved.value - (questions.value.length - scoredCount.value) : answered.value} of ${scoredCount.value} ${props.mode === 'quiz' ? 'checked' : 'answered'}`),
            props.mode === 'study' ? h('p', { class: 'knowledge-study-score' },
              `${studyCorrectChecks.value} / ${studyChecks.value} checks correct · ${studyChecks.value ? Math.round(studyCorrectChecks.value / studyChecks.value * 100) : 0}%`) : null,
            remaining.value !== null ? h('p', { class: ['knowledge-timer', { 'is-low': remaining.value <= 60 }], role: 'timer', 'aria-live': 'off' },
              `Time left: ${Math.floor(remaining.value / 60)}:${String(remaining.value % 60).padStart(2, '0')}`) : null,
            ]),
            sessionEndControls(),
          ]),
          h('div', { class: 'knowledge-scroll-questions' }, questions.value.map((entry, index) =>
            renderQuestion(entry, index, true))),
          h('div', { class: 'knowledge-session-navigation knowledge-scroll-footer' }, [
            props.mode === 'study'
              ? studyFooterActions()
              : h('button', {
                type: 'button', class: 'card-primary-button',
                disabled: state.submitting.value || (props.mode === 'quiz' && resolved.value !== questions.value.length),
                onClick: props.mode === 'test' ? submitTest : () => submit(),
              }, props.mode === 'test' ? 'Submit test' : 'See results'),
          ]),
          ]),
          flagRail(),
        ]);
      }
      const study = props.mode === 'study';
      const scored = questionScored(question);
      const wasChecked = checked.value.has(question.id);
      return h('section', { key: 'questions',
        class: ['knowledge-session knowledge-session-with-rail', { 'is-backward': backward.value }],
        'data-mode': props.mode, 'aria-label': `${props.mode} questions` }, [
        h('div', { class: 'knowledge-session-body' }, [
        state.storageMessage.value ? h('p', { role: 'status', class: 'knowledge-message' }, state.storageMessage.value) : null,
        h('div', { class: 'knowledge-session-progress' }, [
          h('div', { class: 'knowledge-session-progress-details' }, [
          h('p', `Question ${position.value + 1} of ${questions.value.length}`),
          study ? h('p', 'Practice freely — hints and retries welcome') : h('p', `${answered.value} answered`),
          study ? h('p', { class: 'knowledge-study-score', key: studyChecks.value },
            `${studyCorrectChecks.value} / ${studyChecks.value} checks correct · ${studyChecks.value ? Math.round(studyCorrectChecks.value / studyChecks.value * 100) : 0}%`) : null,
          remaining.value !== null ? h('p', { class: ['knowledge-timer', { 'is-low': remaining.value <= 60 }], role: 'timer', 'aria-live': 'off' },
            `Time left: ${Math.floor(remaining.value / 60)}:${String(remaining.value % 60).padStart(2, '0')}`) : null,
          ]),
          sessionEndControls(),
          h('div', { class: 'knowledge-progress-track', 'aria-hidden': 'true' }, [
            h('span', { style: { width: `${(position.value + 1) / questions.value.length * 100}%` } }),
          ])]),
        questions.value.length < props.item.questions.length ? h('p', { class: 'knowledge-muted' }, 'This older set contains unfinished questions. Complete them in the builder to include them.') : null,
        h(Transition, { name: 'knowledge-question', mode: 'out-in', onBeforeLeave: leaveReviewPanel,
          onLeaveCancelled: restoreReviewPanel, onAfterEnter: enterReviewPanel }, {
          default: () => renderQuestion(question, position.value, false),
        }),
        h('div', {
          class: ['knowledge-session-navigation', {
            'is-forward-only': position.value === 0 || (props.mode !== 'study' && !options.value.allowBack),
          }],
        }, [
          position.value > 0 && (props.mode === 'study' || options.value.allowBack)
            ? h('button', { type: 'button', class: 'quiet-button',
              onClick: () => moveQuestion(position.value - 1) }, 'Previous')
            : null,
          position.value < questions.value.length - 1 ? h('button', {
            ref: question.type === 'fill-in-the-blanks' && props.mode === 'test' ? fillBlankPrimaryButton : undefined,
            type: 'button', class: 'card-primary-button',
            disabled: props.mode === 'quiz' && scored && !wasChecked,
            onClick: () => moveQuestion(position.value + 1),
          }, 'Next question') :
            !study ? h('button', {
              ref: question.type === 'fill-in-the-blanks' && props.mode === 'test' ? fillBlankPrimaryButton : undefined,
              type: 'button', class: 'card-primary-button',
              disabled: props.mode === 'quiz' && resolved.value !== questions.value.length,
              onClick: props.mode === 'test' ? submitTest : () => submit(),
            }, props.mode === 'test' ? 'Submit test' : 'See results') :
              studyFooterActions(),
        ]),
        ]),
        flagRail(),
      ]);
    }
    return () => h(Transition, { name: 'knowledge-view', mode: 'out-in', onBeforeLeave: leaveReviewPanel,
      onLeaveCancelled: restoreReviewPanel, onBeforeEnter: resetResultsScroll,
      onAfterEnter: onSessionViewEntered }, { default: renderSession });
  },
});
