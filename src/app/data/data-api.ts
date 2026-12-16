import type { Workspace } from '../workspace/workspace-format.ts';
import { emptyWorkspace, parseWorkspace, validateWorkspaceValue } from '../workspace/workspace-format.ts';
import { createId, isValidId } from '../../core/ids.ts';
import { selectedIdentity, type IdentityDirectory } from '../../core/data/local-identities.ts';
import {
  IndexedDataStore, DataApiError, dataPrimaryKey, DATABASE_VERSION, exportRawIndexedDb, deleteWorkspaceDatabase, type DataChange, type DataCommit,
  type DataOperation, type DataStoreName, type IndexedRow,
} from '../../core/data/indexeddb.ts';
import { hydrateWorkspace, workspaceRows, WORKSPACE_RECORD_STORES } from './workspace-mapping.ts';
import { compatibleWorkspace, type WorkspaceCompatibility } from './workspace-compatibility.ts';
import { createLibraryCommands } from './library-commands.ts';
import { createEntryCommands } from './entry-commands.ts';
import { createTodoCommands } from './todo-commands.ts';
import type { DocumentTypeId, DocumentDataByType } from '../../features/work/notebook/document-types.ts';
import { validateDocumentData } from '../../features/work/notebook/document-types.ts';
import type { Card } from '../../features/study/index-cards/card-model.ts';
import { validateCards } from '../../features/study/index-cards/card-model.ts';
import type { Question } from '../../features/master/review/question-model.ts';
import { validateQuestions } from '../../features/master/review/question-model.ts';
import type { TodoTask } from '../../features/work/todo-list/task-model.ts';
import { validateSections } from '../../features/work/todo-list/task-model.ts';
import { validateGame as validateWordGame, type Game as WordGame } from '../../features/study/word-search/game-model.ts';
import { validateGame as validateCrosswordGame, type Game as CrosswordGame } from '../../features/study/crossword/game-model.ts';
import { validateGuide, type ListGuideData, type MapGuideData, type MapStudySession } from '../../features/master/guide/library-model.ts';
import { APP_STATISTICS_METRICS, type StatisticsApp, type StatisticsMetric, type StatisticsCounts } from '../../core/library/statistics.ts';

export interface Versioned<T> { value: T; revision: number }
export type DataListener = (change: DataChange) => void;

interface WorkspaceSnapshot {
  workspaceId: string;
  workspace: Workspace;
  revisions: { commitSequence: number; authoredRevision: number };
  records: Array<{ store: DataStoreName; key: IDBValidKey; value: IndexedRow; revision: number }>;
  compatibility: WorkspaceCompatibility;
}
interface StartupWorkspace {
  snapshot: WorkspaceSnapshot;
  identityDirectory: IdentityDirectory;
}

const LEGACY_KEY = 'dynamic-learner.workspace.v1';

/** Order independent object comparison for one-time migration verification. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    return '{' + Object.keys(object).sort().map(key => JSON.stringify(key) + ':' + canonical(object[key])).join(',') + '}';
  }
  return JSON.stringify(value) ?? 'null';
}

/**
 * The application-facing local data service. Features receive named domains,
 * not native IDB handles. The old Vue-workspace adapter will be migrated to
 * these commands incrementally; no legacy data is erased on initialization.
 */
export class WorkspaceDataApi {
  private readonly store = new IndexedDataStore();
  private workspaceId: string | null = null;
  private initialization: Promise<StartupWorkspace> | null = null;
  private compatibility: WorkspaceCompatibility | null = null;

  ready(): Promise<void> {
    // The active ID is assigned before validation finishes. Always wait for
    // an in-flight initialization, including its identity checks.
    if (this.initialization || !this.workspaceId) {
      return this.startInitialization().then(() => {});
    }
    return Promise.resolve();
  }

  private startInitialization(): Promise<StartupWorkspace> {
    if (!this.initialization) {
      this.initialization = this.initialize().finally(() => {
        // Do not retain a second full workspace snapshot for this tab's lifetime.
        this.initialization = null;
      });
    }
    return this.initialization;
  }

  /** Open and hand the validated startup snapshot directly to the UI. */
  async openInitialWorkspace(): Promise<StartupWorkspace> {
    if (this.initialization || !this.workspaceId) return this.startInitialization();
    const snapshot = await this.initialSnapshot();
    const identityDirectory = await this.store.identityDirectory();
    this.checkStartupIdentity(snapshot, identityDirectory);
    return { snapshot, identityDirectory };
  }

  private checkStartupIdentity(snapshot: WorkspaceSnapshot, directory: IdentityDirectory): void {
    if (selectedIdentity(directory).workspaceId !== snapshot.workspaceId) {
      throw new DataApiError('conflict', 'The workspace changed while it was being loaded. Reload this tab.');
    }
  }

