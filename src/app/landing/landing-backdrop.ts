// Enhance the existing static illustration without replacing any page markup.
export function enableLandingBackdrop(): void {
  const surface = document.querySelector<HTMLElement>('.landing-backdrop');
  const button = document.querySelector<HTMLButtonElement>('.landing-motion-toggle');
  const icon = button?.querySelector('path');
  if (!surface || !button || !icon) return;

  const motifs = Array.from(surface.querySelectorAll<HTMLElement>('[data-landing-motif]'));
  if (!motifs.length) return;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const bursts = new Map<HTMLElement, { timer: number; reaction?: HTMLElement }>();
  let nextId = 0;
  let paused = false;

  function removeBurst(burst: HTMLElement) {
    const active = bursts.get(burst);
    if (!active) return;
    window.clearTimeout(active.timer);
    bursts.delete(burst);
    burst.remove();
    if (active.reaction && ![...bursts.values()].some(other => other.reaction === active.reaction)) {
      active.reaction.classList.remove('is-reacting');
    }
  }

  function clearBursts() {
    for (const burst of bursts.keys()) removeBurst(burst);
  }

  function syncMotion() {
    surface!.classList.toggle('is-paused', paused || reducedMotion.matches);
    if (paused || reducedMotion.matches) clearBursts();
    button!.hidden = reducedMotion.matches;
    const label = paused ? 'Resume background animation' : 'Pause background animation';
    button!.setAttribute('aria-label', label);
    button!.title = label;
    icon!.setAttribute('d', paused ? 'm8 5 11 7-11 7Z' : 'M8 5v14M16 5v14');
  }

  function span(className: string) {
    const element = document.createElement('span');
    element.className = className;
    return element;
  }

  surface.addEventListener('click', event => {
    if (paused || reducedMotion.matches || event.button !== 0) return;
    const rect = surface.getBoundingClientRect();
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-landing-motif]') : null;
    const id = ++nextId;
    const motif = target && motifs.includes(target) ? target : motifs[(id - 1) % motifs.length];
    const artwork = motif.querySelector('svg');
    if (!artwork) return;
    const oldest = bursts.keys().next().value;
    if (bursts.size >= 10 && oldest) removeBurst(oldest);
    const burst = document.createElement('div');
    burst.className = 'landing-sketch-burst';
    burst.style.left = (event.clientX - rect.left) + 'px';
    burst.style.top = (event.clientY - rect.top) + 'px';
    const pop = span('landing-sketch-pop');
    pop.append(artwork.cloneNode(true));
    burst.append(span('landing-sketch-ring'), pop);
    for (let index = 0; index < 8; index++) {
      const angle = index * Math.PI / 4 + id * 0.17;
      const distance = index % 2 ? 46 : 70;
      const spark = span('landing-sketch-spark');
      spark.style.setProperty('--dx', Math.round(Math.cos(angle) * distance) + 'px');
      spark.style.setProperty('--dy', Math.round(Math.sin(angle) * distance) + 'px');
      spark.style.setProperty('--angle', Math.round(angle * 180 / Math.PI) + 'deg');
      burst.append(spark);
    }
    const reaction = target?.querySelector<HTMLElement>('.landing-motif-artwork') ?? undefined;
    if (reaction) {
      reaction.classList.remove('is-reacting');
      void reaction.offsetWidth; // Restart only the clicked illustration.
      reaction.classList.add('is-reacting');
    }
    surface.append(burst);
    bursts.set(burst, { reaction, timer: window.setTimeout(() => removeBurst(burst), 1050) });
  });
  button.addEventListener('click', () => { paused = !paused; syncMotion(); });
  reducedMotion.addEventListener('change', syncMotion);
  window.addEventListener('pagehide', clearBursts);
  syncMotion();
}
