import { featureGroups, homeFolderDefinitions, homeFolderPath, type FeatureDefinition, type FeatureGroup, type HomeFolderDefinition } from '../../features/feature-definitions.ts';
import { pageHref } from './navigation.ts';
import { AppIcon, type AppIconName } from './app-icon.ts';
export interface NavigationItem extends FeatureDefinition { href: string }
import { Icon } from '../../components/icon.ts';

import { defineComponent, type PropType, h, Transition, ref, watch } from 'vue';

const primaryGroups = featureGroups.filter(group => group.id !== 'tools');
const folderExpansionKey = 'dynamic-learner.ui.navigation-folders.v1';

function readExpandedFolders(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(folderExpansionKey) ?? '[]');
    if (Array.isArray(stored)) {
      return homeFolderDefinitions.filter(folder => stored.includes(folder.id)).map(folder => folder.id);
    }
  } catch { /* Preferences are optional, including in private browsing. */ }
  return [];
}

export const NavigationDrawer = defineComponent({
  name: 'NavigationDrawer',
  props: {
    open: Boolean,
    title: { type: String, required: true },
    logoName: { type: String as PropType<AppIconName>, default: 'dynamic-learner' },
    homeHref: { type: String, required: true },
    changelogHref: { type: String, required: true },
    donateHref: { type: String, required: true },
    feedbackHref: { type: String, required: true },
    items: { type: Array as PropType<NavigationItem[]>, required: true },
    activePath: { type: String, required: true },
  },
  emits: { 'close': () => true, 'navigate': (_event: MouseEvent, _path: string) => true, 'closed': () => true },
  setup(props, { emit, slots }) {
    const expandedFolders = ref<string[]>(readExpandedFolders());

    function folderIsActive(folder: HomeFolderDefinition) {
      return props.activePath === homeFolderPath(folder.id) ||
        props.items.some(item => item.homeFolder === folder.id && item.path === props.activePath);
    }

    // Reveal the current location when opening the drawer or following a route.
    // Users can still collapse the folder while the drawer is open.
    watch(() => [props.open, props.activePath] as const, ([open]) => {
      if (!open) return;
      const active = homeFolderDefinitions.find(folderIsActive);
      if (active && !expandedFolders.value.includes(active.id)) {
        expandedFolders.value = [...expandedFolders.value, active.id];
      }
    }, { immediate: true });

    function toggleFolder(id: string) {
      const isExpanded = expandedFolders.value.includes(id);
      expandedFolders.value = isExpanded
        ? expandedFolders.value.filter(value => value !== id)
        : [...expandedFolders.value, id];
      // Persist explicit preferences, not folders opened automatically by navigation.
      const preferences = new Set(readExpandedFolders());
      if (isExpanded) preferences.delete(id);
      else preferences.add(id);
      try { localStorage.setItem(folderExpansionKey, JSON.stringify([...preferences])); }
      catch { /* Keep in-memory preferences if storage is unavailable. */ }
    }

    function navigationItem(item: NavigationItem) {
      return h('li', { key: item.id }, [
        h('a', {
          href: item.href,
          class: 'navigation-link',
          'aria-current': props.activePath === item.path ? 'page' : undefined,
          onClick: (event: MouseEvent) => emit('navigate', event, item.path),
        }, [
          item.image
            ? h(AppIcon, { name: item.id, imageClass: 'navigation-link-icon' })
            : item.icon ? h(Icon, { name: item.icon }) : null,
          h('span', item.label),
        ]),
      ]);
    }

    function navigationFolder(folder: HomeFolderDefinition) {
      const path = homeFolderPath(folder.id);
      const expanded = expandedFolders.value.includes(folder.id);
      const listId = `navigation-folder-${folder.id}`;
      const children = props.items.filter(item => item.homeFolder === folder.id);
      return h('li', { key: `folder-${folder.id}`, class: 'navigation-folder' }, [
        h('div', { class: 'navigation-folder-row' }, [
          h('a', {
            href: pageHref(path), class: 'navigation-link navigation-folder-link',
            'aria-current': props.activePath === path ? 'page' : undefined,
            onClick: (event: MouseEvent) => emit('navigate', event, path),
          }, [
            folder.image
              ? h(AppIcon, { name: folder.id, imageClass: 'navigation-link-icon' })
              : h(Icon, { name: 'folder', class: 'navigation-folder-icon' }),
            h('span', folder.label),
          ]),
          h('button', {
            type: 'button', class: 'navigation-folder-toggle',
            'aria-label': `${expanded ? 'Collapse' : 'Expand'} ${folder.label}`,
            'aria-expanded': expanded, 'aria-controls': listId,
            onClick: () => toggleFolder(folder.id),
          }, [h(Icon, { name: expanded ? 'chevron-down' : 'chevron' })]),
        ]),
        h('ul', { id: listId, class: 'navigation-folder-list', hidden: !expanded },
          children.length ? children.map(navigationItem) : [
            h('li', { class: 'navigation-folder-empty' }, 'No apps yet'),
          ]),
      ]);
    }

    function groupEntries(group: FeatureGroup) {
      return [
        ...props.items.filter(item => item.group === group && !item.homeFolder).map(navigationItem),
        ...homeFolderDefinitions.filter(folder => folder.group === group).map(navigationFolder),
      ];
    }

    return () => h(Transition, {
      name: 'drawer',
      onEnter: (element) => { if (element instanceof HTMLDialogElement) element.showModal(); },
      onAfterLeave: () => emit('closed'),
    }, {
      default: () => props.open ? h('dialog', {
        id: 'app-navigation',
        class: 'navigation-drawer',
        'aria-label': 'Application navigation',
        onCancel: (event: Event) => {
          event.preventDefault();
          emit('close');
        },
        onClick: (event: MouseEvent) => {
          if (event.target === event.currentTarget) emit('close');
        },
      }, [h('div', { class: 'drawer-panel' }, [
        h('div', { class: 'drawer-header' }, [
          h('a', {
            class: 'drawer-brand',
            href: pageHref('/landing/'),
            'aria-label': 'Visit ' + props.title + ' website',
            onClick: (event: MouseEvent) => emit('navigate', event, '/landing/'),
          }, [
            h(AppIcon, { name: props.logoName, imageClass: 'app-logo drawer-logo' }),
            h('span', { class: 'drawer-title' }, props.title),
          ]),
          h('button', {
            type: 'button',
            class: 'menu-toggle',
            'aria-label': 'Close navigation',
            autofocus: true,
            onClick: () => emit('close'),
          }, [h('span', { 'aria-hidden': 'true' }, '×')]),
        ]),
        slots.status?.(),
        h('nav', { class: 'drawer-navigation', 'aria-label': 'Learning apps' }, [
          h('a', {
            href: props.homeHref + '?explore=1',
            class: 'navigation-link',
            'aria-current': props.activePath === '/' ? 'page' : undefined,
            onClick: (event: MouseEvent) => emit('navigate', event, '/'),
          }, [h(Icon, { name: 'grid' }), h('span', 'All apps')]),
          (() => {
            const tools = groupEntries('tools');
            const toolsActive = props.items.some(item => !item.homeFolder && item.group === 'tools' && item.path === props.activePath) ||
              homeFolderDefinitions.some(folder => folder.group === 'tools' && folderIsActive(folder));
            return tools.length ? h('details', {
              class: 'navigation-tools',
              open: toolsActive || undefined,
            }, [
              h('summary', { class: 'navigation-tools-summary' }, [
                h('span', 'Tools'),
                h(Icon, { name: 'chevron-down' }),
              ]),
              h('ul', { class: 'navigation-tools-list' }, tools),
            ]) : null;
          })(),
          h('div', { class: 'navigation-primary' }, primaryGroups.flatMap(group => {
            const items = groupEntries(group.id);
            return items.length ? [h('section', {
              key: group.id,
              class: 'navigation-group',
              'aria-labelledby': 'navigation-group-' + group.id,
            }, [
              h('h2', { id: 'navigation-group-' + group.id, class: 'navigation-group-heading' }, group.label),
              h('ul', items),
            ])] : [];
          })),
        ]),
        slots.footer ? h('div', { class: 'drawer-footer' }, [
          h('nav', { class: 'drawer-utility-navigation', 'aria-label': 'Project information' }, [
            h('a', {
              href: props.feedbackHref,
              class: 'quiet-button drawer-utility-link',
              'aria-current': props.activePath === '/feedback/' ? 'page' : undefined,
              onClick: (event: MouseEvent) => emit('navigate', event, '/feedback/'),
            }, [h(Icon, { name: 'feedback' }), 'Feedback']),
            h('a', {
              href: props.changelogHref,
              class: 'quiet-button drawer-utility-link',
              'aria-current': props.activePath === '/changelog/' ? 'page' : undefined,
              onClick: (event: MouseEvent) => emit('navigate', event, '/changelog/'),
            }, [h(Icon, { name: 'history-settings' }), 'Changelog']),
            h('a', {
              href: props.donateHref,
              class: 'quiet-button drawer-utility-link',
              'aria-current': props.activePath === '/donate/' ? 'page' : undefined,
              onClick: (event: MouseEvent) => emit('navigate', event, '/donate/'),
            }, [h(Icon, { name: 'donate' }), 'Donate']),
          ]),
          slots.footer(),
        ]) : null,
      ])]) : null,
    });
  },
});
