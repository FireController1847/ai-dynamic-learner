import { defineComponent, h, ref } from 'vue';
import { Icon } from '../../components/icon.ts';
import { LandingBackdrop } from './landing-backdrop.ts';
import { appConfig } from '../app-config.ts';
import { AppIcon, type AppIconName } from '../shell/app-icon.ts';
import { pageHref } from '../shell/navigation.ts';
import { featureDefinitions, featureGroups, homeFolderDefinitions, homeFolderPath } from '../../features/feature-definitions.ts';
import '../../styles/landing/landing.css';

const categoryPreviews = [
  { id: 'tools', description: 'Explore and calculate.', apps: ['calculator', 'chemistry', 'formal-languages'] },
  { id: 'work', description: 'Capture and organize.', apps: ['notebook', 'todo-list', 'solve-it-grid'] },
  { id: 'study', description: 'Practice and remember.', apps: ['index-cards', 'crossword', 'word-search'] },
  { id: 'master', description: 'Understand and review.', apps: ['guide', 'knowledge-check'] },
] as const;

function previewIcon(name: AppIconName, navigate: (event: MouseEvent, path: string) => void) {
  const feature = featureDefinitions.find(feature => feature.id === name && !feature.hidden);
  const folder = homeFolderDefinitions.find(folder => folder.id === name);
  const path = feature?.path ?? (folder ? homeFolderPath(folder.id) : null);
  const label = feature?.label ?? folder?.label ?? name;
  return h(path ? 'a' : 'span', {
    class: 'landing-category-app', key: name,
    ...(path ? { href: pageHref(path), onClick: (event: MouseEvent) => navigate(event, path) } : {}),
  }, [
    h(AppIcon, { name, imageClass: 'landing-category-icon' }),
    h('span', label),
  ]);
}

function previewTitle(name: AppIconName, label: string) {
  return h('div', { class: 'landing-preview-title' }, [
    h(AppIcon, { name, imageClass: 'landing-preview-icon' }), h('span', label),
  ]);
}

/** Deliberately illustrative, static product examples. They do not mount
 * actual study apps, open a workspace, or write any example content. */
function productPreview() {
  return h('figure', { class: 'landing-product-preview' }, [
    h('div', { class: 'landing-preview-composition', 'aria-hidden': 'true' }, [
      h('div', { class: 'landing-preview-window landing-preview-notebook' }, [
        previewTitle('notebook', 'Notebook'),
        h('div', { class: 'landing-preview-notebook-body' }, [
          h('div', { class: 'landing-preview-sidebar' }, [
            h('small', 'My notebook'),
            h('span', 'Physics'),
            h('span', { class: 'landing-preview-selected' }, 'Lecture notes'),
            h('span', 'Study guide'),
          ]),
          h('div', { class: 'landing-preview-paper' }, [
            h('strong', 'Thermodynamics'),
            h('p', 'Energy cannot be created or destroyed, only transferred or transformed.'),
            h('span', { class: 'landing-preview-equation' }, 'ΔU = Q − W'),
            h('p', 'Entropy describes the number of possible microscopic arrangements.'),
          ]),
        ]),
      ]),
      h('div', { class: 'landing-preview-window landing-preview-cards' }, [
        previewTitle('index-cards', 'Index Cards'),
        h('div', { class: 'landing-preview-flashcard' }, [
          h('small', 'Card 3 of 12'),
          h('strong', 'What is entropy?'),
          h('span', { class: 'landing-preview-action' }, 'Reveal answer'),
        ]),
      ]),
      h('div', { class: 'landing-preview-window landing-preview-review' }, [
        previewTitle('knowledge-check', 'Review'),
        h('div', { class: 'landing-preview-result' }, [
          h('small', 'Quiz complete'),
          h('strong', '100%'),
          h('div', { class: 'landing-preview-progress' }, [h('span')]),
          h('span', '10 of 10 correct'),
        ]),
      ]),
    ]),
    h('figcaption', { class: 'visually-hidden' },
      'Illustrative examples: physics notes in Notebook, a flashcard in Index Cards, and a completed quiz in Review.'),
  ]);
}

