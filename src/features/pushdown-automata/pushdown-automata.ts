import { defineComponent, h, type PropType } from 'vue';
import { MachineWorkspace } from '../formal-languages/machine-workspace.ts';
import { validatePushdown, modes, exportMachine, importMachine, type PushdownModel } from '../formal-languages/machine-model.ts';

export const PushdownAutomata = defineComponent({
  name: 'PushdownAutomata',
  props: { model: { type: Object as PropType<PushdownModel>, required: true } },
  setup(props) {
    return () => h(MachineWorkspace, {
      model: props.model.variants[props.model.mode], kind: props.model.mode, appLabel: 'Pushdown Automata',
      variant: props.model.mode, variants: [{value:'pda',label:'PDA (nondeterministic)'},{value:'dpda',label:'DPDA (deterministic)'},{value:'2pda',label:'2PDA (two stacks)'}],
      onVariant: (value:string) => { const next = modes.find(mode => mode === value); if (next) props.model.mode = next; },
      exportFile: () => exportMachine('pushdown-automata', props.model),
      importFile: (text:string) => {
        const value = importMachine(text, 'pushdown-automata');
        validatePushdown(value);
        return () => { Object.assign(props.model, value); };
      },
    });
  },
});
