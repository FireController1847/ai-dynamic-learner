import { createId } from '../../../core/ids.ts';
import type { TeachingBlock, TeachingChoice } from './teaching-blocks.ts';
import { embeddedTools } from '../../tools/embeds/index.ts';
import { defaultTeachingContent } from './parameterized-teaching.ts';

export type TeachingBlockKind = TeachingBlock['kind'];

/**
 * Teaching Blocks contain only JSON data. JSON round-tripping copies nested Vue
 * reactive proxies safely (structuredClone throws DataCloneError on proxies).
 */
export function copyTeachingBlock<T extends TeachingBlock>(block: T): T {
  return JSON.parse(JSON.stringify(block)) as T;
}

export const TEACHING_BLOCK_KINDS: readonly { kind: TeachingBlockKind; label: string; help: string }[] = [
  { kind: 'explanation', label: 'Explanation', help: 'Teach an idea in readable paragraphs.' },
  { kind: 'example', label: 'Worked example', help: 'Present a situation, walk through it, then connect the result.' },
  { kind: 'parameterized', label: 'Parameterized example', help: 'Generate values, explore variables and reveal an explained solution using Review’s computation engine.' },
  { kind: 'comparison', label: 'Comparison', help: 'Place two related ideas side by side.' },
  { kind: 'table', label: 'Table', help: 'Compare multiple concepts in a structured, editable table with Markdown and math.' },
  { kind: 'sequence', label: 'Step by step', help: 'Let learners inspect the stages of a process.' },
  { kind: 'diagram', label: 'Visual model', help: 'Connect selectable concepts in a visual flow.' },
  { kind: 'exploration', label: 'Exploration', help: 'Let learners try different choices and discover consequences.' },
  { kind: 'guided-practice', label: 'Guided practice', help: 'Teach first, then offer a gentle prediction with a clue and reveal. Revisit ideas later without grading.' },
  { kind: 'check', label: 'Understanding check', help: 'Offer an ungraded question with explanatory feedback.' },
  { kind: 'embedded-tool', label: 'Embedded Tool', help: 'Explore an interactive tool or practice with editable fields without grading.' },
  { kind: 'connection', label: 'Concept connection', help: 'Connect what was learned with what comes next.' },
];

export function newTeachingChoice(): TeachingChoice {
  return { id: createId(), label: 'New choice', explanation: 'Explain what this choice means.' };
}

/** Every new block starts valid for persistence; text editing is staged separately. */
export function newTeachingBlock(kind: TeachingBlockKind): TeachingBlock {
  const id = createId();
  switch (kind) {
    case 'explanation': return { id, kind, title: 'A new concept', body: 'Explain the concept here.', highlights: [] };
    case 'example': return { id, kind, title: 'Worked example', scenario: 'Describe a situation here.',
      steps: ['Describe the first action.'], takeaway: 'Explain what this example teaches.' };
    case 'parameterized': return { id, kind, title: 'Explore a generated example', ...defaultTeachingContent() };
    case 'comparison': return { id, kind, title: 'Compare two ideas',
      left: { label: 'First idea', description: 'Explain the first idea.', points: [] },
      right: { label: 'Second idea', description: 'Explain the second idea.', points: [] } };
    case 'table': return { id, kind, title: 'Compare at a glance',
      caption: 'Use this table to compare key ideas.',
      headers: ['Concept', 'Description'],
      rows: [['First concept', 'What makes it distinct'],
        ['Second concept', 'How it differs']] };
    case 'sequence': return { id, kind, title: 'Explore the process',
      steps: [{ title: 'Step one', body: 'Explain the first step.' },
        { title: 'Step two', body: 'Explain the second step.' }] };
    case 'diagram': return { id, kind, title: 'Explore the connections',
      nodes: [{ id: createId(), label: 'First concept', detail: 'Explain the first concept.' },
        { id: createId(), label: 'Second concept', detail: 'Explain the second concept.' }] };
    case 'exploration': return { id, kind, title: 'Explore an outcome', prompt: 'What would happen?',
      choices: [newTeachingChoice(), newTeachingChoice()] };
    case 'guided-practice': return { id, kind, title: 'Think it through together',
      stage: 'guided', setup: 'First, let’s review the idea and why it works.',
      prompt: 'Based on that explanation, what do you think happens next?',
      hint: 'Think about the rule we just introduced.',
      reveal: 'Walk through the reasoning here, one clear connection at a time.',
      reflection: 'What changed about your understanding?' };
    case 'check': {
      const options = [newTeachingChoice(), newTeachingChoice()];
      return { id, kind, title: 'Check your understanding',
        question: 'Which answer best applies?', options, correctId: options[0].id };
    }
    case 'embedded-tool': return { id, kind, title: 'Explore an embedded tool', embed: embeddedTools[0].create() };
    case 'connection': return { id, kind, title: 'Connect the ideas',
      body: 'Describe how this idea connects with the larger subject.', next: '' };
  }
}
