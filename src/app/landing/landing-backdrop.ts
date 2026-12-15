import { defineComponent, h, onBeforeUnmount, ref, watch } from 'vue';
import '../../styles/landing/landing-backdrop.css';

// An original collection of subject motifs. These are decorative line
// illustrations rather than Guide textures or copies of application icons.
const motifs = [
  { kind: 'book', x: 13, y: 20, size: 94, rotation: -12, delay: -2, duration: 15 },
  { kind: 'orbit', x: 85, y: 18, size: 108, rotation: 12, delay: -9, duration: 19 },
  { kind: 'graph', x: 8, y: 57, size: 76, rotation: -8, delay: -5, duration: 17 },
  { kind: 'cards', x: 91, y: 55, size: 90, rotation: 14, delay: -12, duration: 21 },
  { kind: 'geometry', x: 20, y: 83, size: 86, rotation: 8, delay: -4, duration: 18 },
  { kind: 'pencil', x: 79, y: 80, size: 92, rotation: -13, delay: -7, duration: 16 },
  { kind: 'formula', x: 32, y: 12, size: 52, rotation: -8, delay: -11, duration: 20 },
  { kind: 'checklist', x: 69, y: 91, size: 65, rotation: 11, delay: -3, duration: 19 },
] as const;

type MotifKind = typeof motifs[number]['kind'];

interface SketchBurst {
  id: number;
  x: number;
  y: number;
  kind: MotifKind;
  target?: MotifKind;
}

function artwork(kind: MotifKind) {
  const path = (d: string) => h('path', { d });
  const circle = (cx: number, cy: number, r: number) => h('circle', { cx, cy, r });
  switch (kind) {
    case 'book': return [
      path('M8 17Q20 12 32 20Q44 12 56 17V48Q44 43 32 51Q20 43 8 48Z M32 20V51'),
      path('M14 25Q22 23 27 28 M14 33Q22 31 27 36 M37 28Q44 23 50 25 M37 36Q44 31 50 33'),
    ];
    case 'orbit': return [
      ...[-60, 0, 60].map(angle => h('ellipse', { cx: 32, cy: 32, rx: 27, ry: 11, transform: `rotate(${angle} 32 32)` })),
      circle(32, 32, 3), circle(55, 32, 2.5),
    ];
    case 'graph': return [
      path('M10 10V53H55 M10 43H55 M10 32H55 M10 21H55 M21 10V53 M32 10V53 M43 10V53'),
      h('path', { d: 'M12 45L23 35L33 39L43 20L54 13', 'stroke-width': 2.7 }),
      circle(23, 35, 2.4), circle(43, 20, 2.4),
    ];
    case 'cards': return [
      h('rect', { x: 12, y: 15, width: 40, height: 30, rx: 4, transform: 'rotate(-12 32 30)' }),
      h('rect', { x: 16, y: 24, width: 42, height: 30, rx: 4, class: 'landing-motif-paper' }),
      path('M24 33H48 M24 40H43 M24 47H36'),
    ];
    case 'geometry': return [path('M10 51L32 10L54 51Z M32 10V51 M25 51V44H32 M15 41Q21 45 21 51'),circle(32, 10, 2)];
    case 'pencil': return [
      path('M12 43L42 13Q44 11 46 13L51 18Q53 20 51 22L21 52L9 55Z M12 43L21 52 M37 18L46 27 M16 47L41 22'),
      path('M33 54H55'),
    ];
    case 'formula': return [
      h('text', { x: 32, y: 41, 'text-anchor': 'middle', 'font-size': 30, 'font-weight': 500, fill: 'currentColor', stroke: 'none' }, 'π'),
    ];
    case 'checklist': return [
      h('rect', { x: 15, y: 8, width: 36, height: 48, rx: 5 }),
      path('M21 21L24 24L29 17 M34 21H45 M21 33L24 36L29 29 M34 33H45 M21 43H28V49H21Z M34 46H45'),
    ];
  }
}

