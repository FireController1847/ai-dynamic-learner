import { computed, defineComponent, h, type PropType } from 'vue';
import {
  chargeOf, ionChargeSuperscript, outerShellIndex, shellName, symbolForAtom, valenceElectrons,
  type AtomState, type CompoundAtom, type ViewMode,
} from './atom-model.ts';

export const ATOM_CANVAS_SIZE = 520;
export const ATOM_HALF = ATOM_CANVAS_SIZE / 2;
export const BOHR_GAP = 64;
export const BOHR_STEP = ATOM_CANVAS_SIZE + BOHR_GAP;
export const LEWIS_SLOT = 168;
export const LEWIS_GAP = 56;
export const LEWIS_STEP = LEWIS_SLOT + LEWIS_GAP;

const INNER_SHELL = 68;
const OUTER_SHELL = 228;
const LEWIS_BOX = 82;
const LEWIS_HALF = LEWIS_BOX / 2;

export interface ElectronDrag {
  sourceAtomId: string;
  shell: number;
  electron: number;
  pointerId: number;
  originX: number;
  originY: number;
  x: number;
  y: number;
  targetAtomId: string | null;
  targetShell: number | null;
  remove: boolean;
  moved: boolean;
}

export interface AtomPlacement {
  id: string;
  x: number;
  y: number;
  atom: AtomState;
}

export interface SceneLayout {
  width: number;
  height: number;
  placements: AtomPlacement[];
  radius: number;
}

export function sceneLayout(items: readonly CompoundAtom[], mode: ViewMode): SceneLayout {
  const count = Math.max(1, items.length);
  const isLewis = mode === 'lewis';
  const step = isLewis ? LEWIS_STEP : BOHR_STEP;
  const radius = isLewis ? LEWIS_SLOT / 2 : ATOM_HALF;
  const cols = count <= 3 ? count : Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const pad = mode === 'bohr' ? 40 : 48;
  const width = Math.max(radius * 2 + pad * 2, cols * step - (step - radius * 2) + pad * 2);
  const height = Math.max(radius * 2 + pad * 2, rows * step - (step - radius * 2) + pad * 2);

  const placements: AtomPlacement[] = items.map((item, index) => {
    const row = Math.floor(index / cols);
    const col = index % cols;
    const rowCount = row === rows - 1 ? count - row * cols : cols;
    const rowWidth = rowCount * step - (step - radius * 2);
    const startX = (width - rowWidth) / 2 + radius;
    const totalHeight = rows * step - (step - radius * 2);
    const startY = (height - totalHeight) / 2 + radius;
    return {
      id: item.id,
      x: startX + col * step,
      y: startY + row * step,
      atom: item.atom,
    };
  });

  return { width, height, placements, radius };
}

export function shellRadii(count: number): number[] {
  if (count <= 1) return [132];
  return Array.from({ length: count }, (_, index) =>
    INNER_SHELL + (OUTER_SHELL - INNER_SHELL) * (index / (count - 1)));
}

export function outerShellRadius(count: number): number {
  const radii = shellRadii(count);
  return radii[radii.length - 1];
}

export function nearestShell(distance: number, count: number): number {
  const radii = shellRadii(count);
  let nearest = 0;
  for (let index = 1; index < radii.length; index += 1) {
    if (Math.abs(radii[index] - distance) < Math.abs(radii[nearest] - distance)) nearest = index;
  }
  return nearest;
}

interface NucleusParticle {
  proton: boolean;
  x: number;
  y: number;
}

function nucleusParticles(protons: number, neutrons: number, maxRadius: number): NucleusParticle[] {
  const total = protons + neutrons;
  if (total === 0) return [];

  // Interleave protons and neutrons so both stay visible in large nuclei.
  const particles: boolean[] = [];
  for (let index = 0; index < Math.max(protons, neutrons); index += 1) {
    if (index < protons) particles.push(true);
    if (index < neutrons) particles.push(false);
  }

  const clusterRadius = total === 1 ? 0 : Math.min(maxRadius, 4 + Math.sqrt(total) * 3.1);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  return particles.map((proton, index) => {
    const distance = total === 1 ? 0 : clusterRadius * Math.sqrt((index + 0.5) / total);
    const angle = index * goldenAngle;
    return {
      proton,
      x: distance * Math.cos(angle),
      y: distance * Math.sin(angle),
    };
  });
}

