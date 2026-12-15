import type { WordSearchItem } from './library-model.ts';
import type { Puzzle } from './puzzle-model.ts';
import { inputValue } from '../../../core/browser/dom.ts';
import { Icon } from '../../../components/icon.ts';
import { MAX_NAME_LENGTH } from './library-model.ts';
import {
  DIFFICULTIES, GRID_SIZES, MAX_HINT_LENGTH, MAX_INSTRUCTIONS_LENGTH, MAX_WORD_INPUT_LENGTH,
  MAX_WORDS, MAX_LAYOUT_WORDS, DEFAULT_LAYOUT_MIN_WORDS, DEFAULT_LAYOUT_MAX_WORDS, MIN_WORDS,
  STUDY_MODES, parseWords, validatePuzzle,
} from './puzzle-model.ts';

import { defineComponent, type PropType, computed, h, nextTick, onMounted, ref } from 'vue';

export const PuzzleForm = defineComponent({
  name: 'PuzzleForm',
  props: {
    item: { type: Object as PropType<WordSearchItem>, default: null },
    destination: { type: String, required: true },
    save: { type: Function as PropType<(name: string, puzzle: Puzzle) => void>, required: true },
  },
  emits: { 'cancel': () => true },
  setup(props, { emit }) {
    const name = ref(props.item?.name ?? '');
    const wordsText = ref(props.item?.puzzle?.words.join('\n') ?? '');
    const size = ref<number>(props.item?.puzzle?.size ?? 15);
    const difficulty = ref(props.item?.puzzle?.difficulty ?? 'medium');
    const selectionMode = ref<'all' | 'random'>(props.item?.puzzle?.selection ? 'random' : 'all');
    const selectionMin = ref(props.item?.puzzle?.selection?.min ?? DEFAULT_LAYOUT_MIN_WORDS);
    const selectionMax = ref(props.item?.puzzle?.selection?.max ?? DEFAULT_LAYOUT_MAX_WORDS);
    const instructions = ref(props.item?.puzzle?.instructions ?? '');
    const studyMode = ref(props.item?.puzzle?.studyMode ?? 'words');
    const hints = ref({ ...(props.item?.puzzle?.hints ?? {}) });
    const error = ref('');
    const titleInput = ref<HTMLInputElement | null>(null);
    const errorBox = ref<HTMLElement | null>(null);
    const parsed = computed(() => parseWords(wordsText.value));
    onMounted(() => titleInput.value?.focus());

    async function submit(event: Event) {
      event.preventDefault();
      error.value = '';
      try {
        if (!name.value.trim()) throw new Error('Give your word search a title.');
        if (parsed.value.error) throw new Error(parsed.value.error);
        const savedHints = Object.fromEntries(parsed.value.words
          .filter((word) => hints.value[word]?.trim())
          .map((word) => [word, hints.value[word].trim()]));
        const puzzle = {
          words: [...parsed.value.words], size: size.value,
          difficulty: difficulty.value, instructions: instructions.value.trim(),
          studyMode: studyMode.value, hints: savedHints,
          ...(selectionMode.value === 'random'
            ? { selection: { min: selectionMin.value, max: selectionMax.value } } : {}),
        };
        validatePuzzle(puzzle);
        props.save(name.value, puzzle);
      } catch (problem) {
        error.value = problem instanceof Error ? problem.message : String(problem);
        await nextTick();
        errorBox.value?.focus();
      }
    }

    return () => h('form', { class: 'word-search-form', onSubmit: submit }, [
      h('header', { class: 'word-search-form-intro' }, [
        h('p', { class: 'word-search-eyebrow' }, props.item ? 'Puzzle settings' : 'Make it your own'),
        h('h2', props.item ? 'Edit word search' : 'New word search'),
        h('p', `Saved in ${props.destination}. Add your words and choose how challenging the puzzle should be.`),
      ]),
      h('div', { class: 'word-search-field' }, [
        h('label', { for: 'puzzle-title' }, 'Title'),
        h('input', {
          ref: titleInput, id: 'puzzle-title', required: true, maxlength: MAX_NAME_LENGTH,
          placeholder: 'e.g. A walk in the woods', value: name.value,
          onInput: (event: Event) => { name.value = inputValue(event); },
        }),
      ]),
      h('div', { class: 'word-search-form-columns' }, [
        h('div', { class: 'word-search-field' }, [
          h('label', { for: 'puzzle-words' }, 'Word pool'),
          h('p', { id: 'puzzle-words-help', class: 'word-search-help' },
            `Add ${MIN_WORDS}–${MAX_WORDS} unique words, one per line or separated by commas. Select All words for a fixed board (up to ${MAX_LAYOUT_WORDS}), or Random selection for a larger pool. English letters A–Z; spaces, hyphens, and apostrophes are removed.`),
          h('textarea', {
            id: 'puzzle-words', rows: 10, required: true, maxlength: MAX_WORD_INPUT_LENGTH,
            placeholder: 'FOREST\nRIVER\nWILLOW', value: wordsText.value, spellcheck: false,
            'aria-describedby': 'puzzle-words-help puzzle-word-count',
            onInput: (event: Event) => { wordsText.value = inputValue(event); },
          }),
          h('p', { id: 'puzzle-word-count', class: 'word-search-help', role: 'status' },
            `${parsed.value.words.length} / ${MAX_WORDS} unique words${parsed.value.duplicates ? ` · ${parsed.value.duplicates} duplicate entries combined` : ''}`),
          parsed.value.error ? h('p', { class: 'word-search-error' }, parsed.value.error) : null,
        ]),
        h('div', { class: 'word-search-options' }, [
          h('fieldset', { class: 'word-search-difficulty word-search-selection-settings' }, [
            h('legend', 'Words per layout'),
            ...([
              { mode: 'all' as const, title: 'Use all words', description: `Every layout uses the whole list (maximum ${MAX_LAYOUT_WORDS} words).` },
              { mode: 'random' as const, title: 'Random selection', description: 'Each new grid draws a fresh sample from the pool.' },
            ]).map((choice) => h('label', {
              class: ['word-search-difficulty-choice', { 'is-selected': selectionMode.value === choice.mode }],
            }, [
              h('input', {
                type: 'radio', name: 'puzzle-selection-mode', value: choice.mode,
                checked: selectionMode.value === choice.mode,
                onChange: () => {
                  selectionMode.value = choice.mode;
                  if (choice.mode === 'random' && parsed.value.words.length >= MIN_WORDS) {
                    const available = Math.min(MAX_LAYOUT_WORDS, parsed.value.words.length);
                    selectionMin.value = Math.min(selectionMin.value, available);
                    selectionMax.value = Math.min(selectionMax.value, available);
                  }
                },
              }),
              h('span', [h('strong', choice.title), h('span', { class: 'word-search-help' }, choice.description)]),
            ])),
            selectionMode.value === 'random' ? h('div', { class: 'word-search-selection-range' }, [
              ...([
                { key: 'min', title: 'Minimum', value: selectionMin },
                { key: 'max', title: 'Maximum', value: selectionMax },
              ] as const).map((field) => h('label', { key: field.key }, [
                h('span', field.title),
                h('input', {
                  type: 'number', min: MIN_WORDS,
                  max: Math.min(MAX_LAYOUT_WORDS, parsed.value.words.length),
                  step: 1, required: true, value: field.value.value,
                  onInput: (event: Event) => {
                    field.value.value = Number(inputValue(event));
                  },
                }),
              ])),
              h('p', { class: 'word-search-help' },
                `Each board uses ${selectionMin.value === selectionMax.value ? selectionMin.value : `${selectionMin.value}–${selectionMax.value}`} randomly chosen words. Minimum and maximum can be equal.`),
            ]) : null,
          ]),
          h('div', { class: 'word-search-field' }, [
            h('label', { for: 'puzzle-size' }, 'Grid size'),
            h('select', {
              id: 'puzzle-size', value: size.value,
              onChange: (event: Event) => { size.value = Number(inputValue(event)); },
            }, GRID_SIZES.map((value) => h('option', { value }, `${value} × ${value}`))),
            h('p', { class: 'word-search-help' }, 'Choose a grid at least as wide as your longest word.'),
          ]),
          h('fieldset', { class: 'word-search-difficulty' }, [
            h('legend', 'Difficulty'),
            ...DIFFICULTIES.map((choice) => h('label', {
              class: ['word-search-difficulty-choice', { 'is-selected': difficulty.value === choice.value }],
            }, [
              h('input', {
                type: 'radio', name: 'puzzle-difficulty', value: choice.value,
                checked: difficulty.value === choice.value,
                onChange: () => { difficulty.value = choice.value; },
              }),
              h('span', [h('strong', choice.label), h('span', { class: 'word-search-help' }, choice.description)]),
            ])),
          ]),
        ]),
      ]),
      parsed.value.words.length ? h('div', { class: 'word-search-word-preview' }, [
        h('h3', 'Word pool preview'),
        h('ul', { class: 'word-search-word-chips' }, parsed.value.words.slice(0, 80).map((word) =>
          h('li', { key: word, class: { 'is-too-long': word.length > size.value } }, [
            word, word.length > size.value ? h('span', ' · too long for this grid') : null,
          ]))),
        parsed.value.words.length > 80 ? h('p', { class: 'word-search-help' },
          `Showing first 80 of ${parsed.value.words.length} words.`) : null,
      ]) : null,
      h('fieldset', { class: 'word-search-study-mode' }, [
        h('legend', 'Study display'),
        h('p', { class: 'word-search-help' }, 'Choose whether the play sidebar gives away the answers or presents clue-style hints.'),
        ...STUDY_MODES.map((choice) => h('label', {
          class: ['word-search-study-choice', { 'is-selected': studyMode.value === choice.value }],
        }, [
          h('input', {
            type: 'radio', name: 'puzzle-study-mode', value: choice.value,
            checked: studyMode.value === choice.value,
            onChange: () => { studyMode.value = choice.value; },
          }),
          h('span', [h('strong', choice.label), h('span', { class: 'word-search-help' }, choice.description)]),
        ])),
      ]),
      studyMode.value === 'hints' && parsed.value.words.length ? h('section', {
        class: 'word-search-hint-editor', 'aria-labelledby': 'word-search-hint-heading',
      }, [
        h('h3', { id: 'word-search-hint-heading' }, 'Hints'),
        h('p', { class: 'word-search-help' }, 'Write a clue for every word in the pool. A random layout displays only the clues for its selected words.'),
        h('div', { class: 'word-search-hint-fields' }, parsed.value.words.map((word) => h('label', {
          key: word, class: 'word-search-hint-field',
        }, [
          h('span', word),
          h('textarea', {
            rows: 2, required: true, maxlength: MAX_HINT_LENGTH,
            placeholder: 'Describe this answer without naming it directly.',
            value: hints.value[word] ?? '',
            onInput: (event: Event) => { hints.value[word] = inputValue(event); },
          }),
        ]))),
      ]) : null,
      h('div', { class: 'word-search-field' }, [
        h('label', { for: 'puzzle-instructions' }, 'Instructions (optional)'),
        h('textarea', {
          id: 'puzzle-instructions', rows: 2, maxlength: MAX_INSTRUCTIONS_LENGTH,
          placeholder: 'e.g. Find the words you might spot on a nature walk.', value: instructions.value,
          onInput: (event: Event) => { instructions.value = inputValue(event); },
        }),
      ]),
      error.value ? h('p', {
        ref: errorBox, class: 'word-search-error', role: 'alert', tabindex: -1,
      }, error.value) : null,
      h('p', { class: 'word-search-help' }, props.item?.game
        ? 'Changing the word pool, layout selection, grid size, or difficulty starts a new board and clears progress. Title, instructions, study display, and hints keep the existing board.'
        : 'Your puzzle will be generated after saving. If the words cannot fit, try a larger grid or fewer words.'),
      h('div', { class: 'word-search-form-actions' }, [
        h('button', { type: 'button', class: 'quiet-button', onClick: () => emit('cancel') }, 'Cancel'),
        h('button', { type: 'submit', class: 'card-primary-button' }, [
          h(Icon, { name: props.item ? 'pencil' : 'plus' }), props.item ? 'Save changes' : 'Create word search',
        ]),
      ]),
    ]);
  },
});

