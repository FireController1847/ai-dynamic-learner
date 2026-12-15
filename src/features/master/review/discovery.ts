import { createDiscovery } from '../discovery/discovery.ts';
import { reviewAiQuestionPreview } from './ai-question-preview.ts';
import { systemPresets } from './discovery-catalog.ts';

export const ReviewDiscovery = createDiscovery({
  name: 'ReviewDiscovery',
  icon: 'cards',
  plural: 'knowledge sets',
  entries: systemPresets,
  preview(entry) {
    const questions = entry.createQuestions();
    return {
      count: questions.length + (questions.length === 1 ? ' question' : ' questions'),
      listClass: 'review-ai-preview',
      heading: 'Questions',
      description: 'Preview the questions and reveal answers at your own pace.',
      render: () => questions.map(reviewAiQuestionPreview),
    };
  },
});
