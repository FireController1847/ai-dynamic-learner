import type { TipsHandle } from '../../packages/tips/src/index.ts';
import '../styles/index.css';
import { appConfig } from './app-config.ts';
import { applyRouteMetadata } from './shell/route-metadata.ts';
import { isSingletonFeature } from '../features/singleton-models.ts';
import { features } from '../features/feature-registry.ts';
import { homeFolderDefinitions, homeFolderPath } from '../features/feature-definitions.ts';
import { NavigationDrawer } from './shell/navigation-drawer.ts';
import { HeaderOverflow } from './shell/header-overflow.ts';
import { pageHref, useNavigation } from './shell/navigation.ts';
import { useStartupSplash } from './shell/startup-splash.ts';
import { useMobileViewport } from './shell/mobile-viewport.ts';
import { useWorkspace } from './workspace/workspace.ts';
import { STATISTICS_APPS } from '../core/library/statistics.ts';
import { provideStatistics } from '../components/statistics/statistics-context.ts';


import { BackupReminderBanner } from './workspace/backup-reminder-ui.ts';
import { ThemeMenu, type ThemeMenuHandle } from './theme/theme-menu.ts';
import { initializeTheme } from './theme/theme.ts';

import { useLandingEntry } from './landing/landing-entry.ts';


import { configuredAuthProvider } from './account/auth-provider.ts';
import { useAccountSession } from './account/auth-session.ts';
import { useCloudSync } from './sync/cloud-sync.ts';
import { subscribeStudySessions } from '../core/study/study-activity.ts';
import { tipsCatalog } from './tips/tips-content.ts';
import { Icon } from '../components/icon.ts';
import { AppIcon } from './shell/app-icon.ts';
import { deliverDueCheckInNotifications } from '../features/work/solve-it-grid/check-in-notifications.ts';

