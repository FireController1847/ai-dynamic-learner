import '../../../styles/library/index.css';
import '../../../styles/ai/prompt-exchange.css';
import './knowledge-check.css';
import './ai/creation.css';
import './knowledge-set.css';
import './import-knowledge-set.css';
import './review-motion.css';
import { EntryStatistics } from '../../../components/statistics/entry-statistics.ts';
import { useStatisticsVisits } from '../../../components/statistics/statistics-context.ts';
import type { KnowledgeCheck as FeatureModel, CheckTarget, LibraryItem } from './library-model.ts';
import type { IndexCards as IndexCardsModel } from '../../study/index-cards/tree-model.ts';
import type { KnowledgeCheckLibraryHandle } from './library.ts';
import { requestLeave } from '../../../core/browser/leave-guards.ts';
import { defaultSetOptions, validateSetOptions, type SetOptions } from './set-options.ts';
import { ReviewAiCreation } from './ai/creation.ts';
import type { ReviewAiImport } from './ai/import-format.ts';
import { questionsForSave } from './question-model.ts';
import { inputValue } from '../../../core/browser/dom.ts';
import { useLibrarySelection } from '../../../components/library/use-library-selection.ts';
import { libraryHome, focusLibraryDetail } from '../../../components/library/library-home.ts';
import { Icon } from '../../../components/icon.ts';
import { LibraryEmptyState } from '../../../components/library/library-empty-state.ts';
import { usePersistedPanelResize } from '../../../components/library/use-persisted-panel-resize.ts';
import { KnowledgeCheckLibrary } from './library.ts';
import { lazyComponent } from '../../../components/lazy-component.ts';
import type { DiscoveryPreset } from './discovery-catalog.ts';
import { createId } from '../../../core/ids.ts';
import { CheckBuilder } from './check-builder.ts';
import { ImportKnowledgeSet } from './import-knowledge-set.ts';
import { createQuestion, type Question } from './question-model.ts';
import { KnowledgeSet } from './knowledge-set.ts';
import { canMove, deleteItem, findItem, groupOptions, moveItem, insertCheck } from './library-model.ts';

import { addTutorialActionListener, type TutorialCleanup, type TutorialRequest } from '../../../../packages/tips/src/index.ts';

import {
  defineComponent, type PropType, computed, h, nextTick, onBeforeUnmount, onDeactivated, onMounted, ref,
} from 'vue';

const ReviewDiscovery = lazyComponent(() => import(/* webpackChunkName: "review-discovery" */ './discovery.ts').then(module => module.ReviewDiscovery));

type SetupTarget = CheckTarget;

