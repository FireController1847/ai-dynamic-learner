import type { DiscoveryEntry, DiscoveryCatalogEntry } from '../discovery/catalog.ts';
import type { SimpleGuideImport } from './ai/import.ts';
import { metadata } from './discovery-presets/dynamic-learner-metadata.ts';

export interface GuidePreset extends DiscoveryEntry {
  createGuide(): SimpleGuideImport;
}

export const systemPresets: readonly DiscoveryCatalogEntry<GuidePreset>[] = [{
  ...metadata,
  load: () => import(/* webpackChunkName: "preset-guide-dynamic-learner" */ './discovery-presets/dynamic-learner.ts').then(module => module.dynamicLearnerGuide),
}];