  private async initialize(): Promise<StartupWorkspace> {
    await this.store.open();
    let workspaceId = await this.store.activeWorkspaceId();
    if (!workspaceId) {
      // Missing control metadata must not be mistaken for a fresh install.
      // Existing workspace generations are preserved for recovery.
      const prior = await this.store.all<IndexedRow>('workspaceMeta');
      if (prior.length) throw new DataApiError('validation',
        'The active workspace pointer is missing, but previous workspaces exist. Download a raw IndexedDB rescue before proceeding.');
      // Legacy localStorage is an optional, read-only migration source.
      // Some browsers disallow access to it even when IndexedDB works.
      // Do not mistake an inaccessible legacy store for a corrupt workspace,
      // and never delete or overwrite any old copy.
      let legacy: string | null = null;
      try { legacy = localStorage.getItem(LEGACY_KEY); }
      catch {
        console.warn('Legacy workspace storage is inaccessible; initializing IndexedDB without modifying it.');
      }
      // Malformed legacy data is different: it must still block migration
      // rather than silently replace a readable saved workspace.
      const imported = legacy === null ? emptyWorkspace() : parseWorkspace(legacy);
      const stagedId = createId();
      await this.store.stageRows(workspaceRows(stagedId, imported));
      const hydrated = await hydrateWorkspace(this.store, stagedId);
      // The source comparison protects actual legacy imports against data
      // loss. A brand-new empty workspace has no legacy content to compare,
      // and hydrateWorkspace has already validated the staged records.
      if (legacy !== null && canonical(imported) !== canonical(hydrated)) {
        throw new DataApiError('validation', 'The imported workspace did not survive the database round-trip.');
      }
      try { await this.store.activate(stagedId, null, new Date().toISOString()); }
      catch (error) {
        if (!(error instanceof DataApiError) || error.code !== 'conflict') throw error;
        // Two new tabs may race the initial import. Respect the winner.
      }
      workspaceId = await this.store.activeWorkspaceId();
    }
    if (!workspaceId) throw new DataApiError('unavailable', 'No active workspace is available.');
    // A feature that this build cannot read is not necessarily corrupt.
    // Validate a compatibility projection before granting any edit access.
    this.workspaceId = workspaceId;
    try {
      const snapshot = await this.initialSnapshot();
      const identityDirectory = await this.store.ensureIdentityDirectory();
      this.checkStartupIdentity(snapshot, identityDirectory);
      return { snapshot, identityDirectory };
    } catch (error) { this.workspaceId = null; throw error; }
  }

  private active(): string {
    if (!this.workspaceId) throw new DataApiError('unavailable', 'The data API is not initialized.');
    return this.workspaceId;
  }

  async identityDirectory(): Promise<IdentityDirectory> {
    await this.ready();
    return this.store.identityDirectory();
  }

  adoptIdentityContext(directory: IdentityDirectory): void {
    this.store.adoptIdentityContext(directory);
  }

  async selectIdentity(identityId: string): Promise<IdentityDirectory> {
    await this.ready();
    const directory = await this.store.identityDirectory();
    const target = directory.identities.find(item => item.id === identityId);
    if (!target) throw new DataApiError('not-found', 'The local identity does not exist.');
    if (selectedIdentity(directory).workspaceId !== this.active()) {
      throw new DataApiError('conflict', 'Another tab changed the active identity.');
    }
    // Reject an invalid target without exposing it as the active workspace.
    await hydrateWorkspace(this.store, target.workspaceId);
    const next = await this.store.selectIdentity(identityId, this.active());
    this.workspaceId = selectedIdentity(next).workspaceId;
    return next;
  }

  async createLocalIdentity(label: string, transferGuest = false): Promise<IdentityDirectory> {
    await this.ready();
    const previous = this.active();
    const stagedId = createId();
    const identityId = createId();
    const parsedLabel = label.trim();
    if (!parsedLabel || parsedLabel.length > 64) {
      throw new DataApiError('validation', 'Identity names must be between 1 and 64 characters.');
    }
    await this.store.stageRows(workspaceRows(stagedId, emptyWorkspace()));
    await hydrateWorkspace(this.store, stagedId);
    const next = await this.store.createLocalIdentity(identityId, parsedLabel, stagedId, previous, transferGuest);
    this.workspaceId = selectedIdentity(next).workspaceId;
    return next;
  }

  async renameLocalIdentity(id: string, label: string, expectedLabel: string): Promise<IdentityDirectory> {
    await this.ready();
    return this.store.renameLocalIdentity(id, label, expectedLabel, this.active());
  }