export const PuzzleSummary = defineComponent({
  name: 'PuzzleSummary',
  props: { item: { type: Object as PropType<WordSearchItem>, required: true } },
  emits: { 'edit': () => true },
  setup(props, { emit }) {
    return () => {
      const puzzle = props.item.puzzle;
      return h('div', { class: 'word-search-puzzle-summary' }, [
        h('h3', puzzle ? 'Puzzle setup' : 'Add your puzzle details'),
        puzzle ? h('p', { class: 'word-search-help' },
          `${puzzle.words.length} pool words · ${puzzle.selection ? `${puzzle.selection.min}–${puzzle.selection.max} randomly per layout` : 'All words per layout'} · ${puzzle.size} × ${puzzle.size} grid · ${DIFFICULTIES.find(({ value }) => value === puzzle.difficulty)?.label} · ${(puzzle.studyMode ?? 'words') === 'hints' ? 'Hint study mode' : 'Word-list study mode'}`) : null,
        puzzle?.instructions ? h('p', { class: 'word-search-instructions' }, puzzle.instructions) : null,
        puzzle ? h('ul', { class: 'word-search-word-chips' },
          puzzle.words.slice(0, 80).map((word) => h('li', { key: word }, word))) : null,
        puzzle && puzzle.words.length > 80 ? h('p', { class: 'word-search-help' },
          `Showing first 80 of ${puzzle.words.length} pool words.`) : null,
        h('p', { class: 'word-search-help' }, puzzle
          ? 'Your word list and settings are saved.'
          : 'Choose words and settings to complete this word search.'),
        h('button', { type: 'button', class: 'quiet-button', onClick: () => emit('edit') },
          puzzle ? 'Edit word search' : 'Set up word search'),
      ]);
    };
  },
});
