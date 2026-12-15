import { defineComponent, h, ref, type PropType } from 'vue';
import type { EmbedHost } from '../../../../core/embeds/api.ts';
import { allIons, monatomicIons, polyatomicIons } from './ions.ts';
import { ionFieldKeys, ionFields, ionRule, ionValue, selectedIons, type IonField, type IonRows } from './ion-assessment.ts';

export const IonEditor = defineComponent({
  name: 'IonReferenceEditor',
  props: { rows: { type: Object as PropType<IonRows>, required: true } },
  emits: { replace: (_rows: IonRows) => true },
  setup(props, { emit }) {
    const chosen = ref('');
    function add(formulas: readonly string[]) {
      const next = { ...props.rows };
      for (const formula of formulas) if (!Object.hasOwn(next, formula)) next[formula] = {};
      emit('replace', next);
    }
    function remove(formula: string) {
      const next = { ...props.rows }; delete next[formula]; emit('replace', next);
    }
    function set(formula: string, field: IonField, value: string) {
      const mask = { ...props.rows[formula] };
      if (value === 'shown') delete mask[field];
      else if (value === 'answer' || value === 'hidden') mask[field] = value;
      if (ionFieldKeys.every(key => mask[key])) return;
      emit('replace', { ...props.rows, [formula]: mask });
    }
    return () => h('section', { class: 'pt-ion-author', 'aria-label': 'Configure ion reference' }, [
      h('div', { class: 'pt-ion-author-actions' }, [
        h('select', { value: chosen.value, 'aria-label': 'Choose ion', onChange: (event: Event) => {
          if (event.target instanceof HTMLSelectElement) chosen.value = event.target.value;
        } }, [h('option', { value: '' }, 'Choose an ion…'), ...allIons.map(ion => h('option', {
          value: ion.formula, disabled: Object.hasOwn(props.rows, ion.formula),
        }, ion.name + ' · ' + ion.formula))]),
        h('button', { type: 'button', class: 'quiet-button', disabled: !chosen.value || Object.hasOwn(props.rows, chosen.value),
          onClick: () => { add([chosen.value]); chosen.value = ''; } }, 'Add'),
        h('button', { type: 'button', class: 'quiet-button', onClick: () => add(monatomicIons.map(ion => ion.formula)) }, 'All monatomic'),
        h('button', { type: 'button', class: 'quiet-button', onClick: () => add(polyatomicIons.map(ion => ion.formula)) }, 'All polyatomic'),
        h('button', { type: 'button', class: 'quiet-button', disabled: !Object.keys(props.rows).length,
          onClick: () => emit('replace', {}) }, 'Clear ions'),
      ]),
      h('p', 'Choose Show, Hide, or Answer for each ion field. Keep at least one clue visible in each row.'),
      h('div', { class: 'pt-ion-scroll' }, [h('table', { class: 'pt-ion-table' }, [
        h('thead', [h('tr', [h('th', 'Ion'), ...ionFieldKeys.map(field => h('th', ionFields[field])), h('th', 'Remove')])]),
        h('tbody', selectedIons(props.rows).map(ion => h('tr', { key: ion.formula }, [
          h('th', { scope: 'row' }, ion.formula + ' · ' + ion.name),
          ...ionFieldKeys.map(field => h('td', [h('select', {
            value: props.rows[ion.formula][field] ?? 'shown', 'aria-label': ion.formula + ' ' + ionFields[field],
            onChange: (event: Event) => { if (event.target instanceof HTMLSelectElement) set(ion.formula, field, event.target.value); },
          }, ['shown', 'hidden', 'answer'].map(state => h('option', {
            value: state, disabled: state !== 'shown' && ionFieldKeys.filter(key => key !== field).every(key => props.rows[ion.formula][key]),
          }, state === 'shown' ? 'Show' : state === 'hidden' ? 'Hide' : 'Answer')))])),
          h('td', [h('button', { type: 'button', class: 'quiet-button', 'aria-label': 'Remove ' + ion.name,
            onClick: () => remove(ion.formula) }, 'Remove')]),
        ]))),
      ])]),
    ]);
  },
});

export function ionWorksheet(rows: IonRows, host: EmbedHost) {
  const ions = selectedIons(rows);
  return h('section', { class: 'pt-ion-worksheet', 'aria-label': 'Ion reference activity' }, [
    h('strong', 'Ion reference'),
    ions.length ? h('div', { class: 'pt-ion-scroll' }, [h('table', { class: 'pt-ion-table' }, [
      h('thead', [h('tr', [h('th', { scope: 'col' }, '#'), ...ionFieldKeys.map(field => h('th', { scope: 'col' }, ionFields[field]))])]),
      h('tbody', ions.map((ion, index) => h('tr', [
        h('th', { scope: 'row' }, index + 1),
        ...ionFieldKeys.map(field => {
          const mask = rows[ion.formula][field];
          const slot = ionRule(ion, field, index);
          return h('td', { class: field === 'formula' ? 'pt-ion-formula' : undefined },
            mask === 'hidden' ? '—' : mask === 'answer' ? [h('input', {
              type: 'text', class: 'pt-ion-answer', 'aria-label': slot.label, placeholder: '?',
              value: host.responses?.[slot.id] ?? '', readonly: host.readOnly, maxlength: slot.maxLength,
              autocomplete: 'off', autocapitalize: 'off', spellcheck: false,
              onInput: (event: Event) => { if (event.target instanceof HTMLInputElement) host.onResponse?.(slot.id, event.target.value); },
            })] : ionValue(ion, field));
        }),
      ]))),
    ])]) : h('p', 'No ions selected.'),
  ]);
}
