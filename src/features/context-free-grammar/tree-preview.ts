import { defineComponent, h, type PropType, type VNode } from 'vue';
import type { ParseNode } from './membership.ts';

// A nested, connected tree keeps text selectable and accessible, and scrolls
// horizontally rather than shrinking large derivations to unreadable sizes.
export const ParseTree = defineComponent({
  name: 'GrammarParseTree',
  props: { tree: { type: Object as PropType<ParseNode>, required: true }, active: { type: Number, default: -1 } },
  setup(props) {
    return () => {
      let index = 0, rendered = 0;
      function node(value: ParseNode): VNode {
        if (++rendered > 1600) return h('li', { class: 'cfg-tree-cutoff' }, '…');
        const number = value.production ? index++ : -1;
        const children = value.production && !value.children.length ? [{ symbol: 'Λ', children: [] }] : value.children;
        return h('li', [
          h('span', { class: ['cfg-tree-node', number >= 0 && number === props.active && 'cfg-tree-active',
            value.production ? 'cfg-tree-variable' : 'cfg-tree-terminal'] }, value.symbol),
          children.length ? h('ul', children.map(node)) : null,
        ]);
      }
      return h('div', { class: 'cfg-tree-scroll', role: 'group', 'aria-label': 'Parse tree' }, [
        h('ul', { class: 'cfg-tree' }, [node(props.tree)]),
      ]);
    };
  },
});
