import { createQuestion, type Question } from '../question-model.ts';
import type { DiscoveryPreset } from '../discovery-catalog.ts';

function choice(prompt: string, answer: string, distractors: string[], explanation: string): Question {
  return { ...createQuestion('multiple-choice'), prompt, answer, choices: [answer, ...distractors], explanation };
}

export const dynamicLearnerExample: DiscoveryPreset = {
  id: 'dynamic-learner-introduction',
  title: 'Getting started with Dynamic Learner',
  description: 'Explore the learning apps, Review modes, and how to make a discovered knowledge set your own.',
  category: 'general',
  tags: ['Getting started', 'Dynamic Learner', 'Review'],
  createQuestions: () => [
    choice('Which app lets you use the same knowledge set in Study, Quiz, and Test modes?', 'Review',
      ['Calculator', 'Notebook', 'Word Search'], 'Review lets you practice or assess the same collection of questions in different modes.'),
    choice('Which Review mode is designed for guided practice with hints and retries?', 'Study',
      ['Quiz', 'Test', 'Build'], 'Study provides practice and feedback as you work through questions.'),
    choice('Which app is designed for creating and studying flash cards?', 'Index Cards',
      ['Crossword', 'Todo List', 'Calculator'], 'Index Cards supports Flash Cards and Fill in the Blanks sets.'),
    choice('Where can you explore chemical elements using an interactive table?', 'Periodic Table',
      ['Notebook', 'Guide', 'Solve-It Grid'], 'The Periodic Table is available in the Chemistry folder under Tools.'),
    choice('What happens when you add a system-provided knowledge set from Discovery?', 'An editable copy is added to your library',
      ['The original preset is replaced', 'Your existing knowledge sets are deleted', 'Your results are published to Community'],
      'Discovery creates an independent copy that you can use and customize.'),
    choice('What can help you locate a knowledge set in Discovery?', 'Its title, description, category, or tags',
      ['Your screen resolution', 'The order of your previous quiz attempts', 'The name of your browser'],
      'Discovery search matches these catalog details, and tags provide another way to filter sets.'),
  ],
};