  async deleteLocalIdentity(id: string, expectedTargetWorkspaceId: string): Promise<IdentityDirectory> {
    await this.ready();
    return this.store.deleteLocalIdentity(id, expectedTargetWorkspaceId, this.active());
  }

  subscribe(listener: DataListener): () => void {
    return this.store.subscribe(listener);
  }

  subscribeRemote(listener: DataListener): () => void {
    return this.store.subscribeRemote(listener);
  }

  subscribeUnavailable(listener: (message: string) => void): () => void {
    return this.store.subscribeUnavailable(listener);
  }

  async workspace(): Promise<Workspace> {
    return hydrateWorkspace(this.store, this.active());
  }
  workspaceIdentity(): string { return this.active(); }
  /** Use only with an already validated snapshot from initialSnapshot(). */
  adoptWorkspaceSnapshot(workspaceId: string): void {
    if (!isValidId(workspaceId)) throw new DataApiError('validation', 'Invalid workspace identity.');
    this.workspaceId = workspaceId;
  }



  /**
   * Hydrate the UI and capture optimistic revisions from one IDB snapshot.
   * Separate queries could let another tab write after hydration but before
   * we record the initial compare-and-swap revisions.
   */
  async initialSnapshot(followActivePointer = false): Promise<WorkspaceSnapshot> {
    // Only cross-tab refresh is allowed to follow a new active-workspace
    // pointer. A failed refresh must leave the old in-memory view recoverable.
    const workspaceId = followActivePointer
      ? await this.store.activeWorkspaceId() : this.active();
    if (!workspaceId) throw new DataApiError('not-found', 'The active workspace is missing.');
    const stores: DataStoreName[] = [
      ...WORKSPACE_RECORD_STORES, 'collections', 'control', 'workspaceMeta',
    ];
    const snapshot = await this.store.snapshot<IndexedRow>(stores, workspaceId);
    if (snapshot.get('control')?.find(row => row.key === 'local')?.activeWorkspaceId !== workspaceId) {
      throw new DataApiError('conflict', 'The workspace changed while it was being loaded. Reload this tab.');
    }
    const meta = snapshot.get('workspaceMeta')?.find(value => value.id === workspaceId);
    const metadataMissing = typeof meta?.commitSequence !== 'number' ||
      typeof meta.authoredRevision !== 'number';
    const result = await compatibleWorkspace(
      snapshot, workspaceId, this.store.databaseVersion, DATABASE_VERSION);
    const { workspace } = result;
    const compatibility = metadataMissing ? {
      ...result.compatibility, mode: 'recovery' as const, readOnly: true,
      issues: [...result.compatibility.issues,
        'Workspace revision metadata is missing. Content is displayed read-only; original records remain untouched.'],
    } : result.compatibility;
    this.compatibility = compatibility;
    const records = stores.filter(store => !['control', 'workspaceMeta'].includes(store))
      .flatMap(store => (snapshot.get(store) ?? []).filter(value => value.workspaceId === workspaceId)
        .map(value => ({
          store, key: dataPrimaryKey(store, value), value,
          revision: typeof value.revision === 'number' ? value.revision : 0,
        })));
    // The caller decides when it is safe to adopt the active pointer. In
    // particular, local keystrokes can arrive while this async read runs.
    return {
      workspaceId, workspace, compatibility,
      revisions: {
        commitSequence: metadataMissing ? 0 : meta!.commitSequence as number,
        authoredRevision: metadataMissing ? 0 : meta!.authoredRevision as number,
      },
      records,
    };
  }



  /** Refresh a tab after a missed BroadcastChannel message or page resume.
   * A null journal result means the consumer should reload affected views.
   */
  async refresh(lastSeenCommitSequence: number): Promise<{
    replaced: boolean;
    events: DataChange[] | null;
  }> {
    const current = await this.store.activeWorkspaceId();
    if (!current) throw new DataApiError('unavailable', 'The active workspace could not be found.');
    if (current !== this.workspaceId) {
      // The caller must load/validate and explicitly adopt the replacement.
      // Mutating this.workspaceId here would strand a failed refresh and let
      // old commit sequences hide the pending replacement.
      return { replaced: true, events: null };
    }
    return { replaced: false, events: await this.store.changesAfter(current, lastSeenCommitSequence) };
  }

  async revisions(): Promise<{ commitSequence: number; authoredRevision: number }> {
    const result = await this.store.workspaceRevisions(this.active());
    if (!result) throw new DataApiError('unavailable', 'The active workspace metadata is missing.');
    return result;
  }

  async read<T extends IndexedRow>(store: DataStoreName, key: IDBValidKey): Promise<Versioned<T> | null> {
    const record = await this.store.get<T>(store, key);
    return record ? { value: record, revision: record.revision ?? 0 } : null;
  }

