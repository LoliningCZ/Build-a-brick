// Repeatable random numbers, so the same seed always gives the same planks and grass.
let salt = 0;

/** Numbers that are the same everywhere, whatever is being built. */
export function createFixedRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Numbers that differ from wall to wall while withSalt is running, and are fixed otherwise. */
export const createRandom = (seed) => createFixedRandom(seed + salt * 7919);

/** Gives everything that is built inside build() its own random numbers, so no two walls are twins. */
export function withSalt(number, build) {
  const before = salt;
  salt = number;
  try {
    return build();
  } finally {
    salt = before;
  }
}

export const currentSalt = () => salt;
