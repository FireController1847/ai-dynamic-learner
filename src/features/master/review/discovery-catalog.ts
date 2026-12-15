import type { DiscoveryEntry } from '../discovery/catalog.ts';
import type { Question } from './question-model.ts';
import type { SetOptions } from './set-options.ts';
import { dynamicLearnerExample } from './discovery-presets/dynamic-learner.ts';

export interface DiscoveryPreset extends DiscoveryEntry {
  createQuestions(): Question[];
  options?: Partial<SetOptions>;
}

export const systemPresets: readonly DiscoveryPreset[] = [
  dynamicLearnerExample,
  // Chemistry and other subject presets can be registered here as authored.
];
