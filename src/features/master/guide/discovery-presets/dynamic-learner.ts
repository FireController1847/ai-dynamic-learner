import { createId } from '../../../../core/ids.ts';
import type { GuidePreset } from '../discovery-catalog.ts';
import type { TeachingBlock, TeachingChoice } from '../teaching-blocks.ts';

function stop(key: string, title: string, description: string, blocks: TeachingBlock[]) {
  return { key, title, description, sections: [], lesson: { version: 1 as const, blocks } };
}

function choice(label: string, explanation: string): TeachingChoice {
  return { id: createId(), label, explanation };
}

export const dynamicLearnerGuide: GuidePreset = {
  id: 'dynamic-learner-study-plan',
  title: 'A first study session with Dynamic Learner',
  description: 'Explore a Guide map, find your way around Discovery, and plan your first knowledge check in Review.',
  category: 'general',
  tags: ['Getting started', 'Dynamic Learner', 'Guide', 'Review'],
  createGuide() {
    const copy = choice('Only my library copy changes', 'Exactly. You can customize your copy and still find the original in Discovery.');
    const quiz = choice('Quiz', 'Yes. Quiz gives feedback after each answer, so you can use it on the next question.');
    return {
      mode: 'map',
      title: this.title,
      confidence: null,
      background: 'constellations',
      startTopic: 'map',
      connections: [
        { from: 'map', to: 'discovery' },
        { from: 'discovery', to: 'practice' },
        { from: 'practice', to: 'review' },
      ],
      topics: [
        stop('map', 'Find your way around', 'Try the map controls and decide where you’d start a study session.', [
          {
            id: createId(), kind: 'explanation', title: 'You’re already in a lesson',
            body: 'This is the first stop on your **Guide** map. Try **View map** now. Find your current stop, then choose **View lesson** to come back.\n\nYou can try each activity as often as you like. Nothing here counts toward a score.',
          },
          {
            id: createId(), kind: 'exploration', title: 'What brought you here?',
            prompt: 'Pick a goal to find an app that fits. Try another tab to see how the same study session could start differently.',
            choices: [
              choice('Learn something new', 'Start in **Guide**. A map connects lessons like this one. A list keeps short notes together on one page.'),
              choice('Remember a detail', 'Open **Index Cards**. Put a question on one side and its answer on the other. Try recalling the answer before you flip the card.'),
              choice('Organize my thoughts', 'Open **Notebook** and write down one question you want to answer. Leave space for what you discover.'),
              choice('Check myself', 'Open **Review**. Choose a knowledge set and decide whether you want hints, immediate feedback, or results at the end.'),
            ],
          },
          {
            id: createId(), kind: 'diagram', title: 'How to move between stops',
            caption: 'Select each part of the route to see what it does. Then try it with this lesson.',
            nodes: [
              { id: createId(), label: 'Finish lesson', detail: 'Use **Finish lesson** below when you’re ready. It marks this stop complete and unlocks the next one.' },
              { id: createId(), label: 'View map', detail: 'Return to the map to see where the trail leads. You can also revisit a completed stop.' },
              { id: createId(), label: 'Next stop', detail: 'Select **Explore Discovery** on the map. You’ll practice finding something you want to keep.' },
            ],
          },
        ]),
        stop('discovery', 'Explore Discovery', 'Trace the path from an app search to your own editable copy.', [
          {
            id: createId(), kind: 'sequence', title: 'Find the companion knowledge set',
            intro: 'You found this map in Guide. Walk through the same process in Review here, then try it yourself after the tour.',
            steps: [
              { title: 'Find the app', body: 'On the Dynamic Learner home page, type **Review** into **Search apps**. Open the Review app.' },
              { title: 'Search inside Review', body: 'Select **Discovery** under Home in the library. In **System-provided**, search for **Getting started**.' },
              { title: 'Preview the set', body: 'Select **Getting started with Dynamic Learner**. Read a question and try answering it before you select **Reveal answer**.' },
              { title: 'Keep a copy', body: 'Choose **Add to library**. Look under **Top level** in Review to open your copy.' },
            ],
          },
          {
            id: createId(), kind: 'comparison', title: 'Two libraries, two kinds of material',
            left: { label: 'Guide', description: 'Open this map when you want to see how something works. You can return to a single stop for another look.', points: [] },
            right: { label: 'Review', description: 'Open the companion set when you want to recall the steps on your own. Add it separately in Review’s Discovery.', points: [] },
          },
          {
            id: createId(), kind: 'check', title: 'Make it yours',
            question: 'You rename this map in your Guide library. What changes?',
            options: [
              choice('Everyone sees the new title', 'Discovery keeps the original title. Renaming your guide affects your own library.'),
              copy,
              choice('The Review set gets renamed too', 'The set has its own name in a separate library. You can rename it independently.'),
            ],
            correctId: copy.id,
          },
          {
            id: createId(), kind: 'guided-practice', stage: 'guided', title: 'Where did my map go?',
            setup: 'Home searches for apps. Discovery searches the catalog inside an app. The library holds the copies you’ve added.',
            prompt: 'Imagine you renamed this map “My tour” and closed it. Where would you look for it tomorrow?',
            hint: 'Which of those three places knows the name you chose?',
            reveal: 'Open **Guide** and look for **My tour** in the library. If you moved it into a group, expand that group.',
          },
        ]),
        stop('practice', 'Practice one shortcut', 'Turn a step from the tour into a flash card, then adjust a practice plan.', [
          {
            id: createId(), kind: 'example', title: 'Turn a wrong turn into a card',
            scenario: 'You keep typing “Getting started” into Search apps. You want a reminder of where to search for a knowledge set.',
            steps: [
              'In **Index Cards**, create a Flash Cards set called **Finding my way**.',
              'On the front of a card, write “Where do I search for a knowledge set?”',
              'On the back, write “Open Review, then select Discovery.” Try to say it before you flip the card.',
            ],
            takeaway: 'A useful card starts with the moment you got stuck. Keep the answer short enough to try from memory.',
          },
          {
            id: createId(), kind: 'guided-practice', stage: 'apply', title: 'Write the other side',
            setup: 'Here’s the front of your next card. “How can I leave a Guide lesson to see the trail without marking it complete?”',
            prompt: 'Write a short answer below, then reveal the example to compare.',
            hint: 'Think back to the first control you tried at the start of this map.',
            reveal: 'Choose **View map**. Choose **View lesson** to return to the current stop.',
            reflection: 'If you want to keep this card, add it to your set in Index Cards.',
          },
          {
            id: createId(), kind: 'parameterized', title: 'Plan a short practice round',
            prompt: 'Imagine a set of **{{cards}} cards**. You’ll go through it **{{rounds}} times**. Adjust the sliders to plan exactly 12 card flips, then reveal the walkthrough.',
            rules: {
              version: 1,
              variables: [
                { name: 'cards', kind: 'integer', min: 2, max: 8 },
                { name: 'rounds', kind: 'integer', min: 2, max: 4 },
              ],
              constraints: [],
              answers: [{ key: 'flips', label: 'Card flips', expression: 'cards * rounds', matching: 'numeric', precision: 0 }],
            },
            steps: ['Each pass through the set gives you **{{cards}}** chances to recall an answer.',
              'After **{{rounds}}** passes you’ll have flipped **{{flips}}** cards in total.'],
            takeaway: 'Try six cards twice, then three cards four times. Both plans give you 12 flips. Which would you choose if you kept forgetting the same three answers?',
          },
        ]),
        stop('review', 'Choose your feedback', 'Compare Review modes and try a final check before opening the companion set.', [
          {
            id: createId(), kind: 'table', title: 'One set, three ways to practice',
            headers: ['Mode', 'What happens', 'When to try it'],
            rows: [
              ['Study', 'Hints and retries, with no score', 'I’m still learning the steps.'],
              ['Quiz', 'Feedback after each answer', 'I want to catch mistakes as I go.'],
              ['Test', 'Feedback after I submit', 'I want to work through the whole set independently.'],
            ],
          },
          {
            id: createId(), kind: 'check', title: 'Pick a mode',
            question: 'You want a score and immediate feedback after each answer in the companion set. Which mode fits?',
            options: [
              choice('Test', 'Test holds feedback until you submit the whole attempt.'),
              choice('Study', 'Study is useful for hints and retries. For a scored check with feedback after each answer, try Quiz.'),
              quiz,
            ],
            correctId: quiz.id,
          },
          {
            id: createId(), kind: 'guided-practice', stage: 'revisit', title: 'Can you retrace the route?',
            setup: 'You’re back on the Dynamic Learner home page. Your Guide map is complete, and you want to try the companion questions.',
            prompt: 'From memory, name the app, the library button, and the words you’ll search for.',
            hint: 'The app has three modes. The library button sits just below Home.',
            reveal: 'Open **Review**, choose **Discovery**, and search for **Getting started**. If you already added the set, open your library copy instead.',
          },
          {
            id: createId(), kind: 'connection', title: 'Try it in Review',
            body: 'Choose **Finish lesson** below. Then open **Getting started with Dynamic Learner** in Review and try the mode you picked.',
            next: 'If a question trips you up, return to the matching stop on this map or turn it into a flash card.',
          },
        ]),
      ],
    };
  },
};
