import { computed, defineComponent, h, onBeforeUnmount, ref, useId, type PropType } from 'vue';
import { Icon } from '../../../components/icon.ts';
import { inputValue } from '../../../core/dom.ts';

import { discoveryCategories, type DiscoveryPreset } from './discovery-catalog.ts';

const sources = [
  { id: 'system', label: 'System-provided' },
  { id: 'community', label: 'Community' },
] as const;
type DiscoverySource = typeof sources[number]['id'];

export const ReviewDiscovery = defineComponent({
  name: 'ReviewDiscovery',
  props: {
    entries: { type: Array as PropType<readonly DiscoveryPreset[]>, default: () => [] },
    message: { type: String, default: '' },
    addPreset: { type: Function as PropType<(preset: DiscoveryPreset) => boolean>, required: true },
  },
  setup(props) {
    const source = ref<DiscoverySource>('system');
    const query = ref('');
    const activeTag = ref('');
    const searchInput = ref<HTMLInputElement | null>(null);
    const id = useId();
    const searchId = id + '-search', resultsId = id + '-results', headingId = id + '-heading';
    const panelId = id + '-source-panel';
    const tabId = (value: DiscoverySource) => id + '-source-' + value;
    const words = computed(() => query.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean));
    const results = computed(() => props.entries.filter(entry => {
      const category = discoveryCategories.find(item => item.id === entry.category);
      const text = [entry.title, entry.description, category?.label ?? '', ...entry.tags].join(' ').toLocaleLowerCase();
      return (!activeTag.value || entry.tags.includes(activeTag.value)) && words.value.every(word => text.includes(word));
    }));
    const groups = computed(() => discoveryCategories.map(category => ({
      ...category,
      entries: results.value.filter(entry => entry.category === category.id),
      hasEntries: props.entries.some(entry => entry.category === category.id),
    })).filter(category => category.entries.length || (!category.hasEntries && !activeTag.value &&
      words.value.every(word => category.label.toLocaleLowerCase().includes(word)))));
    const added = ref(new Set<string>());
    const confirmationTimers = new Map<string, ReturnType<typeof setTimeout>>();
    onBeforeUnmount(() => {
      for (const timer of confirmationTimers.values()) clearTimeout(timer);
      confirmationTimers.clear();
    });
    function add(entry: DiscoveryPreset) {
      if (added.value.has(entry.id) || !props.addPreset(entry)) return;
      added.value.add(entry.id);
      confirmationTimers.set(entry.id, setTimeout(() => {
        added.value.delete(entry.id);
        confirmationTimers.delete(entry.id);
      }, 2000));
    }
    function renderPreset(entry: DiscoveryPreset) {
      const confirmed = added.value.has(entry.id);
      return h('li', { key: entry.id }, [
        h('article', { class: 'home-app-card review-preset-card' }, [
          h(Icon, { name: 'cards', class: 'home-app-icon' }),
          h('h4', entry.title),
          h('p', entry.description),
          h('div', { class: 'review-preset-tags', 'aria-label': 'Tags' }, entry.tags.map(tag =>
            h('button', { key: tag, type: 'button', class: 'review-preset-tag',
              'aria-pressed': activeTag.value === tag,
              onClick: () => { activeTag.value = activeTag.value === tag ? '' : tag; },
            }, tag))),
          h('button', { type: 'button',
            class: ['quiet-button review-preset-add', { 'is-added': confirmed }],
            'aria-label': confirmed ? entry.title + ' added to library' : 'Add ' + entry.title + ' to library',
            'aria-disabled': confirmed, onClick: () => add(entry),
          }, [
            h('span', { class: 'review-add-label', 'aria-hidden': 'true' },
              [h(Icon, { name: 'plus' }), 'Add to library']),
            h('span', { class: 'review-add-confirmation', 'aria-hidden': 'true' }, [
              h('svg', { viewBox: '0 0 24 24', fill: 'none', class: 'review-add-check' }, [
                h('path', { d: 'M5 12l4 4L19 6', stroke: 'currentColor', 'stroke-width': 2.5,
                  'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1 }),
              ]),
              h('span', { class: 'review-add-confirmation-label' }, 'Added!'),
            ]),
          ]),
        ]),
      ]);
    }
    function clearSearch() {
      query.value = '';
      searchInput.value?.focus();
    }
    function moveTab(event: KeyboardEvent, index: number) {
      let next: number;
      switch (event.key) {
        case 'ArrowLeft': next = (index + sources.length - 1) % sources.length; break;
        case 'ArrowRight': next = (index + 1) % sources.length; break;
        case 'Home': next = 0; break;
        case 'End': next = sources.length - 1; break;
        default: return;
      }
      event.preventDefault();
      source.value = sources[next].id;
      document.getElementById(tabId(source.value))?.focus();
    }
    return () => h('div', { class: 'home-page review-discovery' }, [
      h('section', { class: 'home-apps', 'aria-labelledby': headingId }, [
        h('h2', { id: headingId, tabindex: -1 }, 'Discovery'),
        h('div', { class: 'review-discovery-tabs', role: 'tablist', 'aria-label': 'Discovery sources' },
          sources.map((tab, index) => h('button', {
            key: tab.id, id: tabId(tab.id), type: 'button', class: 'review-discovery-tab', role: 'tab',
            'aria-selected': source.value === tab.id, 'aria-controls': panelId,
            tabindex: source.value === tab.id ? 0 : -1,
            onClick: () => { source.value = tab.id; },
            onKeydown: (event: KeyboardEvent) => moveTab(event, index),
          }, tab.label))),
        h('section', { id: panelId, class: 'review-discovery-panel', role: 'tabpanel',
          'aria-labelledby': tabId(source.value), tabindex: 0,
        }, source.value === 'system' ? [
        h('div', { class: 'home-app-search', role: 'search', 'aria-label': 'Search system-provided knowledge sets' }, [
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
        h('span', { class: 'visually-hidden', role: 'status', 'aria-atomic': 'true' },
          props.entries.filter(entry => added.value.has(entry.id)).map(entry => entry.title + ' added to library.').join(' ')),
        props.message ? h('p', { class: 'review-discovery-message', role: 'alert' }, props.message) : null,
        activeTag.value ? h('div', { class: 'review-discovery-filter' }, [
          h('button', { type: 'button', class: 'review-preset-tag', 'aria-label': 'Clear tag filter: ' + activeTag.value,
            'aria-pressed': true, onClick: () => { activeTag.value = ''; } },
            [activeTag.value, h(Icon, { name: 'x' })]),
        ]) : null,
        h('ul', { id: resultsId, class: 'home-app-grid', 'aria-label': 'Discovery knowledge sets' },
          groups.value.length ? groups.value.flatMap(category => [
            h('li', { key: 'category-' + category.id, class: 'home-app-group-heading' }, [h('h3', category.label)]),
            ...category.entries.map(renderPreset),
            ...(!category.entries.length ? [h('li', { key: 'empty-' + category.id, class: 'review-category-empty' }, 'No knowledge sets yet')] : []),
          ]) : [h('li', { class: 'home-search-empty' }, [
            h('h3', 'No matching knowledge sets'),
            h('p', 'Try another search or clear the tag filter.'),
          ])]),
        ] : [
          h('div', { class: 'review-community-placeholder' }, [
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
