import { defineComponent, h, type PropType } from 'vue';
import { MachineWorkspace } from '../formal-languages/machine-workspace.ts';
import { validateMachine, exportMachine, importMachine, type MachineDraft } from '../formal-languages/machine-model.ts';

export const TuringMachine = defineComponent({
  name: 'TuringMachine',
  props: { model: { type: Object as PropType<MachineDraft>, required: true } },
  setup(props) {
    return () => h(MachineWorkspace, {
      model: props.model, kind: 'tm', appLabel: 'Turing Machine',
      
      exportFile: () => exportMachine('turing-machine', props.model),
      importFile: (text:string) => {
        const value = importMachine(text, 'turing-machine');
        validateMachine(value, 'tm');
        return () => { Object.assign(props.model, value); };
      },
    });
  },
});
