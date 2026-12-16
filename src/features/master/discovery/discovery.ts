import '../../../styles/shell/home.css';
import './discovery.css';
import { computed, defineComponent, h, nextTick, onBeforeUnmount, onDeactivated, ref, shallowRef, useId, type VNode, type PropType } from 'vue';
import { Icon } from '../../../components/icon.ts';
import { contentLoadMessage } from '../../../components/lazy-component.ts';
import { inputValue } from '../../../core/browser/dom.ts';

import { discoveryCategories, type DiscoveryEntry, type DiscoveryCatalogEntry } from './catalog.ts';

interface Preview {
  count: string;
  heading: string;
  description: string;
  listClass?: string;
  render(): VNode[];
}

interface Catalog<T extends DiscoveryEntry> {
  name: string;
  icon: string;
  plural: string;
  entries: readonly DiscoveryCatalogEntry<T>[];
  preview(entry: T): Preview;
}

const sources = [
  { id: 'system', label: 'System-provided' },
  { id: 'community', label: 'Community' },
] as const;
type DiscoverySource = typeof sources[number]['id'];

export function createDiscovery<T extends DiscoveryEntry>(catalog: Catalog<T>) {
  return defineComponent({
    name: catalog.name,
    props: {
      addPreset: { type: Function as PropType<(preset: T) => void>, required: true },
    },
    setup(props) {
      const source = ref<DiscoverySource>('system');
      const query = ref('');
      const activeTag = ref('');
      const preview = shallowRef<{ entry: DiscoveryCatalogEntry<T>; content: Preview } | null>(null);
      const discoveryRoot = ref<HTMLElement | null>(null);
      const resultsList = ref<HTMLUListElement | null>(null);
      function catalogScrollElement(): HTMLElement | null {
        const root = discoveryRoot.value;
        return root && getComputedStyle(root).overflowY === 'auto' ? root : resultsList.value;
      }
      const previewHeading = ref<HTMLElement | null>(null);
      let catalogScrollTop = 0;
      const searchInput = ref<HTMLInputElement | null>(null);
      const id = useId();
      const searchId = id + '-search', resultsId = id + '-results', headingId = id + '-heading';
      const panelId = id + '-source-panel';
      const tabId = (value: DiscoverySource) => id + '-source-' + value;
      const words = computed(() => query.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean));
      const results = computed(() => catalog.entries.filter(entry => {
        const category = discoveryCategories.find(item => item.id === entry.category);
        const text = [entry.title, entry.description, category?.label ?? '', ...entry.tags].join(' ').toLocaleLowerCase();
        return (!activeTag.value || entry.tags.includes(activeTag.value)) && words.value.every(word => text.includes(word));
      }));
      const groups = computed(() => discoveryCategories.map(category => ({
        ...category,
        entries: results.value.filter(entry => entry.category === category.id),
        hasEntries: catalog.entries.some(entry => entry.category === category.id),
      })).filter(category => category.entries.length || (!category.hasEntries && !activeTag.value &&
        words.value.every(word => category.label.toLocaleLowerCase().includes(word)))));
      const message = ref('');
      const pending = ref(new Set<string>());
      let previewRequest = 0;
      let lifecycle = 0;
      onDeactivated(() => { lifecycle++; previewRequest++; pending.value.clear(); });
      const added = ref(new Set<string>());
      const confirmationTimers = new Map<string, ReturnType<typeof setTimeout>>();
      onBeforeUnmount(() => {
        lifecycle++; previewRequest++;
        for (const timer of confirmationTimers.values()) clearTimeout(timer);
        confirmationTimers.clear();
      });
      async function add(entry: DiscoveryCatalogEntry<T>) {
        if (added.value.has(entry.id) || pending.value.has(entry.id)) return;
        const generation = lifecycle;
        pending.value.add(entry.id);
        try {
          const preset = await entry.load();
          if (generation !== lifecycle) return;
          props.addPreset(preset);
          message.value = '';
        } catch (error) {
          if (generation === lifecycle) message.value = contentLoadMessage(error);
          return;
        } finally {
          if (generation === lifecycle) pending.value.delete(entry.id);
        }
        added.value.add(entry.id);
        confirmationTimers.set(entry.id, setTimeout(() => {
          added.value.delete(entry.id);
          confirmationTimers.delete(entry.id);
        }, 2000));
      }
      const cardId = (entry: DiscoveryCatalogEntry<T>) => id + '-preset-' + entry.id;
      async function openPreview(entry: DiscoveryCatalogEntry<T>) {
        const request = ++previewRequest;
        catalogScrollTop = catalogScrollElement()?.scrollTop ?? 0;
        message.value = '';
        try {
          const preset = await entry.load();
          if (request !== previewRequest || source.value !== 'system') return;
          preview.value = { entry, content: catalog.preview(preset) };
          void nextTick(() => {
            if (discoveryRoot.value) discoveryRoot.value.scrollTop = 0;
            previewHeading.value?.focus({ preventScroll: true });
          });
        } catch (error) {
          if (request === previewRequest) message.value = contentLoadMessage(error);
        }
      }
      function closePreview() {
        previewRequest++;
        const entry = preview.value?.entry;
        preview.value = null;
        void nextTick(() => {
          const scrollElement = catalogScrollElement();
          if (scrollElement) scrollElement.scrollTop = catalogScrollTop;
          if (entry) document.getElementById(cardId(entry))?.focus({ preventScroll: true });
        });
      }
      function addButton(entry: DiscoveryCatalogEntry<T>, primary = false) {
        const confirmed = added.value.has(entry.id);
        return h('button', { type: 'button',
              class: [primary ? 'card-primary-button' : 'quiet-button', 'discovery-preset-add', { 'is-added': confirmed }],
              'aria-label': confirmed ? entry.title + ' added to library' : 'Add ' + entry.title + ' to library',
              'aria-disabled': confirmed || pending.value.has(entry.id), onClick: () => { void add(entry); },
            }, [
              h('span', { class: 'discovery-add-label', 'aria-hidden': 'true' },
                [h(Icon, { name: 'plus' }), pending.value.has(entry.id) ? 'Loading…' : 'Add to library']),
              h('span', { class: 'discovery-add-confirmation', 'aria-hidden': 'true' }, [
                h('svg', { viewBox: '0 0 24 24', fill: 'none', class: 'discovery-add-check' }, [
                  h('path', { d: 'M5 12l4 4L19 6', stroke: 'currentColor', 'stroke-width': 2.5,
                    'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1 }),
                ]),
                h('span', { class: 'discovery-add-confirmation-label' }, 'Added!'),
              ]),
            ]);
      }
      function renderPreset(entry: DiscoveryCatalogEntry<T>) {
        return h('li', { key: entry.id }, [
          h('article', { class: 'home-app-card discovery-preset-card' }, [
            h(Icon, { name: catalog.icon, class: 'home-app-icon' }),
            h('h4', [h('button', { id: cardId(entry), type: 'button', class: 'discovery-preset-preview-link',
              onClick: () => { void openPreview(entry); } }, entry.title)]),
            h('p', entry.description),
            h('div', { class: 'discovery-preset-tags', 'aria-label': 'Tags' }, entry.tags.map(tag =>
              h('button', { key: tag, type: 'button', class: 'discovery-preset-tag',
                'aria-pressed': activeTag.value === tag,
                onClick: () => { activeTag.value = activeTag.value === tag ? '' : tag; },
              }, tag))),
            addButton(entry),
          ]),
        ]);
      }
      function renderPreview(value: { entry: DiscoveryCatalogEntry<T>; content: Preview }) {
        const { entry, content } = value;
        const category = discoveryCategories.find(item => item.id === entry.category);
        return h('section', { class: 'home-apps discovery-preview', 'aria-labelledby': headingId }, [
          h('button', { type: 'button', class: 'quiet-button home-folder-back', onClick: closePreview },
            [h(Icon, { name: 'arrow-left' }), 'Back to Discovery']),
          h('div', { class: 'discovery-preview-scroll' }, [
            h('header', { class: 'discovery-preview-header' }, [
              h('div', { class: 'discovery-preview-identity' }, [
                h('div', { class: 'discovery-preview-icon', 'aria-hidden': 'true' }, [
                  h(Icon, { name: catalog.icon }),
                ]),
                h('div', { class: 'discovery-preview-copy' }, [
                  h('div', { class: 'discovery-preview-meta' }, [
                    h('span', { class: 'discovery-category' }, category?.label ?? ''),
                    h('span', 'System-provided'),
                  ]),
                  h('h2', { id: headingId, ref: previewHeading, tabindex: -1 }, entry.title),
                  h('p', { class: 'home-intro' }, entry.description),
                  h('div', { class: 'discovery-preset-tags', 'aria-label': 'Tags' },
                    entry.tags.map(tag => h('span', { key: tag, class: 'discovery-preset-preview-tag' }, tag))),
                ]),
              ]),
              h('div', { class: 'discovery-preview-actions' }, [
                h('span', { class: 'discovery-preview-count' }, [
                  h(Icon, { name: 'checklist' }),
                  content.count,
                ]),
                addButton(entry, true),
              ]),
            ]),
            h('div', { class: 'discovery-content-heading' }, [
              h('h3', content.heading),
              h('span', { class: 'study-ai-muted' }, content.description),
            ]),
            h('ol', { class: ['discovery-items', content.listClass], role: 'list' }, content.render()),
          ]),
          h('span', { class: 'visually-hidden', role: 'status' },
            added.value.has(entry.id) ? entry.title + ' added to library.' : ''),
          message.value ? h('p', { class: 'discovery-message', role: 'alert' }, message.value) : null,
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
        previewRequest++;
        source.value = sources[next].id;
        document.getElementById(tabId(source.value))?.focus();
      }
      return () => h('div', { ref: discoveryRoot, class: 'home-page discovery' }, [
        preview.value ? renderPreview(preview.value) : h('section', { class: 'home-apps', 'aria-labelledby': headingId }, [
          h('h2', { id: headingId, tabindex: -1 }, 'Discovery'),
          h('div', { class: 'discovery-tabs', role: 'tablist', 'aria-label': 'Discovery sources' },
            sources.map((tab, index) => h('button', {
              key: tab.id, id: tabId(tab.id), type: 'button', class: 'discovery-tab', role: 'tab',
              'aria-selected': source.value === tab.id, 'aria-controls': panelId,
              tabindex: source.value === tab.id ? 0 : -1,
              onClick: () => { previewRequest++; source.value = tab.id; },
              onKeydown: (event: KeyboardEvent) => moveTab(event, index),
            }, tab.label))),
          h('section', { id: panelId, class: 'discovery-panel', role: 'tabpanel',
            'aria-labelledby': tabId(source.value), tabindex: 0,
          }, source.value === 'system' ? [
          h('div', { class: 'home-app-search', role: 'search', 'aria-label': 'Search system-provided ' + catalog.plural }, [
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
            catalog.entries.filter(entry => added.value.has(entry.id)).map(entry => entry.title + ' added to library.').join(' ')),
          message.value ? h('p', { class: 'discovery-message', role: 'alert' }, message.value) : null,
          activeTag.value ? h('div', { class: 'discovery-filter' }, [
            h('button', { type: 'button', class: 'discovery-preset-tag', 'aria-label': 'Clear tag filter: ' + activeTag.value,
              'aria-pressed': true, onClick: () => { activeTag.value = ''; } },
              [activeTag.value, h(Icon, { name: 'x' })]),
          ]) : null,
          h('ul', { id: resultsId, ref: resultsList, class: 'home-app-grid', 'aria-label': 'Discovery ' + catalog.plural },
            groups.value.length ? groups.value.flatMap(category => [
              h('li', { key: 'category-' + category.id, class: 'home-app-group-heading' }, [h('h3', category.label)]),
              ...category.entries.map(renderPreset),
              ...(!category.entries.length ? [h('li', { key: 'empty-' + category.id, class: 'discovery-category-empty' }, 'No ' + catalog.plural + ' yet')] : []),
            ]) : [h('li', { class: 'home-search-empty' }, [
              h('h3', 'No matching ' + catalog.plural),
              h('p', 'Try another search or clear the tag filter.'),
            ])]),
          ] : [
            h('div', { class: 'discovery-community-placeholder' }, [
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
}