// Memoize the nucleus so hovering, dragging, panning, and zooming never rebuild it.
const AtomNucleus = defineComponent({
  name: 'AtomNucleus',
  props: {
    protons: { type: Number, required: true },
    neutrons: { type: Number, required: true },
    maxRadius: { type: Number, required: true },
  },
  setup(props) {
    const particles = computed(() => nucleusParticles(props.protons, props.neutrons, props.maxRadius));
    const radius = computed(() => particles.value.length <= 20 ? 5 : particles.value.length <= 120 ? 4 : 3);
    return () => h('g', {
      class: 'atom-nucleus',
      'data-hover-part': 'nucleus',
    }, particles.value.map((particle, index) => h('circle', {
      key: index,
      class: particle.proton ? 'atom-proton' : 'atom-neutron',
      cx: particle.x,
      cy: particle.y,
      r: radius.value,
    })));
  },
});

const AtomShellElectrons = defineComponent({
  name: 'AtomShellElectrons',
  props: {
    atomId: { type: String, required: true },
    shellIndex: { type: Number, required: true },
    count: { type: Number, required: true },
    radius: { type: Number, required: true },
    sourceElectron: { type: Number as PropType<number | null>, default: null },
  },
  setup(props) {
    const dots = computed(() => {
      const electronRadius = props.count <= 12 ? 6 : props.count <= 32 ? 5 : 3.5;
      const hitRadius = Math.max(16, electronRadius + 9);
      return Array.from({ length: props.count }, (_, electronIndex) => {
        const angle = -Math.PI / 2 + ((electronIndex + 0.5) / props.count) * Math.PI * 2;
        return {
          electronIndex,
          cx: props.radius * Math.cos(angle),
          cy: props.radius * Math.sin(angle),
          r: electronRadius,
          hitR: hitRadius,
        };
      });
    });

    return () => h('g', {
      class: 'atom-shell-electrons',
      style: {
        animationDuration: `${18 + props.shellIndex * 5}s`,
        animationDirection: props.shellIndex % 2 === 1 ? 'reverse' : 'normal',
      },
    }, dots.value.flatMap(dot => [
      h('circle', {
        key: `h-${dot.electronIndex}`,
        class: 'atom-electron-hit',
        cx: dot.cx,
        cy: dot.cy,
        r: dot.hitR,
        'data-atom-id': props.atomId,
        'data-shell': props.shellIndex,
        'data-electron': dot.electronIndex,
      }),
      h('circle', {
        key: `e-${dot.electronIndex}`,
        class: ['atom-electron', props.sourceElectron === dot.electronIndex && 'is-source'],
        cx: dot.cx,
        cy: dot.cy,
        r: dot.r,
      }),
    ]));
  },
});

const BohrAtomNode = defineComponent({
  name: 'BohrAtomNode',
  props: {
    placement: { type: Object as PropType<AtomPlacement>, required: true },
    selected: Boolean,
    hoverShell: { type: Number as PropType<number | null>, default: null },
    targetShell: { type: Number as PropType<number | null>, default: null },
    drag: { type: Object as PropType<ElectronDrag | null>, default: null },
  },
  setup(props) {
    const radii = computed(() => shellRadii(props.placement.atom.shells.length));
    const nucleusMaxRadius = computed(() => Math.max(24, (radii.value[0] ?? INNER_SHELL) - 20));
    const label = computed(() => {
      const sym = symbolForAtom(props.placement.atom);
      const ch = chargeOf(props.placement.atom);
      return `${sym}${ionChargeSuperscript(ch)}`;
    });

    return () => {
      const { id, x, y, atom } = props.placement;
      const outerR = radii.value[radii.value.length - 1] ?? 132;
      const isSourceAtom = props.drag?.sourceAtomId === id;

      return h('g', {
        class: ['atom-node', 'atom-node--bohr', props.selected && 'is-selected'],
        transform: `translate(${x} ${y})`,
        'data-atom-node': id,
      }, [
        props.selected ? h('circle', {
          class: 'atom-selection-ring',
          r: outerR + 18,
        }) : null,
        h('g', { class: 'atom-orbits' }, radii.value.map((radius, shellIndex) => h('circle', {
          key: `orbit-${shellIndex}`,
          class: [
            'atom-orbit',
            props.targetShell === shellIndex && 'is-target',
            props.targetShell === null && props.hoverShell === shellIndex && 'is-hover',
          ],
          r: radius,
        }))),
        h('g', { class: 'atom-shells' }, atom.shells.map((count, shellIndex) => h(AtomShellElectrons, {
          key: `shell-e-${shellIndex}`,
          atomId: id,
          shellIndex,
          count,
          radius: radii.value[shellIndex],
          sourceElectron: isSourceAtom && props.drag?.shell === shellIndex ? props.drag.electron : null,
        }))),
        h(AtomNucleus, {
          protons: atom.protons,
          neutrons: atom.neutrons,
          maxRadius: nucleusMaxRadius.value,
        }),
        h('text', {
          class: 'atom-node-caption',
          y: outerR + 50,
          'text-anchor': 'middle',
        }, label.value),
      ]);
    };
  },
});

