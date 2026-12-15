import { computed, h, ref, type VNode } from 'vue';
import type { EmbedHost } from '../../../../core/embeds/api.ts';
import { details } from './details.ts';
import { elements, type ElementSymbol } from './elements.ts';
import { rule, type Field, type TableConfig } from './embed-model.ts';
import { label, makeScale, modes, title } from './properties.ts';

export interface TableBinding { config: TableConfig; host: EmbedHost }

export function useTableEmbed(binding: () => TableBinding) {
  const mode = ref(binding().config.property);
  const selected = ref([...binding().config.selected]);
  const scale = computed(() => makeScale(mode.value));
  const highlights = computed(() => new Set(binding().config.highlighted));
  const visible = computed(() => new Set(binding().config.visible));

  function select(s: ElementSymbol) {
    if (!binding().config.selection) return;
    selected.value = selected.value.includes(s) ? selected.value.filter(item => item !== s) : [s];
    binding().host.onSelection?.([...selected.value]);
  }

  function value(s: ElementSymbol, field: Field) {
    const { config, host } = binding();
    const mask = config.masks[s]?.[field];
    if (mask === 'hidden') return null;
    if (mask === 'answer') {
      const slot = rule(s, field);
      return h('input', {
        class: 'pt-response', type: 'text', value: host.responses?.[slot.id] ?? '',
        readonly: host.readOnly, maxlength: slot.maxLength, inputmode: slot.input, placeholder: '?',
        'aria-label': slot.label, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, autocorrect: 'off',
        onInput: (event: Event) => {
          if (event.target instanceof HTMLInputElement) host.onResponse?.(slot.id, event.target.value);
        },
      });
    }
    if (field === 'family') return label(s, mode.value);
    return field === 'symbol' ? s : String(elements[s][field]);
  }

  function tile(s: ElementSymbol): VNode {
    if (!visible.value.has(s)) return h('td', { class: 'pt-omitted', 'aria-hidden': 'true' });
    const { config } = binding();
    const chosen = selected.value.includes(s);
    return h('td', [h(config.selection ? 'button' : 'div', {
      class: ['periodic-tile', highlights.value.size && !highlights.value.has(s) && 'pt-dim', chosen && 'pt-selected'],
      style: { backgroundColor: config.colors ? scale.value.color(s) : '#eef2f7' },
      ...(config.selection ? { type: 'button', 'aria-pressed': chosen, onClick: () => select(s) } : {}),
    }, [
      h('span', { class: 'periodic-values' }, [h('span', [value(s, 'number')]), h('span', [value(s, 'weight')])]),
      h('strong', [value(s, 'symbol')]),
      h('span', { class: 'periodic-name' }, [value(s, 'name')]),
      h('span', { class: 'periodic-family' }, [value(s, 'family')]),
    ])]);
  }

  function controls() {
    if (!binding().config.displayControls) return [];
    return [h('select', { 'aria-label': 'Display property', value: mode.value, onChange: (event: Event) => {
      if (!(event.target instanceof HTMLSelectElement)) return;
      const next = modes[event.target.selectedIndex];
      if (next) mode.value = next;
    } }, modes.map(m => h('option', { value: m }, title(m))))];
  }

  function panel() {
    if (!selected.value.length) return null;
    return h('aside', { class: ['pt-panel', selected.value.length > 1 && 'pt-compare'], 'aria-label': 'Element details' }, [
      h('div', { class: 'pt-heading' }, [h('strong', 'Element details'),
        binding().config.selection ? h('button', { type: 'button', class: 'quiet-button', onClick: () => {
          selected.value = [];
          binding().host.onSelection?.([]);
        } }, 'Close') : null]),
      h('div', { class: 'pt-detail-body' }, details(selected.value, false, select, binding().config.selection)),
    ]);
  }
  return { tile, controls, panel, mode };
}
