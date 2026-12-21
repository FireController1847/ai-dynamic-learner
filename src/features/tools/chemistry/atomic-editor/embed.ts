import { defineComponent, h, ref, type PropType } from 'vue';
import type { EmbedHost } from '../../../../core/embeds/api.ts';
import type { CompoundAtom, ViewMode } from './atom-model.ts';
import { AtomicEditor } from './atomic-editor.ts';
import {
  answerRules, cloneCompound, editableSection, editableFields, encodeCompound, sectionVisible, VIEW_MODES,
  type AtomicEditorConfig,
} from './embed-model.ts';

function viewLabel(view: ViewMode) {
  return view[0].toUpperCase() + view.slice(1);
}

function checkbox(label: string, checked: boolean, toggle: () => void, disabled = false) {
  return h('label', [h('input', { type: 'checkbox', checked, disabled, onChange: toggle }), label]);
}

function gradingHint(config: AtomicEditorConfig) {
  if (!config.expected) return null;
  const checks = ['element', 'charge'];
  if (config.matchNeutrons) checks.push('neutron count');
  if (config.matchShells) checks.push('electrons in each shell');
  return h('small', 'Match each atom in any order by ' + checks.join(', ') + '.');
}

export const AtomicEditorEmbedEditor = defineComponent({
  name: 'AtomicEditorEmbedEditor',
  props: { config: { type: Object as PropType<AtomicEditorConfig>, required: true } },
  emits: { replace: (_config: AtomicEditorConfig) => true },
  setup(props, { emit }) {
    const panel = ref<'start' | 'target' | 'preview'>('start');
    function replace(patch: Partial<AtomicEditorConfig>) {
      emit('replace', { ...props.config, ...patch });
    }

    return () => {
      const config = props.config;
      const target = config.expected;
      const preview = panel.value === 'preview';
      const editingTarget = panel.value === 'target' && !!target;
      const rule = answerRules(config)[0];
      return h('section', { class: 'ab-author', 'aria-label': 'Configure Atomic Editor' }, [
        h('fieldset', { class: 'ab-author-controls' }, [
          h('legend', 'Learners can view'),
          ...VIEW_MODES.map(mode => {
            const enabled = config.enabledViews.includes(mode);
            return checkbox(viewLabel(mode), enabled, () => {
              const enabledViews = VIEW_MODES.filter(item => item === mode ? !enabled : config.enabledViews.includes(item));
              if (enabledViews.length) replace({
                enabledViews, view: enabledViews.includes(config.view) ? config.view : enabledViews[0],
              });
            }, enabled && config.enabledViews.length === 1);
          }),
          h('label', [
            'Initial view',
            h('select', {
              value: config.view,
              onChange: (event: Event) => {
                if (event.target instanceof HTMLSelectElement) {
                  const view = config.enabledViews[event.target.selectedIndex];
                  if (view) replace({ view });
                }
              },
            }, config.enabledViews.map(view => h('option', { key: view, value: view }, viewLabel(view)))),
          ]),
        ]),
        checkbox('Show sidebar controls', config.controls, () => replace({ controls: !config.controls })),
        h('fieldset', { class: 'ab-author-controls' }, [
          h('legend', 'Learners can edit'),
          ...editableFields.map(({ key, label }) => checkbox(label, editableSection(config, key), () =>
            replace({ editable: { ...config.editable, [key]: !config.editable[key] } }), !sectionVisible(config, key))),
        ]),
        h('div', { class: 'ab-author-controls' }, [
          checkbox('Set a target compound', !!target, () => {
            panel.value = target ? 'start' : 'target';
            replace({ expected: target ? undefined : cloneCompound(config.atoms) });
          }),
          target && checkbox('Match neutron counts', !!config.matchNeutrons, () =>
            replace({ matchNeutrons: !config.matchNeutrons })),
          target && checkbox('Match electrons in each shell', !!config.matchShells, () =>
            replace({ matchShells: !config.matchShells })),
        ]),
        target && target.length !== config.atoms.length && !editableSection(config, 'text') &&
          h('small', { role: 'alert' }, 'To change the number of atoms, enable the Text view and formula editing or adjust the starting compound.'),
        h('small', target
          ? 'Match every atom and its charge in any order. The target starts as a copy of the starting compound.'
          : 'Review requires a target. Leave it off for an ungraded Guide activity.'),
        target && rule && h('small', 'Target: ' + rule.format?.(rule.expected)),
        target && rule?.accepts(encodeCompound(config.atoms)) && h('small', 'The starting compound already matches the target.'),
        target && !editableFields.some(({ key }) => editableSection(config, key)) &&
          h('small', { role: 'alert' }, 'Enable an editing option so learners can answer.'),
        h('div', { class: 'ab-author-controls' }, [
          ...(['start', 'target', 'preview'] as const).map(key => key === 'target' && !target ? null :
            h('button', {
              type: 'button', class: 'quiet-button', 'aria-pressed': panel.value === key,
              onClick: () => { panel.value = key; },
            }, { start: 'Starting compound', target: 'Target compound', preview: 'Learner preview' }[key])),
        ]),
        preview && gradingHint(config),
        h(AtomicEditor, {
          key: preview ? 'preview-' + config.view : panel.value,
          title: 'Atomic Editor',
          binding: preview ? { config } : {
            config: editingTarget ? { ...config, atoms: target } : config,
            onChange: (atoms: CompoundAtom[]) => replace(editingTarget ? { expected: atoms } : { atoms }),
          },
        }),
      ]);
    };
  },
});

export const AtomicEditorEmbedView = defineComponent({
  name: 'AtomicEditorEmbedView',
  props: {
    config: { type: Object as PropType<AtomicEditorConfig>, required: true },
    host: { type: Object as PropType<EmbedHost>, required: true },
  },
  setup(props) {
    return () => h('div', { class: 'ab-embed' }, [
      gradingHint(props.config),
      h(AtomicEditor, {
        title: 'Atomic Editor',
        binding: { config: props.config, host: props.host },
      }),
    ]);
  },
});
