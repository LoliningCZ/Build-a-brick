// Keeps the game smooth: draws fewer pixels and less grass where the device cannot keep up, and rests when nothing happens.
/** From the best looks to the lightest. pixels is how fine the picture is, grass the share of the tufts, and shadow the size of its map. */
export const LEVELS = [
  { pixels: 2, grass: 1, shadow: 2048 },
  { pixels: 1.6, grass: 0.7, shadow: 2048 },
  { pixels: 1.4, grass: 0.45, shadow: 1024 },
  { pixels: 1.15, grass: 0.3, shadow: 1024 },
  { pixels: 0.9, grass: 0.18, shadow: 1024 },
];
/** A phone starts here, because it would stutter while finding out. */
const PHONE_START = 2;
/** Slower than this many milliseconds a frame is too slow. */
const TOO_SLOW = 27;
/** So many frames are measured each time, or fewer when they take this many milliseconds together. */
const MEASURED = 45;
const LONG_ENOUGH = 2500;
/** A single longer wait, such as while something is built, does not count. Several in a row do. */
const LONGEST = 220;
/** After this many milliseconds without a touch, only the wind moves, and half the frames are enough. */
const REST_AFTER = 2500;

export const isPhone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 500;

/** Finds the level that suits the device. apply(level) puts one of LEVELS into effect. phone also saves its battery. */
export function createQuality(apply, phone = isPhone()) {
  let level = phone ? PHONE_START : 0;
  let [frames, total, last, lastDrawn, touched, before] = [0, 0, 0, 0, 0, 0];
  apply(LEVELS[level]);

  function measure(took) {
    const single = took > LONGEST && before <= LONGEST;
    before = took;
    if (took <= 0 || single) return;
    frames++;
    total += took;
    if (frames < MEASURED && total < LONG_ENOUGH) return;
    const average = total / frames;
    [frames, total] = [0, 0];
    if (average < TOO_SLOW || level === LEVELS.length - 1) return;
    // Far too slow goes down two steps at once.
    level = Math.min(LEVELS.length - 1, level + (average > TOO_SLOW * 2 ? 2 : 1));
    apply(LEVELS[level]);
  }

  return {
    /** Something happens, so every frame counts, starting with the next one. */
    wake() {
      touched = last;
      lastDrawn = -Infinity;
    },
    /** Whether to draw at this time. moving is true while something other than the wind moves. */
    frame(time, moving) {
      const took = time - last;
      last = time;
      if (moving) touched = time;
      const resting = phone && time - touched > REST_AFTER;
      if (resting && time - lastDrawn < 30) return false;
      if (!resting) measure(took);
      lastDrawn = time;
      return true;
    },
    level: () => level,
  };
}