  async list<T extends IndexedRow>(store: DataStoreName, predicate: (row: T) => boolean): Promise<Versioned<T>[]> {
    const workspaceId = this.active();
    // Restrict the scan to this workspace's key range. Inactive staged and
    // previously restored workspaces must not inflate normal list queries.
    const records = (await this.store.snapshot<T>([store], workspaceId)).get(store) ?? [];
    return records.filter(record => record.workspaceId === workspaceId && predicate(record))
      .map(record => ({ value: record, revision: record.revision ?? 0 }));
  }

  private async save(store: DataStoreName, key: IDBValidKey, value: IndexedRow,
    expectedRevision: number | null, scope: string, authored = true): Promise<DataCommit> {
    return this.store.commit(this.active(), [{
      store, key, type: 'put', value: JSON.parse(JSON.stringify(value)) as IndexedRow, expectedRevision,
    }], { authored, scopes: [scope] });
  }

  /** Typed structural operations shared by all grouped library applications. */
  readonly library = { ...createLibraryCommands(this), ...createEntryCommands(this) };
  readonly todo = createTodoCommands(this);

  /** Unlike the legacy deep watcher, this writes only the active document body. */
  readonly notebook = {
    getDocument: async (id: string) => {
      if (!isValidId(id)) throw new DataApiError('validation', 'Invalid document ID.');
      return this.read<IndexedRow & { workspaceId: string; id: string; type: DocumentTypeId; data: DocumentDataByType[DocumentTypeId]; revision: number }>(
        'notebookDocuments', [this.active(), id]);
    },
    saveDocument: async (id: string, type: DocumentTypeId, data: DocumentDataByType[DocumentTypeId], expectedRevision: number) => {
      if (!isValidId(id)) throw new DataApiError('validation', 'Invalid document ID.');
      validateDocumentData(type, data);
      const workspaceId = this.active();
      return this.store.commit(workspaceId, [
        { store: 'libraryNodes', type: 'exists', key: [workspaceId, 'notebook', id] },
        { store: 'notebookDocuments', type: 'put', key: [workspaceId, id],
          value: { workspaceId, id, type, data: JSON.parse(JSON.stringify(data)) as DocumentDataByType[DocumentTypeId] },
          expectedRevision },
      ], { authored: true, scopes: ['notebook:' + id] });
    },
  };

  readonly indexCards = {
    getCard: async (setId: string, id: string) =>
      this.read<IndexedRow & Card>('indexCards', [this.active(), setId, id]),
    saveCard: async (setId: string, card: Card, expectedRevision: number, position: number) => {
      if (!Number.isSafeInteger(position) || position < 0) throw new DataApiError('validation', 'Invalid card position.');
      if (!isValidId(setId)) throw new DataApiError('validation', 'Invalid card set ID.');
      validateCards([card], new Set<string>());
      const workspaceId = this.active();
      return this.store.commit(workspaceId, [
        { store: 'indexCardSets', type: 'exists', key: [workspaceId, setId] },
        { store: 'indexCards', type: 'put', key: [workspaceId, setId, card.id],
          value: { workspaceId, setId, ...JSON.parse(JSON.stringify(card)) as Card, position }, expectedRevision },
      ], { authored: true, scopes: ['index-cards:' + setId] });
    },
  };

  readonly todoLists = {
    getTask: async (listId: string, sectionId: string, taskId: string) =>
      this.read<IndexedRow & TodoTask>('todoTasks', [this.active(), listId, sectionId, taskId]),
    saveTask: async (listId: string, sectionId: string, task: TodoTask, expectedRevision: number, position: number) => {
      if (!Number.isSafeInteger(position) || position < 0) throw new DataApiError('validation', 'Invalid task position.');
      if (![listId, sectionId].every(isValidId)) throw new DataApiError('validation', 'Invalid task destination.');
      validateSections([{ id: sectionId, title: '', tasks: [task] }]);
      const workspaceId = this.active();
      return this.store.commit(workspaceId, [
        { store: 'todoSections', type: 'exists', key: [workspaceId, listId, sectionId] },
        { store: 'todoTasks', type: 'put', key: [workspaceId, listId, sectionId, task.id],
          value: { workspaceId, listId, sectionId, ...JSON.parse(JSON.stringify(task)) as TodoTask, position }, expectedRevision },
      ], { authored: true, scopes: ['todo-list:' + listId] });
    },
  };

