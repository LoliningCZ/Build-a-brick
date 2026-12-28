// What is different on a phone: which layout it has, and room beside the settings for what you are changing.
/** The same two sizes as in style.css: a phone held upright, with everything at the bottom, and one held sideways. */
export const upright = matchMedia('(max-width: 599px) and (orientation: portrait)');
export const sideways = matchMedia('(max-height: 480px) and (orientation: landscape)');
export const isSmall = () => upright.matches || sideways.matches;

export const openSettings = () => document.querySelector('.settings:not([hidden])');

/** So many pixels stay free around what you change. */
const FREE = 34;

/** Slides the picture aside while the settings would cover the wall or floor they belong to. */
export function createClearance(camera, canvas) {
  const now = { x: 0, y: 0 };
  const goal = { x: 0, y: 0 };
  let subject = null;
  let seen = '';
  let steady = false;

  function apply() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (now.x || now.y) camera.setViewOffset(width, height, now.x, now.y, width, height);
    else if (camera.view?.enabled) camera.clearViewOffset();
  }

  function aim(panel) {
    const { clientWidth: width, clientHeight: height } = canvas;
    const places = subject.points.map((point) => point.clone().project(camera));
    const xs = places.map((p) => ((p.x + 1) / 2) * width + now.x);
    const ys = places.map((p) => ((1 - p.y) / 2) * height + now.y);
    if (upright.matches) {
      const covered = Math.max(...ys) - (panel.offsetTop - FREE);
      goal.x = 0;
      goal.y = Math.max(goal.y, Math.min(covered, panel.offsetHeight));
    } else {
      const bar = document.getElementById('panel').getBoundingClientRect().right;
      const covered = Math.max(...xs) - (panel.offsetLeft - FREE);
      const spare = Math.min(...xs) - (bar + FREE);
      // A wall that is too wide for the space sits in the middle of it.
      goal.x = Math.max(goal.x, Math.min(spare < covered ? (covered + spare) / 2 : covered, panel.offsetWidth));
      goal.y = 0;
    }
  }

  return {
    apply,
    /** next is { id, points } for what the settings belong to, or null. */
    setSubject(next) {
      if (next?.id !== subject?.id) [goal.x, goal.y, seen] = [0, 0, ''];
      subject = next;
    },
    /** While something is being dragged the picture stays where it is, also when the settings make room. */
    keepStill(still) {
      // Afterwards it only moves when the settings would cover what you let go of.
      if (steady && !still) seen = '';
      steady = still;
    },
    /** Moves a step closer, and says whether it is still on its way. */
    update(seconds) {
      if (steady) return false;
      const panel = subject && isSmall() ? openSettings() : null;
      if (!panel) [goal.x, goal.y, seen] = [0, 0, ''];
      else {
        const size = [panel.offsetLeft, panel.offsetTop, canvas.clientWidth].join();
        if (size !== seen) aim(panel);
        seen = size;
      }
      if (now.x === goal.x && now.y === goal.y) return false;
      const ease = 1 - Math.exp(-seconds * 11);
      for (const k of ['x', 'y']) now[k] = Math.abs(goal[k] - now[k]) < 0.5 ? goal[k] : now[k] + (goal[k] - now[k]) * ease;
      apply();
      return true;
    },
  };
}
