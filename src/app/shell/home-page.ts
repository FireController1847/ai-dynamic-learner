import '../../styles/shell/home.css';
import { appConfig } from '../app-config.ts';
import { pageHref } from './navigation.ts';
import { featureDefinitions, featureGroups, homeFolderDefinitions, homeFolderPath, type FeatureDefinition, type HomeFolderDefinition } from '../../features/feature-definitions.ts';
import { Icon } from '../../components/icon.ts';
import { inputValue } from '../../core/browser/dom.ts';
import { AppIcon } from './app-icon.ts';

import { computed, defineComponent, h, TransitionGroup, nextTick, onMounted, onBeforeUnmount, ref, watch, type PropType } from 'vue';

type HomeEntry = FeatureDefinition | HomeFolderDefinition;

export const HomePage = defineComponent({
  name: 'HomePage',
  props: { folder: { type: Object as PropType<HomeFolderDefinition>, required: false } },
  emits: { 'navigate': (_event: MouseEvent, _path: string) => true },
  setup(props, { emit }) {
    const today = ref(new Date());
    const query = ref('');
    const searchInput = ref<HTMLInputElement | null>(null);
    const visibleApps = featureDefinitions.filter(feature => !feature.hidden);
    const words = computed(() => query.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean));
    function matches(entry: HomeEntry) {
      const text = `${entry.label} ${entry.description}`.toLocaleLowerCase();
      return words.value.every(word => text.includes(word));
    }
    const entries = computed<HomeEntry[]>(() => {
      if (props.folder) {
        return visibleApps.filter(feature => feature.homeFolder === props.folder?.id && matches(feature));
      }
      return [
        ...visibleApps.filter(feature => !feature.homeFolder && matches(feature)),
        ...homeFolderDefinitions.filter(folder => matches(folder) ||
          visibleApps.some(feature => feature.homeFolder === folder.id && matches(feature))),
      ];
    });
    const groups = computed(() => featureGroups.map(group => ({
      ...group, entries: entries.value.filter(entry => entry.group === group.id),
    })).filter(group => group.entries.length > 0));

    watch(() => props.folder, () => {
      query.value = '';
      void nextTick(() => document.getElementById('home-app-grid')?.scrollTo({ top: 0 }));
    });
    function renderEntry(entry: HomeEntry) {
      const isApp = 'path' in entry;
      return h('li', { key: isApp ? entry.id : `folder-${entry.id}` }, [
        isApp ? h('a', {
          class: 'home-app-card', href: pageHref(entry.path),
          onClick: (event: MouseEvent) => emit('navigate', event, entry.path),
        }, [
          entry.image
            ? h(AppIcon, { lazy: true, name: entry.id, imageClass: 'home-app-icon' })
            : entry.icon ? h(Icon, { name: entry.icon, class: 'home-app-icon' }) : null,
          h('h4', entry.label),
          h('p', entry.description),
          h('span', { class: 'home-app-open' }, ['Open ', entry.label, h(Icon, { name: 'chevron' })]),
        ]) : h('a', {
          class: 'home-app-card home-folder-card', href: pageHref(homeFolderPath(entry.id)),
          onClick: (event: MouseEvent) => emit('navigate', event, homeFolderPath(entry.id)),
        }, [
          entry.image
            ? h(AppIcon, { lazy: true, name: entry.id, imageClass: 'home-app-icon' })
            : h(Icon, { name: 'folder' }),
          h('span', { class: 'home-folder-title' }, entry.label),
          h('span', { class: 'home-folder-description' }, entry.description),
          h('span', { class: 'home-app-open' }, ['Open folder', h(Icon, { name: 'chevron' })]),
        ]),
      ]);
    }
    function clearSearch() { query.value = ''; searchInput.value?.focus(); }
    function pinLeavingCard(element: Element) {
      if (!(element instanceof HTMLElement)) return;
      const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = element;
      element.inert = true;
      Object.assign(element.style, { left: `${offsetLeft}px`, top: `${offsetTop}px`, width: `${offsetWidth}px`, height: `${offsetHeight}px` });
    }
    function clearCardPosition(element: Element) {
      if (!(element instanceof HTMLElement)) return;
      element.inert = false;
      for (const property of ['left', 'top', 'width', 'height']) element.style.removeProperty(property);
    }
    const formatter = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' });
    const refreshDate = () => { today.value = new Date(); };
    let timer: number | undefined;
    onMounted(() => {
      timer = window.setInterval(refreshDate, 60000);
      document.addEventListener('visibilitychange', refreshDate);
    });
    onBeforeUnmount(() => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshDate);
    });

    return () => {
      const date = today.value;
      const dateValue = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      return h('div', { class: 'home-page' }, [
        h('section', { class: 'home-apps', 'aria-labelledby': 'home-apps-title' }, [
          props.folder ? h('a', {
            class: 'quiet-button home-folder-back', href: pageHref('/'),
            onClick: (event: MouseEvent) => emit('navigate', event, '/'),
          }, [h(Icon, { name: 'arrow-left' }), 'All apps']) : null,
          h('h2', { id: 'home-apps-title' }, props.folder?.label ?? 'Your learning apps'),
          h('p', { class: 'home-intro' }, props.folder?.description ?? 'Choose a place to begin.'),
          h('div', { class: 'home-app-search', role: 'search', 'aria-label': 'Search learning apps' }, [
            h('label', { for: 'home-app-search', class: 'visually-hidden' }, 'Search apps'),
            h(Icon, { name: 'search' }),
            h('input', { id: 'home-app-search', ref: searchInput, type: 'search', placeholder: 'Search apps',
              value: query.value, autocomplete: 'off', spellcheck: false, 'aria-controls': 'home-app-grid',
              onInput: (event: Event) => { query.value = inputValue(event); },
              onKeydown: (event: KeyboardEvent) => { if (event.key === 'Escape' && query.value && !event.isComposing) { event.preventDefault(); clearSearch(); } },
            }),
            query.value ? h('button', { type: 'button', class: 'icon-button home-search-clear',
              title: 'Clear search', 'aria-label': 'Clear search', onClick: clearSearch }, '×') : null,
          ]),
          h('p', { class: 'visually-hidden', role: 'status' }, `${entries.value.length} ${entries.value.length === 1 ? 'item' : 'items'}${query.value.trim() ? ' found' : ''}`),
          h(TransitionGroup, { tag: 'ul', id: 'home-app-grid', class: 'home-app-grid', name: 'home-apps', appear: true,
            onBeforeLeave: pinLeavingCard, onAfterLeave: clearCardPosition, onLeaveCancelled: clearCardPosition,
          }, { default: () => entries.value.length
            ? props.folder ? entries.value.map(renderEntry) : groups.value.flatMap(group => [
              h('li', { key: `group-${group.id}`, class: 'home-app-group-heading' }, [h('h3', group.label)]),
              ...group.entries.map(renderEntry),
            ])
            : [h('li', { key: 'no-matching-apps', class: 'home-search-empty' }, [
              h('h3', props.folder && !words.value.length ? 'No apps yet' : 'No matching apps'),
              h('p', props.folder && !words.value.length
                ? 'This folder is empty.'
                : 'Try another name or topic, or clear your search.'),
            ])] }),
        ]),
        h('footer', { class: 'home-footer' }, [
          h('p', 'Your workspace saves in this browser. Keep a downloadable backup from the navigation menu.'),
          h('div', { class: 'home-footer-details' }, [
            h('span', ['Licensed under ', h('a', {
              href: `${appConfig.repositoryUrl}/blob/main/LICENSE`,
            }, appConfig.license)]),
            h('a', { href: appConfig.repositoryUrl }, 'GitHub repository'),
            h('span', ['Today · ', h('time', { datetime: dateValue }, formatter.format(date))]),
          ]),
        ]),
      ]);
    };
  },
});
