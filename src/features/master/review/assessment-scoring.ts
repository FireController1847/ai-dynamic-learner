import { generatedAnswerCorrect } from '../../../core/parameterized/answers.ts';
import { dropdownCorrectness } from './dropdown-model.ts';
import { toolResults } from './embedded-question.ts';
import { answerCorrect, fillBlankCorrectness, questionResponseAnswered, type Question, type QuestionResponse } from './question-model.ts';
import { answerStrictnessForQuestion, type SessionSettings } from './session-settings.ts';

export function canCheckResponse(question: Question, response: QuestionResponse | undefined, partialCredit?: boolean) {
  if (question.type === 'fill-in-the-blanks' || question.type === 'embedded-tool') return true;
  if (partialCredit && (question.type === 'dropdown' || question.type === 'parameterized')) {
    return Array.isArray(response) && response.some(text => text.trim());
  }
  return questionResponseAnswered(question, response);
}

function countParts(parts: boolean[]) {
  return { earned: parts.filter(Boolean).length, possible: parts.length };
}

export function questionPoints(question: Question, response: QuestionResponse | undefined,
  settings: SessionSettings, recordedCorrect?: boolean) {
  if (question.type === 'statement') return { earned: 0, possible: 0 };
  const strictness = answerStrictnessForQuestion(settings, question.type);
  const values = Array.isArray(response) ? response : [];
  if (settings.partialCredit ?? question.type === 'embedded-tool') {
    switch (question.type) {
      case 'embedded-tool':
        return countParts(toolResults(question, response).map(field => field.correct));
      case 'fill-in-the-blanks':
        return countParts(fillBlankCorrectness(question, values, strictness));
      case 'dropdown':
        return countParts(dropdownCorrectness(question.matches ?? [], values));
      case 'parameterized':
        return countParts((question.generated?.answers ?? []).map((answer, index) =>
          generatedAnswerCorrect(answer, values[index] ?? '')));
      case 'multiple-choice': {
        if (!question.correctAnswers) break;
        const expected = new Set(question.correctAnswers);
        const selected = new Set(values);
        const hits = [...selected].filter(choice => expected.has(choice)).length;
        const mistakes = selected.size - hits;
        const all = question.choices.every(choice => selected.has(choice));
        const earned = all && mistakes ? 0 : Math.max(0, hits - mistakes);
        return { earned, possible: expected.size };
      }
    }
  }
  const correct = recordedCorrect ?? answerCorrect(question, response ?? '', strictness);
  return { earned: correct ? 1 : 0, possible: 1 };
}

// A question still occupies one navigation position and one retry window.
export function gradeAssessment(questions: readonly Question[], responses: Record<string, QuestionResponse>,
  settings: SessionSettings, recorded?: ReadonlySet<string>) {
  let score = 0, scoredCount = 0;
  const correctIds: string[] = [];
  for (const question of questions) {
    const { earned, possible } = questionPoints(question, responses[question.id], settings, recorded?.has(question.id));
    score += earned;
    scoredCount += possible;
    if (possible && earned === possible) correctIds.push(question.id);
  }
  return { score, scoredCount, correctIds };
}
