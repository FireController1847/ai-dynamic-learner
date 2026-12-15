import { defineComponent, h, ref, type PropType, type VNode } from 'vue';
import { createId } from '../../../core/ids.ts';
import { inputValue } from '../../../core/browser/dom.ts';
import type { MapTopic } from './library-model.ts';
import { lessonForTopic, MAX_TEACHING_BLOCKS, MAX_TABLE_COLUMNS, MAX_TABLE_ROWS, validateTeachingLesson,
  type TeachingBlock, type TeachingChoice, type TeachingSide, type TeachingStep, type TeachingNode } from './teaching-blocks.ts';
import { copyTeachingBlock, newTeachingBlock, newTeachingChoice, TEACHING_BLOCK_KINDS, type TeachingBlockKind } from './teaching-block-factory.ts';
import { guideToolEditor } from './embedded-teaching-view.ts';
import { TeachingLessonView } from './teaching-lesson.ts';
import { PopupDialog } from '../../../components/dialogs/popup-dialog.ts';
import { Icon } from '../../../components/icon.ts';
import { renderTeachingMath } from './teaching-text.ts';
import { ParameterizedVariables, ParameterizedAnswers } from '../review/parameterized-fields.ts';
import { validateGenerationRules } from '../../../core/parameterized/template.ts';

const LIMIT = 10000;
type EditorView = 'edit' | 'preview' | 'both';

