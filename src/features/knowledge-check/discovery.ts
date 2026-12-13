import { computed, defineComponent, h, ref, useId, type PropType } from 'vue';
import { Icon } from '../../components/icon.ts';
import { inputValue } from '../../core/dom.ts';

import type { DiscoveryPreset } from './discovery-catalog.ts';

export const ReviewDiscovery = defineComponent({
  name: 'ReviewDiscovery',
  props: {
    entries: { type: Array as PropType<readonly DiscoveryPreset[]>, default: () => [] },
    message: { type: String, default: '' },
  },
  emits: { add: (_preset: DiscoveryPreset) => true },
  setup(props, { emit }) {
    const query = ref('');
    const searchInput = ref<HTMLInputElement | null>(null);
    const id = useId();
    const searchId = id + '-search', resultsId = id + '-results', headingId = id + '-heading';
    const words = computed(() => query.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean));
    const results = computed(() => props.entries.filter(entry => {
      const text = (entry.title + ' ' + entry.description).toLocaleLowerCase();
      return words.value.every(word => text.includes(word));
    }));
    function clearSearch() {
      query.value = '';
      searchInput.value?.focus();
    }
    return () => h('div', { class: 'home-page review-discovery' }, [
      h('section', { class: 'home-apps', 'aria-labelledby': headingId }, [
        h('h2', { id: headingId, tabindex: -1 }, 'Discovery'),
        h('div', { class: 'home-app-search', role: 'search', 'aria-label': 'Search Discovery' }, [
          h('label', { for: searchId, class: 'visually-hidden' }, 'Search Discovery'),
          h(Icon, { name: 'search' }),
          h('input', { id: searchId, ref: searchInput, type: 'search', placeholder: 'Search Discovery',
            value: query.value, autocomplete: 'off', spellcheck: false, 'aria-controls': resultsId,
            onInput: (event: Event) => { query.value = inputValue(event); },
            onKeydown: (event: KeyboardEvent) => {
              if (event.key === 'Escape' && query.value && !event.isComposing) {
                event.preventDefault();
                event.stopPropagation();
                clearSearch();
              }
            },
          }),
          query.value ? h('button', { type: 'button', class: 'icon-button home-search-clear',
            title: 'Clear search', 'aria-label': 'Clear search', onClick: clearSearch }, '×') : null,
        ]),
        h('p', { class: 'visually-hidden', role: 'status' },
          results.value.length + (results.value.length === 1 ? ' item' : ' items') + (words.value.length ? ' found' : '')),
        props.message ? h('p', { class: 'review-discovery-message', role: 'status' }, props.message) : null,
        h('ul', { id: resultsId, class: 'home-app-grid', 'aria-label': 'Discovery knowledge sets' }, [
          h('li', { class: 'home-app-group-heading' }, [h('h3', 'System-provided')]),
          ...(results.value.length ? results.value.map(entry => h('li', { key: entry.id }, [
            h('article', { class: 'home-app-card review-preset-card' }, [
              h(Icon, { name: 'cards', class: 'home-app-icon' }),
              h('h4', entry.title),
              h('p', entry.description),
              h('button', { type: 'button', class: 'quiet-button review-preset-add',
                'aria-label': 'Add ' + entry.title + ' to library', onClick: () => emit('add', entry) },
                [h(Icon, { name: 'plus' }), 'Add to library']),
            ]),
          ])) : [h('li', { class: 'home-search-empty' }, [
            h('h3', props.entries.length ? 'No matching knowledge sets' : 'No presets yet'),
            props.entries.length ? h('p', 'Try another search.') : null,
          ])]),
          h('li', { class: 'home-app-group-heading' }, [h('h3', 'Community')]),
          h('li', { class: 'review-community-placeholder' }, [
            h('svg', { viewBox: '0 0 96 80', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5,
              'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' }, [
              h('circle', { cx: 48, cy: 40, r: 32, 'stroke-dasharray': '3 6', opacity: .5 }),
              h('circle', { cx: 48, cy: 29, r: 9 }),
              h('path', { d: 'M32 57v-5a16 16 0 0 1 32 0v5z' }),
              h('circle', { cx: 24, cy: 35, r: 6 }),
              h('circle', { cx: 72, cy: 35, r: 6 }),
              h('path', { d: 'M12 55v-3a12 12 0 0 1 17-11M84 55v-3a12 12 0 0 0-17-11' }),
              h('path', { d: 'M76 8v12m-6-6h12M15 13v8m-4-4h8', opacity: .7 }),
            ]),
            h('strong', 'Coming soon'),
          ]),
        ]),
      ]),
    ]);
  },
});
