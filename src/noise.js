import { smooth } from './copies.js';
import { createRandom } from './random.js';

/** Soft random hills between 0 and 1. */
export function createNoise(seed) {
  const random = createRandom(seed);
  const values = Float32Array.from({ length: 4096 }, () => random());
  const at = (i, j) => values[((i & 63) << 6) | (j & 63)];
  const layer = (x, y) => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [smooth(0, 1, x - i), smooth(0, 1, y - j)];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
  return (x, y) => layer(x, y) * 0.6 + layer(x * 2.3 + 9, y * 2.3 + 5) * 0.27 + layer(x * 5.1 + 3, y * 5.1 + 17) * 0.13;
}
