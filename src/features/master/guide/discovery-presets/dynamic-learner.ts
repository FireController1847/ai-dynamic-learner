import type { GuidePreset } from '../discovery-catalog.ts';

export const dynamicLearnerGuide: GuidePreset = {
  id: 'dynamic-learner-study-plan',
  title: 'A first study session with Dynamic Learner',
  description: 'Follow a chemistry example from learning a concept in Guide to checking your knowledge in Review.',
  category: 'general',
  tags: ['Getting started', 'Dynamic Learner', 'Guide', 'Review'],
  createGuide() {
    return {
      mode: 'list',
      title: this.title,
      confidence: null,
      sections: [
        {
          title: 'Start with one idea',
          bullets: [
            'An element’s atomic number tells you how many protons are in its nucleus. Carbon has atomic number 6, so every carbon nucleus contains six protons.',
            'Open Periodic Table under Tools → Chemistry. Find oxygen and use its atomic number to work out its proton count.',
          ],
        },
        {
          title: 'Make the lesson your own',
          bullets: [
            'In Guide, add this list to your library and write the oxygen example in your own words. Your edits stay in your copy.',
            'For quick recall, make a set in Index Cards with an element on one side and its proton count on the other. Practice with Flash Cards or Fill in the Blanks.',
          ],
        },
        {
          title: 'Check what you remember',
          bullets: [
            'Open Discovery in Review. Search by title, description, category, or tag, then add a knowledge set to your Review library. You can also create your own set about atomic numbers.',
            'Start in Study for hints and retries. Use Quiz for a quick check or Test for an assessment. All three modes use the same set.',
            'Return to your Guide and add an example for any idea you missed.',
          ],
        },
      ],
    };
  },
};
