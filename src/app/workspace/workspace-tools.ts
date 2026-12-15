import { countChecks, countItems as countKnowledgeCheckItems } from '../../features/master/review/library-model.ts';
import type { Workspace, WorkspaceController } from './workspace.ts';
import { requestLeave } from '../../core/browser/leave-guards.ts';
import { inputValue } from '../../core/browser/dom.ts';
import { Icon } from '../../components/icon.ts';
import { DeleteConfirmation } from '../../components/dialogs/delete-confirmation.ts';
import { countDocuments, countItems as countNotebookItems } from '../../features/work/notebook/library-model.ts';
import { countCards, countItems as countIndexCardItems } from '../../features/study/index-cards/tree-model.ts';
import {
  countItems as countWordSearchItems,
  countWordSearches,
} from '../../features/study/word-search/library-model.ts';
import {
  countCrosswords,
  countItems as countCrosswordItems,
} from '../../features/study/crossword/library-model.ts';

import { defineComponent, type PropType, h, nextTick, ref, shallowRef, computed } from 'vue';

export const WorkspaceTools = defineComponent({
  name: 'WorkspaceTools',
  props: {
    workspace: { type: Object as PropType<WorkspaceController>, required: true },
    canReset: { type: Function as PropType<() => boolean>, required: true },
  },
  setup(props) {
    const fileInput = ref<HTMLInputElement | null>(null);
    const backupReview = ref<HTMLElement | null>(null);
    const pending = shallowRef<{ name: string; data: Workspace } | null>(null);
    const busy = ref(false);
    const downloading = ref(false);
    const message = ref('');
    const error = ref('');
    const clearStep = ref<0 | 1 | 2>(0);
    const resetMode = ref(false);
    const incompatible = computed(() => props.workspace.compatibility.value !== null && props.workspace.compatibility.value.mode !== 'normal');

    async function upload(event: Event) {
      if (!(event.target instanceof HTMLInputElement)) return;
      const file = event.target.files?.[0];
      event.target.value = ''; 
      if (!file) return;
      busy.value = true;
      pending.value = null;
      error.value = '';
      message.value = '';
      try {
        pending.value = { name: file.name, data: await props.workspace.readBackup(file) };
        message.value = 'Backup validated. Review the contents below before restoring.';
        await nextTick();
        backupReview.value?.focus();
      } catch (problem) {
        error.value = (problem instanceof Error ? problem.message : String(problem)) || 'The backup could not be read.';
      } finally {
        busy.value = false;
      }
    }

    async function downloadRaw() {
      error.value = ''; message.value = ''; downloading.value = true;
      try {
        await props.workspace.downloadRawRescue();
        message.value = 'Raw IndexedDB rescue downloaded. Keep this file safe; it is not a regular workspace import.';
      } catch (problem) { error.value = problem instanceof Error ? problem.message : String(problem); }
      finally { downloading.value = false; }
    }

    async function download() {
      error.value = '';
      message.value = '';
      downloading.value = true;
      try {
        await props.workspace.downloadBackup();
        message.value = props.workspace.compatibility.value?.mode === 'normal' || !props.workspace.compatibility.value
          ? 'Download started. Check your Downloads folder and keep the backup file somewhere safe.'
          : 'Raw IndexedDB rescue downloaded. It preserves unsupported records but cannot be uploaded as a normal workspace backup.';
      } catch (problem) {
        error.value = (problem instanceof Error ? problem.message : String(problem)) || 'The backup could not be downloaded.';
      } finally {
        downloading.value = false;
      }
    }

    async function replace() {
      if (!pending.value || busy.value) return;
      if (!requestLeave()) {
        error.value = 'The current activity prevented leaving. The backup has not been restored.';
        return;
      }
      busy.value = true;
      error.value = '';
      try {
        await props.workspace.replaceWorkspace(pending.value.data);
        pending.value = null;
        message.value = 'Workspace restored.';
      } catch (problem) {
        error.value = problem instanceof Error ? problem.message : String(problem);
      } finally {
        busy.value = false;
      }
    }

    async function clearWorkspace() {
      if (busy.value || props.workspace.resetting.value) return;
      const reset = resetMode.value;
      clearStep.value = 0;
      if (reset && (!incompatible.value || !props.canReset())) {
        error.value = 'Wait for account or synchronization activity to finish, then reopen the reset confirmation.';
        return;
      }
      if (reset && !requestLeave()) {
        error.value = 'The current activity prevented resetting the workspace.';
        return;
      }
      busy.value = true;
      pending.value = null;
      error.value = '';
      message.value = '';
      try {
        if (reset) { await props.workspace.resetCompatibilityWorkspace(); return; }
        await props.workspace.clearWorkspace();
        message.value = 'Workspace data cleared. You can start fresh or upload a previously downloaded backup.';
      } catch (problem) {
        error.value = problem instanceof Error ? problem.message : String(problem);
      } finally {
        busy.value = false;
      }
    }

    return () => h('section', { class: 'workspace-tools', 'aria-label': 'Workspace data and backups' }, [
      h('h2', { class: 'workspace-tools-heading' }, 'Workspace'),
      h('div', { class: 'workspace-actions' }, [
        h('button', { type: 'button', class: 'quiet-button', disabled: downloading.value || props.workspace.resetting.value, onClick: () => { void download(); } }, [
          h(Icon, { name: 'download' }), downloading.value ? 'Preparing backup…'
            : props.workspace.compatibility.value && props.workspace.compatibility.value.mode !== 'normal'
              ? 'Download raw rescue' : 'Download backup',
        ]),
        h('button', {
          type: 'button', class: 'quiet-button', disabled: downloading.value || props.workspace.resetting.value,
          onClick: () => { void downloadRaw(); },
        }, [h(Icon, { name: 'archive' }), 'Raw IndexedDB rescue']),
        h('button', {
          type: 'button', class: 'quiet-button',
          disabled: busy.value || props.workspace.resetting.value || (props.workspace.compatibility.value !== null &&
            props.workspace.compatibility.value.mode !== 'normal'),
          onClick: () => fileInput.value?.click(),
        }, [h(Icon, { name: 'upload' }), busy.value ? 'Reading backup…'
          : props.workspace.compatibility.value && props.workspace.compatibility.value.mode !== 'normal'
            ? 'Upload unavailable' : 'Upload backup']),
        h('input', {
          ref: fileInput, type: 'file', accept: '.json,application/json', hidden: true,
          onChange: upload,
        }),
      ]),
      h('p', { class: 'workspace-message', role: 'status' }, message.value),
      error.value ? h('p', { class: 'workspace-error', role: 'alert' }, error.value) : null,
      pending.value ? h('div', { ref: backupReview, class: 'backup-review', role: 'region', tabindex: -1, 'aria-label': 'Review backup' }, [
        h('p', `Replace this workspace with “${pending.value.name}”? This backup contains ${countNotebookItems(pending.value.data.features.notebook.items)} Notebook groups and documents with ${countDocuments(pending.value.data.features.notebook.items)} documents, ${countIndexCardItems(pending.value.data.features['index-cards'].items)} Index Cards groups and sets with ${countCards(pending.value.data.features['index-cards'].items)} cards, plus ${countWordSearchItems(pending.value.data.features['word-search'].items)} Word Search library items with ${countWordSearches(pending.value.data.features['word-search'].items)} word searches, ${countCrosswordItems(pending.value.data.features.crossword.items)} Crossword library items with ${countCrosswords(pending.value.data.features.crossword.items)} crosswords, and ${pending.value.data.features['todo-list'].items.length} todo lists (including archived lists). This backup also contains ${countKnowledgeCheckItems(pending.value.data.features['knowledge-check'].items)} Review library items with ${countChecks(pending.value.data.features['knowledge-check'].items)} knowledge sets. Current data will be replaced, not merged.`),
        h('p', 'Download a backup first if you want to keep the current workspace.'),
        h('div', { class: 'workspace-actions' }, [
          h('button', { type: 'button', class: 'quiet-button', onClick: () => { void replace(); }, disabled: busy.value }, busy.value ? 'Restoring…' : 'Replace workspace'),
          h('button', {
            type: 'button', class: 'quiet-button', onClick: () => { pending.value = null; },
          }, 'Cancel'),
        ]),
      ]) : null,
      props.workspace.compatibility.value && props.workspace.compatibility.value.mode !== 'normal'
        ? h('p', { class: 'backup-preferences-help' },
          'Compatibility mode: normal backup restore is unavailable. Download a raw rescue to preserve unsupported data, or reset all local workspace storage to start fresh.') : null,
      h('div', { class: 'workspace-danger-actions' }, [
        h('button', {
          type: 'button', class: 'quiet-button delete-button',
          disabled: busy.value || downloading.value || props.workspace.resetting.value ||
            (incompatible.value ? !props.workspace.ready.value : (!props.workspace.ready.value && !props.workspace.storageProblem.value)),
          onClick: () => { error.value = ''; message.value = ''; resetMode.value = incompatible.value; clearStep.value = 1; },
        }, [h(Icon, { name: 'trash' }), props.workspace.resetting.value ? 'Resetting workspace…'
          : incompatible.value ? 'Reset workspace data' : busy.value ? 'Clearing workspace…' : 'Clear workspace data']),
      ]),
      h('details', { class: 'backup-preferences' }, [
        h('summary', 'Backup status and reminders'),
        h('p', { class: 'backup-status' }, props.workspace.backup.status.value),
        h('p', { class: 'backup-status' }, props.workspace.backup.metadata.value.lastExportAt === null
          ? 'Last download: Not recorded.'
          : `Last download started: ${new Date(props.workspace.backup.metadata.value.lastExportAt).toLocaleString()}.`),
        h('p', { class: 'backup-preferences-help' },
          'Downloads are stored outside this site. Dynamic Learner cannot verify that a file was saved; check your Downloads folder.'),
        h('label', { class: 'backup-preferences-field' }, [
          h('span', 'Remind me to back up'),
          h('select', {
            value: props.workspace.backup.metadata.value.intervalDays === null
              ? 'off' : String(props.workspace.backup.metadata.value.intervalDays),
            onChange: (event: Event) => {
              if (!(event.target instanceof HTMLSelectElement)) return;
              props.workspace.backup.interval(event.target.value === 'off' ? null : Number(event.target.value));
            },
          }, [
            h('option', { value: 'off' }, 'Never'),
            ...([1, 3, 7, 14, 30] as const).map(days =>
              h('option', { key: days, value: String(days) }, `Every ${days} ${days === 1 ? 'day' : 'days'}`)),
          ]),
        ]),
        h('p', { class: 'backup-preferences-help' },
          'Reminders only appear when saved work has changed. Urgency increases after two and three intervals. Snoozing does not reset your backup history.'),
        props.workspace.backup.problem.value
          ? h('p', { class: 'workspace-error', role: 'alert' }, props.workspace.backup.problem.value) : null,
      ]),
      props.workspace.storageProblem.value
        ? h('p', { class: 'workspace-error', role: 'alert' }, props.workspace.storageProblem.value) : null,
      clearStep.value ? h(DeleteConfirmation, {
        key: clearStep.value,
        itemName: 'Dynamic Learner workspace',
        title: clearStep.value === 1 ? (resetMode.value ? 'Reset workspace data?' : 'Clear workspace data?') : 'Are you sure?',
        detail: resetMode.value
          ? (clearStep.value === 1
            ? 'This deletes all local workspace data in this browser, including every local identity, recovery generation and unsupported record, then reloads with a fresh database. Cloud data and downloaded backups are not deleted. Download a raw rescue first if you need to preserve your work.'
            : 'All local workspaces and identities in this browser will be permanently erased. This cannot be undone. Close other Dynamic Learner tabs before continuing.')
          : clearStep.value === 1
          ? 'This removes the selected identity’s notebooks, tasks, cards, puzzles, guides, Review questions, and statistics from this browser. Other local identities are not affected.'
          : 'This deletes the selected identity’s workspace and its recovery generations. Other identities and their work remain intact. Only a previously downloaded backup can restore the deleted data.',
        confirmLabel: clearStep.value === 1 ? 'Continue' : resetMode.value ? 'Yes, reset all local workspace data' : 'Yes, clear everything',
        onCancel: () => { clearStep.value = 0; },
        onConfirm: () => {
          if (clearStep.value === 1) clearStep.value = 2;
          else if (clearStep.value === 2) void clearWorkspace();
        },
      }) : null,
    ]);
  },
});
