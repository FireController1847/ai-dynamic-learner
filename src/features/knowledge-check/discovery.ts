import { computed, defineComponent, h, ref, useId, type PropType } from 'vue';
import { Icon } from '../../components/icon.ts';
import { inputValue } from '../../core/dom.ts';

// A presentation contract only; the catalog source will be supplied separately.
export interface DiscoveryEntry {
  id: string;
  title: string;
  description: string;
  open(): void;
}

export const ReviewDiscovery = defineComponent({
  name: 'ReviewDiscovery',
  props: {
    entries: { type: Array as PropType<readonly DiscoveryEntry[]>, default: () => [] },
  },
  setup(props) {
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
        h('ul', { id: resultsId, class: 'home-app-grid', 'aria-label': 'Discovery items' },
          results.value.length ? results.value.map(entry => h('li', { key: entry.id }, [
            h('button', { type: 'button', class: 'home-app-card home-folder-card', onClick: () => entry.open() }, [
              h(Icon, { name: 'cards', class: 'home-app-icon' }),
              h('h4', entry.title),
              h('p', entry.description),
              h('span', { class: 'home-app-open' }, ['Open', h(Icon, { name: 'chevron' })]),
            ]),
          ])) : [h('li', { class: 'home-search-empty' }, [
            h('h3', props.entries.length ? 'No matching items' : 'No items yet'),
            props.entries.length ? h('p', 'Try another search.') : null,
          ])]),
      ]),
    ]);
  },
});
