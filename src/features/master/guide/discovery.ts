import { h } from 'vue';
import { createDiscovery } from '../discovery/discovery.ts';
import { systemPresets } from './discovery-catalog.ts';
import type { SimpleGuideImportSection } from './ai/import.ts';

function sectionPreview(section: SimpleGuideImportSection) {
  return [
    h('strong', section.title),
    h('ul', section.bullets.map(bullet => h('li', bullet))),
  ];
}

export const GuideDiscovery = createDiscovery({
  name: 'GuideDiscovery',
  icon: 'document',
  plural: 'guides',
  entries: systemPresets,
  preview(entry) {
    const guide = entry.createGuide();
    if (guide.mode === 'map') {
      return {
        count: guide.topics.length + (guide.topics.length === 1 ? ' topic' : ' topics'),
        heading: 'Map topics',
        description: 'Add this guide to explore the map and its lessons.',
        render: () => guide.topics.map(topic => h('li', { key: topic.key }, [
          h('h4', topic.title),
          topic.description ? h('p', topic.description) : null,
          ...topic.sections.flatMap(sectionPreview),
        ])),
      };
    }
    return {
      count: guide.sections.length + (guide.sections.length === 1 ? ' section' : ' sections'),
      heading: 'List sections',
      description: 'Add this guide to edit the list and take your own notes.',
      render: () => guide.sections.map(section => h('li', sectionPreview(section))),
    };
  },
});