import { defineComponent, type PropType, computed, createApp, h, KeepAlive, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue';

import { lazyComponent, preloadLazyComponent, reloadWorkspaceKey } from '../components/lazy-component.ts';
import { requestLeave } from '../core/browser/leave-guards.ts';

const HomePage = lazyComponent(() => import(/* webpackChunkName: "page-home" */ './shell/home-page.ts').then(module => module.HomePage));
const TipsExperience = lazyComponent(() => import(/* webpackChunkName: "page-tips" */ './tips/tips-experience.ts').then(module => module.TipsExperience));
const GlobalStatistics = lazyComponent(() => import(/* webpackChunkName: "page-global-statistics" */ '../components/statistics/global-statistics.ts').then(module => module.GlobalStatistics));
const WorkspaceTools = lazyComponent(() => import(/* webpackChunkName: "page-workspace-tools" */ './workspace/workspace-tools.ts').then(module => module.WorkspaceTools));
const ChangelogPage = lazyComponent(() => import(/* webpackChunkName: "page-changelog-page" */ './shell/changelog-page.ts').then(module => module.ChangelogPage));
const DonatePage = lazyComponent(() => import(/* webpackChunkName: "page-donate-page" */ './shell/donate-page.ts').then(module => module.DonatePage));
const FeedbackPage = lazyComponent(() => import(/* webpackChunkName: "page-feedback-page" */ './shell/feedback-page.ts').then(module => module.FeedbackPage));
const ProfilePage = lazyComponent(() => import(/* webpackChunkName: "page-profile-page" */ './account/profile-page.ts').then(module => module.ProfilePage));

initializeTheme();

const TIPS_ENABLED = false;
const COMPATIBILITY_NOTICE_KEY = 'dynamic-learner.ui.compatibility-dismissed.v1';

const homeTipsFeature = Object.freeze({ id: 'home', label: appConfig.name });

const navigationItems = features.filter((feature) => !feature.hidden).map((item) => ({
  ...item,
  href: pageHref(item.path),
}));

if (!document.title) document.title = appConfig.name;

const App = defineComponent({
  name: 'App',
  setup() {
    useMobileViewport();
    const accountSession = useAccountSession(configuredAuthProvider);
    const oauthNewAccount = new URL(window.location.href).searchParams.get('auth') === 'created';
    onMounted(() => { void accountSession.restore(oauthNewAccount); });
    const workspace = useWorkspace();
    let safePullRoute = false;
    let studyActive = false;
    const unsubscribeStudy = subscribeStudySessions(active => { studyActive = active; });
    onBeforeUnmount(unsubscribeStudy);
    const cloudSync = useCloudSync(accountSession, workspace, () =>
      safePullRoute && !studyActive && document.visibilityState === 'visible');
    provide(reloadWorkspaceKey, async () => {
      if (!cloudSync.canReload()) throw new Error('Wait for the current account or synchronization operation to finish.');
      if (!requestLeave()) return;
      await workspace.flushForReload();
      if (!cloudSync.canReload()) throw new Error('Synchronization started. Reload after it finishes.');
      window.location.reload();
    });
    // Reminder delivery lives in the app shell, not in the grid view, so
    // navigating to another Dynamic Learner app does not stop notifications.
    function checkDueReminders() {
      if (workspace.ready.value && !workspace.needsReconcile.value) {
        deliverDueCheckInNotifications(workspace.state.value.features['solve-it-grid'].items);
      }
    }
    let reminderTimer: number | undefined;
    onMounted(() => {
      checkDueReminders();
      reminderTimer = window.setInterval(checkDueReminders, 5000);
      document.addEventListener('visibilitychange', checkDueReminders);
      window.addEventListener('focus', checkDueReminders);
    });
    onBeforeUnmount(() => {
      if (reminderTimer !== undefined) window.clearInterval(reminderTimer);
      document.removeEventListener('visibilitychange', checkDueReminders);
      window.removeEventListener('focus', checkDueReminders);
    });
    provideStatistics({
      data: () => workspace.state.value.statistics,
      setData: data => { workspace.state.value.statistics = data; },
      inventory: () => {
        const models = workspace.state.value.features;
        return { notebook: models.notebook.items, 'todo-list': models['todo-list'].items,
          'index-cards': models['index-cards'].items, 'word-search': models['word-search'].items,
          crossword: models.crossword.items, guide: models.guide.items,
          'knowledge-check': models['knowledge-check'].items, calculator: [] };
      },
    });
    const statisticsOpen = ref(false);
    const statisticsReturnFocus = ref<HTMLElement | null>(null);
    const backupMessage = ref('');
    const backupBusy = ref(false);
    const recoveryBusy = ref(false);
    const recoveryChoice = ref<'reload' | 'overwrite' | null>(null);
    const compatibilityDismissed = ref<string | null>(null);
    const compatibilityIgnored = ref<string | null>((() => {
      try { return localStorage.getItem(COMPATIBILITY_NOTICE_KEY); }
      catch { return null; }
    })());
    const compatibilityNoticeId = computed(() => {
      const status = workspace.compatibility.value;
      return status && status.mode !== 'normal'
        ? JSON.stringify([status.mode, status.databaseVersion, status.readOnly, status.issues])
        : null;
    });
    const compatibilityNoticeHidden = computed(() =>
      compatibilityNoticeId.value !== null &&
      (compatibilityDismissed.value === compatibilityNoticeId.value ||
       compatibilityIgnored.value === compatibilityNoticeId.value));
    function dismissCompatibility(persist: boolean) {
      const id = compatibilityNoticeId.value;
      if (!id) return;
      compatibilityDismissed.value = id;
      if (persist) {
        compatibilityIgnored.value = id;
        try { localStorage.setItem(COMPATIBILITY_NOTICE_KEY, id); }
        catch { /* Unavailable preferences must not affect workspace protections. */ }
      }
    }
    function showCompatibility() {
      compatibilityDismissed.value = null;
      compatibilityIgnored.value = null;
      try { localStorage.removeItem(COMPATIBILITY_NOTICE_KEY); }
      catch { /* The notice can still be restored for this visit. */ }
    }
    // Never reuse a previous confirmation for a later, unrelated conflict.
    watch(() => workspace.needsReconcile.value, needed => {
      if (!needed) recoveryChoice.value = null;
    });
    async function backUpNow() {
      if (backupBusy.value) return;
      backupBusy.value = true;
      backupMessage.value = '';
      try {
        await workspace.downloadBackup();
        workspace.backup.dismiss();
        backupMessage.value = 'Backup download started. Check your Downloads folder to confirm the file was saved.';
      } catch (error) {
        backupMessage.value = error instanceof Error ? error.message : 'The backup could not be downloaded.';
      } finally {
        backupBusy.value = false;
      }
    }
    async function saveUnsavedDraft() {
      if (recoveryBusy.value) return;
      recoveryBusy.value = true;
      backupMessage.value = '';
      try {
        await workspace.downloadLocalDraft();
        backupMessage.value = 'Unsaved workspace draft download started. Confirm the file was saved before replacing either copy.';
      } catch (error) {
        backupMessage.value = error instanceof Error ? error.message : 'The draft could not be downloaded.';
      } finally {
        recoveryBusy.value = false;
      }
    }

    async function discardAndReload() {
      if (recoveryBusy.value) return;
      recoveryBusy.value = true;
      backupMessage.value = '';
      try {
        await workspace.reloadSavedWorkspace();
        if (!workspace.needsReconcile.value) {
          recoveryChoice.value = null;
          backupMessage.value = 'Loaded the latest saved workspace from IndexedDB.';
        }
      } catch (error) {
        backupMessage.value = error instanceof Error ? error.message : 'Saved data could not be loaded.';
      } finally {
        recoveryBusy.value = false;
      }
    }

    async function overwriteSavedWorkspace() {
      if (recoveryBusy.value) return;
      recoveryBusy.value = true;
      backupMessage.value = '';
      try {
        await workspace.overwriteSavedWorkspace();
        recoveryChoice.value = null;
        backupMessage.value = 'Your draft is now the saved workspace. Saving has resumed.';
      } catch (error) {
        recoveryChoice.value = null;
        backupMessage.value = error instanceof Error ? error.message : 'The saved workspace could not be overwritten.';
      } finally {
        recoveryBusy.value = false;
      }
    }

    const sidebarOpen = ref(false);
    const overflowOpen = ref(false);
    const overflowButton = ref<HTMLButtonElement | null>(null);
    const compactMedia = window.matchMedia('(max-width: 700px), (max-width: 1100px) and (pointer: coarse)');
    const compactHeader = ref(compactMedia.matches);
    function updateCompactHeader() {
      compactHeader.value = compactMedia.matches;
      overflowOpen.value = false;
    }
    onMounted(() => compactMedia.addEventListener('change', updateCompactHeader));
    onBeforeUnmount(() => compactMedia.removeEventListener('change', updateCompactHeader));
    async function closeOverflow(restore = true) {
      overflowOpen.value = false;
      await nextTick();
      if (restore) overflowButton.value?.focus({ preventScroll: true });
    }
    function openSecondary(action: (trigger: HTMLElement | null) => void, event: MouseEvent) {
      const trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
      if (!compactHeader.value) { action(trigger); return; }
      void closeOverflow(false).then(() => action(overflowButton.value));
    }
    const menuButton = ref<HTMLButtonElement | null>(null);
    const tipsExperience = ref<TipsHandle | null>(null);
    const themeMenu = ref<ThemeMenuHandle | null>(null);
    const main = ref<HTMLElement | null>(null);
    let focusContentOnClose = false;
    async function openLandingDocument(href: string) {
      if (!cloudSync.canReload()) {
        window.alert('Wait for the current account or synchronization operation to finish.');
        return;
      }
      try {
        await workspace.flushForReload();
        if (!cloudSync.canReload()) throw new Error('Synchronization started. Open the landing page after it finishes.');
        window.location.assign(href);
      } catch (error) {
        window.alert(error instanceof Error ? error.message : 'The workspace could not be saved safely.');
      }
    }
    const { currentPath, navigate, replaceRoute } = useNavigation(onNavigate, openLandingDocument);
    const landing = useLandingEntry(currentPath, accountSession.state, replaceRoute);
    watch(currentPath, applyRouteMetadata, { immediate: true });
    const activeFolder = computed(() => homeFolderDefinitions.find(folder => homeFolderPath(folder.id) === currentPath.value));
    const isHome = computed(() => currentPath.value === '/' || activeFolder.value !== undefined);
    watch(currentPath, path => {
      safePullRoute = isHome.value || path === '/profile/';
      if (safePullRoute) cloudSync.resumeDeferred();
    }, { immediate: true });
    const syncIndicator = computed(() => {
      const status = cloudSync.status.value;
      if (!cloudSync.online.value) return { icon: 'cloud-off', label: 'Offline', tone: 'neutral', busy: false };
      if (status === 'loading' || status === 'checking' || status === 'syncing') {
        return { icon: 'refresh-cw', label: status === 'syncing' ? 'Syncing…' : 'Checking…', tone: 'neutral', busy: true };
      }
      if (status === 'synced') return { icon: 'cloud-check', label: 'Synced', tone: 'success', busy: false };
      if (status === 'conflict' || status === 'error') return { icon: 'cloud-alert', label: 'Needs attention', tone: 'error', busy: false };
      return { icon: 'cloud-pending', label: cloudSync.automaticEnabled.value ? 'Pending' : 'Manual sync', tone: 'neutral', busy: false };
    });
    const activeFeature = computed(() => features.find((feature) => feature.path === currentPath.value));
    const isChangelog = computed(() => currentPath.value === '/changelog/');
    const isDonate = computed(() => currentPath.value === '/donate/');
    const isFeedback = computed(() => currentPath.value === '/feedback/');
    const isProfile = computed(() => currentPath.value === '/profile/');
    const accountChecking = computed(() => accountSession.state.value.status === 'checking');
    const guestAccount = computed(() => !accountChecking.value && accountSession.state.value.status !== 'authenticated');
    const isStandalonePage = computed(() => isChangelog.value || isDonate.value || isFeedback.value || isProfile.value);
    // Start the selected route's existing async chunk while storage opens.
    // Do not download Home if the account-aware welcome decision may redirect.
    watch([currentPath, landing.pending], ([_path, pending]) => {
      if (pending) return;
      if (isHome.value) preloadLazyComponent(HomePage);
      else if (isChangelog.value) preloadLazyComponent(ChangelogPage);
      else if (isDonate.value) preloadLazyComponent(DonatePage);
      else if (isFeedback.value) preloadLazyComponent(FeedbackPage);
      else if (isProfile.value) preloadLazyComponent(ProfilePage);
      else activeFeature.value?.preload();
    }, { immediate: true });
    useStartupSplash(main,
      () => !landing.pending.value && (isStandalonePage.value || workspace.ready.value || Boolean(workspace.storageProblem.value)),
      () => isStandalonePage.value || !workspace.ready.value || isHome.value || Boolean(activeFeature.value));
    const tipsFeature = computed(() => {
      if (!TIPS_ENABLED) return null;
      const feature = activeFeature.value ?? (currentPath.value === '/' ? homeTipsFeature : null);
      return feature && tipsCatalog[feature.id]?.sections.length ? feature : null;
    });
    function closeSidebar() {
      focusContentOnClose = false;
      sidebarOpen.value = false;
    }

    async function onNavigate() {
      overflowOpen.value = false;
      focusContentOnClose = true;
      if (sidebarOpen.value) {
        sidebarOpen.value = false;
      } else {
        await nextTick();
        main.value?.focus();
      }
    }

    async function restoreFocus() {
      await nextTick();
      (focusContentOnClose ? main.value : menuButton.value)?.focus();
    }

    function renderSyncStatus(inDrawer: boolean) {
      return accountSession.state.value.status === 'authenticated' ? h('div', { class: ['cloud-sync-status', inDrawer && 'drawer-sync-status'] }, [
            inDrawer ? null : h('span', { class: 'cloud-sync-divider', 'aria-hidden': 'true' }),
            h('a', {
              href: pageHref('/profile/'),
              class: ['quiet-button app-header-action cloud-sync-trigger', 'cloud-sync-trigger--' + syncIndicator.value.tone, {
                'cloud-sync-trigger--busy': syncIndicator.value.busy,
              }],
              title: 'Workspace sync: ' + syncIndicator.value.label + ' — ' + cloudSync.message.value,
              'aria-label': 'Workspace sync: ' + syncIndicator.value.label + '. Open cloud synchronization settings.',
              onClick: (event: MouseEvent) => navigate(event, '/profile/'),
            }, [
              h(Icon, { name: syncIndicator.value.icon }),
              h('span', { class: 'cloud-sync-label' }, inDrawer ? 'Sync · ' + syncIndicator.value.label : syncIndicator.value.label),
            ]),
            cloudSync.status.value === 'pending' && cloudSync.online.value &&
              cloudSync.cooldownSeconds.value === 0 && !accountSession.busy.value &&
              !cloudSync.settingsBusy.value && !cloudSync.handoffRequired.value && workspace.ready.value && !workspace.needsReconcile.value &&
              workspace.compatibility.value?.mode === 'normal'
              ? h('button', {
                type: 'button', class: 'icon-button cloud-sync-immediate',
                title: 'Sync immediately', 'aria-label': 'Sync immediately',
                onClick: () => { void cloudSync.sync(); },
              }, [h(Icon, { name: 'refresh-cw' })]) : null,
          ]) : null;
    }
    function renderHeaderActions() {
      return [
          compatibilityNoticeHidden.value ? h('button', {
            type: 'button', class: 'quiet-button app-header-action compatibility-status-button',
            title: 'Compatibility notice hidden. Storage protections still apply. Show details.',
            'aria-label': 'Show hidden workspace compatibility notice',
            onClick: (event: MouseEvent) => openSecondary(() => { showCompatibility(); if (compactHeader.value) overflowButton.value?.focus(); }, event),
          }, [h('span', { class: 'compatibility-status-dot', 'aria-hidden': 'true' }),
            h('span', { class: 'app-header-action-label' },
              workspace.compatibility.value?.readOnly ? 'Read-only' : 'Compatibility')]) : null,
          h('button', {
            type: 'button', class: 'quiet-button app-header-action',
            title: 'Workspace statistics', 'aria-label': 'Open workspace statistics', 'aria-haspopup': 'dialog',
            onClick: (event: MouseEvent) => openSecondary(trigger => { statisticsReturnFocus.value = trigger; statisticsOpen.value = true; }, event),
          }, [h(Icon, { name: 'statistics' }), h('span', { class: 'app-header-action-label' }, 'Statistics')]),
          workspace.backup.showIndicator.value ? h('button', {
            type: 'button',
            class: ['quiet-button', 'app-header-action', 'backup-indicator', {
              'is-urgent': workspace.backup.stage.value === 3,
            }],
            title: 'Backup needed — open Workspace backups',
            'aria-label': 'Backup needed. Open navigation to backup controls.',
            onClick: (event: MouseEvent) => openSecondary(() => { sidebarOpen.value = true; }, event),
          }, [
            h(Icon, { name: 'download' }),
            h('span', { class: 'app-header-action-label' }, 'Backup'),
          ]) : null,
          h('button', {
            type: 'button',
            class: 'quiet-button app-header-action theme-trigger',
            title: 'Theme settings',
            'aria-haspopup': 'dialog',
            onClick: (event: MouseEvent) => openSecondary(trigger => themeMenu.value?.open(trigger), event),
          }, [
            h(Icon, { name: 'theme' }),
            h('span', { class: 'app-header-action-label' }, 'Theme'),
          ]),
          h('a', {
            href: pageHref('/profile/'),
            class: ['quiet-button app-header-action profile-trigger', {
              'profile-trigger--checking': accountChecking.value,
            }],
            title: accountChecking.value ? 'Checking account session' :
              guestAccount.value ? 'Sign in to Dynamic Learner' : 'Your profile',
            'aria-label': accountChecking.value ? 'Checking account session' :
              guestAccount.value ? 'Sign in to Dynamic Learner' : 'Open your profile',
            'aria-current': isProfile.value ? 'page' : undefined,
            onClick: (event: MouseEvent) => navigate(event, '/profile/'),
          }, [
            h(Icon, { name: accountChecking.value ? 'loading' : guestAccount.value ? 'log-in' : 'user-round' }),
            h('span', { class: 'app-header-action-label profile-trigger-labels' }, [
              h('span', accountChecking.value ? (compactHeader.value ? 'Checking account…' : '') : guestAccount.value ? 'Sign in' : 'Profile'),
              h('span', { class: 'profile-trigger-measure', 'aria-hidden': 'true' }, 'Sign in'),
              h('span', { class: 'profile-trigger-measure', 'aria-hidden': 'true' }, 'Profile'),
            ]),
          ]),
          tipsFeature.value ? h('button', {
            type: 'button',
            class: 'quiet-button app-header-action tips-trigger',
            title: currentPath.value === '/' ? 'Show tips' : `Show ${tipsFeature.value.label} tips`,
            'aria-haspopup': 'dialog',
            onClick: (event: MouseEvent) => openSecondary(trigger => tipsExperience.value?.open(trigger), event),
          }, [
            h(Icon, { name: 'lightbulb' }),
            h('span', { class: 'app-header-action-label tips-trigger-label' }, 'Tips'),
          ]) : null,
          h('span', { class: 'header-action-divider', 'aria-hidden': 'true' }),
          h('a', {
            href: pageHref('/feedback/'),
            class: 'quiet-button app-header-action header-shortcut',
            title: 'Feedback',
            'aria-label': 'Open feedback page',
            'aria-current': isFeedback.value ? 'page' : undefined,
            onClick: (event: MouseEvent) => navigate(event, '/feedback/'),
          }, [
            h(Icon, { name: 'feedback' }),
            h('span', { class: 'app-header-action-label' }, 'Feedback'),
          ]),
          h('a', {
            href: pageHref('/changelog/'),
            class: 'quiet-button app-header-action header-shortcut',
            title: 'Changelog',
            'aria-label': 'Open changelog',
            'aria-current': isChangelog.value ? 'page' : undefined,
            onClick: (event: MouseEvent) => navigate(event, '/changelog/'),
          }, [
            h(Icon, { name: 'history-settings' }),
            h('span', { class: 'app-header-action-label' }, 'Changelog'),
          ]),
          h('a', {
            href: pageHref('/donate/'),
            class: 'quiet-button app-header-action header-shortcut',
            title: 'Donate',
            'aria-label': 'Open donate page',
            'aria-current': isDonate.value ? 'page' : undefined,
            onClick: (event: MouseEvent) => navigate(event, '/donate/'),
          }, [
            h(Icon, { name: 'donate' }),
            h('span', { class: 'app-header-action-label' }, 'Donate'),
          ]),
        ];
    }

    return () => landing.pending.value
        ? null
        : h('div', {
      class: 'app-shell',
    }, [
      h('header', { class: 'app-header' }, [
        h('button', {
          ref: menuButton,
          type: 'button',
          class: 'menu-toggle',
          'aria-label': sidebarOpen.value ? 'Close navigation' : 'Open navigation',
          'aria-expanded': sidebarOpen.value,
          'aria-controls': 'app-navigation',
          onClick: () => { sidebarOpen.value = true; },
        }, [h('svg', {
          class: 'menu-icon',
          viewBox: '0 0 18 14',
          width: 18,
          height: 14,
          fill: 'currentColor',
          'aria-hidden': 'true',
          focusable: 'false',
        }, [
          h('rect', { x: 0, y: 0, width: 18, height: 2, rx: 1 }),
          h('rect', { x: 0, y: 6, width: 18, height: 2, rx: 1 }),
          h('rect', { x: 0, y: 12, width: 18, height: 2, rx: 1 }),
        ])]),
        activeFeature.value
          ? activeFeature.value.image
            ? h(AppIcon, { name: activeFeature.value.id, imageClass: 'app-logo app-header-logo' })
            : h(Icon, { name: activeFeature.value.icon, class: 'app-logo app-header-logo' })
          : activeFolder.value
            ? activeFolder.value.image
              ? h(AppIcon, { name: activeFolder.value.id, imageClass: 'app-logo app-header-logo' })
              : h(Icon, { name: 'folder', class: 'app-logo app-header-logo' })
          : currentPath.value === '/'
            ? h(AppIcon, { name: 'dynamic-learner', imageClass: 'app-logo app-header-logo' })
            : h(Icon, { name: isChangelog.value ? 'history-settings' : isDonate.value ? 'donate' : isFeedback.value ? 'feedback' : isProfile.value ? (guestAccount.value ? 'log-in' : 'user-round') : 'document' }),
        h('div', { class: 'app-header-title' }, [
          h('h1', isChangelog.value ? 'Changelog' : isDonate.value ? 'Donate' : isFeedback.value ? 'Feedback' : isProfile.value ? (guestAccount.value ? 'Sign in' : 'Profile')
            : activeFeature.value?.label ?? activeFolder.value?.label ?? (currentPath.value === '/' ? appConfig.name : 'Page not found')),
          compactHeader.value ? null : renderSyncStatus(false),
        ]),
        compactHeader.value ? h('button', {
          ref: overflowButton, type: 'button', class: 'icon-button header-overflow-trigger',
          'aria-label': 'More actions', 'aria-haspopup': 'dialog', 'aria-expanded': overflowOpen.value,
          onClick: () => { overflowOpen.value = true; },
        }, [
          h('svg', { class: 'ui-icon', viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': 'true', focusable: 'false' },
            [5, 12, 19].map(x => h('circle', { cx: x, cy: 12, r: 1.7 }))),
          compatibilityNoticeHidden.value || workspace.backup.showIndicator.value
            ? h('span', { class: ['header-overflow-dot', (compatibilityNoticeHidden.value || workspace.backup.stage.value === 3) && 'is-urgent'], 'aria-hidden': 'true' }) : null,
        ]) : h('div', { class: 'app-header-actions' }, renderHeaderActions()),
      ]),
      h(NavigationDrawer, {
        open: sidebarOpen.value,
        title: appConfig.name,
        logoName: 'dynamic-learner',
        homeHref: pageHref('/'),
        changelogHref: pageHref('/changelog/'),
        donateHref: pageHref('/donate/'),
        feedbackHref: pageHref('/feedback/'),
        items: navigationItems,
        activePath: currentPath.value,
        onClose: closeSidebar,
        onNavigate: navigate,
        onClosed: restoreFocus,
      }, {
        status: () => compactHeader.value ? renderSyncStatus(true) : null,
        footer: () => h(WorkspaceTools, { workspace, canReset: cloudSync.canReload }),
      }),
      overflowOpen.value && compactHeader.value ? h(HeaderOverflow, { onClose: () => { void closeOverflow(); } }, {
        default: renderHeaderActions,
      }) : null,
      h(ThemeMenu, { ref: themeMenu }),
      TIPS_ENABLED ? h(TipsExperience, {
        ref: tipsExperience,
        feature: tipsFeature.value,
        catalog: tipsCatalog,
        storageKey: 'dynamic-learner.tips.v1',
      }) : null,
      workspace.compatibility.value && workspace.compatibility.value.mode !== 'normal' &&
      !compatibilityNoticeHidden.value
        ? h('aside', { class: 'workspace-storage-warning workspace-compatibility-notice', role: 'status',
          'aria-label': 'Workspace compatibility' }, [
          h('div', { class: 'workspace-compatibility-copy' }, [
            h('strong', workspace.compatibility.value.readOnly
              ? 'Workspace recovery — read-only' : 'Compatibility mode — newer data preserved'),
            ...workspace.compatibility.value.issues.map(issue => h('p', issue)),
            h('p', workspace.compatibility.value.readOnly
              ? 'Use a compatible build to edit this workspace, or download a raw rescue and reset local workspace data from the navigation drawer.'
              : 'Supported apps remain editable. Unsupported records are protected. Download a raw rescue before resetting local workspace data.'),
            h('p', { class: 'workspace-compatibility-clarification' },
              'Hiding this notice never bypasses workspace validation, read-only recovery, or backup restrictions.'),
          ]),
          h('div', { class: 'workspace-compatibility-actions' }, [
            h('button', { type: 'button', class: 'quiet-button',
              title: 'Remember this compatibility condition in this browser. A different warning will still appear.',
              onClick: () => dismissCompatibility(true) }, 'Ignore this warning'),
            h('button', { type: 'button', class: 'icon-button',
              title: 'Dismiss compatibility notice', 'aria-label': 'Dismiss compatibility notice',
              onClick: () => dismissCompatibility(false) }, '×'),
          ]),
        ]) : null,
      workspace.storageProblem.value ? h('p', {
        class: 'workspace-storage-warning', role: 'alert',
      }, workspace.storageProblem.value) : null,
      workspace.needsReconcile.value ? h('section', {
        class: 'workspace-storage-warning', role: 'alert', 'aria-label': 'Unsaved workspace changes',
      }, [
        h('p', 'Some changes in this tab may not be saved. Choose which workspace to keep, or download your draft.'),
        h('div', { class: 'workspace-actions' }, [
          h('button', {
            type: 'button', class: 'quiet-button', disabled: recoveryBusy.value,
            onClick: () => { void saveUnsavedDraft(); },
          }, recoveryBusy.value ? 'Working…' : 'Download unsaved draft'),
          recoveryChoice.value !== 'overwrite' ? h('button', {
            type: 'button', class: 'quiet-button', disabled: recoveryBusy.value,
            onClick: () => {
              if (recoveryChoice.value !== 'reload') recoveryChoice.value = 'reload';
              else void discardAndReload();
            },
          }, recoveryChoice.value === 'reload' ? 'Discard draft and reload' : 'Reload saved workspace') : null,
          workspace.ready.value && workspace.compatibility.value?.mode === 'normal' && recoveryChoice.value !== 'reload' ? h('button', {
            type: 'button', class: 'quiet-button delete-button', disabled: recoveryBusy.value,
            onClick: () => {
              if (recoveryChoice.value !== 'overwrite') recoveryChoice.value = 'overwrite';
              else void overwriteSavedWorkspace();
            },
          }, recoveryChoice.value === 'overwrite' ? 'Confirm overwrite' : 'Overwrite saved workspace') : null,
          recoveryChoice.value ? h('button', {
            type: 'button', class: 'quiet-button', disabled: recoveryBusy.value,
            onClick: () => { recoveryChoice.value = null; },
          }, 'Cancel') : null,
        ]),
        recoveryChoice.value === 'reload'
          ? h('p', 'Reloading discards unsaved changes in this tab. Make sure your draft has been downloaded.')
          : recoveryChoice.value === 'overwrite'
            ? h('p', 'Overwrite uses this tab’s entire draft as the saved workspace. Changes saved in other tabs that are missing from this draft will no longer be active. The previous workspace is retained for recovery.')
            : null,
      ]) : null,
      workspace.backup.problem.value ? h('p', {
        class: 'workspace-storage-warning', role: 'alert',
      }, workspace.backup.problem.value) : null,
      h(BackupReminderBanner, { reminders: workspace.backup, busy: backupBusy.value, onBackup: () => { void backUpNow(); } }),
      backupMessage.value ? h('p', {
        class: 'workspace-message backup-app-message', role: 'status',
      }, [
        backupMessage.value,
        h('button', {
          type: 'button', class: 'icon-button',
          'aria-label': 'Dismiss backup message', onClick: () => { backupMessage.value = ''; },
        }, '×'),
      ]) : null,
      h('div', { class: 'app-layout' }, [
        h('main', {
          ref: main,
          class: ['app-content', {
            'app-content--home': isHome.value,
            'app-content--formal-language': !isStandalonePage.value && isSingletonFeature(activeFeature.value?.id),
            'app-content--workspace': ['notebook', 'todo-list', 'solve-it-grid', 'index-cards', 'word-search', 'crossword', 'guide', 'knowledge-check'].includes(activeFeature.value?.id ?? ''),
          }],
          tabindex: -1,
          inert: isStandalonePage.value ? false : (workspace.compatibility.value?.readOnly ?? false),
          'aria-busy': !isStandalonePage.value && !workspace.ready.value && !workspace.storageProblem.value,
        }, [
          isChangelog.value ? h(ChangelogPage) : isDonate.value ? h(DonatePage, { onNavigate: navigate }) : isFeedback.value ? h(FeedbackPage) : isProfile.value ? h(ProfilePage, {
            session: accountSession,
            cloudSync,
          }) : !workspace.ready.value
            ? workspace.storageProblem.value
              ? h('section', { class: 'workspace-loading', role: 'alert' }, [
                h('h2', 'Workspace unavailable'),
                h('p', workspace.storageProblem.value),
                h('p', 'Editing is disabled until the saved data has been loaded safely.'),
              ])
              : h('span', { class: 'visually-hidden', role: 'status' }, 'Opening your workspace…')
            : [
              isHome.value ? h(HomePage, { folder: activeFolder.value, onNavigate: navigate }) : null,
              h(KeepAlive, { key: workspace.revision.value }, {
                default: () => activeFeature.value?.render(workspace.state.value.features) ?? null,
              }),
            ],
        ]),
      ]),
      statisticsOpen.value ? h(GlobalStatistics, {
        apps: features.flatMap(feature => {
          const id = STATISTICS_APPS.find(candidate => candidate === feature.id);
          return id ? [{ id, label: feature.label }] : [];
        }),
        returnFocus: statisticsReturnFocus.value,
        onClose: () => { statisticsOpen.value = false; },
      }) : null,
      activeFeature.value || isHome.value ? h('span', {
        class: 'app-version',
      }, `v${activeFeature.value?.version ?? appConfig.version}`) : null,
    ]);
  },
});

createApp(App).mount('#app');