function sketch(kind: MotifKind) {
  return h('svg', {
    viewBox: '0 0 64 64', fill: 'none', stroke: 'currentColor',
    'stroke-width': 1.65, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    focusable: 'false',
  }, artwork(kind));
}

function renderBurst(burst: SketchBurst) {
  return h('div', {
    key: burst.id,
    class: 'landing-sketch-burst',
    style: { left: burst.x + 'px', top: burst.y + 'px' },
  }, [
    h('span', { class: 'landing-sketch-ring' }),
    h('span', { class: 'landing-sketch-pop' }, [sketch(burst.kind)]),
    ...Array.from({ length: 8 }, (_, index) => {
      const angle = index * Math.PI / 4 + burst.id * 0.17;
      const distance = index % 2 ? 46 : 70;
      return h('span', {
        key: index,
        class: 'landing-sketch-spark',
        style: {
          '--dx': Math.round(Math.cos(angle) * distance) + 'px',
          '--dy': Math.round(Math.sin(angle) * distance) + 'px',
          '--angle': Math.round(angle * 180 / Math.PI) + 'deg',
        },
      });
    }),
  ]);
}

export const LandingBackdrop = defineComponent({
  name: 'LandingBackdrop',
  props: { paused: Boolean },
  setup(props) {
    const bursts = ref<SketchBurst[]>([]);
    const expiry = new Map<number, number>();
    let nextId = 0;

    function removeBurst(id: number) {
      const timer = expiry.get(id);
      if (timer !== undefined) window.clearTimeout(timer);
      expiry.delete(id);
      bursts.value = bursts.value.filter(burst => burst.id !== id);
    }

    function clearBursts() {
      for (const timer of expiry.values()) window.clearTimeout(timer);
      expiry.clear();
      bursts.value = [];
    }

    function interact(event: MouseEvent) {
      if (props.paused || event.button !== 0 ||
          window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const surface = event.currentTarget;
      if (!(surface instanceof HTMLElement)) return;
      const rect = surface.getBoundingClientRect();
      const target = event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-landing-motif]')?.dataset.landingMotif
        : undefined;
      const hit = motifs.find(motif => motif.kind === target);
      const id = ++nextId;
      const kind = hit?.kind ?? motifs[(id - 1) % motifs.length].kind;
      // Cap decorative work, including timers, during repeated clicks.
      if (bursts.value.length >= 10) removeBurst(bursts.value[0].id);
      bursts.value.push({
        id, x: event.clientX - rect.left, y: event.clientY - rect.top,
        kind, target: hit?.kind,
      });
      expiry.set(id, window.setTimeout(() => removeBurst(id), 1050));
    }

    watch(() => props.paused, paused => { if (paused) clearBursts(); });
    onBeforeUnmount(clearBursts);

    return () => h('div', {
      class: ['landing-backdrop', { 'is-paused': props.paused }],
      'aria-hidden': 'true',
      onClick: interact,
    }, [
      h('div', { class: 'landing-backdrop-grid' }),
      h('div', { class: 'landing-backdrop-wash landing-backdrop-wash--blue' }),
      h('div', { class: 'landing-backdrop-wash landing-backdrop-wash--cyan' }),
      ...motifs.map(motif => {
        const hit = [...bursts.value].reverse().find(burst => burst.target === motif.kind);
        return h('div', {
          key: motif.kind,
          'data-landing-motif': motif.kind,
          class: ['landing-motif', 'landing-motif--' + motif.kind],
          style: {
            '--x': motif.x + '%', '--y': motif.y + '%',
            '--size': motif.size + 'px', '--tilt': motif.rotation + 'deg',
            '--delay': motif.delay + 's', '--duration': motif.duration + 's',
          },
        }, [h('div', {
          key: hit?.id ?? 0,
          class: ['landing-motif-artwork', { 'is-reacting': !!hit }],
        }, [sketch(motif.kind)])]);
      }),
      h('div', { class: 'landing-backdrop-center' }),
      ...bursts.value.map(renderBurst),
    ]);
  },
});
