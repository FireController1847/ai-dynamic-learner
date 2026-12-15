import { defineComponent, h, ref, type PropType, type VNode } from 'vue';
import type { EmbedHost } from '../../../../core/embeds/api.ts';
import { elements, type ElementSymbol } from './elements.ts';
import { answerRules, fieldKeys, fields, type TableConfig } from './embed-model.ts';
import { PeriodicTable } from './periodic-table.ts';
import { IonEditor, ionWorksheet } from './ion-embed.ts';
import type { IonRows } from './ion-assessment.ts';
import { familyColors, modes, symbols, title } from './properties.ts';
import './embed.css';

export const PeriodicTableEmbedEditor = defineComponent({
  name: 'PeriodicTableEditor',
  props: { config: { type: Object as PropType<TableConfig>, required: true } },
  emits: { replace: (_config: TableConfig) => true },
  setup(props, { emit }) {
    const targets = ref<ElementSymbol[]>([]);
    const field = ref(fieldKeys[0]);
    function replace(patch: Partial<TableConfig>) {
      emit('replace', { ...props.config, ...patch });
    }
    function toggle(s: ElementSymbol) {
      targets.value = targets.value.includes(s) ? targets.value.filter(item => item !== s) : [...targets.value, s];
    }
    function mask(state: 'hidden' | 'answer' | 'shown') {
      const masks = { ...props.config.masks };
      for (const s of targets.value) {
        const updated = { ...masks[s] };
        if (state === 'shown') delete updated[field.value];
        else updated[field.value] = state;
        if (Object.keys(updated).length) masks[s] = updated;
        else delete masks[s];
      }
      if (state === 'shown') replace({ masks });
      else replace({ masks, selection: false, displayControls: false, selected: [],
        property: field.value === 'family' ? 'family' : props.config.property });
    }
    function button(text: string, run: () => void, disabled = false) {
      return h('button', { type: 'button', class: 'quiet-button', disabled, onClick: run }, text);
    }
    function select<T extends string>(label: string, keys: readonly T[], value: T, describe: (v: T) => string, set: (v: T) => void) {
      return h('label', [label, h('select', { value, onChange: (event: Event) => {
        if (event.target instanceof HTMLSelectElement) {
          const next = keys[event.target.selectedIndex];
          if (next) set(next);
        }
      } }, keys.map(k => h('option', { value: k }, describe(k))))]);
    }
    return () => {
      const config = props.config;
      const masked = Object.keys(config.masks).length > 0;
      const familyMasked = Object.values(config.masks).some(m => m.family);
      const none = !targets.value.length;
      const invisible = targets.value.some(s => !config.visible.includes(s));
      function check(key: 'selection' | 'colors' | 'displayControls' | 'navigation', text: string, disabled = false) {
        return h('label', [h('input', { type: 'checkbox', checked: config[key], disabled,
          onChange: () => replace({ [key]: !config[key] }) }), text]);
      }
      return h('section', { class: 'pt-author', 'aria-label': 'Configure Periodic Table' }, [
        h('div', [select('Activity', ['elements', 'ions'] as const, config.ionRows !== undefined ? 'ions' : 'elements',
          value => value === 'ions' ? 'Ion reference' : 'Periodic table', value => {
            if (value === 'ions') replace({ ionRows: {}, masks: {}, selection: false, selected: [], displayControls: false });
            else { const next = { ...config }; delete next.ionRows; emit('replace', next); }
          })]),
        ...(config.ionRows !== undefined ? [h(IonEditor, { rows: config.ionRows, onReplace: (rows: IonRows) => replace({ ionRows: rows }) }),
          h('strong', 'Preview · ' + answerRules(config).length + ' answer slots'), ionWorksheet(config.ionRows, { readOnly: true })] : [
        h('div', [
          select('Property', familyMasked ? ['family'] : modes, config.property, title, property => replace({ property })),
          check('colors', 'Colors'), check('navigation', 'Viewer controls'),
          check('selection', 'Select elements', masked), check('displayControls', 'Change property', masked),
        ]),
        h('div', [
          button('All', () => { targets.value = [...symbols]; }),
          button('Clear selection', () => { targets.value = []; }),
          select('Select family', ['', ...Object.keys(familyColors)], '', v => v || 'Choose…',
            value => { targets.value = symbols.filter(s => elements[s].family === value); }),
        ]),
        h('div', { class: 'pt-targets' }, symbols.map(s => h('button', {
          type: 'button', class: 'quiet-button', 'aria-pressed': targets.value.includes(s), title: elements[s].name,
          onClick: () => toggle(s),
        }, s))),
        h('div', [
          h('strong', targets.value.length + ' selected'),
          button('Show only', () => replace({ visible: [...targets.value], highlighted: [], selected: [],
            masks: Object.fromEntries(Object.entries(config.masks).filter(([s]) => targets.value.some(item => item === s))) }), none),
          button('Show all', () => replace({ visible: [...symbols] })),
          button('Set highlights', () => replace({ highlighted: [...targets.value] }), invisible),
          button('Set initial selection', () => replace({ selected: [...targets.value] }), masked || invisible || targets.value.length > 2),
        ]),
        h('div', [
          select('Field', fieldKeys, field.value, f => fields[f], value => { field.value = value; }),
          button('Hide', () => mask('hidden'), none || invisible),
          button('Make editable', () => mask('answer'), none || invisible),
          button('Show', () => mask('shown'), none || invisible),
          button('Clear all masks', () => replace({ masks: {} }), !masked),
        ]),
        h('p', 'Hiding or editing fields turns off element details and property controls.'),
        h('strong', 'Preview · ' + answerRules(config).length + ' answer slots'),
        h(PeriodicTable, { key: JSON.stringify(config), binding: { config, host: { readOnly: true } } }),
        ]),
      ]);
    };
  },
});

export const PeriodicTableEmbedView = defineComponent({
  name: 'PeriodicTableEmbedView',
  props: {
    config: { type: Object as PropType<TableConfig>, required: true },
    host: { type: Object as PropType<EmbedHost>, required: true },
  },
  setup(props) {
    return () => h('div', { class: 'pt-embed' }, [
      props.config.ionRows !== undefined ? ionWorksheet(props.config.ionRows, props.host)
        : h(PeriodicTable, { key: JSON.stringify(props.config), binding: { config: props.config, host: props.host } }),
    ]);
  },
});
