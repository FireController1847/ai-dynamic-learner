import { computed, h, nextTick, ref, Transition, watch, type VNode } from 'vue';
import { elements, type ElementSymbol } from './elements.ts';
import { axisNote, explanation, isMetric, label, makeScale, metrics, missingColor, modes, positions, symbols, title, type Mode } from './properties.ts';
import { properties } from './reference.ts';
import { Icon } from '../../../../components/icon.ts';
import { details } from './details.ts';
import { findGrouping, groupingReference, groupingSections } from './groupings.ts';

// Animate sections inside an existing panel without changing its measured bounds.
function revealSection(content: () => VNode | null) {
  return h(Transition, { name: 'pt-section-motion' }, { default: () => {
    const child = content();
    return child ? h('div', { class: 'pt-reveal-section' }, [h('div', [child])]) : null;
  } });
}

function button(text: string, run: () => void, pressed?: boolean) {
  return h('button', { type: 'button', class: 'quiet-button', 'aria-pressed': pressed, onClick: run }, text);
}

export function useExplorer(reveal: (symbol: ElementSymbol) => void, narrow: () => boolean) {
  const mode = ref<Mode>('family');
  const ionLabels = ref(false);
  const group = ref(0), period = ref(0), category = ref(''), groupingId = ref('');
  const grouping = computed(() => findGrouping(groupingId.value));
  const showIonReference = ref(false);
  const ionReferenceVisible = computed(() => Boolean(grouping.value?.ions && showIonReference.value));
  const search = ref(''), low = ref(''), high = ref('');
  const selected = ref<ElementSymbol[]>([]);
  const expanded = ref(false);
  const panelElement = ref<HTMLElement | null>(null);

  async function click(s: ElementSymbol, event: MouseEvent) {
    // Let native dblclick expand the selection without toggling it off first.
    if (event.detail > 1) return;
    const opening = !panelElement.value;
    const tile = opening && event.currentTarget instanceof HTMLElement
      ? event.currentTarget.getBoundingClientRect() : null;
    choose(s);
    if (opening) {
      await nextTick();
      if (mobileDetail.value) return;
      const panel = panelElement.value?.getBoundingClientRect();
      // Keep information on the right (bottom on narrow viewers). Reveal the
      // selected tile instead of moving the panel over to the settings side.
      if (panel && (tile
        ? tile.right > panel.left && tile.left < panel.right && tile.bottom > panel.top && tile.top < panel.bottom
        : event.clientX >= panel.left && event.clientX <= panel.right && event.clientY >= panel.top && event.clientY <= panel.bottom)) {
        reveal(s);
      }
    }
  }

  function expand(s: ElementSymbol) {
    choose(s, false);
    expanded.value = true;
    void nextTick(() => {
      panelElement.value?.scrollTo(0, 0);
      panelElement.value?.querySelector('button')?.focus();
    });
  }

  const compare = ref(false), showKey = ref(false);
  const mobileDetail = computed(() => narrow() && selected.value.length > 0 && !compare.value);
  watch(mobileDetail, active => {
    if (active) void nextTick(() => {
      panelElement.value?.scrollTo(0, 0);
      panelElement.value?.querySelector<HTMLButtonElement>('.pt-close')?.focus({ preventScroll: true });
    });
  });

  function closePanel() {
    // Keep active filters independent of the panel's presentation.
    expanded.value = false;
    selected.value = [];
    compare.value = showKey.value = showIonReference.value = false;
  }
  const scale = computed(() => makeScale(mode.value));
  const query = computed(() => search.value.toLowerCase().trim().replaceAll(' ', ''));
  const matches = computed(() => symbols.filter(s => {
    const e = elements[s], p = positions.get(s)!;
    const q = query.value;
    if (/^\d+$/.test(q)) {
      if (e.number !== Number(q)) return false;
    } else if (q && ![s, e.name, e.family, properties[s].state, properties[s].configuration].some(text =>
      text.toLowerCase().replaceAll(' ', '').includes(q))) return false;
    if ((group.value && group.value !== p.group) || (period.value && period.value !== p.period)) return false;
    if (grouping.value && !grouping.value.matches.has(s)) return false;
    const key = mode.value;
    if (isMetric(key) && (low.value || high.value)) {
      const n = properties[s][key];
      return n !== null && (!low.value || n >= Number(low.value)) && (!high.value || n <= Number(high.value));
    }
    return !category.value || category.value === label(s, key);
  }));
  const result = computed(() => matches.value.find(s => [s.toLowerCase(), elements[s].name.toLowerCase(),
    String(elements[s].number)].includes(query.value)) ?? matches.value[0]);
  const note = computed(() => axisNote(group.value, period.value));
  const filtered = computed(() => Boolean(query.value || category.value || group.value || period.value || low.value || high.value || grouping.value));

  function clear() {
    search.value = category.value = low.value = high.value = groupingId.value = '';
    group.value = period.value = 0;
    showIonReference.value = false;
  }

  function choose(s: ElementSymbol, toggle = true) {
    const list = selected.value;
    if (list.includes(s)) {
      if (toggle) {
        selected.value = list.filter(item => item !== s);
        if (!selected.value.length) expanded.value = false;
      }
    } else selected.value = compare.value && list.length ? [list[0], s] : [s];
  }

  function axis(kind: 'group' | 'period', index: number) {
    const active = kind === 'group' ? group : period;
    const next = active.value === index ? 0 : index;
    clear();
    active.value = next;
    showKey.value = Boolean(next);
  }

  function controls() {
    return [
      h('form', { class: 'pt-search', role: 'search', onSubmit: (event: Event) => {
        event.preventDefault();
        if (result.value) { choose(result.value, false); reveal(result.value); }
      } }, [
        h('input', { type: 'search', placeholder: 'Find an element', value: search.value,
          'aria-label': 'Search name, symbol, number, family, state or configuration',
          title: 'Name, symbol, number, family, state or electron configuration',
          onInput: (e: Event) => { search.value = (e.target as HTMLInputElement).value; } }),
        h('button', { type: 'submit', class: 'quiet-button', disabled: !result.value }, 'Find'),
      ]),
      h('select', { 'aria-label': 'Display property', value: mode.value, onChange: (e: Event) => {
        if (!(e.target instanceof HTMLSelectElement)) return;
        const value = e.target.value;
        const next = modes.find(m => m === value);
        if (!next) return;
        mode.value = next;
        category.value = low.value = high.value = '';
        showKey.value = true;
      } }, modes.map(m => h('option', { value: m }, title(m)))),
      h('select', {
        'aria-label': 'Common groupings', title: 'Highlight a common grouping', value: groupingId.value,
        onChange: (event: Event) => {
          if (!(event.target instanceof HTMLSelectElement)) return;
          const id = event.target.value;
          if (id && !findGrouping(id)) return;
          groupingId.value = id;
          showIonReference.value = Boolean(grouping.value?.ions);
        },
      }, [h('option', { value: '' }, 'All groupings'),
        ...groupingSections.map(section => h('optgroup', { label: section.title },
          section.choices.map(choice => h('option', { value: choice.id }, choice.title))))]),
      h('select', { 'aria-label': 'Tile symbol display', title: 'Tile symbol display', value: ionLabels.value ? 'ions' : 'symbols',
        onChange: (event: Event) => {
          if (event.target instanceof HTMLSelectElement) ionLabels.value = event.target.value === 'ions';
        } }, [h('option', { value: 'symbols' }, 'Element symbols'), h('option', { value: 'ions' }, 'Ion formulas')]),
      button('Legend', () => { showKey.value = !showKey.value; }, showKey.value),
      button('Compare', () => {
        compare.value = !compare.value;
        if (!compare.value) selected.value = selected.value.slice(0, 1);
      }, compare.value),
    ];
  }

  function legend() {
    const key = mode.value;
    const colors = scale.value;
    const range = (text: string, field: typeof low) => h('label', [text, h('input', {
      type: 'number', step: 'any', value: field.value, onInput: (e: Event) => { field.value = (e.target as HTMLInputElement).value; },
    })]);
    return h('section', { class: 'pt-legend', key }, [
      h('strong', title(key)),
      h('p', explanation(key)),
      key === 'radius' || key === 'electronegativity' || key === 'ionization'
        ? h('p', { class: 'pt-direction' }, key === 'radius' ? '↙ Generally increases down and left' : '↗ Generally increases up and right')
        : null,
      colors.legend ? h('div', { class: 'pt-swatches' }, [...colors.legend].map(([value, color]) =>
        h('button', { type: 'button', 'aria-pressed': category.value === value,
          onClick: () => { category.value = category.value === value ? '' : value; } },
        [h('i', { style: { backgroundColor: color } }), value]))) : isMetric(key) ? [
        h('div', { class: 'pt-ramp' }, [String(colors.min), h('i'), String(colors.max) + ' ' + metrics[key][1]]),
        colors.missing ? h('span', { class: 'pt-note' }, [h('i', { style: { background: missingColor } }),
          key === 'discovery' ? 'Ancient' : 'Unknown']) : null,
        h('div', { class: 'pt-range' }, [range('Min', low), range('Max', high)]),
      ] : null,
    ]);
  }

  function referenceControl() {
    return grouping.value?.ions ? button('Ion reference', () => {
      showIonReference.value = !showIonReference.value;
    }, showIonReference.value) : null;
  }

  function panel() {
    if (!showKey.value && !selected.value.length && !compare.value && !ionReferenceVisible.value) return null;
    return h('aside', {
      ref: panelElement, class: ['pt-panel', compare.value && 'pt-compare', expanded.value && 'pt-wide', mobileDetail.value && 'pt-mobile-detail'],
      'aria-label': 'Table information',
      onKeydown: (event: KeyboardEvent) => {
        if (event.key !== 'Escape') return;
        if (mobileDetail.value) { event.stopPropagation(); closePanel(); }
        else if (expanded.value) { event.stopPropagation(); expanded.value = false; }
      },
    }, [
      h('div', { class: 'pt-heading' }, [
        h('strong', compare.value ? 'Compare elements' : selected.value.length ? 'Element details' : ionReferenceVisible.value ? 'Ion reference' : 'Legend'),
        selected.value.length && (!mobileDetail.value || expanded.value) ? h('button', {
          type: 'button', class: 'quiet-button pt-detail-toggle', 'aria-expanded': expanded.value,
          'aria-label': expanded.value ? 'Restore details' : 'Expand details',
          title: expanded.value ? 'Restore details' : 'Expand details',
          onClick: () => { expanded.value = !expanded.value; panelElement.value?.scrollTo(0, 0); },
        }, [h(Icon, { name: expanded.value ? 'close-fullscreen' : 'open-in-full' })]) : null,
        h('button', { type: 'button', class: 'quiet-button pt-close', onClick: closePanel },
          mobileDetail.value ? 'Back to table' : 'Close'),
      ]),
      revealSection(() => showKey.value && !expanded.value && !mobileDetail.value ? h('div', [
        note.value ? h('p', note.value) : null,
        legend(),
      ]) : null),
      revealSection(() => selected.value.length || compare.value ? h('div', { class: 'pt-detail-body' },
        details(selected.value, compare.value, s => choose(s))) : null),
      revealSection(() => ionReferenceVisible.value && grouping.value && !expanded.value && !mobileDetail.value ? groupingReference(grouping.value) : null),
    ]);
  }

  function footer() {
    return [
      h('span', { class: 'viewer-summary', role: 'status' }, filtered.value
        ? [matches.value.length === 1 ? '1 match' : matches.value.length + ' matches', grouping.value?.title, category.value, group.value && 'Group ' + group.value,
          period.value && 'Period ' + period.value, query.value && result.value && 'First result: ' + elements[result.value].name].filter(Boolean).join(' · ')
        : compare.value ? 'Choose two elements. Select another to replace the second.'
          : 'Select an element for details · Select a group or period number to highlight it'),
      filtered.value ? button('Clear filters', clear) : null,
    ];
  }

  const display = computed(() => ({
    mode: mode.value, ionLabels: ionLabels.value, group: group.value, period: period.value, selected: selected.value,
    matches: new Set(matches.value), color: scale.value.color,
  }));
  return { display, controls, referenceControl, panel, panelElement, footer, click, axis, expand, expanded, mobileDetail };
}

export type Display = ReturnType<typeof useExplorer>['display']['value'];