  readonly review = {
    getQuestion: async (setId: string, id: string) =>
      this.read<IndexedRow & Question>('reviewQuestions', [this.active(), setId, id]),
    saveQuestion: async (setId: string, question: Question, expectedRevision: number, position: number) => {
      if (!Number.isSafeInteger(position) || position < 0) throw new DataApiError('validation', 'Invalid question position.');
      if (!isValidId(setId)) throw new DataApiError('validation', 'Invalid Review set.');
      validateQuestions([question]);
      const workspaceId = this.active();
      return this.store.commit(workspaceId, [
        { store: 'reviewSets', type: 'exists', key: [workspaceId, setId] },
        { store: 'reviewQuestions', type: 'put', key: [workspaceId, setId, question.id],
          value: { workspaceId, setId, ...JSON.parse(JSON.stringify(question)) as Question, position }, expectedRevision },
      ], { authored: true, scopes: ['knowledge-check:' + setId] });
    },
  };

  readonly wordSearch = {
    getPuzzle: async (id: string) => this.read<IndexedRow>('wordSearches', [this.active(), id]),
    getGame: async (id: string) => this.read<IndexedRow & { game: WordGame }>('wordSearchGames', [this.active(), id]),
    saveGame: async (id: string, game: WordGame, expectedRevision: number | null) => {
      const puzzle = await this.read<IndexedRow>('wordSearches', [this.active(), id]);
      if (!puzzle?.value.puzzle) throw new DataApiError('not-found', 'The Word Search puzzle was removed.');
      validateWordGame(puzzle.value.puzzle, game);
      const workspaceId = this.active();
      return this.store.commit(workspaceId, [
        { store: 'wordSearches', type: 'assert', key: [workspaceId, id], expectedRevision: puzzle.revision },
        { store: 'wordSearchGames', type: 'put', key: [workspaceId, id],
          value: { workspaceId, id, game: JSON.parse(JSON.stringify(game)) as WordGame }, expectedRevision },
      ], { authored: true, scopes: ['word-search:' + id] });
    },
  };

  readonly crossword = {
    getPuzzle: async (id: string) => this.read<IndexedRow>('crosswords', [this.active(), id]),
    getGame: async (id: string) => this.read<IndexedRow & { game: CrosswordGame }>('crosswordGames', [this.active(), id]),
    saveGame: async (id: string, game: CrosswordGame, expectedRevision: number | null) => {
      const puzzle = await this.read<IndexedRow>('crosswords', [this.active(), id]);
      if (!puzzle?.value.puzzle) throw new DataApiError('not-found', 'The Crossword puzzle was removed.');
      validateCrosswordGame(puzzle.value.puzzle, game);
      const workspaceId = this.active();
      return this.store.commit(workspaceId, [
        { store: 'crosswords', type: 'assert', key: [workspaceId, id], expectedRevision: puzzle.revision },
        { store: 'crosswordGames', type: 'put', key: [workspaceId, id],
          value: { workspaceId, id, game: JSON.parse(JSON.stringify(game)) as CrosswordGame }, expectedRevision },
      ], { authored: true, scopes: ['crossword:' + id] });
    },
  };

  readonly guide = {
    get: async (id: string) => this.read<IndexedRow>('guides', [this.active(), id]),
    getSession: async (id: string) => this.read<IndexedRow & { session: MapStudySession }>('guideSessions', [this.active(), id]),
    saveList: async (id: string, data: ListGuideData, expectedRevision: number) => {
      validateGuide({ items: [{ id, kind: 'guide', name: 'Guide', mode: 'list', data }] });
      const workspaceId = this.active();
      return this.store.commit(workspaceId, [
        { store: 'libraryNodes', type: 'exists', key: [workspaceId, 'guide', id] },
        { store: 'guides', type: 'put', key: [workspaceId, id],
          value: { workspaceId, id, mode: 'list', data: JSON.parse(JSON.stringify(data)) as ListGuideData },
          expectedRevision },
      ], { authored: true, scopes: ['guide:' + id] });
    },
    saveMap: async (id: string, data: Omit<MapGuideData, 'session'>, expectedRevision: number) => {
      validateGuide({ items: [{ id, kind: 'guide', name: 'Guide', mode: 'map', data }] });
      const workspaceId = this.active();
      return this.store.commit(workspaceId, [
        { store: 'libraryNodes', type: 'exists', key: [workspaceId, 'guide', id] },
        { store: 'guides', type: 'put', key: [workspaceId, id],
          value: { workspaceId, id, mode: 'map', data: JSON.parse(JSON.stringify(data)) as Omit<MapGuideData, 'session'> },
          expectedRevision },
      ], { authored: true, scopes: ['guide:' + id] });
    },
    saveSession: async (id: string, session: MapStudySession, expectedRevision: number | null) => {
      const guide = await this.read<IndexedRow>('guides', [this.active(), id]);
      if (!guide || guide.value.mode !== 'map') throw new DataApiError('not-found', 'The map Guide no longer exists.');
      validateGuide({ items: [{ id, kind: 'guide', name: 'Guide', mode: 'map',
        data: { ...(guide.value.data as object), session } }] });
      const workspaceId = this.active();
      return this.store.commit(workspaceId, [
        { store: 'guides', type: 'assert', key: [workspaceId, id], expectedRevision: guide.revision },
        { store: 'guideSessions', type: 'put', key: [workspaceId, id],
          value: { workspaceId, id, session: JSON.parse(JSON.stringify(session)) as MapStudySession }, expectedRevision },
      ], { authored: true, scopes: ['guide:' + id] });
    },
  };

