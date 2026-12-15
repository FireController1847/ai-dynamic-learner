export const discoveryCategories = [
  { id: 'formal-languages', label: 'Formal Languages' },
  { id: 'chemistry', label: 'Chemistry' },
  { id: 'general', label: 'General' },
] as const;
export type DiscoveryCategory = typeof discoveryCategories[number]['id'];

/** System presets are bundled templates, not entries in the user's library. */
export interface DiscoveryEntry {
  id: string;
  title: string;
  description: string;
  category: DiscoveryCategory;
  tags: readonly string[];
}

/** Small, searchable metadata with a separately cacheable content module. */
export interface DiscoveryCatalogEntry<T extends DiscoveryEntry> extends DiscoveryEntry {
  load(): Promise<T>;
}