// Standard Lewis dot positions: top, right, bottom, left — 1 per side then paired.
function lewisDots(count: number): { x: number; y: number }[] {
  const offset = LEWIS_HALF + 12;
  const pairSpread = 9;
  const base: { x: number; y: number }[] = [
    { x: 0, y: -offset },
    { x: offset, y: 0 },
    { x: 0, y: offset },
    { x: -offset, y: 0 },
  ];
  const paired: { x: number; y: number }[] = [
    { x: -pairSpread, y: -offset }, { x: pairSpread, y: -offset },
    { x: offset, y: -pairSpread }, { x: offset, y: pairSpread },
    { x: -pairSpread, y: offset }, { x: pairSpread, y: offset },
    { x: -offset, y: -pairSpread }, { x: -offset, y: pairSpread },
  ];
  if (count <= 0) return [];
  if (count <= 4) return base.slice(0, count);
  if (count <= 8) {
    // Pair sides progressively: first 4 go single (or pair full sides cleanly).
    const dots: { x: number; y: number }[] = [];
    for (let side = 0; side < 4; side += 1) {
      if (side < count - 4) dots.push(paired[side * 2], paired[side * 2 + 1]);
      else dots.push(base[side]);
    }
    return dots;
  }
  // Beyond 8 valence electrons, distribute evenly around a square perimeter ring.
  return Array.from({ length: count }, (_, index) => {
    const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
    return { x: (offset + 6) * Math.cos(angle), y: (offset + 6) * Math.sin(angle) };
  });
}

const LewisAtomNode = defineComponent({
  name: 'LewisAtomNode',
  props: {
    placement: { type: Object as PropType<AtomPlacement>, required: true },
    selected: Boolean,
    editable: Boolean,
    hovered: Boolean,
    targeted: Boolean,
    drag: { type: Object as PropType<ElectronDrag | null>, default: null },
  },
  setup(props) {
    const dots = computed(() => lewisDots(valenceElectrons(props.placement.atom)));
    const shellIdx = computed(() => outerShellIndex(props.placement.atom));
    const sym = computed(() => symbolForAtom(props.placement.atom));
    const ch = computed(() => chargeOf(props.placement.atom));
    const chargeSup = computed(() => ionChargeSuperscript(ch.value));

    return () => {
      const { id, x, y } = props.placement;
      const isSourceAtom = props.drag?.sourceAtomId === id;
      const bracketX = LEWIS_HALF + 26;
      const bracketY = LEWIS_HALF + 26;
      const arm = 12;

      return h('g', {
        class: [
          'atom-node', 'atom-node--lewis',
          props.selected && 'is-selected',
          props.hovered && 'is-hover',
          props.targeted && 'is-target',
        ],
        transform: `translate(${x} ${y})`,
        'data-atom-node': id,
      }, [
        h('rect', {
          class: 'lewis-hit-box',
          x: -LEWIS_HALF - 30,
          y: -LEWIS_HALF - 30,
          width: (LEWIS_HALF + 30) * 2,
          height: (LEWIS_HALF + 30) * 2,
          rx: 14,
          'data-atom-node': id,
        }),
        ch.value !== 0 ? h('g', {
          class: 'lewis-brackets',
          'data-hover-part': 'brackets',
          'data-atom-id': id,
        }, [
          h('path', { d: `M ${-bracketX + arm} ${-bracketY} H ${-bracketX} V ${bracketY} H ${-bracketX + arm}` }),
          h('path', { d: `M ${bracketX - arm} ${-bracketY} H ${bracketX} V ${bracketY} H ${bracketX - arm}` }),
          h('text', {
            class: 'lewis-charge',
            x: bracketX + 6,
            y: -bracketY + 12,
            'data-hover-part': 'charge',
            'data-atom-id': id,
          }, chargeSup.value),
        ]) : null,
        h('text', {
          class: 'lewis-symbol',
          x: 0,
          y: 12,
          'text-anchor': 'middle',
          'data-hover-part': 'symbol',
          'data-atom-id': id,
        }, sym.value),
        props.selected && props.editable ? h('g', {
          class: 'lewis-valence-controls',
          'aria-hidden': 'true', // Native footer buttons provide the same actions.
          transform: `translate(0 ${bracketY + 24})`,
        }, [
          h('g', {
            class: ['lewis-action-btn', valenceElectrons(props.placement.atom) <= 0 && 'is-disabled'],
            'data-lewis-action': 'remove',
            'data-atom-id': id,
          }, [
            h('rect', { x: -28, y: -11, width: 24, height: 22, rx: 6 }),
            h('text', { x: -16, y: 4.5, 'text-anchor': 'middle' }, '−'),
          ]),
          h('g', {
            class: 'lewis-action-btn',
            'data-lewis-action': 'add',
            'data-atom-id': id,
          }, [
            h('rect', { x: 4, y: -11, width: 24, height: 22, rx: 6 }),
            h('text', { x: 16, y: 4.5, 'text-anchor': 'middle' }, '+'),
          ]),
        ]) : null,
        ...dots.value.flatMap((dot, index) => [
          h('circle', {
            key: `lh-${index}`,
            class: 'atom-electron-hit',
            cx: dot.x,
            cy: dot.y,
            r: 13,
            'data-atom-id': id,
            'data-shell': shellIdx.value,
            'data-electron': index,
          }),
          h('circle', {
            key: `ld-${index}`,
            class: [
              'atom-electron',
              isSourceAtom && props.drag?.shell === shellIdx.value && props.drag.electron === index && 'is-source',
            ],
            cx: dot.x,
            cy: dot.y,
            r: 5.5,
          }),
        ]),
      ]);
    };
  },
});

