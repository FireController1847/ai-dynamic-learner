import { computed, h, ref } from 'vue';
import type { ElementSymbol } from './elements.ts';

export const palette = {
  red: '#f7a6aa', orange: '#ffc18e', yellow: '#fff09c',
  lime: '#cde99b', green: '#9ee2b4', teal: '#9de9dc',
  cyan: '#a3e5f7', blue: '#a8c8fa', indigo: '#b8b5f5',
  violet: '#d7b8f3', pink: '#f4b6db', gray: '#cbd5e1',
} as const;
type PaintColor = keyof typeof palette;
type Painting = Partial<Record<ElementSymbol, PaintColor>>;
export type ColoringDisplay = Readonly<Painting>;
const colors = Object.keys(palette) as PaintColor[];
export const blankColor = '#eef2f7';

export function useColoring() {
  const active = ref(false);
  const brush = ref<PaintColor | 'erase'>('red');
  const painting = ref<Painting>({});
  const history = ref<Painting[]>([]);
  const count = computed(() => Object.keys(painting.value).length);

  function apply(next: Painting) {
    history.value = [...history.value.slice(-99), painting.value];
    painting.value = next;
  }
  function paint(symbol: ElementSymbol) {
    const previous = painting.value[symbol];
    if (brush.value === 'erase') {
      if (!previous) return;
      const next = { ...painting.value };
      delete next[symbol];
      apply(next);
    } else if (previous !== brush.value) {
      apply({ ...painting.value, [symbol]: brush.value });
    }
  }
  function undo() {
    const previous = history.value.pop();
    if (previous) painting.value = previous;
  }

  function toggle() {
    return h('button', {
      type: 'button', class: 'quiet-button', 'aria-pressed': active.value,
      onClick: () => { active.value = !active.value; },
    }, 'Coloring');
  }
  function controls() {
    return [
      h('div', { class: 'pt-palette', role: 'group', 'aria-label': 'Color palette' }, [
        ...colors.map(color => h('button', {
          key: color, type: 'button', class: 'quiet-button pt-color-swatch',
          'aria-label': color, title: color, 'aria-pressed': brush.value === color,
          onClick: () => { brush.value = color; },
        }, [h('span', { style: { backgroundColor: palette[color] }, 'aria-hidden': 'true' })])),
        h('button', {
          type: 'button', class: 'quiet-button', 'aria-pressed': brush.value === 'erase',
          onClick: () => { brush.value = 'erase'; },
        }, 'Eraser'),
      ]),
      h('button', { type: 'button', class: 'quiet-button', disabled: !history.value.length, onClick: undo }, 'Undo'),
      h('button', { type: 'button', class: 'quiet-button', disabled: !count.value, onClick: () => apply({}) }, 'Clear all'),
    ];
  }
  function footer() {
    return [h('span', { class: 'viewer-summary', role: 'status' },
      count.value + ' of 118 colored · ' + (brush.value === 'erase' ? 'Eraser' : 'Brush: ' + brush.value)),
      h('span', { class: 'viewer-summary' }, 'Select a tile to color it · Drag to pan')];
  }
  return { active, painting, brush, paint, toggle, controls, footer };
}