export const LandingPage = defineComponent({
  name: 'LandingPage',
  emits: {
    explore: (_event: MouseEvent) => true,
    navigate: (_event: MouseEvent, _path: string) => true,
  },
  setup(_props, { emit }) {
    const motionPaused = ref(false);
    function exploreLink(inNavbar = false) {
      return h('a', {
        class: 'card-primary-button landing-explore',
        href: pageHref('/') + '?explore=1',
        onClick: (event: MouseEvent) => emit('explore', event),
      }, inNavbar ? [
        h('span', { class: 'landing-explore-full' }, 'Explore the app now →'),
        h('span', { class: 'landing-explore-compact' }, 'Explore →'),
      ] : 'Explore the app now →');
    }

    return () => h('div', { class: 'landing-page' }, [
      h('header', { class: 'landing-navbar' }, [
        h('nav', { class: 'landing-navbar-inner', 'aria-label': 'Dynamic Learner' }, [
          h('a', { class: 'landing-brand', href: pageHref('/landing/') }, [
            h(AppIcon, { name: 'dynamic-learner', imageClass: 'landing-brand-icon' }),
            h('span', appConfig.name),
          ]),
          exploreLink(true),
        ]),
      ]),
      h('div', { class: 'landing-scroll' }, [
        h('main', { class: 'landing-main' }, [
          h('section', { class: 'landing-hero', 'aria-labelledby': 'landing-heading' }, [
            h(LandingBackdrop, { paused: motionPaused.value }),
            h(AppIcon, { name: 'dynamic-learner', imageClass: 'landing-hero-icon' }),
            h('h1', { id: 'landing-heading' }, [
              h('span', 'Completely free.'),
              h('span', 'Designed by students.'),
              h('span', { class: 'landing-hero-accent' }, 'Designed for students.'),
            ]),
            h('button', {
              type: 'button',
              class: 'icon-button landing-motion-toggle',
              'aria-label': motionPaused.value ? 'Resume background animation' : 'Pause background animation',
              title: motionPaused.value ? 'Resume background animation' : 'Pause background animation',
              onClick: () => { motionPaused.value = !motionPaused.value; },
            }, [h(Icon, { name: motionPaused.value ? 'play' : 'pause' })]),
          ]),
          h('section', { class: 'landing-product', 'aria-labelledby': 'landing-product-heading' }, [
            h('div', { class: 'landing-section-inner' }, [
              h('h2', { id: 'landing-product-heading' }, 'Learning, your way.'),
              productPreview(),
              h('p', { class: 'landing-section-copy' },
                'From taking your first lecture notes to preparing for your final exam.'),
            ]),
          ]),
          h('section', { class: 'landing-categories', 'aria-labelledby': 'landing-categories-heading' }, [
            h('div', { class: 'landing-section-inner' }, [
              h('h2', { id: 'landing-categories-heading' }, 'Everything you need to learn.'),
              h('div', { class: 'landing-category-grid' }, categoryPreviews.map(category =>
                h('article', { class: 'landing-category-card', key: category.id }, [
                  h('h3', featureGroups.find(group => group.id === category.id)?.label ?? category.id),
                  h('p', category.description),
                  h('div', { class: 'landing-category-apps' }, category.apps.map(name => previewIcon(name, (event, path) => emit('navigate', event, path)))),
                ]),
              )),
              exploreLink(),
            ]),
          ]),
        ]),
        h('footer', { class: 'landing-footer' }, [
          h('span', appConfig.name),
          h('a', { href: appConfig.repositoryUrl }, 'GitHub'),
          h('a', {
            href: pageHref('/changelog/'),
            onClick: (event: MouseEvent) => emit('navigate', event, '/changelog/'),
          }, 'Changelog'),
        ]),
      ]),
    ]);
  },
});