export const CompoundScene = defineComponent({
  name: 'CompoundScene',
  props: {
    layout: { type: Object as PropType<SceneLayout>, required: true },
    mode: { type: String as PropType<ViewMode>, required: true },
    editable: Boolean,
    selectedId: { type: String, required: true },
    drag: { type: Object as PropType<ElectronDrag | null>, default: null },
    hover: { type: Object as PropType<{ atomId: string; shell: number } | null>, default: null },
  },
  setup(props) {
    return () => {
      const currentDrag = props.drag;
      const placements = props.layout.placements;

      // Subtle dashed attraction line between adjacent oppositely charged atoms.
      const bonds = placements.slice(0, -1).flatMap((left, index) => {
        const right = placements[index + 1];
        const leftCharge = chargeOf(left.atom);
        const rightCharge = chargeOf(right.atom);
        if (leftCharge * rightCharge >= 0) return [];
        const dx = right.x - left.x;
        const dy = right.y - left.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;
        const gap = props.mode === 'bohr' ? outerShellRadius(left.atom.shells.length) + 12 : LEWIS_HALF + 32;
        const gapR = props.mode === 'bohr' ? outerShellRadius(right.atom.shells.length) + 12 : LEWIS_HALF + 32;
        if (dist <= gap + gapR) return [];
        return [h('line', {
          key: `bond-${left.id}-${right.id}`,
          class: 'compound-bond',
          x1: left.x + ux * gap,
          y1: left.y + uy * gap,
          x2: right.x - ux * gapR,
          y2: right.y - uy * gapR,
          'data-hover-part': 'bond',
          'data-bond-left': left.id,
          'data-bond-right': right.id,
        })];
      });

      const nodes = placements.map(placement => {
        const selected = placement.id === props.selectedId;
        const isHovered = currentDrag === null && props.hover?.atomId === placement.id;
        const isTargeted = currentDrag !== null && currentDrag.moved && !currentDrag.remove
          && currentDrag.targetAtomId === placement.id;

        if (props.mode === 'lewis') {
          return h(LewisAtomNode, {
            key: `lewis-${placement.id}`,
            placement,
            editable: props.editable, selected,
            hovered: isHovered,
            targeted: isTargeted,
            drag: currentDrag,
          });
        }
        return h(BohrAtomNode, {
          key: `bohr-${placement.id}`,
          placement,
          selected,
          hoverShell: isHovered ? (props.hover?.shell ?? null) : null,
          targetShell: isTargeted ? (currentDrag?.targetShell ?? null) : null,
          drag: currentDrag,
        });
      });

      const overlay = currentDrag ? [
        h('circle', {
          class: ['atom-electron', 'atom-electron--dragging', currentDrag.remove && 'is-removing'],
          cx: currentDrag.x,
          cy: currentDrag.y,
          r: props.mode === 'bohr' ? 7.5 : 6.5,
        }),
        currentDrag.moved ? h('text', {
          class: ['atom-drag-label', currentDrag.remove && 'is-removing'],
          x: props.layout.width / 2,
          y: props.layout.height - 14,
          'text-anchor': 'middle',
        }, currentDrag.remove
          ? 'Release to remove electron'
          : currentDrag.targetAtomId && currentDrag.targetAtomId !== currentDrag.sourceAtomId
            ? 'Release to transfer electron'
            : `Release on ${shellName(currentDrag.targetShell ?? currentDrag.shell)}`) : null,
      ] : [];

      return h('g', { class: ['atom-world', currentDrag && 'is-dragging'] }, [
        ...bonds,
        ...nodes,
        ...overlay,
      ]);
    };
  },
});