  readonly statistics = {
    app: async (app: StatisticsApp) =>
      this.read<IndexedRow & { counts: StatisticsCounts }>('statisticsApps', [this.active(), app]),
    entry: async (app: StatisticsApp, id: string) =>
      this.read<IndexedRow & { counts: StatisticsCounts; lastActivityAt: string }>(
        'statisticsEntries', [this.active(), app, id]),
    record: async (app: StatisticsApp, id: string | null, metric: StatisticsMetric, amount = 1) => {
      if (!APP_STATISTICS_METRICS[app]?.includes(metric) || !Number.isSafeInteger(amount) || amount < 1 ||
          (id !== null && !isValidId(id))) {
        throw new DataApiError('validation', 'Invalid learning-activity event.');
      }
      const workspaceId = this.active();
      for (let attempt = 0; attempt < 5; attempt++) {
        const appRecord = await this.read<IndexedRow & { counts: StatisticsCounts }>(
          'statisticsApps', [workspaceId, app]);
        const entryRecord = id !== null
          ? await this.read<IndexedRow & { counts: StatisticsCounts; lastActivityAt: string }>(
            'statisticsEntries', [workspaceId, app, id]) : null;
        const nextCounts = (current: StatisticsCounts | undefined): StatisticsCounts => ({
          ...(current ?? {}), [metric]: Math.min(Number.MAX_SAFE_INTEGER, (current?.[metric] ?? 0) + amount),
        });
        const operations: DataOperation[] = [{
          store: 'statisticsApps', type: 'put', key: [workspaceId, app],
          value: { workspaceId, app, counts: nextCounts(appRecord?.value.counts) },
          expectedRevision: appRecord?.revision ?? null,
        }];
        if (id !== null) operations.push({
          store: 'statisticsEntries', type: 'put', key: [workspaceId, app, id],
          value: { workspaceId, app, id, counts: nextCounts(entryRecord?.value.counts),
            lastActivityAt: new Date().toISOString() },
          expectedRevision: entryRecord?.revision ?? null,
        });
        try { return await this.store.commit(workspaceId, operations, { authored: false, scopes: ['statistics:' + app] }); }
        catch (error) {
          if (!(error instanceof DataApiError) || error.code !== 'conflict' || attempt === 4) throw error;
        }
      }
      throw new DataApiError('conflict', 'Learning activity could not be saved after repeated conflicts.');
    },
  };

  /**
   * General multi-record command for app-owned transactions (group moves,
   * cascading deletes, imports). Callers must validate their domain invariants.
   */
  async commit(operations: readonly DataOperation[], scopes: readonly string[], authored = true): Promise<DataCommit> {
    if (this.compatibility?.readOnly) throw new DataApiError('validation',
      'Saved data requires a newer or repaired build. Editing is disabled to protect it.');
    return this.store.commit(this.active(), operations, { authored, scopes });
  }

