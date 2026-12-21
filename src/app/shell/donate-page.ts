import '../../styles/shell/donate.css';
import { computed, defineComponent, h, ref, Transition } from 'vue';
import { Icon } from '../../components/icon.ts';
import { appConfig } from '../app-config.ts';
import { pageHref } from './navigation.ts';

type DonateKind = 'one-time' | 'monthly';

interface DonateOption {
  id: DonateKind;
  icon: string;
  title: string;
  summary: string;
  description: string;
  href: string;
  action: string;
  note: string;
  highlights: readonly { title: string; detail: string }[];
}

const options: readonly DonateOption[] = [
  {
    id: 'one-time',
    icon: 'donate',
    title: 'One-time support',
    summary: 'Make a single contribution.',
    description: 'Every contribution helps keep Dynamic Learner free, ad-free, and actively improved.',
    href: `${appConfig.sponsorsUrl}?frequency=one-time&sponsor=FireController1847`,
    action: 'Sponsor once on GitHub',
    note: 'Opens GitHub Sponsors in a new tab. Choose any amount there.',
    highlights: [
      { title: 'No ads or paywalls', detail: 'Helps keep every study tool open and free for students.' },
      { title: 'Tools & improvements', detail: 'Supports bug fixes, polish, and new learning features.' },
      { title: 'No obligation', detail: 'The full app stays free whether or not you sponsor.' },
    ],
  },
  {
    id: 'monthly',
    icon: 'heart',
    title: 'Monthly support',
    summary: 'Support ongoing development.',
    description: 'Recurring sponsorships make it easier to plan long-term updates and infrastructure.',
    href: `${appConfig.sponsorsUrl}?frequency=recurring&sponsor=FireController1847`,
    action: 'Sponsor monthly on GitHub',
    note: 'Opens GitHub Sponsors in a new tab. Pause or cancel anytime.',
    highlights: [
      { title: 'Predictable upkeep', detail: 'Helps cover ongoing hosting, sync, and tooling costs.' },
      { title: 'Steady roadmap', detail: 'Supports continuous work across all tools and modes.' },
      { title: 'Flexible anytime', detail: 'Manage, adjust, or cancel directly through GitHub.' },
    ],
  },
];

export const DonatePage = defineComponent({
  name: 'DonatePage',
  emits: { 'navigate': (_event: MouseEvent, _path: string) => true },
  setup(_, { emit }) {
    const selected = ref<DonateKind>('one-time');
    const opened = ref(false);
    const copied = ref<'idle' | 'done' | 'failed'>('idle');
    const current = computed(() => options.find(option => option.id === selected.value) ?? options[0]);

    function select(kind: DonateKind) {
      selected.value = kind;
      opened.value = false;
      copied.value = 'idle';
    }

    async function copyLink() {
      try {
        await navigator.clipboard.writeText(current.value.href);
        copied.value = 'done';
      } catch {
        copied.value = 'failed';
      }
    }

    return () => h('section', { class: 'donate-page', 'aria-label': 'Donate' }, [
      h('header', { class: 'donate-intro' }, [
        h('h2', 'Donate'),
        h('p', 'Dynamic Learner is completely free and open source. If it helps you study, you can support ongoing development through GitHub Sponsors.'),
      ]),
      h('div', { class: 'donate-choices', role: 'group', 'aria-label': 'Sponsorship type' },
        options.map(option => h('button', {
          key: option.id,
          type: 'button',
          class: ['donate-choice', selected.value === option.id && 'is-selected'],
          'aria-pressed': selected.value === option.id,
          onClick: () => select(option.id),
        }, [
          h('span', { class: 'donate-choice-icon', 'aria-hidden': 'true' }, [
            h(Icon, { name: option.icon }),
          ]),
          h('span', { class: 'donate-choice-copy' }, [
            h('strong', option.title),
            h('span', option.summary),
          ]),
          h('span', { class: 'donate-choice-check', 'aria-hidden': 'true' }, [
            h(Icon, { name: 'check' }),
          ]),
        ]))),
      h('div', { class: 'donate-panel-host', 'aria-live': 'polite' }, [
        h(Transition, { name: 'donate-panel', mode: 'out-in' }, {
          default: () => h('article', { key: current.value.id, class: 'donate-panel' }, [
            h('div', { class: 'donate-panel-copy' }, [
              h('h3', current.value.title),
              h('p', current.value.description),
            ]),
            h('ul', { class: 'donate-highlights' },
              current.value.highlights.map(item => h('li', { key: item.title, class: 'donate-highlight' }, [
                h('strong', item.title),
                h('span', item.detail),
              ]))),
            h('div', { class: 'donate-panel-footer' }, [
              h('div', { class: 'donate-actions' }, [
                h('a', {
                  href: current.value.href,
                  target: '_blank',
                  rel: 'noopener noreferrer',
                  class: 'card-primary-button donate-submit',
                  onClick: () => { opened.value = true; },
                }, [
                  current.value.action,
                  h(Icon, { name: 'external-link' }),
                ]),
                h('button', {
                  type: 'button',
                  class: 'quiet-button donate-copy',
                  onClick: () => { void copyLink(); },
                }, [
                  h(Icon, { name: copied.value === 'done' ? 'check' : 'duplicate' }),
                  copied.value === 'done' ? 'Link copied' : copied.value === 'failed' ? 'Could not copy' : 'Copy link',
                ]),
              ]),
              opened.value
                ? h('p', { class: 'donate-status', role: 'status' }, [
                  'GitHub Sponsors opened in a new tab. ',
                  h('a', { href: current.value.href, target: '_blank', rel: 'noopener noreferrer' }, 'Open it manually'),
                ])
                : h('p', { class: 'donate-note' }, current.value.note),
            ]),
          ]),
        }),
      ]),
      h('section', { class: 'donate-secondary', 'aria-labelledby': 'donate-other-ways' }, [
        h('div', { class: 'donate-secondary-copy' }, [
          h('h3', { id: 'donate-other-ways' }, 'Other ways to help'),
          h('p', 'Support doesn’t have to cost anything—feedback and visibility help just as much.'),
        ]),
        h('div', { class: 'donate-secondary-links' }, [
          h('a', {
            href: appConfig.repositoryUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
            class: 'quiet-button',
          }, [
            h(Icon, { name: 'external-link' }),
            'Star on GitHub',
          ]),
          h('a', {
            href: pageHref('/feedback/'),
            class: 'quiet-button',
            onClick: (event: MouseEvent) => emit('navigate', event, '/feedback/'),
          }, [
            h(Icon, { name: 'feedback' }),
            'Share feedback',
          ]),
        ]),
      ]),
    ]);
  },
});
