import { metadata } from './dynamic-learner-metadata.ts';
import { createQuestion, type Question } from '../question-model.ts';
import type { DiscoveryPreset } from '../discovery-catalog.ts';

function choice(prompt: string, answer: string, distractors: string[], explanation: string): Question {
  return { ...createQuestion('multiple-choice'), prompt, answer, choices: [answer, ...distractors], explanation };
}

// Companion to Guide's “A first study session with Dynamic Learner”.
// Keep the preview in the same four-stop order; Review can shuffle sessions.
export const dynamicLearnerExample: DiscoveryPreset = {
  ...metadata,
  createQuestions: () => [

    // Find your way around
    choice("You want to learn a new topic through connected lessons that you can revisit. Which app fits?", "Guide",
      ["Notebook","Index Cards","Review"],
      "Guide maps connect lessons, while Guide lists keep shorter notes together."),
    choice("You want to leave the current Guide lesson to see the trail without completing the stop. What should you select?", "View map",
      ["Finish lesson","View lesson","Add to library"],
      "View map returns you to the trail. View lesson returns you to your current stop."),
    choice("You are ready to mark your current stop complete and unlock the next stop. Which control should you use?", "Finish lesson",
      ["View map","View lesson","Reveal answer"],
      "Finish lesson marks the stop complete and unlocks the next one."),
    choice("You have a question about a topic and want to organize your thoughts as you investigate it. Where would you start?", "Notebook",
      ["Guide","Index Cards","Review"],
      "Notebook gives you space to write your question and record what you discover."),

    // Explore Discovery
    choice("From the home page, how do you find this companion knowledge set for the first time?", "Search for Review, open it, select Discovery, and search for Getting started",
      ["Search for Getting started in Search apps and open the resulting app","Open Guide and search for Review in the lesson map","Open Review and look under Top level before adding anything"],
      "Home searches for apps. Discovery searches the catalog within an app."),
    choice("Before adding a knowledge set, how can you try a question without starting a scored session?", "Open its Discovery preview and reveal the answer after trying it",
      ["Add the set and start Test","Open the app’s statistics","Start a timed Quiz from your library"],
      "The Discovery preview lets you inspect questions and reveal answers at your own pace."),
    choice("You select Add to library on a system-provided knowledge set. What happens?", "An independent, editable copy is added to your library",
      ["The original catalog entry is replaced","Your Guide map becomes a Review set","Your existing library is replaced"],
      "Discovery adds a copy. You can edit your copy without affecting the original."),
    choice("Yesterday you renamed your Guide map “My tour” and moved it into a group. Where should you look for it?", "In your Guide library, inside that group",
      ["In the home page’s Search apps results","In the original Guide Discovery catalog","Under Top level in Review"],
      "Your library holds your own copies, including renamed and grouped items. Discovery retains the original."),
    choice("You added the introductory Guide map. How do you get its companion Review knowledge set?", "Add the set separately from Review’s Discovery",
      ["Finish the map to automatically create a Review set","Rename the Guide map to match the Review set","Move the map into a Review group"],
      "Guide and Review have separate libraries. Add the companion in Review, then find it under Top level."),

    // Practice one shortcut
    choice("You keep forgetting where to search for knowledge sets. Which flash card would help you recall the right steps?", "Front: Where do I search for a knowledge set? Back: Open Review, then select Discovery.",
      ["Front: Review. Back: Dynamic Learner has many apps.","Front: Getting started. Back: Search apps on Home.","Front: Where do I search for a knowledge set? Back: Open Guide, then View map."],
      "A useful card targets the exact step you forget and keeps the answer short enough to recall."),
    choice("Which app and set type should you use to make question-and-answer cards from the tour?", "Index Cards — Flash Cards",
      ["Notebook — lined document","Guide — map","Review — Test"],
      "Index Cards lets you put a question on the front and an answer on the back of a Flash Cards set."),
    choice("When practicing a flash card, what should you do before flipping it?", "Try to recall the answer from memory",
      ["Read the answer first every time","Mark the card complete without answering","Rewrite the question before every attempt"],
      "Trying to recall the answer first helps you practice retrieval instead of simply rereading."),
    choice("You practice four cards three times. How many card flips is that?", "12",
      ["7","8","16"],
      "Each round gives you four chances to recall an answer. Four cards × three rounds = 12 flips."),
    choice("Which practice plan gives exactly 12 flips while revisiting the same three cards four times?", "Three cards, four rounds",
      ["Four cards, two rounds","Six cards, one round","Three cards, three rounds"],
      "Three cards × four rounds = 12 flips. Repeating a smaller set gives each of those cards more practice."),

    // Choose your feedback
    choice("You are still learning the steps and want hints and retries without a score. Which Review mode fits?", "Study",
      ["Quiz","Test","Build"],
      "Study provides guided practice with hints and retries, without a score."),
    choice("You want a score and feedback after each answer so you can catch mistakes as you go. Which Review mode fits?", "Quiz",
      ["Study","Test","Build"],
      "Quiz gives feedback after each answer, so you can use that feedback on the next question."),
    choice("You want to work through the whole set independently and see feedback only after submitting. Which Review mode fits?", "Test",
      ["Quiz","Study","Build"],
      "Test holds feedback until you submit the attempt."),
    choice("A question in the companion Review set trips you up. What is a useful way to follow up?", "Revisit the matching Guide stop or turn the missed step into a flash card",
      ["Delete the knowledge set and add it again","Switch to Test so you cannot see the explanation","Search Home for the question text"],
      "The Guide teaches the steps, Review helps you recall them, and Index Cards can help you practice a detail you missed."),
  ],
};
