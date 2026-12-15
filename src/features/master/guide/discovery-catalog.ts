import type { DiscoveryEntry } from '../discovery/catalog.ts';
import type { SimpleGuideImport } from './ai-import.ts';
import { dynamicLearnerGuide } from './discovery-presets/dynamic-learner.ts';

export interface GuidePreset extends DiscoveryEntry {
  createGuide(): SimpleGuideImport;
}

export const systemPresets: readonly GuidePreset[] = [dynamicLearnerGuide];
