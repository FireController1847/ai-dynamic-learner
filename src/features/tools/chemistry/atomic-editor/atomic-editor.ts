import '../../formal-languages/shared/workspace.css';
import './atomic-editor.css';
import { computed, defineComponent, h, nextTick, onBeforeUnmount, onDeactivated, onMounted, ref, watch, type PropType } from 'vue';
import { Icon } from '../../../../components/icon.ts';
import type { EmbedHost } from '../../../../core/embeds/api.ts';
import { useViewer, type ViewerAction } from '../../../../components/viewer/use-viewer.ts';
import { ionsForElement } from '../periodic-table/ions.ts';
import {
  addElectron, chargeOf, chargeText, clamp, compoundCharge, compoundFormula,
  defaultCompound, elementEntries, elementForProtons, ionChargeSuperscript, ionNotation,
  massNumberOf, MAX_ELECTRONS, MAX_NEUTRONS, MAX_PROTONS, MAX_SHELLS, MIN_PROTONS, MIN_SHELLS,
  moveElectron, neutralAtom, outerShellIndex, removeElectron, resizeShells, setCharge,
  shellCapacity, shellName, symbolForAtom, totalElectrons, valenceElectrons,
  type AtomState, type CompoundAtom, type ElementEntry, type ViewMode,
} from './atom-model.ts';
import { ElectronControls } from './electron-controls.ts';
import { AtomTextView } from './atom-text-view.ts';
import {
  CompoundScene, nearestShell, outerShellRadius, sceneLayout,
  type AtomPlacement, type ElectronDrag,
} from './atom-view.ts';
import { cloneCompound, decodeCompound, encodeCompound, editableSection, editableFields, VIEW_MODES, type AtomicEditorEditable, type AtomicEditorConfig } from './embed-model.ts';

export interface AtomicEditorBinding {
  config: AtomicEditorConfig;
  host?: EmbedHost;
  onChange?: (atoms: CompoundAtom[]) => void;
}

type ParticleKey = 'protons' | 'neutrons';

const LIMITS: Record<ParticleKey, { min: number; max: number }> = {
  protons: { min: MIN_PROTONS, max: MAX_PROTONS },
  neutrons: { min: 0, max: MAX_NEUTRONS },
};
const NUCLEUS_CLEARANCE = 24;
const SHELL_HOVER_MARGIN = 26;
const LEWIS_HIT_RADIUS = 88;
const ELECTRON_RIGHT_CLICK_PX = 28;

type StatusTone = 'neutral' | 'ion' | 'modified' | 'invalid';

interface AtomStatus {
  tone: StatusTone;
  label: string;
  notes: string[];
}

interface Point { x: number; y: number }

function sameShells(left: readonly number[], right: readonly number[]) {
  return left.length === right.length && left.every((count, index) => count === right[index]);
}

function viewLabel(mode: ViewMode): string {
  return mode === 'bohr' ? 'Bohr' : mode === 'lewis' ? 'Lewis' : 'Text';
}

