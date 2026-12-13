import type { Question } from './question-model.ts';
import type { SetOptions } from './set-options.ts';

/** System presets are bundled templates, not entries in the user's library. */
export interface DiscoveryPreset {
  id: string;
  title: string;
  description: string;
  createQuestions(): Question[];
  options?: Partial<SetOptions>;
}

export const systemPresets: readonly DiscoveryPreset[] = [
  // Register system-provided knowledge sets here as they are authored.
];
