import { computed, h, ref } from 'vue';
import type { ElementSymbol } from './elements.ts';

export const palette = {
  red: '#f7a6aa', orange: '#ffc18e', yellow: '#fff09c',
  lime: '#cde99b', green: '#9ee2b4', teal: '#9de9dc',
  cyan: '#a3e5f7', blue: '#a8c8fa', indigo: '#b8b5f5',
  violet: '#d7b8f3', pink: '#f4b6db', gray: '#cbd5e1',
} as const;
type PaintColor = string;
type Painting = Partial<Record<ElementSymbol, PaintColor>>;
export type ColoringDisplay = Readonly<Painting>;
const colors = Object.keys(palette) as (keyof typeof palette)[];
export const blankColor = '#eef2f7';

export function colorName(color: PaintColor) {
  return colors.find(name => palette[name] === color) ?? color.toUpperCase();
}

export function paintTextColor(color: PaintColor) {
  // Choose black or white by relative luminance for readable custom colors.
  const channels = [1, 3, 5].map(offset => {
    const s = Number.parseInt(color.slice(offset, offset + 2), 16) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return luminance > 0.179 ? '#000000' : '#ffffff';
}

export function useColoring() {
  const active = ref(false);
  const brush = ref<PaintColor>('' + palette.red);
  const picker = ref<PaintColor>(palette.red);
  const custom = ref(false);
  function chooseColor(value: string, fromPicker = false) {
    if (!/^#[0-9a-f]{6}$/i.test(value)) return;
    brush.value = value.toLowerCase();
    custom.value = fromPicker;
    if (fromPicker) picker.value = brush.value;
  }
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

  function toggle(onToggle?: (active: boolean) => void) {
    return h('button', {
      type: 'button', class: 'quiet-button', 'aria-pressed': active.value,
      onClick: () => { active.value = !active.value; onToggle?.(active.value); },
    }, 'Coloring');
  }
  function controls() {
    return [
      h('div', { class: 'pt-palette', role: 'group', 'aria-label': 'Color palette' }, [
        ...colors.map(color => h('button', {
          key: color, type: 'button', class: 'quiet-button pt-color-swatch',
          'aria-label': color, title: color, 'aria-pressed': !custom.value && brush.value === palette[color],
          onClick: () => chooseColor(palette[color]),
        }, [h('span', { style: { backgroundColor: palette[color] }, 'aria-hidden': 'true' })])),
        h('label', {
          class: ['quiet-button', 'pt-color-swatch', 'pt-custom-color', custom.value && brush.value !== 'erase' && 'pt-custom-active'],
          title: 'Choose custom color',
        }, [
          h('span', { style: { backgroundColor: picker.value, color: paintTextColor(picker.value) }, 'aria-hidden': 'true' }, '+'),
          h('input', {
            type: 'color', value: picker.value, 'aria-label': 'Custom brush color',
            onClick: () => chooseColor(picker.value, true),
            onInput: (event: Event) => {
              if (event.target instanceof HTMLInputElement) chooseColor(event.target.value, true);
            },
            onChange: (event: Event) => {
              if (event.target instanceof HTMLInputElement) chooseColor(event.target.value, true);
            },
          }),
        ]),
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
      count.value + ' of 118 colored · ' + (brush.value === 'erase' ? 'Eraser' : 'Brush: ' + colorName(brush.value))),
      h('span', { class: 'viewer-summary' }, 'Select a tile to color it · Drag to pan')];
  }
  return { active, painting, brush, paint, toggle, controls, footer };
}
