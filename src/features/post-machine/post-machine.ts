import { defineComponent, h, type PropType } from 'vue';
import { MachineWorkspace } from '../formal-languages/machine-workspace.ts';
import { validateMachine, exportMachine, importMachine, type MachineDraft } from '../formal-languages/machine-model.ts';

export const PostMachine = defineComponent({
  name: 'PostMachine',
  props: { model: { type: Object as PropType<MachineDraft>, required: true } },
  setup(props) {
    return () => h(MachineWorkspace, {
      model: props.model, kind: 'pm', appLabel: 'Post Machine',
      
      exportFile: () => exportMachine('post-machine', props.model),
      importFile: (text:string) => {
        const value = importMachine(text, 'post-machine');
        validateMachine(value, 'pm');
        return () => { Object.assign(props.model, value); };
      },
    });
  },
});
