import '../../styles/shell/feedback.css';
import { computed, defineComponent, h, reactive, ref, Transition } from 'vue';
import { Icon } from '../../components/icon.ts';
import { featureDefinitions } from '../../features/feature-definitions.ts';
import { appConfig } from '../app-config.ts';

type FeedbackKind = 'bug' | 'feature';

interface FeedbackOption {
  id: FeedbackKind;
  icon: string;
  title: string;
  summary: string;
  description: string;
  action: string;
}

interface FieldDefinition {
  key: string;
  label: string;
  wide?: boolean;
  multiline?: boolean;
  rows?: number;
  required?: boolean;
  placeholder?: string;
  options?: readonly string[];
}

const options: readonly FeedbackOption[] = [
  {
    id: 'bug',
    icon: 'bug',
    title: 'Report a bug',
    summary: "Something isn't working.",
    description: 'Share clear steps so we can reproduce the problem.',
    action: 'Open bug report',
  },
  {
    id: 'feature',
    icon: 'plus',
    title: 'Request a feature',
    summary: 'Suggest a tool or workflow.',
    description: 'Describe the problem and what would help.',
    action: 'Open feature request',
  },
];

const applicationOptions = ['Overall', ...featureDefinitions.filter(feature => !feature.hidden).map(feature => feature.label)];

const fields: Record<FeedbackKind, readonly FieldDefinition[]> = {
  bug: [
    { key: 'title', label: 'Title', wide: true, required: true, placeholder: 'Brief summary' },
    { key: 'whatHappened', label: 'What happened?', wide: true, multiline: true, rows: 3, required: true, placeholder: 'Describe the issue and what you expected instead.' },
    { key: 'steps', label: 'Steps to reproduce', wide: true, multiline: true, rows: 4, required: true, placeholder: '1. ...\n2. ...\n3. ...' },
    { key: 'version', label: 'Version', placeholder: 'e.g., 1.6.0' },
    { key: 'environment', label: 'Browser and device', placeholder: 'Chrome on Windows' },
    { key: 'application', label: 'Application', wide: true, options: applicationOptions },
    { key: 'context', label: 'Additional context', wide: true, multiline: true, rows: 3, placeholder: 'Screenshots or console errors.' },
  ],
  feature: [
    { key: 'title', label: 'Title', wide: true, required: true, placeholder: 'Brief summary' },
    { key: 'problem', label: 'Problem', wide: true, multiline: true, rows: 3, required: true, placeholder: 'What are you trying to do?' },
    { key: 'proposal', label: 'Proposed solution', wide: true, multiline: true, rows: 3, required: true, placeholder: 'What would help?' },
    { key: 'application', label: 'Application', wide: true, options: applicationOptions },
    { key: 'context', label: 'Additional context', wide: true, multiline: true, rows: 3, placeholder: 'Workarounds, alternatives, or mockups.' },
  ],
};

function inputValue(event: Event): string {
  return event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement ||
    event.target instanceof HTMLSelectElement ? event.target.value : '';
}

function section(heading: string, value: string): string {
  const trimmed = value.trim();
  return trimmed ? `### ${heading}\n\n${trimmed}` : '';
}

