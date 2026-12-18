import { chemistryEntries, type ChemistryTopic } from './discovery-presets/chemistry-metadata.ts';
import type { DiscoveryEntry, DiscoveryCatalogEntry } from '../discovery/catalog.ts';
import type { Question } from './question-model.ts';
import type { SetOptions } from './set-options.ts';
import { metadata } from './discovery-presets/dynamic-learner-metadata.ts';

export interface DiscoveryPreset extends DiscoveryEntry {
  createQuestions(): Question[];
  options?: Partial<SetOptions>;
}

export const systemPresets: readonly DiscoveryCatalogEntry<DiscoveryPreset>[] = [{
  ...metadata,
  load: () => import(/* webpackChunkName: "preset-review-dynamic-learner" */ './discovery-presets/dynamic-learner.ts').then(module => module.dynamicLearnerExample),
}, ...(Object.keys(chemistryEntries) as ChemistryTopic[]).map(topic => ({
  ...chemistryEntries[topic],
  load: () => import(/* webpackChunkName: "preset-review-chemistry" */ './discovery-presets/chemistry.ts').then(module => module.chemistryPreset(topic)),
}))];