  async deleteCard(setId: string, cardId: string, expectedRevision: number): Promise<DataCommit> {
    if (![setId, cardId].every(isValidId) || !Number.isSafeInteger(expectedRevision) ||
        expectedRevision < 1) {
      throw new DataApiError('validation', 'Invalid card identity or revision.');
    }
    const workspaceId = this.active();
    const set = await this.read<IndexedRow>('indexCardSets', [workspaceId, setId]);
    const order = await this.read<IndexedRow & { children: string[] }>(
      'collections', [workspaceId, 'index-cards:cards', setId]);
    const card = await this.read<IndexedRow>('indexCards', [workspaceId, setId, cardId]);
    if (!set || !order || !card) {
      throw new DataApiError('not-found', 'The card or its parent set no longer exists.');
    }
    if (card.revision !== expectedRevision) {
      throw new DataApiError('conflict', 'The card changed in another tab.');
    }
    const children = order.value.children;
    if (!Array.isArray(children) || new Set(children).size !== children.length ||
        children.some(id => !isValidId(id)) || !children.includes(cardId)) {
      throw new DataApiError('validation', 'The saved card order is inconsistent.');
    }
    const remaining = children.filter(id => id !== cardId);
    const operations: DataOperation[] = [
      { store: 'indexCardSets', type: 'assert', key: [workspaceId, setId],
        expectedRevision: set.revision },
      { store: 'collections', type: 'put',
        key: [workspaceId, 'index-cards:cards', setId],
        value: { ...order.value, children: remaining }, expectedRevision: order.revision },
      { store: 'indexCards', type: 'delete',
        key: [workspaceId, setId, cardId], expectedRevision },
    ];
    // Sibling positions and collection membership must change atomically:
    // otherwise the next hydration or backup could reject the entire set.
    for (let position = 0; position < remaining.length; position++) {
      const id = remaining[position]!;
      const sibling = await this.read<IndexedRow>('indexCards', [workspaceId, setId, id]);
      if (!sibling) throw new DataApiError('validation', 'A card in the saved order is missing.');
      if (sibling.value.position !== position) {
        operations.push({
          store: 'indexCards', type: 'put', key: [workspaceId, setId, id],
          value: { ...sibling.value, position }, expectedRevision: sibling.revision,
        });
      }
    }
    return this.commit(operations, ['index-cards:' + setId, 'library-structure']);
  }

  /**
   * Replacement installs a second verified workspace and flips the active
   * pointer; pending writes from the old workspace are rejected by the store.
   */
  async restoreWorkspace(payload: unknown, recovery?: { identityId: string; commitSequence: number }): Promise<void> {
    if (this.compatibility?.mode !== 'normal' && this.compatibility !== null) {
      throw new DataApiError('validation', 'A compatibility workspace cannot be replaced by a partial backup. Download a raw rescue copy first.');
    }
    // A live draft is already in memory and is not subject to the upload file-size limit.
    const parsed = recovery ? validateWorkspaceValue(JSON.parse(JSON.stringify(payload)) as unknown)
      : parseWorkspace(JSON.stringify(payload));
    // Explicit user-confirmed recovery is allowed when the legacy source was
    // unreadable or a prior active workspace failed validation. No old data
    // is deleted; only a successfully verified new pointer is activated.
    await this.store.open();
    const previous = await this.store.activeWorkspaceId();
    if (previous !== this.active()) throw new DataApiError('conflict', 'The active identity changed in another tab.');
    const stagedId = createId();
    await this.store.stageRows(workspaceRows(stagedId, parsed));
    const hydrated = await hydrateWorkspace(this.store, stagedId);
    if (canonical(parsed) !== canonical(hydrated)) {
      throw new DataApiError('validation', 'The restored workspace failed integrity verification.');
    }
    await this.store.activate(stagedId, previous, new Date().toISOString(), recovery);
    this.workspaceId = stagedId;
  }

  /**
   * Permanently discard every saved workspace generation, not just swap the
   * active pointer as ordinary backup restoration does. No valid old model is
   * needed, so this also works when stored content fails hydration.
   */
  /**
   * Explicitly confirmed cloud handoff. The downloaded workspace is validated
   * first, and its records replace this selected identity's workspace history
   * atomically. A late local commit or identity switch aborts the transaction.
   */
  async applyCloudRecords(payload: unknown, expectedWorkspaceId: string, expectedCommitSequence: number): Promise<void> {
    const parsed = validateWorkspaceValue(payload);
    const snapshot = await this.initialSnapshot();
    if (snapshot.compatibility.mode !== 'normal' || snapshot.workspaceId !== expectedWorkspaceId ||
        snapshot.revisions.commitSequence !== expectedCommitSequence) {
      throw new DataApiError('conflict', 'Local workspace changed during synchronization.');
    }
    const token = (store: DataStoreName, key: IDBValidKey) => store + '|' + JSON.stringify(key);
    const current = new Map(snapshot.records.map(row => [token(row.store,row.key),row]));
    const desired = workspaceRows(expectedWorkspaceId,parsed);
    const operations: DataOperation[] = [];
    for (const row of desired) {
      const key=token(row.store,row.key);
      const previous=current.get(key);
      current.delete(key);
      const oldValue=previous ? {...previous.value} : undefined;
      if(oldValue) delete oldValue.revision;
      if(!previous || canonical(oldValue)!==canonical(row.value)) {
        operations.push({...row,expectedRevision:previous?.revision??null});
      }
    }
    for(const row of current.values()) operations.push({store:row.store,key:row.key,type:'delete',expectedRevision:row.revision});
    if(operations.length) await this.store.commit(expectedWorkspaceId,operations,{
      authored:true,scopes:['workspace-cloud-sync','library-structure'],expectedCommitSequence,
    });
  }