export const FeedbackPage = defineComponent({
  name: 'FeedbackPage',
  setup() {
    const selected = ref<FeedbackKind>('bug');
    const submitted = ref(false);
    const drafts = reactive<Record<FeedbackKind, Record<string, string>>>({
      bug: { title: '', whatHappened: '', steps: '', version: '', environment: '', application: 'Overall', context: '' },
      feature: { title: '', problem: '', proposal: '', application: 'Overall', context: '' },
    });
    const current = computed(() => options.find(option => option.id === selected.value) ?? options[0]);

    function issueBody(kind: FeedbackKind): string {
      const draft = drafts[kind];
      const entries = kind === 'bug'
        ? [
          section('What happened?', draft.whatHappened),
          section('Steps to reproduce', draft.steps),
          section('Version', draft.version),
          section('Browser and device', draft.environment),
          section('Application', draft.application),
          section('Additional context', draft.context),
        ]
        : [
          section('Problem', draft.problem),
          section('Proposed solution', draft.proposal),
          section('Application', draft.application),
          section('Additional context', draft.context),
        ];
      return entries.filter(Boolean).join('\n\n');
    }

    const issueUrl = computed(() => {
      const kind = selected.value;
      const title = drafts[kind].title.trim() || 'Feedback';
      const prefix = kind === 'bug' ? 'Bug: ' : 'Feature request: ';
      const params = new URLSearchParams({
        title: /^(bug|feature request):/i.test(title) ? title : prefix + title,
        body: issueBody(kind),
        labels: kind === 'bug' ? 'bug' : 'enhancement',
      });
      return `${appConfig.repositoryUrl}/issues/new?${params.toString()}`;
    });

    function submit(event: Event) {
      event.preventDefault();
      const form = event.currentTarget;
      if (!(form instanceof HTMLFormElement) || !form.reportValidity()) return;
      submitted.value = true;
      window.open(issueUrl.value, '_blank', 'noopener,noreferrer');
    }

    function field(kind: FeedbackKind, definition: FieldDefinition) {
      const id = `feedback-${kind}-${definition.key}`;
      const draft = drafts[kind];
      const value = draft[definition.key] ?? '';
      const update = (event: Event) => { draft[definition.key] = inputValue(event); };
      const control = definition.options
        ? h('select', { id, value, onChange: update },
          definition.options.map(option => h('option', { key: option, value: option }, option)))
        : definition.multiline
          ? h('textarea', {
            id, value, rows: definition.rows ?? 3, required: definition.required,
            placeholder: definition.placeholder, onInput: update,
          })
          : h('input', {
            id, type: 'text', value, required: definition.required,
            placeholder: definition.placeholder, onInput: update,
          });
      return h('div', { class: ['feedback-field', definition.wide && 'feedback-field--wide'] }, [
        h('label', { for: id }, [
          definition.label,
          definition.required ? h('span', { class: 'feedback-required', 'aria-hidden': 'true' }, ' *') : null,
        ]),
        control,
      ]);
    }

    return () => h('section', { class: 'feedback-page', 'aria-label': 'Feedback' }, [
      h('header', { class: 'feedback-intro' }, [
        h('h2', 'Feedback'),
        h('p', 'Found a bug or have an idea? Fill out a short form and open it on GitHub.'),
      ]),
      h('div', { class: 'feedback-choices', role: 'group', 'aria-label': 'Feedback type' },
        options.map(option => h('button', {
          key: option.id,
          type: 'button',
          class: ['feedback-choice', selected.value === option.id && 'is-selected'],
          'aria-pressed': selected.value === option.id,
          onClick: () => { selected.value = option.id; submitted.value = false; },
        }, [
          h('span', { class: 'feedback-choice-icon', 'aria-hidden': 'true' }, [
            h(Icon, { name: option.icon }),
          ]),
          h('span', { class: 'feedback-choice-copy' }, [
            h('strong', option.title),
            h('span', option.summary),
          ]),
          h('span', { class: 'feedback-choice-check', 'aria-hidden': 'true' }, [
            h(Icon, { name: 'check' }),
          ]),
        ]))),
      h('div', { class: 'feedback-panel-host', 'aria-live': 'polite' }, [
        h(Transition, { name: 'feedback-panel', mode: 'out-in' }, {
          default: () => h('article', { key: current.value.id, class: 'feedback-panel' }, [
            h('div', { class: 'feedback-panel-copy' }, [
              h('h3', current.value.title),
              h('p', current.value.description),
            ]),
            h('form', { class: 'feedback-form', onSubmit: submit }, [
              h('div', { class: 'feedback-fields' }, fields[current.value.id].map(definition => field(current.value.id, definition))),
              h('div', { class: 'feedback-form-footer' }, [
                h('button', { type: 'submit', class: 'card-primary-button feedback-submit' }, [
                  current.value.action,
                  h(Icon, { name: 'external-link' }),
                ]),
                submitted.value
                  ? h('p', { class: 'feedback-status', role: 'status' }, [
                    'GitHub opened in a new tab. ',
                    h('a', { href: issueUrl.value, target: '_blank', rel: 'noopener noreferrer' }, 'Open it manually'),
                  ])
                  : h('p', { class: 'feedback-note' }, 'Opens GitHub with your issue prefilled for review.'),
              ]),
            ]),
          ]),
        }),
      ]),
    ]);
  },
});
