import { computed, defineComponent, h, ref, type PropType } from 'vue';
import {
  chargeOf, ionNotation, MAX_ELECTRONS, outerShellIndex, shellName,
  symbolForAtom, totalElectrons, type CompoundAtom,
} from './atom-model.ts';

// Keep canvas edits available even when the instructor hides the sidebar.
export const ElectronControls = defineComponent({
  name: 'ElectronControls',
  props: {
    items: { type: Array as PropType<CompoundAtom[]>, required: true },
    selected: { type: Object as PropType<CompoundAtom>, required: true },
    mode: { type: String as PropType<'bohr' | 'lewis'>, required: true },
  },
  emits: {
    select: (_id: string) => true,
    adjust: (_shell: number, _delta: number) => true,
  },
  setup(props, { emit }) {
    const chosenShell = ref<number>();
    const shell = computed(() => {
      const outer = outerShellIndex(props.selected.atom);
      return props.mode === 'lewis' ? outer : Math.min(chosenShell.value ?? outer, outer);
    });

    return () => {
      const { atom, id } = props.selected;
      const count = atom.shells[shell.value];
      const label = props.mode === 'lewis' ? 'Valence' : shellName(shell.value);
      return h('div', { class: 'atom-electron-controls', role: 'group', 'aria-label': 'Edit electrons' }, [
        h('select', {
          'aria-label': 'Atom to edit', value: id,
          onChange: (event: Event) => {
            if (!(event.target instanceof HTMLSelectElement)) return;
            chosenShell.value = undefined;
            emit('select', event.target.value);
          },
        }, props.items.map((item, index) => h('option', { key: item.id, value: item.id },
          (index + 1) + ' · ' + ionNotation(symbolForAtom(item.atom), chargeOf(item.atom))))),
        props.mode === 'bohr' && h('select', {
          'aria-label': 'Electron shell', value: shell.value,
          onChange: (event: Event) => {
            if (event.target instanceof HTMLSelectElement) chosenShell.value = event.target.selectedIndex;
          },
        }, atom.shells.map((_, index) => h('option', { key: index, value: index }, shellName(index)))),
        h('button', {
          type: 'button', class: 'quiet-button', 'aria-label': 'Remove electron',
          disabled: count === 0, onClick: () => emit('adjust', shell.value, -1),
        }, '−'),
        h('output', { 'aria-label': label + ' electrons' }, count + ' e⁻'),
        h('button', {
          type: 'button', class: 'quiet-button', 'aria-label': 'Add electron',
          disabled: totalElectrons(atom) >= MAX_ELECTRONS, onClick: () => emit('adjust', shell.value, 1),
        }, '+'),
      ]);
    };
  },
});