export const AtomicEditor = defineComponent({
  name: 'AtomicEditor',
  props: {
    title: { type: String, required: true },
    binding: { type: Object as PropType<AtomicEditorBinding>, default: undefined },
  },
  setup(props) {
    const canvas = ref<HTMLElement | null>(null);
    const svgEl = ref<SVGSVGElement | null>(null);
    function startingAtoms() {
      return props.binding ? cloneCompound(props.binding.config.atoms) : defaultCompound();
    }
    const response = computed(() => props.binding?.host?.responses?.compound ?? '');
    const initialAtoms = decodeCompound(response.value) ?? startingAtoms();
    const items = ref<CompoundAtom[]>(initialAtoms);
    const selectedId = ref<string>(items.value[0].id);
    const enabledViews = computed(() => props.binding?.config.enabledViews ?? VIEW_MODES);
    const viewMode = ref<ViewMode>(props.binding?.config.view ?? 'bohr');
    function canEdit(key: keyof AtomicEditorEditable) {
      const binding = props.binding;
      return !binding || (!binding.host?.readOnly && editableSection(binding.config, key));
    }
    watch([() => props.binding?.config.view, enabledViews], ([next, views], [previous]) => {
      if (next && (next !== previous || !views.includes(viewMode.value))) setViewMode(next);
    });
    const readonly = computed(() => !editableFields.some(field => canEdit(field.key)));
    const viewEditable = computed(() => canEdit(viewMode.value));
    const showControls = computed(() => props.binding ? props.binding.config.controls : true);
    const drag = ref<ElectronDrag | null>(null);
    const hover = ref<{ atomId: string; shell: number } | null>(null);
    const hoverTip = ref<{ title: string; detail: string; x: number; y: number } | null>(null);

    const layout = computed(() => sceneLayout(items.value, viewMode.value));
    const viewer = useViewer('Atomic Editor', canvas, { x: layout.value.width / 2, y: layout.value.height / 2 }, positionScene);
    const { center, zoom, viewport } = viewer;

    const selectedItem = computed(() =>
      items.value.find(item => item.id === selectedId.value) ?? items.value[0]);
    const atom = computed(() => selectedItem.value.atom);

    const formulaInfo = computed(() => compoundFormula(items.value));
    const netCharge = computed(() => compoundCharge(items.value));

    const element = computed(() => elementForProtons(atom.value.protons));
    const shells = computed(() => atom.value.shells);
    const electrons = computed(() => totalElectrons(atom.value));
    const charge = computed(() => chargeOf(atom.value));
    const commonIons = computed(() => element.value
      ? ionsForElement(element.value.symbol).filter(ion => ion.charge !== 0)
      : []);
    const symbol = computed(() => element.value?.symbol ?? '');

    const status = computed<AtomStatus>(() => {
      const entry = element.value;
      if (!entry) {
        const protons = atom.value.protons;
        return {
          tone: 'invalid',
          label: 'Invalid element',
          notes: [protons === 0
            ? 'An element needs at least 1 proton.'
            : `No known element has ${protons} protons.`],
        };
      }
      const notes: string[] = [];
      if (shells.value.length > 7) notes.push('No known element uses more than 7 electron shells.');
      if (charge.value === 0 && !sameShells(shells.value, entry.element.shells)) {
        notes.push(`Neutral ${entry.element.name} is normally ${entry.element.shells.join(' · ')}.`);
      }
      if (notes.length) return { tone: 'modified', label: 'Invalid structure', notes };
      if (charge.value !== 0) return { tone: 'ion', label: 'Ion', notes: [] };
      return { tone: 'neutral', label: 'Neutral', notes: [] };
    });

    const summary = computed(() =>
      `${formulaInfo.value.ionFormula} · ${formulaInfo.value.balanced ? 'Balanced' : `Net ${chargeText(netCharge.value)}`} · ${viewLabel(viewMode.value)}`);

    const description = computed(() =>
      `Ionic compound ${formulaInfo.value.ionFormula}, net charge ${chargeText(netCharge.value)}, `
      + `${items.value.length} ${items.value.length === 1 ? 'atom' : 'atoms'}, ${viewLabel(viewMode.value)} view.`);

    const hint = computed(() => {
      const current = drag.value;
      if (viewMode.value === 'text') {
        return 'Type a formula or use the insert buttons to update the compound across Text, Bohr, and Lewis views.';
      }
      if (!current) {
        return viewMode.value === 'bohr'
          ? 'Click shell to add · Right-click electron to remove · Drag between atoms to transfer'
          : 'Click atom to select · Use −/+ below it or drag/right-click dots to edit valence e⁻';
      }
      if (!current.moved) return 'Drag to another atom or shell, or off all atoms to remove.';
      if (current.remove) return 'Release to remove this electron.';
      if (current.targetAtomId && current.targetAtomId !== current.sourceAtomId) {
        return 'Release to transfer this electron.';
      }
      return `Release to move to ${shellName(current.targetShell ?? current.shell)}.`;
    });

    const svgTransform = computed(() =>
      `translate(-50%, -50%) scale(${zoom.value / 100}) translate(${layout.value.width / 2 - center.value.x}px, ${layout.value.height / 2 - center.value.y}px)`);

    function positionScene(fitZoom: boolean) {
      if (viewMode.value === 'text') return;
      const rect = canvas.value?.getBoundingClientRect();
      const width = rect?.width || viewport.value.width;
      const height = rect?.height || viewport.value.height;
      const scene = layout.value;
      center.value = { x: scene.width / 2, y: scene.height / 2 };
      if (fitZoom && width > 0 && height > 0) {
        const scale = Math.min(width / (scene.width + 48), height / (scene.height + 48));
        zoom.value = Math.max(25, Math.min(200, Math.floor(scale * 100)));
      }
    }

    onMounted(() => positionScene(true));

    let lastSent: string | undefined;
    function sendResponse(value: string) {
      if (!props.binding?.config.expected || !props.binding.host?.onResponse) return;
      lastSent = value;
      props.binding.host.onResponse('compound', value);
    }

    watch(response, value => {
      if (value !== lastSent) {
        items.value = decodeCompound(value) ?? startingAtoms();
        selectedId.value = items.value[0].id;
        cancelInteraction();
        void nextTick(() => positionScene(true));
      }
      lastSent = undefined;
    });

    function notifyChange() {
      if (props.binding?.host) sendResponse(encodeCompound(items.value));
      props.binding?.onChange?.(cloneCompound(items.value));
    }

    function setViewMode(next: ViewMode) {
      if (viewMode.value === next || !enabledViews.value.includes(next)) return;
      viewMode.value = next;
      drag.value = null;
      hover.value = null;
      if (next !== 'text') void nextTick(() => positionScene(true));
    }

    function updateAtom(id: string, updater: (current: AtomState) => AtomState) {
      if (readonly.value) return;
      items.value = items.value.map(item => item.id === id ? { ...item, atom: updater(item.atom) } : item);
      notifyChange();
    }

    function updateSelected(updater: (current: AtomState) => AtomState) {
      updateAtom(selectedItem.value.id, updater);
    }

    function setElement(next: ElementEntry) {
      if (!canEdit('element')) return;
      updateSelected(() => neutralAtom(next.symbol));
      drag.value = null;
      hover.value = null;
    }

    function resetCompound() {
      if (readonly.value) return;
      items.value = startingAtoms();
      selectedId.value = items.value[0].id;
      drag.value = null;
      hover.value = null;
      sendResponse('');
      if (viewMode.value !== 'text') void nextTick(() => positionScene(true));
    }

    function replaceCompound(nextItems: CompoundAtom[]) {
      if (!canEdit('text')) return;
      items.value = nextItems;
      if (!nextItems.some(item => item.id === selectedId.value)) {
        selectedId.value = nextItems[0].id;
      }
      drag.value = null;
      hover.value = null;
      notifyChange();
    }

    function adjustParticle(key: ParticleKey, delta: number) {
      const limits = LIMITS[key];
      updateSelected(current => ({ ...current, [key]: clamp(current[key] + delta, limits.min, limits.max) }));
    }

    function adjustShells(delta: number) {
      updateSelected(current => resizeShells(current, current.shells.length + delta));
      hover.value = null;
    }

    function applyIon(nextCharge: number) {
      updateSelected(current => setCharge(current, nextCharge));
    }

    function selectElement(event: Event) {
      const target = event.target;
      if (!(target instanceof HTMLSelectElement) || !target.value) return;
      const next = elementEntries.find(entry => entry.symbol === target.value);
      if (next) setElement(next);
    }

    function worldPoint(svg: SVGSVGElement | null, event: { clientX: number; clientY: number }): Point | null {
      const matrix = svg?.getScreenCTM();
      if (!matrix) return null;
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      return { x: point.x, y: point.y };
    }

    function hitAtomShell(point: Point): { placement: AtomPlacement; shell: number } | null {
      const placements = layout.value.placements;
      for (const placement of placements) {
        const distance = Math.hypot(point.x - placement.x, point.y - placement.y);
        if (viewMode.value === 'lewis') {
          if (distance <= LEWIS_HIT_RADIUS) {
            return { placement, shell: outerShellIndex(placement.atom) };
          }
        } else {
          const maxR = outerShellRadius(placement.atom.shells.length) + SHELL_HOVER_MARGIN;
          if (distance >= NUCLEUS_CLEARANCE && distance <= maxR) {
            return { placement, shell: nearestShell(distance, placement.atom.shells.length) };
          }
        }
      }
      return null;
    }

    function nearestAtom(point: Point): AtomPlacement | null {
      const placements = layout.value.placements;
      let best: AtomPlacement | null = null;
      let bestDist = Infinity;
      for (const placement of placements) {
        const dist = Math.hypot(point.x - placement.x, point.y - placement.y);
        const maxR = viewMode.value === 'lewis'
          ? LEWIS_HIT_RADIUS + 18
          : outerShellRadius(placement.atom.shells.length) + 34;
        if (dist <= maxR && dist < bestDist) {
          best = placement;
          bestDist = dist;
        }
      }
      return best;
    }

    function nearestElectron(event: MouseEvent): { atomId: string; shell: number } | null {
      const target = event.target instanceof Element ? event.target : null;
      const direct = target?.closest('[data-electron]');
      if (direct) {
        const atomId = direct.getAttribute('data-atom-id');
        const shellIndex = Number(direct.getAttribute('data-shell'));
        if (atomId && Number.isInteger(shellIndex)) return { atomId, shell: shellIndex };
      }
      const svg = svgEl.value;
      if (!svg) return null;
      let best: { atomId: string; shell: number } | null = null;
      let bestDist = ELECTRON_RIGHT_CLICK_PX;
      const hits = svg.querySelectorAll<SVGCircleElement>('[data-electron]');
      for (const hit of hits) {
        const rect = hit.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dist = Math.hypot(event.clientX - cx, event.clientY - cy);
        if (dist <= bestDist) {
          const atomId = hit.getAttribute('data-atom-id');
          const shellIndex = Number(hit.getAttribute('data-shell'));
          if (atomId && Number.isInteger(shellIndex)) {
            bestDist = dist;
            best = { atomId, shell: shellIndex };
          }
        }
      }
      return best;
    }

    function dragTarget(point: Point): { targetAtomId: string | null; targetShell: number | null; remove: boolean } {
      const placement = nearestAtom(point);
      if (!placement) return { targetAtomId: null, targetShell: null, remove: true };
      const distance = Math.hypot(point.x - placement.x, point.y - placement.y);
      const shell = viewMode.value === 'lewis'
        ? outerShellIndex(placement.atom)
        : nearestShell(distance, placement.atom.shells.length);
      return { targetAtomId: placement.id, targetShell: shell, remove: false };
    }

    function cancelInteraction() {
      drag.value = null;
      hover.value = null;
      hoverTip.value = null;
    }

    onDeactivated(cancelInteraction);
    onBeforeUnmount(cancelInteraction);

    function atomInfo(id: string | null) {
      if (!id) return null;
      const item = items.value.find(entry => entry.id === id);
      if (!item) return null;
      const entry = elementForProtons(item.atom.protons);
      const sym = symbolForAtom(item.atom);
      const ch = chargeOf(item.atom);
      return {
        item,
        name: entry?.element.name ?? 'Unknown',
        number: entry?.element.number ?? item.atom.protons,
        family: entry?.element.family ?? 'Invalid element',
        sym,
        ch,
        label: ionNotation(sym, ch),
        electrons: totalElectrons(item.atom),
        valence: valenceElectrons(item.atom),
        mass: massNumberOf(item.atom),
      };
    }

    function resolveHoverTip(event: PointerEvent): { title: string; detail: string } | null {
      const target = event.target instanceof Element ? event.target : null;

      if (target?.closest('[data-lewis-action]')) return null;

      const electron = target?.closest('[data-electron]');
      if (electron) {
        const info = atomInfo(electron.getAttribute('data-atom-id'));
        const shellIndex = Number(electron.getAttribute('data-shell'));
        if (info && Number.isInteger(shellIndex)) {
          if (viewMode.value === 'lewis') {
            return {
              title: 'Valence electron',
              detail: '',
            };
          }
          const isOuter = shellIndex === outerShellIndex(info.item.atom);
          return {
            title: isOuter ? 'Valence electron' : 'Core electron',
            detail: shellName(shellIndex),
          };
        }
      }

      const partEl = target?.closest('[data-hover-part]');
      if (partEl) {
        const part = partEl.getAttribute('data-hover-part');
        if (part === 'bond') {
          const left = atomInfo(partEl.getAttribute('data-bond-left'));
          const right = atomInfo(partEl.getAttribute('data-bond-right'));
          if (left && right) {
            return {
              title: 'Ionic bond',
              detail: `${left.label} ↔ ${right.label}`,
            };
          }
        }
        if (part === 'nucleus') {
          const node = partEl.closest('[data-atom-node]');
          const info = atomInfo(node?.getAttribute('data-atom-node') ?? null);
          if (info) {
            return {
              title: 'Nucleus',
              detail: `${info.item.atom.protons} p⁺ · ${info.item.atom.neutrons} n⁰ · A = ${info.mass}`,
            };
          }
        }
        const info = atomInfo(partEl.getAttribute('data-atom-id'));
        if (info && part === 'charge') {
          return {
            title: `${info.ch > 0 ? 'Cation' : 'Anion'} charge · ${ionChargeSuperscript(info.ch)}`,
            detail: `${info.item.atom.protons} p⁺ · ${info.electrons} e⁻`,
          };
        }
        if (info && part === 'brackets') {
          return {
            title: 'Ion brackets',
            detail: `${info.ch > 0 ? 'Cation' : 'Anion'} · ${info.valence} valence e⁻`,
          };
        }
        if (info && part === 'symbol') {
          return {
            title: `${info.name} · ${info.label}`,
            detail: `#${info.number} · ${info.family} · ${info.valence} valence e⁻`,
          };
        }
      }

      const point = worldPoint(svgEl.value, event);
      const hit = point ? hitAtomShell(point) : null;
      if (hit) {
        const info = atomInfo(hit.placement.id);
        if (info) {
          if (viewMode.value === 'lewis') {
            return {
              title: `${info.name} · ${info.label}`,
              detail: `${info.family} · ${info.valence} valence e⁻ · ${chargeText(info.ch)}`,
            };
          }
          const count = info.item.atom.shells[hit.shell] ?? 0;
          const isOuter = hit.shell === outerShellIndex(info.item.atom);
          return {
            title: `${shellName(hit.shell)} · ${isOuter ? 'Valence' : 'Core'}`,
            detail: `${count}/${shellCapacity(hit.shell)} e⁻`,
          };
        }
      }

      return null;
    }

    function updateHover(event: PointerEvent) {
      const point = worldPoint(svgEl.value, event);
      const hit = point ? hitAtomShell(point) : null;
      const next = hit ? { atomId: hit.placement.id, shell: hit.shell } : null;
      if (next?.atomId !== hover.value?.atomId || next?.shell !== hover.value?.shell) {
        hover.value = next;
      }
      const host = canvas.value;
      const tip = resolveHoverTip(event);
      if (!tip || !host) {
        if (hoverTip.value !== null) hoverTip.value = null;
        return;
      }
      const rect = host.getBoundingClientRect();
      const rawX = event.clientX - rect.left + 14;
      const rawY = event.clientY - rect.top + 14;
      const maxX = Math.max(8, rect.width - 252);
      const maxY = Math.max(8, rect.height - 76);
      const x = rawX > maxX ? Math.max(8, event.clientX - rect.left - 248) : Math.max(8, rawX);
      const y = rawY > maxY ? Math.max(8, event.clientY - rect.top - 72) : Math.max(8, rawY);
      hoverTip.value = { ...tip, x, y };
    }

    function pointerDown(event: PointerEvent) {
      if (viewer.touchStart(event, cancelInteraction)) return;
      if (event.button !== 0 || !event.isPrimary) return;
      const host = canvas.value;
      const svg = svgEl.value;
      if (!host || !svg) return;
      const target = event.target instanceof Element ? event.target : null;
      const lewisBtn = target?.closest('[data-lewis-action]');
      if (lewisBtn) {
        if (!viewEditable.value) return;
        const action = lewisBtn.getAttribute('data-lewis-action');
        const atomId = lewisBtn.getAttribute('data-atom-id');
        if (atomId && (action === 'add' || action === 'remove')) {
          event.preventDefault();
          event.stopPropagation();
          selectedId.value = atomId;
          updateAtom(atomId, current => {
            const idx = outerShellIndex(current);
            return action === 'add' ? addElectron(current, idx) : removeElectron(current, idx);
          });
        }
        return;
      }
      const electron = target?.closest('[data-electron]');
      if (electron && viewEditable.value) {
        const sourceAtomId = electron.getAttribute('data-atom-id');
        const shellIndex = Number(electron.getAttribute('data-shell'));
        const electronIndex = Number(electron.getAttribute('data-electron'));
        if (!sourceAtomId || !Number.isInteger(shellIndex) || !Number.isInteger(electronIndex)) return;
        const point = worldPoint(svg, event);
        if (!point) return;
        event.preventDefault();
        selectedId.value = sourceAtomId;
        svg.setPointerCapture(event.pointerId);
        drag.value = {
          sourceAtomId,
          shell: shellIndex,
          electron: electronIndex,
          pointerId: event.pointerId,
          originX: point.x,
          originY: point.y,
          x: point.x,
          y: point.y,
          targetAtomId: sourceAtomId,
          targetShell: shellIndex,
          remove: false,
          moved: false,
        };
        hover.value = null;
        return;
      }
      viewer.beginDrag(event, host);
    }

    function pointerMove(event: PointerEvent) {
      if (viewer.touchMove(event)) return;
      const current = drag.value;
      if (current) {
        if (current.pointerId !== event.pointerId) return;
        const point = worldPoint(svgEl.value, event);
        if (!point) return;
        const moved = current.moved
          || Math.hypot(point.x - current.originX, point.y - current.originY) > 4;
        const target = moved
          ? dragTarget(point)
          : { targetAtomId: current.sourceAtomId, targetShell: current.shell, remove: false };
        drag.value = { ...current, x: point.x, y: point.y, moved, ...target };
        return;
      }
      viewer.moveDrag(event);
      if (viewer.dragging.value) {
        if (hover.value !== null) hover.value = null;
      } else {
        updateHover(event);
      }
    }

    function handleCanvasClick(event: { clientX: number; clientY: number }) {
      const point = worldPoint(svgEl.value, event);
      if (!point) return;
      if (viewMode.value === 'lewis') {
        // In Lewis view, clicking an atom strictly selects it (no accidental electron edits).
        const near = nearestAtom(point);
        if (near) selectedId.value = near.id;
        return;
      }
      const hit = hitAtomShell(point);
      if (hit) {
        selectedId.value = hit.placement.id;
        if (viewEditable.value) updateAtom(hit.placement.id, current => addElectron(current, hit.shell));
        return;
      }
      const near = nearestAtom(point);
      if (near) selectedId.value = near.id;
    }

    function endPointer(event: PointerEvent, cancelled = false) {
      const current = drag.value;
      if (current) {
        if (current.pointerId !== event.pointerId) return;
        const svg = svgEl.value;
        if (svg?.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
        if (!cancelled && viewEditable.value) {
          const point = worldPoint(svg, event) ?? { x: current.x, y: current.y };
          const moved = current.moved
            || Math.hypot(point.x - current.originX, point.y - current.originY) > 4;
          if (moved) {
            const target = dragTarget(point);
            if (target.remove) {
              updateAtom(current.sourceAtomId, state => removeElectron(state, current.shell));
            } else if (target.targetAtomId && target.targetShell !== null) {
              if (target.targetAtomId === current.sourceAtomId) {
                if (target.targetShell !== current.shell) {
                  updateAtom(current.sourceAtomId, state => moveElectron(state, current.shell, target.targetShell!));
                }
              } else {
                const sourceItem = items.value.find(item => item.id === current.sourceAtomId);
                const destination = items.value.find(item => item.id === target.targetAtomId);
                if (destination && totalElectrons(destination.atom) < MAX_ELECTRONS &&
                    sourceItem && (sourceItem.atom.shells[current.shell] ?? 0) > 0) {
                  items.value = items.value.map(item => {
                    if (item.id === current.sourceAtomId) {
                      return { ...item, atom: removeElectron(item.atom, current.shell) };
                    }
                    if (item.id === target.targetAtomId) {
                      return { ...item, atom: addElectron(item.atom, target.targetShell!) };
                    }
                    return item;
                  });
                  selectedId.value = target.targetAtomId;
                  notifyChange();
                }
              }
            }
          }
        }
        drag.value = null;
        return;
      }
      const result = viewer.endDrag(event);
      if (result && !result.moved && !cancelled) handleCanvasClick(event);
    }

    function pointerLeave() {
      hoverTip.value = null;
      if (!drag.value && !viewer.dragging.value) hover.value = null;
    }

    function wheel(event: WheelEvent) {
      hoverTip.value = null;
      const point = worldPoint(svgEl.value, event);
      if (!point) return;
      viewer.wheel(event, point);
    }

    function contextMenu(event: MouseEvent) {
      if (viewer.suppressGestureClick(event)) return;
      event.preventDefault();
      const target = viewEditable.value && nearestElectron(event);
      if (target) {
        selectedId.value = target.atomId;
        updateAtom(target.atomId, state => removeElectron(state, target.shell));
        return;
      }
      const actions: ViewerAction[] = [];
      const point = worldPoint(svgEl.value, event);
      const hit = point ? hitAtomShell(point) : null;
      if (hit) {
        const hitItem = items.value.find(item => item.id === hit.placement.id);
        if (viewEditable.value && hitItem && totalElectrons(hitItem.atom) < MAX_ELECTRONS) {
          actions.push({
            label: viewMode.value === 'lewis'
              ? `Add valence electron to ${symbolForAtom(hitItem.atom)}`
              : `Add electron to ${symbolForAtom(hitItem.atom)} ${shellName(hit.shell)}`,
            run: () => {
              if (!viewEditable.value) return;
              selectedId.value = hit.placement.id;
              updateAtom(hit.placement.id, state => addElectron(state, hit.shell));
            },
          });
        }
      }
      actions.push(...viewer.viewActions('compound'));
      viewer.openMenu(actions, event.clientX, event.clientY, canvas.value);
    }

    function canvasKeydown(event: KeyboardEvent) {
      if (event.target !== canvas.value) return;
      if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
        event.preventDefault();
        const rect = canvas.value?.getBoundingClientRect();
        if (!rect) return;
        viewer.openMenu(viewer.viewActions('compound'), rect.left + rect.width / 2, rect.top + rect.height / 2, canvas.value);
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const step = 48 / (zoom.value / 100);
      const { x, y } = center.value;
      switch (event.key) {
        case 'ArrowLeft': center.value = { x: x - step, y }; break;
        case 'ArrowRight': center.value = { x: x + step, y }; break;
        case 'ArrowUp': center.value = { x, y: y - step }; break;
        case 'ArrowDown': center.value = { x, y: y + step }; break;
        default: return;
      }
      event.preventDefault();
    }

    function stepper(options: {
      section: 'structure' | 'shells';
      label: string;
      value: string;
      minusLabel: string;
      plusLabel: string;
      minusDisabled: boolean;
      plusDisabled: boolean;
      onMinus: () => void;
      onPlus: () => void;
    }) {
      return h('div', { class: 'atom-stepper' }, [
        h('button', {
          type: 'button',
          class: 'icon-button',
          'aria-label': options.minusLabel,
          disabled: !canEdit(options.section) || options.minusDisabled,
          onClick: options.onMinus,
        }, [h(Icon, { name: 'minus' })]),
        h('output', { 'aria-label': `${options.label}: ${options.value}` }, options.value),
        h('button', {
          type: 'button',
          class: 'icon-button',
          'aria-label': options.plusLabel,
          disabled: !canEdit(options.section) || options.plusDisabled,
          onClick: options.onPlus,
        }, [h(Icon, { name: 'plus' })]),
      ]);
    }

    function particleRow(key: ParticleKey, label: string) {
      const value = atom.value[key];
      const limits = LIMITS[key];
      return h('div', { class: ['atom-row', `atom-row--${key}`] }, [
        h('span', { class: 'atom-dot', 'aria-hidden': 'true' }),
        h('span', { class: 'atom-row-label' }, label),
        stepper({
          section: 'structure', label,
          value: String(value),
          minusLabel: `Remove ${label.toLowerCase()}`,
          plusLabel: `Add ${label.toLowerCase()}`,
          minusDisabled: value <= limits.min,
          plusDisabled: value >= limits.max,
          onMinus: () => adjustParticle(key, -1),
          onPlus: () => adjustParticle(key, 1),
        }),
      ]);
    }

    function shellRow(index: number, count: number) {
      const label = shellName(index);
      return h('div', { class: 'atom-shell-row' }, [
        h('span', { class: 'atom-shell-name' }, label),
        stepper({
          section: 'shells', label: `${label} electrons`,
          value: String(count),
          minusLabel: `Remove electron from ${label.toLowerCase()}`,
          plusLabel: `Add electron to ${label.toLowerCase()}`,
          minusDisabled: count <= 0,
          plusDisabled: electrons.value >= MAX_ELECTRONS,
          onMinus: () => updateSelected(current => removeElectron(current, index)),
          onPlus: () => updateSelected(current => addElectron(current, index)),
        }),
      ]);
    }

    return () => {
      const scene = layout.value;
      const bodyNode = viewMode.value === 'text'
        ? h(AtomTextView, {
            items: items.value,
            selectedId: selectedItem.value.id,
            onSelect: (id: string) => { selectedId.value = id; },
            disabled: !viewEditable.value,
            onInvalid: () => sendResponse(''),
            onReplace: replaceCompound,
          })
        : h('div', {
          ref: canvas,
          class: [
            'viewer-canvas', 'atomic-editor-canvas',
            viewEditable.value && viewMode.value === 'bohr' && hover.value !== null && !drag.value && !viewer.dragging.value && 'is-shell-hover',
            drag.value && 'is-electron-dragging',
            viewer.dragging.value && 'viewer-dragging',
          ],
          role: 'group',
          tabindex: 0,
          'aria-label': description.value,
          onWheel: wheel,
          onKeydown: canvasKeydown,
          onContextmenu: contextMenu,
          onPointerdown: pointerDown,
          onPointermove: pointerMove,
          onPointerup: (event: PointerEvent) => { if (!viewer.touchEnd(event)) endPointer(event); },
          onPointercancel: (event: PointerEvent) => { if (!viewer.touchEnd(event)) endPointer(event, true); },
          onPointerleave: pointerLeave,
          onLostpointercapture: (event: PointerEvent) => endPointer(event, true),
          onClickCapture: viewer.suppressGestureClick,
          onDblclickCapture: viewer.suppressGestureClick,
        }, [
          h('svg', {
            ref: svgEl,
            class: 'atomic-editor-svg',
            viewBox: `0 0 ${scene.width} ${scene.height}`,
            width: scene.width,
            height: scene.height,
            style: { transform: svgTransform.value },
          }, [
            h(CompoundScene, {
              layout: scene,
              mode: viewMode.value,
              editable: viewEditable.value,
              selectedId: selectedItem.value.id,
              drag: drag.value,
              hover: hover.value,
            }),
          ]),
          hoverTip.value && !drag.value && !viewer.dragging.value
            ? h('div', {
              class: 'atom-hover-tooltip',
              role: 'tooltip',
              style: { transform: `translate3d(${hoverTip.value.x}px, ${hoverTip.value.y}px, 0)` },
            }, [
              h('strong', hoverTip.value.title),
              hoverTip.value.detail ? h('span', hoverTip.value.detail) : null,
            ])
            : null,
        ]);

      const headerActions = [
        enabledViews.value.length > 1 && h('div', { class: 'atom-view-toggle', role: 'group', 'aria-label': 'View mode' },
          enabledViews.value.map(mode => h('button', {
            key: mode,
            type: 'button',
            class: ['quiet-button', viewMode.value === mode && 'is-active'],
            'aria-pressed': viewMode.value === mode,
            onClick: () => setViewMode(mode),
          }, viewLabel(mode)))),
        readonly.value || props.binding?.onChange ? null : h('button', { type: 'button', class: 'quiet-button', onClick: resetCompound }, [
          h(Icon, { name: 'refresh-cw' }),
          'Reset',
        ]),
      ].filter(Boolean);

      const footer = !viewEditable.value ? [] : [
        viewMode.value !== 'text' && h(ElectronControls, {
          items: items.value,
          selected: selectedItem.value,
          mode: viewMode.value,
          onSelect: (id: string) => { selectedId.value = id; },
          onAdjust: (shell: number, delta: number) => {
            if (!viewEditable.value || viewMode.value === 'text') return;
            updateSelected(current => delta > 0 ? addElectron(current, shell) : removeElectron(current, shell));
          },
        }),
        h('span', { class: ['viewer-summary', drag.value && 'atom-hint-active'], 'aria-live': 'polite' }, hint.value),
      ];

      const sidebar = showControls.value ? h('aside', {
        class: 'fl-sidebar fl-right atomic-editor-panel',
        'aria-label': 'Compound controls',

      }, [
        h('section', { class: 'fl-card atom-compound-card' }, [
          h('div', { class: 'compound-head' }, [
            h('span', { class: 'compound-formula', 'aria-live': 'polite' }, formulaInfo.value.ionFormula),
            h('span', {
              class: ['atom-status', formulaInfo.value.balanced ? 'atom-status--ion' : 'atom-status--modified'],
            }, formulaInfo.value.balanced ? 'Balanced' : `Net ${chargeText(netCharge.value)}`),
          ]),
          !formulaInfo.value.reduced && formulaInfo.value.balanced
            ? h('p', { class: 'fl-muted atom-compact-note' },
              `Simplified from ${formulaInfo.value.rawRatio} to ${formulaInfo.value.formula}.`)
            : null,
          h('div', { class: 'atom-selected-section' }, [
            h('div', { class: 'compound-chips', role: 'group', 'aria-label': 'Atoms in compound' },
              items.value.map(item => h('button', {
                key: item.id,
                type: 'button',
                class: ['quiet-button compound-chip', item.id === selectedItem.value.id && 'is-active'],
                'aria-pressed': item.id === selectedItem.value.id,
                onClick: () => { selectedId.value = item.id; },
              }, ionNotation(symbolForAtom(item.atom), chargeOf(item.atom))))),
            h('select', {
              value: symbol.value,
              disabled: !canEdit('element'),
              onChange: selectElement,
              'aria-label': 'Choose element for selected atom',
            }, [
              symbol.value
                ? null
                : h('option', { value: '', disabled: true }, 'Custom / invalid atom'),
              ...elementEntries.map(entry => h('option', {
                key: entry.symbol,
                value: entry.symbol,
              }, `${entry.element.number} · ${entry.element.name} (${entry.symbol})`)),
            ]),
            h('div', { class: 'atom-meta-row' }, [
              h('span', { class: ['atom-status', `atom-status--${status.value.tone}`] }, status.value.label),
              h('span', { class: 'fl-muted', 'aria-live': 'polite' }, [
                element.value ? `${element.value.element.family} · ` : '',
                `Mass ${massNumberOf(atom.value)} · ${chargeText(charge.value)}`,
              ]),
            ]),
            ...status.value.notes.map(note => h('p', { class: ['fl-muted', 'atom-compact-note', `atom-note--${status.value.tone}`] }, note)),
          ]),
        ]),
        h('section', { class: 'fl-card' }, [
          h('h3', 'Structure'),
          particleRow('protons', 'Protons'),
          particleRow('neutrons', 'Neutrons'),
          h('div', { class: 'atom-row atom-row--shells' }, [
            h('span', { class: 'atom-dot', 'aria-hidden': 'true' }),
            h('span', { class: 'atom-row-label' }, 'Rings'),
            stepper({
              section: 'structure', label: 'Rings',
              value: String(shells.value.length),
              minusLabel: 'Remove outer ring',
              plusLabel: 'Add ring',
              minusDisabled: shells.value.length <= MIN_SHELLS,
              plusDisabled: shells.value.length >= MAX_SHELLS,
              onMinus: () => adjustShells(-1),
              onPlus: () => adjustShells(1),
            }),
          ]),
        ]),
        h('section', { class: 'fl-card' }, [
          h('div', { class: 'atom-card-head' }, [
            h('h3', 'Shells'),
            h('span', { class: 'fl-muted', 'aria-live': 'polite' }, `${electrons.value} e⁻`),
          ]),
          h('div', { class: 'atom-shell-list' }, shells.value.map((count, index) => shellRow(index, count))),
        ]),
        h('section', { class: 'fl-card' }, [
          h('h3', 'Ions'),
          commonIons.value.length
            ? h('div', { class: 'atom-ion-actions' }, commonIons.value.map(ion => h('button', {
              key: ion.formula,
              type: 'button',
              class: ['quiet-button', ion.charge === charge.value && 'is-active'],
              'aria-pressed': ion.charge === charge.value,
              disabled: !canEdit('ions'),
              onClick: () => applyIon(ion.charge),
            }, ion.formula)))
            : h('p', { class: 'fl-muted' }, 'No common ions listed.'),
          h('button', {
            type: 'button',
            class: 'quiet-button',
            disabled: !canEdit('ions') || charge.value === 0,
            onClick: () => applyIon(0),
          }, 'Neutralize'),
        ]),
      ]) : null;

      const workspace = h('div', {
        class: ['fl-workspace fl-no-left atomic-editor-workspace', !showControls.value && 'fl-no-right'],
      }, [
        h('section', { class: 'fl-center fa-center' }, [
          viewer.frame(summary.value, headerActions, bodyNode, footer),
        ]),
        sidebar,
      ]);

      return h('div', { class: 'fl-page atomic-editor-page', 'aria-label': props.title }, [workspace]);
    };
  },
});
