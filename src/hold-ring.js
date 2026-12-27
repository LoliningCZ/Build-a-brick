// The ring around your finger or the pointer that fills up while you hold something.
/** Taps are over before the ring appears. */
const LATER = 110;

export function createHoldRing(holdTime) {
  document.body.insertAdjacentHTML('beforeend', `<svg id="hold-ring" viewBox="0 0 96 96" aria-hidden="true" hidden>
    <circle cx="48" cy="48" r="42" /><circle cx="48" cy="48" r="42" pathLength="100" /></svg>`);
  const ring = document.getElementById('hold-ring');
  ring.lastElementChild.style.animationDuration = `${holdTime - LATER}ms`;
  let timer = 0;

  function hide() {
    clearTimeout(timer);
    ring.toggleAttribute('hidden', true);
  }
  return {
    show(x, y) {
      hide();
      ring.style.transform = `translate(${x}px, ${y}px)`;
      timer = setTimeout(() => ring.toggleAttribute('hidden', false), LATER);
    },
    hide,
  };
}