  async replaceWorkspaceAndClear(payload: unknown, expectedWorkspaceId: string,
    expectedCommitSequence: number): Promise<void> {
    if (this.compatibility?.mode !== 'normal' && this.compatibility !== null) {
      throw new DataApiError('validation', 'Cannot erase an incompatible local workspace.');
    }
    const parsed = parseWorkspace(JSON.stringify(payload));
    await this.store.open();
    const previous = await this.store.activeWorkspaceId();
    if (previous !== this.active() || previous !== expectedWorkspaceId) {
      throw new DataApiError('conflict', 'The active local workspace changed.');
    }
    const next = createId();
    await this.store.clearAndActivate(next, previous, workspaceRows(next, parsed), expectedCommitSequence);
    this.workspaceId = next;
  }

  /** A separate, explicitly confirmed recovery action. The physical schema
   * can be newer than this build, so do not attempt to rewrite unknown stores. */
  async resetCompatibilityDatabase(onBlocked: () => void): Promise<void> {
    if (!this.compatibility || this.compatibility.mode === 'normal') {
      throw new DataApiError('validation', 'A database reset is only available in compatibility or recovery mode.');
    }
    const expectedWorkspaceId = this.active();
    if (await this.store.activeWorkspaceId() !== expectedWorkspaceId) {
      throw new DataApiError('conflict', 'Another tab changed the active workspace. Reload before resetting.');
    }
    // The legacy import must not repopulate the fresh database.
    // Fail before deleting IndexedDB if access to the migration key is denied.
    const legacy = localStorage.getItem(LEGACY_KEY);
    localStorage.removeItem(LEGACY_KEY);
    this.close();
    try {
      await deleteWorkspaceDatabase(onBlocked);
    } catch (error) {
      try {
        if (legacy !== null && localStorage.getItem(LEGACY_KEY) === null) localStorage.setItem(LEGACY_KEY, legacy);
      } catch { /* Preserve the original database deletion error. */ }
      throw error;
    }
  }

  async clearWorkspace(): Promise<void> {
    await this.store.open();
    if (this.compatibility?.mode !== 'normal' && this.compatibility !== null) {
      throw new DataApiError('validation', 'This build cannot safely clear unsupported or damaged workspace data.');
    }
    const previous = await this.store.activeWorkspaceId();
    if (this.workspaceId && this.workspaceId !== previous) {
      throw new DataApiError('conflict', 'Another tab replaced this workspace. Reload before clearing it.');
    }
    const next = createId();
    await this.store.clearAndActivate(next, previous, workspaceRows(next, emptyWorkspace()));
    this.workspaceId = next;
  }

  /**
   * The workspace and its authored revision must be captured by one readonly
   * transaction. Otherwise an edit from another tab between two reads might
   * cause us to incorrectly mark newer content as backed up.
   */
  async exportSnapshot(): Promise<{ json: string; workspaceId: string; authoredRevision: number; commitSequence: number }> {
    if (this.compatibility?.mode !== 'normal' && this.compatibility !== null) {
      throw new DataApiError('validation', 'The standard backup would omit unsupported content. Download a raw IndexedDB rescue copy instead.');
    }
    const workspaceId = this.active();
    const snapshots = await this.store.snapshot<IndexedRow>(
      [...WORKSPACE_RECORD_STORES, 'control', 'workspaceMeta'], workspaceId);
    const control = snapshots.get('control')?.find(row => row.key === 'local');
    if (control?.activeWorkspaceId !== workspaceId) {
      throw new DataApiError('conflict', 'The workspace was replaced in another tab. Reload before exporting.');
    }
    const meta = snapshots.get('workspaceMeta')?.find(row => row.id === workspaceId);
    if (!meta || typeof meta.authoredRevision !== 'number' || typeof meta.commitSequence !== 'number') {
      throw new DataApiError('unavailable', 'Workspace backup metadata is missing.');
    }
    const reader = {
      all: async <T>(store: DataStoreName): Promise<T[]> =>
        (snapshots.get(store) ?? []) as T[],
    };
    const workspace = await hydrateWorkspace(reader, workspaceId);
    return { json: JSON.stringify(workspace), workspaceId, authoredRevision: meta.authoredRevision,
      commitSequence: meta.commitSequence };
  }

  async exportWorkspaceJson(): Promise<string> {
    return (await this.exportSnapshot()).json;
  }

  /** A full read-only capture, including unknown stores and inactive generations. */
  async exportRawRescue(): Promise<string> {
    return JSON.stringify(await exportRawIndexedDb());
  }

  close() { this.store.close(); this.workspaceId = null; this.initialization = null; }
}