export const TeachingBlocksEditor = defineComponent({
  name: 'TeachingBlocksEditor',
  props: { topic: { type: Object as PropType<MapTopic>, required: true } },
  setup(props) {
    const selectedId = ref<string | null>(props.topic.lesson?.blocks[0]?.id ?? null);
    const draft = ref<TeachingBlock | null>(null);
    const kind = ref<TeachingBlockKind>('explanation');
    const editing = ref(false);
    const editorView = ref<EditorView>('both');
    const editPreviewAnswers = ref<Record<string, string>>({});
    const preview = ref(false);
    const error = ref('');
    const deleteId = ref<string | null>(null);
    const previewAnswers = ref<Record<string, string>>({});

    function startEdit(block: TeachingBlock) {
      selectedId.value = block.id;
      draft.value = copyTeachingBlock(block);
      editing.value = true;
      preview.value = false;
      editPreviewAnswers.value = {};
      deleteId.value = null;
      error.value = '';
    }
    function cancelEdit() {
      editing.value = false;
      draft.value = null;
      error.value = '';
    }
    function lesson() { return props.topic.lesson; }
    function addBlock() {
      const current = lesson();
      if (!current || current.blocks.length >= MAX_TEACHING_BLOCKS) return;
      const block = newTeachingBlock(kind.value);
      current.blocks.push(block);
      startEdit(block);
    }
    function move(id: string, direction: number) {
      const blocks = lesson()?.blocks;
      if (!blocks) return;
      const index = blocks.findIndex(block => block.id === id), next = index + direction;
      if (index < 0 || next < 0 || next >= blocks.length) return;
      const [block] = blocks.splice(index, 1);
      blocks.splice(next, 0, block);
    }
    function remove(id: string) {
      const blocks = lesson()?.blocks;
      if (!blocks) return;
      if (deleteId.value !== id) { deleteId.value = id; return; }
      const index = blocks.findIndex(block => block.id === id);
      if (index < 0) return;
      blocks.splice(index, 1);
      deleteId.value = null;
      if (selectedId.value === id) {
        selectedId.value = blocks[Math.min(index, blocks.length - 1)]?.id ?? null;
        cancelEdit();
      }
    }
    function saveBlock() {
      const current = lesson();
      const candidate = draft.value;
      if (!current || !candidate) return;
      const index = current.blocks.findIndex(block => block.id === candidate.id);
      if (index < 0) return;
      const updated = { version: 1 as const, blocks: current.blocks.map((block, i) => i === index ? candidate : block) };
      try {
        // Validate the complete candidate before mutating any persisted content.
        validateTeachingLesson(updated, new Set<string>());
        const previous = current.blocks[index];
        const saved = copyTeachingBlock(candidate);
        // Configuration changes invalidate this activity's old response slots.
        // The existing session validator prunes responses for replaced block IDs.
        if (previous.kind === 'embedded-tool' && saved.kind === 'embedded-tool' &&
            JSON.stringify(previous.embed) !== JSON.stringify(saved.embed)) saved.id = createId();
        current.blocks[index] = saved;
        selectedId.value = saved.id;
        error.value = '';
        cancelEdit();
      } catch (cause) {
        error.value = cause instanceof Error ? cause.message : 'This block needs a little more information.';
      }
    }
    function activateBlocks() {
      if (lesson()) return;
      // Preserve legacy notes in guide.sections and copy them into the new lesson.
      const legacy = lessonForTopic(props.topic);
      props.topic.lesson = { version: 1, blocks: legacy.blocks.map(block =>
        ({ ...block, id: createId() })) };
      if (props.topic.lesson.blocks[0]) startEdit(props.topic.lesson.blocks[0]);
      else editing.value = false;
    }

    function field(label: string, value: string | undefined, update: (value: string) => void,
      multiline: boolean | number = false): VNode {
      const control = {
        value: value ?? '', maxlength: LIMIT, 'aria-label': label,
        onInput: (event: Event) => { update(inputValue(event)); error.value = ''; },
      };
      return h('label', { class: 'guide-teach-field' }, [
        h('span', label),
        multiline ? h('textarea', { ...control, rows: typeof multiline === 'number' ? multiline : 3 })
          : h('input', { ...control, type: 'text' }),
      ]);
    }
    function stringList(title: string, entries: string[], max: number,
      create: string, minimum = 0): VNode {
      return h('fieldset', { class: 'guide-teach-collection' }, [
        h('legend', title),
        ...entries.map((entry, index) => h('div', { key: index, class: 'guide-teach-list-row' }, [
          field(title + ' ' + (index + 1), entry, value => { entries[index] = value; },
            title === 'Walkthrough step' ? 2 : false),
          h('button', { type: 'button', class: 'quiet-button', disabled: entries.length <= minimum,
            'aria-label': 'Remove ' + title + ' ' + (index + 1),
            onClick: () => { entries.splice(index, 1); } }, 'Remove'),
        ])),
        h('button', { type: 'button', class: 'quiet-button',
          disabled: entries.length >= max, onClick: () => { entries.push(create); } }, '+ Add ' + title.toLowerCase()),
      ]);
    }
    function sideFields(value: TeachingSide, heading: string): VNode {
      return h('fieldset', { class: 'guide-teach-collection' }, [
        h('legend', heading),
        field('Name', value.label, text => { value.label = text; }),
        field('Explanation', value.description, text => { value.description = text; }, true),
        stringList('Key point', value.points, 12, 'A supporting point.'),
      ]);
    }
    function stepsFields(steps: TeachingStep[]): VNode {
      return h('fieldset', { class: 'guide-teach-collection' }, [
        h('legend', 'Steps'),
        ...steps.map((step, index) => h('div', { class: 'guide-teach-list-card', key: index }, [
          h('strong', 'Step ' + (index + 1)),
          field('Step title', step.title, text => { step.title = text; }),
          field('What happens here?', step.body, text => { step.body = text; }, true),
          h('button', { type: 'button', class: 'quiet-button', disabled: steps.length <= 2,
            onClick: () => { steps.splice(index, 1); } }, 'Remove step'),
        ])),
        h('button', { type: 'button', class: 'quiet-button', disabled: steps.length >= 12,
          onClick: () => { steps.push({ title: 'Another step', body: 'Explain what happens next.' }); } }, '+ Add step'),
      ]);
    }
    function diagramFields(nodes: TeachingNode[]): VNode {
      return h('fieldset', { class: 'guide-teach-collection' }, [
        h('legend', 'Visual nodes (shown left to right)'),
        ...nodes.map((node, index) => h('div', { class: 'guide-teach-list-card', key: node.id }, [
          h('strong', 'Node ' + (index + 1)),
          field('Node label', node.label, text => { node.label = text; }),
          field('What does this node represent?', node.detail, text => { node.detail = text; }, true),
          h('button', { type: 'button', class: 'quiet-button', disabled: nodes.length <= 2,
            onClick: () => { nodes.splice(index, 1); } }, 'Remove node'),
        ])),
        h('button', { type: 'button', class: 'quiet-button', disabled: nodes.length >= 10,
          onClick: () => { nodes.push({ id: createId(), label: 'New node', detail: 'Explain this concept.' }); } }, '+ Add node'),
      ]);
    }
    function choiceFields(choices: TeachingChoice[], correctId?: string,
      updateCorrect?: (id: string) => void): VNode {
      return h('fieldset', { class: 'guide-teach-collection' }, [
        h('legend', correctId === undefined ? 'Possible outcomes' : 'Answer options'),
        ...choices.map((choice, index) => h('div', { class: 'guide-teach-list-card', key: choice.id }, [
          h('strong', 'Option ' + (index + 1)),
          field('Choice label', choice.label, text => { choice.label = text; }),
          field('Explanation shown after choosing', choice.explanation,
            text => { choice.explanation = text; }, true),
          updateCorrect ? h('label', { class: 'guide-teach-correct' }, [
            h('input', { type: 'radio', name: 'guide-teach-correct-' + (draft.value?.id ?? ''),
              checked: correctId === choice.id, onChange: () => updateCorrect(choice.id) }),
            'Correct answer',
          ]) : null,
          h('button', { type: 'button', class: 'quiet-button', disabled: choices.length <= 2,
            onClick: () => {
              choices.splice(index, 1);
              if (choice.id === correctId) updateCorrect?.(choices[0].id);
            } }, 'Remove option'),
        ])),
        h('button', { type: 'button', class: 'quiet-button', disabled: choices.length >= 8,
          onClick: () => { choices.push(newTeachingChoice()); } }, '+ Add option'),
      ]);
    }
    function tableFields(block: Extract<TeachingBlock, { kind: 'table' }>): VNode {
      const { headers, rows } = block;
      const addColumn = () => {
        if (headers.length >= MAX_TABLE_COLUMNS) return;
        headers.push('New column');
        rows.forEach(row => row.push(''));
      };
      const removeColumn = (index: number) => {
        if (headers.length <= 2) return;
        headers.splice(index, 1);
        rows.forEach(row => row.splice(index, 1));
      };
      return h('fieldset', { class: 'guide-teach-collection guide-teach-table-editor' }, [
        h('legend', 'Table columns and rows'),
        h('p', { class: 'guide-teach-hint' },
          'Headers accept LaTeX. Table cells accept Markdown and LaTeX. Scroll across for wider tables.'),
        h('div', { class: 'guide-teach-table-columns' }, headers.map((header, index) =>
          h('div', { key: index, class: 'guide-teach-table-column' }, [
            field('Column ' + (index + 1), header, value => { headers[index] = value; }),
            h('button', {
              type: 'button', class: 'quiet-button', disabled: headers.length <= 2,
              'aria-label': 'Remove column ' + (index + 1),
              onClick: () => removeColumn(index),
            }, 'Remove column'),
          ]))),
        h('button', { type: 'button', class: 'quiet-button',
          disabled: headers.length >= MAX_TABLE_COLUMNS, onClick: addColumn }, '+ Add column'),
        h('div', { class: 'guide-teach-table-rows' }, rows.map((row, index) =>
          h('fieldset', { key: index, class: 'guide-teach-table-row' }, [
            h('legend', 'Row ' + (index + 1)),
            h('div', { class: 'guide-teach-table-cells' },
              row.map((value, column) => h('div', { key: column, class: 'guide-teach-table-cell' },
                [field(headers[column] || 'Column ' + (column + 1), value,
                  next => { row[column] = next; }, 2)]))),
            h('button', { type: 'button', class: 'quiet-button',
              disabled: rows.length <= 1, onClick: () => rows.splice(index, 1) }, 'Remove row'),
          ]))),
        h('button', { type: 'button', class: 'quiet-button',
          disabled: rows.length >= MAX_TABLE_ROWS,
          onClick: () => rows.push(headers.map(() => '')) }, '+ Add row'),
      ]);
    }

    function fields(block: TeachingBlock): (VNode | null)[] {
      const parts: (VNode | null)[] = [
        field('Block title', block.title, value => { block.title = value; }),
      ];
      switch (block.kind) {
        case 'explanation':
          parts.push(field('Explanation', block.body, value => { block.body = value; }, true),
            stringList('Key idea', block.highlights ?? (block.highlights = []), 12, 'Key concept'));
          break;
        case 'example':
          parts.push(field('Scenario', block.scenario, value => { block.scenario = value; }, true),
            stringList('Walkthrough step', block.steps, 12, 'Next action.', 1),
            field('Takeaway', block.takeaway, value => { block.takeaway = value; }, true));
          break;
        case 'parameterized':
          parts.push(
            h('p', { class: 'guide-teach-hint' },
              'Review’s parameter engine computes each example. Write {{variable}} for generated values and {{answerKey}} for computed results. For algorithms, add a validated solver package in Advanced rules; a solver trace becomes an interactive predict-and-reveal Algorithm lab. Markdown and LaTeX work in both walkthrough and trace.'),
            field('Generated prompt', block.prompt, value => { block.prompt = value; }, true),
            h(ParameterizedVariables, { rules: block.rules }),
            h('fieldset', { class: 'guide-teach-collection' }, [
              h('legend', 'Constraints (one expression per line)'),
              h('textarea', { rows: 3, class: 'guide-teach-rules-input', value: block.rules.constraints.join('\n'),
                onInput: (event: Event) => {
                  block.rules.constraints = inputValue(event).split('\n').map(line => line.trim()).filter(Boolean);
                } }),
            ]),
            h(ParameterizedAnswers, { rules: block.rules }),
            stringList('Walkthrough step', block.steps, 12, 'Explain the next calculation using {{variable}}.', 1),
            field('Takeaway', block.takeaway, value => { block.takeaway = value; }, true),
            h('details', { class: 'guide-teach-rules-advanced' }, [
              h('summary', 'Advanced generation rules JSON'),
              h('p', 'Use Review’s rules schema, including derived variables and solver configuration. The main fields and rules are validated before saving.'),
              h('textarea', {
                rows: 12, class: 'guide-teach-rules-input', maxlength: 100000,
                value: JSON.stringify(block.rules, null, 2),
                onChange: (event: Event) => {
                  try {
                    const candidate: unknown = JSON.parse(inputValue(event));
                    validateGenerationRules(candidate);
                    block.rules = candidate;
                    error.value = '';
                  } catch (cause) {
                    error.value = cause instanceof Error ? cause.message : String(cause);
                  }
                },
              }),
            ]),
          );
          break;
        case 'comparison':
          parts.push(sideFields(block.left, 'First side'), sideFields(block.right, 'Second side'));
          break;
        case 'table':
          parts.push(field('Table caption (optional)', block.caption,
            value => { block.caption = value; }, true), tableFields(block));
          break;
        case 'sequence':
          parts.push(field('Introduction (optional)', block.intro, value => { block.intro = value; }, true),
            stepsFields(block.steps));
          break;
        case 'diagram':
          parts.push(field('Caption (optional)', block.caption, value => { block.caption = value; }, true),
            diagramFields(block.nodes));
          break;
        case 'exploration':
          parts.push(field('Prompt', block.prompt, value => { block.prompt = value; }, true),
            choiceFields(block.choices));
          break;
        case 'guided-practice':
          parts.push(
            h('label', { class: 'guide-teach-field' }, [
              h('span', 'Learning stage'),
              h('select', { value: block.stage, onChange: (event: Event) =>
                { block.stage = inputValue(event) as typeof block.stage; } }, [
                h('option', { value: 'guided' }, 'Explore — supported'),
                h('option', { value: 'apply' }, 'Use what you learned — more independent'),
                h('option', { value: 'revisit' }, 'Remember and connect — return later'),
              ]),
            ]),
            h('p', { class: 'guide-teach-hint' },
              'The learner always receives an explanation before being invited to think. Clues and the worked explanation are optional to reveal, with no grading.'),
            field('Teach the idea first', block.setup, value => { block.setup = value; }, true),
            field('Gentle thinking invitation', block.prompt, value => { block.prompt = value; }, true),
            field('Clue if needed', block.hint, value => { block.hint = value; }, true),
            field('Explanation to reveal', block.reveal, value => { block.reveal = value; }, true),
            field('Further connection (optional)', block.reflection,
              value => { block.reflection = value; }, true),
          );
          break;
        case 'check':
          parts.push(field('Question', block.question, value => { block.question = value; }, true),
            choiceFields(block.options, block.correctId, id => { block.correctId = id; }));
          break;
        case 'embedded-tool':
          parts.push(field('Caption or instructions (optional)', block.caption, value => { block.caption = value; }, true),
            guideToolEditor(block, document => {
              block.embed = document;
              editPreviewAnswers.value = {};
            }));
          break;
        case 'connection':
          parts.push(field('How the ideas connect', block.body, value => { block.body = value; }, true),
            field('What comes next? (optional)', block.next, value => { block.next = value; }, true));
          break;
      }
      return parts;
    }

    return () => {
      const current = lesson();
      const blocks = current?.blocks ?? [];
      const selected = blocks.find(block => block.id === selectedId.value);
      return h('section', { class: 'guide-teach-editor', 'aria-label': 'Teaching Blocks authoring' }, [
        h('div', { class: 'guide-teach-heading' }, [
          h('h3', 'Teaching Blocks'),
          h('p', current
            ? 'Build a visual, self-paced lesson. Changes save with the map when you finish each block.'
            : 'Your existing notes can become editable teaching blocks without deleting the original notes.'),
        ]),
        !current ? h('div', { class: 'guide-teach-convert' }, [
          h('p', 'Switch this stop to Teaching Blocks. Your existing bullet notes are copied into explanation blocks and kept as a backup.'),
          h('button', { type: 'button', class: 'card-primary-button', onClick: activateBlocks },
            'Enable Teaching Blocks'),
        ]) : [
          h('div', { class: 'guide-teach-create' }, [
            h('label', { class: 'guide-teach-field' }, [
              h('span', 'New block type'),
              h('select', { value: kind.value, onChange: (event: Event) =>
                { kind.value = inputValue(event) as TeachingBlockKind; } },
                TEACHING_BLOCK_KINDS.map(item => h('option', { key: item.kind, value: item.kind }, item.label))),
            ]),
            h('button', { type: 'button', class: 'card-primary-button',
              disabled: blocks.length >= MAX_TEACHING_BLOCKS, onClick: addBlock }, '+ Add block'),
          ]),
          h('p', { class: 'guide-teach-hint' },
            TEACHING_BLOCK_KINDS.find(item => item.kind === kind.value)?.help ?? ''),
          h('button', { type: 'button', class: 'quiet-button guide-teach-preview-launch',
            onClick: () => { previewAnswers.value = {}; preview.value = true; } }, 'Preview entire lesson'),
          blocks.length ? h('ol', { class: 'guide-teach-outline', 'aria-label': 'Lesson outline' }, blocks.map((block, index) =>
            h('li', { key: block.id, class: ['guide-teach-outline-row', { 'is-selected': selectedId.value === block.id }] }, [
              h('div', { class: 'guide-teach-outline-label' }, [
                h('span', { class: 'guide-teach-outline-kind' }, block.kind),
                h('strong', renderTeachingMath(block.title)),
              ]),
              h('div', { class: 'guide-teach-outline-actions' }, [
                h('button', { type: 'button', class: 'icon-button', disabled: index === 0,
                  'aria-label': 'Move ' + block.title + ' up', onClick: () => move(block.id, -1) }, '↑'),
                h('button', { type: 'button', class: 'icon-button', disabled: index === blocks.length - 1,
                  'aria-label': 'Move ' + block.title + ' down', onClick: () => move(block.id, 1) }, '↓'),
                h('button', { type: 'button', class: 'icon-button guide-teach-edit-button',
                  title: 'Edit ' + block.title, 'aria-label': 'Edit ' + block.title,
                  onClick: () => startEdit(block) }, [h(Icon, { name: 'pencil' })]),
                h('button', { type: 'button', class: 'icon-button',
                  'aria-label': 'Remove ' + block.title, onClick: () => remove(block.id) }, '×'),
              ]),
              deleteId.value === block.id ? h('div', { class: 'guide-teach-delete-confirm' }, [
                h('span', 'Delete this block?'),
                h('button', { type: 'button', class: 'quiet-button', onClick: () => remove(block.id) }, 'Delete'),
                h('button', { type: 'button', class: 'quiet-button', onClick: () => { deleteId.value = null; } }, 'Cancel'),
              ]) : null,
            ]))) : h('p', { class: 'guide-teach-empty' }, 'No blocks yet. Add one to begin your lesson.'),
          h('p', { class: 'guide-teach-hint' },
            'Select a block above to edit it in a spacious window. Preview the entire lesson separately.'),
          editing.value && selected && draft.value?.id === selected.id
            ? h(PopupDialog, {
              key: 'edit-' + selected.id,
              class: 'guide-teach-edit-dialog',
              title: 'Edit ' + selected.kind + ' block',
              headingId: 'guide-teach-modal-heading', width: 1220, onClose: cancelEdit,
            }, {
              default: () => h('div', { class: 'guide-teach-edit-workspace' }, [
                h('div', { class: 'guide-teach-edit-toolbar' }, [
                  h('p', { class: 'guide-teach-modal-intro' },
                    'Long fields support Markdown and LaTeX; titles and short labels support LaTeX. Preview updates live. Only Save block changes the stored lesson.'),
                  h('div', { class: 'guide-teach-view-switch', role: 'group', 'aria-label': 'Teaching block editor layout' },
                    ([
                      ['edit', 'Edit'],
                      ['preview', 'Preview'],
                      ['both', 'Both'],
                    ] as const).map(([value, label]) => h('button', {
                      key: value, type: 'button',
                      class: ['quiet-button', { 'is-active': editorView.value === value }],
                      'aria-pressed': editorView.value === value,
                      onClick: () => { editorView.value = value; },
                    }, label))),
                ]),
                h('div', {
                  class: ['guide-teach-edit-panes', 'is-' + editorView.value],
                }, [
                  editorView.value !== 'preview' ? h('section', {
                    class: 'guide-teach-edit-pane guide-teach-edit-fields',
                    'aria-label': 'Teaching block fields',
                  }, [
                    h('div', { class: 'guide-teach-form', key: selected.id }, fields(draft.value!)),
                  ]) : null,
                  editorView.value !== 'edit' ? h('section', {
                    class: 'guide-teach-edit-pane guide-teach-live-preview',
                    'aria-label': 'Live teaching block preview',
                  }, [
                    h('p', { class: 'guide-teach-preview-label' }, 'Live preview'),
                    h(TeachingLessonView, {
                      lesson: { version: 1, blocks: [draft.value!] },
                      responses: editPreviewAnswers.value,
                      onAnswer: (id: string, response: string) => {
                        editPreviewAnswers.value = { ...editPreviewAnswers.value, [id]: response };
                      },
                    }),
                  ]) : null,
                ]),
                h('footer', { class: 'guide-teach-dialog-footer' }, [
                  error.value ? h('p', { class: 'guide-teach-error', role: 'alert' }, error.value) : null,
                  h('div', { class: 'guide-teach-form-actions' }, [
                    h('button', { type: 'button', class: 'card-primary-button', onClick: saveBlock }, 'Save block'),
                    h('button', { type: 'button', class: 'quiet-button', onClick: cancelEdit }, 'Cancel changes'),
                  ]),
                ]),
              ]),
            }) : null,
          preview.value ? h(PopupDialog, {
            key: 'lesson-preview', class: 'guide-teach-lesson-preview-dialog', title: 'Lesson preview: ' + props.topic.title,
            headingId: 'guide-teach-preview-heading', width: 1060,
            onClose: () => { preview.value = false; },
          }, {
            default: () => h('div', { class: 'guide-teach-preview guide-teach-modal-content' }, [
              h('p', { class: 'guide-teach-modal-intro' },
                'This is the learner view. Your choices here are just a preview and are not saved as study progress.'),
              h(TeachingLessonView, { lesson: current, responses: previewAnswers.value,
                onAnswer: (id: string, response: string) =>
                  { previewAnswers.value = { ...previewAnswers.value, [id]: response }; } }),
            ]),
          }) : null,
        ],
      ]);
    };
  },
});
