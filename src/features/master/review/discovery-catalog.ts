import type { Question } from './question-model.ts';
import type { SetOptions } from './set-options.ts';
import { dynamicLearnerExample } from './discovery-presets/dynamic-learner.ts';

export const discoveryCategories = [
  { id: 'chemistry', label: 'Chemistry' },
  { id: 'formal-languages', label: 'Formal Languages' },
  { id: 'general', label: 'General' },
] as const;
export type DiscoveryCategory = typeof discoveryCategories[number]['id'];

/** System presets are bundled templates, not entries in the user's library. */
export interface DiscoveryPreset {
  id: string;
  title: string;
  description: string;
  category: DiscoveryCategory;
  tags: readonly string[];
  createQuestions(): Question[];
  options?: Partial<SetOptions>;
}

export const systemPresets: readonly DiscoveryPreset[] = [
  dynamicLearnerExample,
  // Chemistry and other subject presets can be registered here as authored.
];
