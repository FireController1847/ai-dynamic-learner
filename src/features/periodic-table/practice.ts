import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref } from 'vue';
import { useStudySession } from '../../components/use-study-session.ts';
import { registerLeaveGuard } from '../../core/leave-guards.ts';
import { type ElementSymbol } from './elements.ts';
import { answer, choices, correct, fields, loadPractice, loadRound, pool, questions, savePractice, saveRound,
  type Blank, type Field, type Mode } from './practice-model.ts';

export function usePractice(focus: (index: number) => void) {
  const saved = loadPractice();
  const paused = ref(loadRound());
  const options = ref(saved.settings);
  const history = ref(saved.history);
  const warning = ref(saved.warning);
  const scope = computed(() => pool(options.value));
  const mode = ref<Mode | 'Explore'>('Explore');
  const phase = ref<'setup' | 'running' | 'results'>('setup');
  const running = computed(() => phase.value === 'running');
  const learning = computed(() => mode.value === 'Learn');
  const items = ref<Blank[]>([]);
  const current = ref(0);
  const active = computed(() => items.value[current.value]);
  const feedback = ref('');
  const failed = ref(false);
  const expired = ref(false);
  const seconds = ref(0);
  const dragged = ref('');
  const remaining = computed(() => items.value.filter(b => learning.value ? !b.solved : !b.input.trim()).length);
  const misses = computed(() => items.value.filter(b => b.missed || b.hint || !correct(b)));
  const lookup = computed(() => new Map(items.value.map((item, index) => [item.symbol + ':' + item.field, index])));
  // Keep distractors stable when revisiting a question.
  const banks = ref<string[][]>([]);
  const bank = computed(() => banks.value[current.value] ?? []);
  let deadline = 0;
  let timer: number | undefined;
  let visible = true;
  useStudySession(running);

  function canLeave() {
    return !running.value || window.confirm('End this round? Unsubmitted answers will be lost.');
  }
  const unregister = registerLeaveGuard(() => {
    if (!visible || !running.value) return true;
    if (!canLeave()) return false;
    discard();
    return true;
  });
  function beforeUnload(event: BeforeUnloadEvent) {
    if (visible && running.value) {
      event.preventDefault();
      event.returnValue = '';
    }
  }
  onMounted(() => window.addEventListener('beforeunload', beforeUnload));
  onActivated(() => { visible = true; tick(); });
  onDeactivated(() => { visible = false; });
  onBeforeUnmount(() => {
    unregister();
    window.removeEventListener('beforeunload', beforeUnload);
    window.clearInterval(timer);
  });

  function configure(next: typeof mode.value) {
    if (!canLeave()) return;
    discard();
    mode.value = next;
  }

  function discard() {
    window.clearInterval(timer);
    deadline = 0;
    phase.value = 'setup';
    items.value = [];
    feedback.value = '';
  }

  function pause() {
    if (!running.value || deadline || mode.value === 'Explore') return;
    if (paused.value && !window.confirm('Replace your previously saved round?')) return;
    const round = { mode: mode.value, settings: options.value, current: current.value, items: items.value, banks: banks.value };
    if (!saveRound(round)) {
      warning.value = 'Could not save this round. It is still active.';
      return;
    }
    paused.value = loadRound();
    if (!paused.value) {
      warning.value = 'Could not reopen the saved round. It is still active.';
      return;
    }
    discard();
  }

  function resume() {
    const round = paused.value;
    if (!round || running.value || round.mode !== mode.value) return;
    if (!saveRound(null)) { warning.value = 'Could not release the saved round.'; return; }
    paused.value = null;
    options.value = round.settings;
    items.value = round.items;
    banks.value = round.banks;
    current.value = round.current;
    expired.value = failed.value = false;
    seconds.value = deadline = 0;
    feedback.value = dragged.value = '';
    phase.value = 'running';
    void nextTick(() => focus(current.value));
  }

  function start(retry = false) {
    const list = questions(options.value, retry ? misses.value : undefined);
    if (!list.length) return;
    items.value = list;
    banks.value = options.value.method === 'Type' ? [] : list.map(b =>
      choices(b, options.value.method === 'Multiple choice' ? 4 : 8));
    current.value = 0;
    expired.value = failed.value = false;
    feedback.value = dragged.value = '';
    phase.value = 'running';
    warning.value = savePractice(options.value, history.value);
    seconds.value = learning.value ? 0 : options.value.minutes * 60;
    deadline = seconds.value ? Date.now() + seconds.value * 1000 : 0;
    if (deadline) timer = window.setInterval(tick, 250);
    void nextTick(() => focus(0));
  }

  function finish(timeout = false) {
    if (!running.value) return;
    window.clearInterval(timer);
    expired.value = timeout || Boolean(deadline && Date.now() >= deadline);
    phase.value = 'results';
    for (const b of items.value) {
      const entry = history.value[b.symbol] ?? { right: 0, total: 0 };
      entry.total++;
      if (!b.missed && !b.hint && correct(b)) entry.right++;
      history.value[b.symbol] = entry;
    }
    warning.value = savePractice(options.value, history.value);
  }

  function tick() {
    if (!running.value || !deadline) return;
    seconds.value = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    if (!seconds.value) finish(true);
  }

  function activate(index: number, moveFocus = false) {
    if (!running.value || !items.value[index] || items.value[index].solved) return;
    if (index !== current.value) {
      current.value = index;
      feedback.value = '';
      failed.value = false;
    }
    if (moveFocus) void nextTick(() => focus(index));
  }

  function step(direction = 1, blanksOnly = false) {
    for (let offset = 1; offset <= items.value.length; offset++) {
      const next = (current.value + offset * direction + items.value.length) % items.value.length;
      const b = items.value[next];
      if (!b.solved && (!blanksOnly || !b.input.trim())) {
        activate(next, true);
        return;
      }
    }
    feedback.value = 'All blanks filled. Review your answers or submit.';
  }

  function edit(index: number, value: string) {
    tick();
    if (!running.value || items.value[index].solved) return;
    activate(index);
    items.value[index].input = value.slice(0, 64);
    feedback.value = '';
    failed.value = false;
  }

  function check(index: number, advance = true) {
    tick();
    if (!running.value || items.value[index].solved) return;
    activate(index);
    const b = items.value[index];
    if (!learning.value) {
      if (advance) step(1, !options.value.guided);
      return;
    }
    if (!correct(b)) {
      if (b.input.trim()) b.missed = true;
      failed.value = true;
      feedback.value = b.input.trim() ? 'Try again.' : 'Enter an answer first.';
      return;
    }
    b.solved = true;
    if (!remaining.value) { finish(); return; }
    if (advance) step();
    feedback.value = 'Correct · ' + fields[b.field] + ' · ' + answer(b.symbol, b.field);
  }

  function place(index: number, value: string) {
    if (!bank.value.includes(value) || !running.value || items.value[index].solved) return;
    if (!banks.value[index].includes(value)) {
      const choices = banks.value[index];
      const different = choices.findIndex(v => v !== answer(items.value[index].symbol, items.value[index].field));
      choices[different] = value;
    }
    edit(index, value);
    if (learning.value || options.value.guided) check(index);
  }

  function indexFor(s: ElementSymbol, field: Field) {
    return lookup.value.get(s + ':' + field);
  }

  return { options, history, warning, scope, mode, phase, running, learning, items, current, active,
    paused, pause, resume, feedback, failed, expired, seconds, dragged, remaining, misses, bank, configure, start, finish,
    activate, step, edit, check, place, indexFor };
}
export type Practice = ReturnType<typeof usePractice>;
