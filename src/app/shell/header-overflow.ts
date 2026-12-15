import { defineComponent, h } from 'vue';
import { useDialog } from '../../components/dialogs/use-dialog.ts';

/** Small, separate action menu. Native modal focus handling keeps the
 * workspace and navigation drawer out of the keyboard tab order. */
export const HeaderOverflow = defineComponent({
  name: 'HeaderOverflow',
  emits: { close: () => true },
  setup(_props, { emit, slots }) {
    const { dialog } = useDialog();
    return () => h('dialog', {
      ref: dialog, class: 'header-overflow-dialog', 'aria-label': 'More actions',
      onCancel: (event: Event) => { event.preventDefault(); emit('close'); },
      onClick: (event: MouseEvent) => { if (event.target === event.currentTarget) emit('close'); },
    }, [h('section', { class: 'header-overflow-panel' }, [
      h('header', { class: 'header-overflow-heading' }, [
        h('h2', 'More actions'),
        h('button', { type: 'button', class: 'icon-button', 'aria-label': 'Close more actions', autofocus: true,
          onClick: () => emit('close') }, '×'),
      ]),
      h('div', { class: 'header-overflow-actions' }, slots.default?.()),
    ])]);
  },
});