const MIN_LIBRARY_WIDTH = 248;
const LIBRARY_WIDTH_KEY = 'dynamic-learner.ui.knowledge-check.library-width';
export const KnowledgeCheck = defineComponent({
  name: 'KnowledgeCheck',
  props: {
    title: { type: String, required: true },
    model: { type: Object as PropType<FeatureModel>, required: true },
    indexCards: { type: Object as PropType<IndexCardsModel>, required: true },
  },
  setup(props) {
    const setupTarget = ref<SetupTarget | null>(null);
    const importTarget = ref<SetupTarget | null>(null);
    const aiTarget = ref<SetupTarget | null>(null);
    const discoveryOpen = ref(false);
    onDeactivated(() => { aiTarget.value = null; });
    const { selectedId, recentItem, remember } = useLibrarySelection({
      app: 'knowledge-check',
      lookup: (id) => findItem(props.model.items, id)?.item ?? null,
      enabled: () => !setupTarget.value && !importTarget.value && !aiTarget.value,
      onHome: () => { discoveryOpen.value = false; if (libraryOverlay.value) libraryCollapsed.value = true; },
    });
    const setupVersion = ref(0);
    const workspaceHeading = ref<HTMLElement | null>(null);
    const overlayQuery = window.matchMedia('(max-width: 700px), (max-width: 1100px) and (pointer: coarse)');
    const libraryOverlay = ref(overlayQuery.matches);
    const libraryCollapsed = ref(overlayQuery.matches);
    const layout = ref<HTMLElement | null>(null);
    const library = ref<KnowledgeCheckLibraryHandle | null>(null);
    const showLibraryButton = ref<HTMLButtonElement | null>(null);
    const message = ref('');
    const tutorialBuilderId = ref<string | null>(null);
    const tutorialSetId = ref<string | null>(null);
    let removeTipsActionListener: (() => void) | null = null;

    function createTutorialQuestions(): Question[] {
      const multipleChoice = createQuestion('multiple-choice');
      multipleChoice.prompt = 'Which planet do we live on?';
      multipleChoice.choices = ['Earth', 'Mars', 'Venus', 'Jupiter'];
      multipleChoice.answer = 'Earth';
      multipleChoice.explanation = 'We live on Earth.';

      const trueFalse = createQuestion('true-false');
      trueFalse.prompt = 'The Sun is a star.';
      trueFalse.answer = 'True';
      trueFalse.explanation = 'The Sun is a star at the center of our solar system.';

      const shortAnswer = createQuestion('short-answer');
      shortAnswer.prompt = 'How many days are in a week?';
      shortAnswer.answer = '7';
      shortAnswer.explanation = 'There are seven days in a week.';

      return [multipleChoice, trueFalse, shortAnswer];
    }

    async function prepareTipsAction(action: string): Promise<TutorialCleanup> {
      const supported = ['builder', 'mode', 'study', 'quiz', 'test'];
      if (!supported.includes(action)) throw new Error('Unknown Review tutorial action.');

      if (!requestLeave()) throw new Error('The active session was kept open.');
      const previousSelectedId = selectedId.value;
      const previousDiscoveryOpen = discoveryOpen.value;
      const previousSetupTarget = setupTarget.value;
      const previousLibraryCollapsed = libraryCollapsed.value;
      const item = insertCheck(
        props.model.items,
        { parentId: null, parentName: 'Top level' },
        'Practice knowledge set',
        createTutorialQuestions(),
      );

      if (action !== 'mode') {
        item.mode = action === 'builder' ? 'study' : action as 'study' | 'quiz' | 'test';
      }
      const previousTutorialBuilderId = tutorialBuilderId.value;
      const previousTutorialSetId = tutorialSetId.value;
      tutorialSetId.value = item.id;
      tutorialBuilderId.value = action === 'builder' ? item.id : null;

      setupTarget.value = null;
      importTarget.value = null;
      discoveryOpen.value = false;
      selectedId.value = item.id;
      library.value?.reveal(item.id);
      if (libraryOverlay.value) libraryCollapsed.value = true;
      message.value = '';

      await nextTick();

      return () => {
        tutorialSetId.value = previousTutorialSetId;
        tutorialBuilderId.value = previousTutorialBuilderId;
        deleteItem(props.model.items, item.id);
        setupTarget.value = previousSetupTarget;
        const restoredId = previousSelectedId && findItem(props.model.items, previousSelectedId)
          ? previousSelectedId
          : null;
        selectedId.value = restoredId;
        discoveryOpen.value = previousDiscoveryOpen && !restoredId;
        libraryCollapsed.value = previousLibraryCollapsed;
        if (restoredId) library.value?.reveal(restoredId);
        message.value = '';
      };
    }

    function handleTipsAction(event: CustomEvent<TutorialRequest>) {
      const detail = event.detail;
      if (detail?.featureId !== 'knowledge-check') return;
      detail.handled = true;
      prepareTipsAction(detail.action).then(detail.resolve, detail.reject);
    }

    const {
      width: libraryWidth,
      resizing: libraryResizing,
      maxWidth: maxLibraryWidth,
      currentWidth: currentLibraryWidth,
      resetWidth: resetLibraryWidth,
      beginResize: beginLibraryResize,
      resizeFromPointer: resizeLibraryFromPointer,
      endResize: endLibraryResize,
      resizeFromKeyboard: resizeLibraryFromKeyboard,
    } = usePersistedPanelResize({
      preferenceKey: LIBRARY_WIDTH_KEY,
      container: layout,
      panelSelector: '.directory-panel',
      minWidth: MIN_LIBRARY_WIDTH,
      maxWidth: 640,
      minRemainingWidth: 320,
      fallbackWidth: 280,
      disabled: () => libraryOverlay.value || libraryCollapsed.value,
    });

    const selection = computed(() => findItem(props.model.items, selectedId.value));
    const landingActive = computed(() => !selection.value && !setupTarget.value && !importTarget.value && !aiTarget.value);
    const homeActive = computed(() => landingActive.value && !discoveryOpen.value);
    const discoveryActive = computed(() => landingActive.value && discoveryOpen.value);
    useStatisticsVisits('knowledge-check', () => selection.value?.item.id ?? null, () => setupTarget.value === null && importTarget.value === null && aiTarget.value === null && selection.value?.item.id !== tutorialSetId.value);

    function updateLibraryLayout(event: MediaQueryListEvent) {
      libraryOverlay.value = event.matches;
      libraryResizing.value = false;
      if (event.matches) libraryCollapsed.value = true;
    }

    overlayQuery.addEventListener('change', updateLibraryLayout);
    onMounted(() => {
      removeTipsActionListener = addTutorialActionListener(handleTipsAction);
    });
    onBeforeUnmount(() => {
      removeTipsActionListener?.();
      removeTipsActionListener = null;
      overlayQuery.removeEventListener('change', updateLibraryLayout);
    });

    async function setLibraryCollapsed(collapsed: boolean) {
      libraryCollapsed.value = collapsed;
      await nextTick();
      if (collapsed) showLibraryButton.value?.focus();
      else library.value?.focusToggle();
    }

    function selectItem(id: string | null) {
      if ((id !== selectedId.value || discoveryOpen.value || setupTarget.value || importTarget.value || aiTarget.value) && !requestLeave()) return false;
      discoveryOpen.value = false;
      selectedId.value = id;
      remember(id);
      setupTarget.value = null;
      importTarget.value = null;
      aiTarget.value = null;
      message.value = '';
      return true;
    }

    function openDiscovery() {
      if (!discoveryActive.value && !selectItem(null)) return;
      discoveryOpen.value = true;
      if (libraryOverlay.value) libraryCollapsed.value = true;
      focusLibraryDetail(layout.value, '.knowledge-check-detail');
    }

    function addDiscoveryPreset(preset: DiscoveryPreset) {
      const questions = questionsForSave(preset.createQuestions()).map(question => {
        const copy = { ...question, id: createId() };
        delete copy.shownCount;
        return copy;
      });
      if (!questions.length) throw new Error('This preset contains no questions.');
      const item = insertCheck(props.model.items, { parentId: null, parentName: 'Top level' },
        preset.title, questions, { ...defaultSetOptions(), description: preset.description, ...preset.options });
      library.value?.reveal(item.id);
    }

    function returnToRecentItem(id: string) {
      if (!selectItem(id)) return;
      library.value?.reveal(id);
      if (libraryOverlay.value) libraryCollapsed.value = true;
      focusLibraryDetail(layout.value, '.knowledge-check-detail');
    }

    function openNewKnowledgeCheck(target: SetupTarget) {
      if (!requestLeave()) return;
      aiTarget.value = null;
      importTarget.value = null;
      setupTarget.value = target;
      setupVersion.value += 1;
      message.value = '';
      if (libraryOverlay.value) libraryCollapsed.value = true;
    }

    function openImportKnowledgeCheck(target: SetupTarget) {
      if (!requestLeave()) return;
      aiTarget.value = null;
      setupTarget.value = null;
      importTarget.value = target;
      message.value = '';
      if (libraryOverlay.value) libraryCollapsed.value = true;
    }

    function openAiCreation(target: SetupTarget) {
      if (!requestLeave()) return;
      setupTarget.value = null;
      importTarget.value = null;
      aiTarget.value = target;
      message.value = '';
      if (libraryOverlay.value) libraryCollapsed.value = true;
    }

    async function cancelAiCreation() {
      aiTarget.value = null;
      message.value = '';
      await nextTick();
      if (workspaceHeading.value) workspaceHeading.value.focus();
      else if (libraryCollapsed.value) showLibraryButton.value?.focus();
      else library.value?.focusAiCreation();
    }

    function completeAiCreation(value: ReviewAiImport) {
      if (!aiTarget.value) return;
      try {
        const item = insertCheck(props.model.items, aiTarget.value, value.title, questionsForSave(value.questions),
          { ...defaultSetOptions(), description: value.description });
        if (value.sourceUnits?.length) item.sourceUnits = value.sourceUnits;
        discoveryOpen.value = false;
        selectedId.value = item.id; remember(item.id);
        aiTarget.value = null;
        library.value?.reveal(item.id);
        message.value = `Created ${item.name} with ${item.questions.length} items.`;
        nextTick(() => workspaceHeading.value?.focus());
      } catch (error) { message.value = error instanceof Error ? error.message : String(error); }
    }

    async function cancelSetup() {
      setupTarget.value = null;
      await nextTick();
      if (workspaceHeading.value) workspaceHeading.value.focus();
      else if (libraryCollapsed.value) showLibraryButton.value?.focus();
      else library.value?.focusNewKnowledgeCheck();
    }

    async function cancelImport() {
      importTarget.value = null;
      await nextTick();
      if (workspaceHeading.value) workspaceHeading.value.focus();
      else if (libraryCollapsed.value) showLibraryButton.value?.focus();
      else library.value?.focusImportKnowledgeCheck();
    }

    function completeImport(name: string, questions: Question[]) {
      if (!importTarget.value) return;
      try {
        const item = insertCheck(props.model.items, importTarget.value, name, questions);
        discoveryOpen.value = false;
        selectedId.value = item.id; remember(item.id);
        importTarget.value = null;
        library.value?.reveal(item.id);
        message.value = `Imported ${item.name} with ${item.questions.length} ${item.questions.length === 1 ? 'question' : 'questions'}.`;
        nextTick(() => workspaceHeading.value?.focus());
      } catch (error) {
        message.value = error instanceof Error ? error.message : String(error);
      }
    }

    function completeSetup(name: string, questions: Question[], options: SetOptions) {
      if (!setupTarget.value) return;
      try {
        validateSetOptions(options);
        const item = insertCheck(props.model.items, setupTarget.value, name, questionsForSave(questions), options);
        discoveryOpen.value = false;
        selectedId.value = item.id; remember(item.id);
        setupTarget.value = null;
        library.value?.reveal(item.id);
        message.value = `Created ${item.name}.`;
        nextTick(() => workspaceHeading.value?.focus());
      } catch (error) {
        message.value = error instanceof Error ? error.message : String(error);
      }
    }

    function moveToGroup(event: Event) {
      if (!selectedId.value || !selection.value) return;
      const targetId = inputValue(event) || null;
      if (moveItem(props.model.items, selectedId.value, targetId, 'inside')) {
        library.value?.reveal(selectedId.value);
        message.value = `Moved ${selection.value.item.name}.`;
      }
    }

    function reorder(offset: number) {
      if (!selection.value) return;
      const { siblings, index, item } = selection.value;
      const neighbor = siblings[index + offset];
      if (neighbor && moveItem(
        props.model.items,
        item.id,
        neighbor.id,
        offset < 0 ? 'before' : 'after',
      )) {
        message.value = `Moved ${item.name} ${offset < 0 ? 'up' : 'down'}.`;
      }
    }

    function organizationControls(item: LibraryItem) {
      if (!selection.value) return null;
      return h('details', {
        key: `organization-${item.id}`,
        class: ['knowledge-check-organization', { 'library-group-organization': item.kind === 'group' }],
        open: item.kind === 'group',
      }, [
        h('summary', { class: 'organization-summary' }, 'Location and order'),
        item.kind === 'group' ? h(EntryStatistics, { app: 'knowledge-check', id: item.id }) : null,
        h('div', { class: 'knowledge-check-location' }, [
          h('label', { for: 'knowledge-check-parent' }, 'Move to group'),
          h('select', {
            id: 'knowledge-check-parent',
            value: selection.value.parentId ?? '',
            onChange: moveToGroup,
          }, [
            h('option', { value: '' }, 'Top level'),
            ...groupOptions(props.model.items, selectedId.value).map((group) => h('option', {
              key: group.id,
              value: group.id,
              disabled: !canMove(props.model.items, item.id, group.id, 'inside'),
            }, group.label)),
          ]),
        ]),
        h('div', { class: 'knowledge-check-order-actions' }, [
          h('button', {
            type: 'button',
            class: 'quiet-button',
            disabled: selection.value.index === 0,
            onClick: () => reorder(-1),
          }, 'Move up'),
          h('button', {
            type: 'button',
            class: 'quiet-button',
            disabled: selection.value.index === selection.value.siblings.length - 1,
            onClick: () => reorder(1),
          }, 'Move down'),
        ]),
      ]);
    }

    async function createHomeGroup() {
      // Inline group naming lives in the library, so make it visible first.
      libraryCollapsed.value = false;
      await nextTick();
      library.value?.createGroup();
    }

    function splashScreen() {
      const target: SetupTarget = { parentId: null, parentName: 'Top level', selectedId: null };
      const actions = [
        { icon: 'ai', label: 'Create with AI', description: 'Generate a knowledge set from your study materials.', run: () => openAiCreation(target) },
        { icon: 'upload', label: 'Import knowledge set', description: 'Build a set from material in your other apps.', run: () => openImportKnowledgeCheck(target) },
        { icon: 'checklist', label: 'New knowledge set', description: 'Write your own questions and answers.', run: () => openNewKnowledgeCheck(target) },
        { icon: 'folder', label: 'New group', description: 'Organize knowledge sets into groups.', run: createHomeGroup },
      ];
      return h('section', {
        class: 'knowledge-check-detail',
        'aria-label': 'Home',
        inert: libraryOverlay.value && !libraryCollapsed.value,
      }, [
        libraryHome({ title: 'Review', description: 'Create a knowledge set to study, quiz yourself, or take a test.', actions,
          recent: recentItem.value, onReturn: returnToRecentItem, headingRef: workspaceHeading }),
        h('p', { class: 'visually-hidden', role: 'status' }, message.value),
      ]);
    }

    function detail() {
      if (aiTarget.value) return h('section', {
        class: 'knowledge-check-detail', 'data-ai-scroll-region': '', 'aria-label': 'Create knowledge set with AI',
        inert: libraryOverlay.value && !libraryCollapsed.value,
      }, [
        h(ReviewAiCreation, { destination: aiTarget.value.parentName, onCancel: cancelAiCreation, onCreate: completeAiCreation }),
        message.value ? h('p', { class: 'knowledge-check-placeholder', role: 'alert' }, message.value) : null,
      ]);
      if (importTarget.value) {
        return h('section', {
          class: 'knowledge-check-detail',
          'aria-label': 'Import knowledge set',
          inert: libraryOverlay.value && !libraryCollapsed.value,
        }, [
          h(ImportKnowledgeSet, {
            destination: importTarget.value.parentName,
            indexCards: props.indexCards,
            onBack: cancelImport,
            onCreate: completeImport,
          }),
        ]);
      }

      if (setupTarget.value) {
        return h('section', {
          class: 'knowledge-check-detail',
          'aria-label': 'Review setup',
          inert: libraryOverlay.value && !libraryCollapsed.value,
        }, [
          h(CheckBuilder, {
            key: setupVersion.value,
            destination: setupTarget.value.parentName,
            onSave: completeSetup,
            onCancel: cancelSetup,
          }),
          message.value ? h('p', { class: 'knowledge-check-placeholder', role: 'status' }, message.value) : null,
        ]);
      }

      const item = selection.value?.item;
      if (!item) return discoveryOpen.value ? h('section', {
        class: 'knowledge-check-detail is-discovery', 'aria-label': 'Discovery',
        inert: libraryOverlay.value && !libraryCollapsed.value,
      }, [h(ReviewDiscovery, { addPreset: addDiscoveryPreset })]) : splashScreen();
      if (item.kind === 'group') {
        return h('section', {
          class: 'knowledge-check-detail',
          'aria-label': 'Selected group',
          tabindex: -1,
          inert: libraryOverlay.value && !libraryCollapsed.value,
        }, [
          h(LibraryEmptyState, {
            class: 'has-organization',
            icon: 'checklist',
            title: item.name,
            description: 'Create a knowledge set in this group, or select one from the Library.',
            actionLabel: 'New knowledge set',
            secondaryActionLabel: 'Import knowledge set',
            onCreate: () => openNewKnowledgeCheck({ parentId: item.id, parentName: item.name }),
            onSecondary: () => openImportKnowledgeCheck({ parentId: item.id, parentName: item.name }),
          }),
          organizationControls(item),
          h('p', { class: 'visually-hidden', role: 'status' }, message.value),
        ]);
      }

      return h('section', {
        class: 'knowledge-check-detail is-check',
        inert: libraryOverlay.value && !libraryCollapsed.value,
        'aria-label': 'Selected knowledge set',
      }, [
        h(KnowledgeSet, { key: item.id, item, initialBuilder: item.id === tutorialBuilderId.value,
          statisticsEnabled: item.id !== tutorialSetId.value,
          initialMode: item.id === tutorialSetId.value ? item.mode ?? null : null }, {
          heading: () => h('h2', { ref: workspaceHeading, tabindex: -1 }, item.name),
        }),
        organizationControls(item),
        h('p', { class: 'visually-hidden', role: 'status' }, message.value),
      ]);
    }

    return () => h('section', {
      class: 'knowledge-check-page',
      'aria-label': props.title,
      onKeydown: (event: KeyboardEvent) => {
        if (event.key === 'Escape' && libraryOverlay.value && !libraryCollapsed.value &&
            !(event.target instanceof Element && event.target.closest('dialog'))) {
          event.preventDefault();
          setLibraryCollapsed(true);
        }
      },
    }, [
      h('div', {
        ref: layout,
        class: ['library-layout', {
          'library-collapsed': libraryCollapsed.value,
          'library-resizing': libraryResizing.value,
        }],
        style: libraryWidth.value === null ? null : {
          '--library-width': `${libraryWidth.value}px`,
        },
      }, [
        libraryCollapsed.value ? h('button', {
          ref: showLibraryButton,
          type: 'button',
          class: 'icon-button library-floating-toggle',
          title: 'Show library',
          'aria-label': 'Show library',
          'aria-expanded': false,
          'aria-controls': 'knowledge-check-library',
          onClick: () => setLibraryCollapsed(false),
        }, [h(Icon, { name: 'panel-open' })]) : null,
        libraryOverlay.value && !libraryCollapsed.value ? h('button', {
          type: 'button',
          class: 'library-scrim',
          'aria-label': 'Close library',
          onClick: () => setLibraryCollapsed(true),
        }) : null,
        h(KnowledgeCheckLibrary, {
          beforeChange: requestLeave,
          ref: library,
          items: props.model.items,
          selectedId: selectedId.value,
          homeActive: homeActive.value,
          discoveryActive: discoveryActive.value,
          onDiscovery: openDiscovery,
          collapsed: libraryCollapsed.value,
          onToggleLibrary: () => setLibraryCollapsed(true),
          onSelect: selectItem,
          onOpenItem: () => {
            if (!libraryOverlay.value) return;
            libraryCollapsed.value = true;
            nextTick(() => (workspaceHeading.value ?? showLibraryButton.value)?.focus({ preventScroll: true }));
          },
          onNewCheck: openNewKnowledgeCheck,
          onImportCheck: openImportKnowledgeCheck,
          onAiCheck: openAiCreation,
        }),
        !libraryOverlay.value && !libraryCollapsed.value ? h('div', {
          class: 'library-resizer',
          role: 'separator',
          tabindex: 0,
          'aria-label': 'Resize library',
          'aria-orientation': 'vertical',
          'aria-valuemin': MIN_LIBRARY_WIDTH,
          'aria-valuemax': maxLibraryWidth(),
          'aria-valuenow': Math.round(currentLibraryWidth()),
          onPointerdown: beginLibraryResize,
          onPointermove: resizeLibraryFromPointer,
          onPointerup: endLibraryResize,
          onPointercancel: endLibraryResize,
          onKeydown: resizeLibraryFromKeyboard,
          onDblclick: resetLibraryWidth,
        }) : null,
        detail(),
      ]),
    ]);
  },
});
