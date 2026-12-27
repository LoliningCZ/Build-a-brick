// The floor of a room: planks that run along its longest wall, cut to any shape.
import * as THREE from 'three';
import { createBoxes } from './boxes.js';
import { FINISHES, defaultFinish } from './finishes.js';
import { clipToRectangle } from './polygons.js';
import { createFixedRandom } from './random.js';

const PLANK = 0.2;
const GAP = 0.006;
const JOINT = 2.3;
const TOP = 0.04;

/** The parts of a shape between two lines across it, each with two level sides. */
function slices(points, from, to) {
  const levels = [...new Set([from, to, ...points.map((p) => p[1]).filter((t) => t > from && t < to)])].sort((a, b) => a - b);
  const parts = [];
  for (let i = 1; i < levels.length; i++) {
    const [low, high] = [levels[i - 1], levels[i]];
    const middle = (low + high) / 2;
    if (high - low < 1e-5) continue;
    const at = ([s, t], [u, v], level) => s + ((u - s) * (level - t)) / (v - t);
    const sides = points
      .map((p, k) => [p, points[(k + 1) % points.length]])
      .filter(([p, q]) => p[1] > middle !== q[1] > middle)
      .sort((p, q) => at(...p, middle) - at(...q, middle));
    for (let k = 0; k + 1 < sides.length; k += 2) {
      const [left, right] = [sides[k], sides[k + 1]];
      parts.push([[at(...left, low), low], [at(...right, low), low], [at(...right, high), high], [at(...left, high), high]]);
    }
  }
  return parts;
}

/** rank lifts the floor a hair, for rooms that stand inside another one. */
export function buildFloor({ points }, rank, materials) {
  const type = FINISHES.wood.types[0];
  let longest = 0;
  let angle = 0;
  points.forEach(([x, z], i) => {
    const [u, w] = points[(i + 1) % points.length];
    const long = Math.hypot(u - x, w - z);
    if (long > longest + 0.01) [longest, angle] = [long, Math.atan2(-(w - z), u - x)];
  });
  // Seen from above, with y pointing away. Turned so the planks run along the first axis.
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const shape = points.map(([x, z]) => [x * c - z * s, -x * s - z * c]);
  const back = ([p, q]) => [p * c - q * s, p * s + q * c];

  const boxes = createBoxes();
  const across = shape.map((p) => p[1]);
  const along = shape.map((p) => p[0]);
  const plate = (part, options) => part.length > 2 && boxes.addPlate(part.map(back), () => options.top, options.top - 0.02, 1, options);
  // A dark layer shows in the gaps between the planks.
  for (const part of slices(shape, Math.min(...across), Math.max(...across))) plate(part, { tint: '#24170d', top: TOP - 0.012 });
  for (let row = Math.floor(Math.min(...across) / PLANK); row * PLANK < Math.max(...across); row++) {
    // Every plank has a fixed place on the land, so the others stay the same when a room changes shape.
    const start = createFixedRandom(row + 5000)() * JOINT;
    const joint = (k) => start + k * JOINT + (createFixedRandom(row * 131 + k + 90000)() - 0.5) * 1.1;
    const parts = slices(shape, row * PLANK + GAP / 2, (row + 1) * PLANK - GAP / 2);
    for (let k = Math.floor((Math.min(...along) - start) / JOINT) - 1; joint(k) < Math.max(...along); k++) {
      const random = createFixedRandom(row * 977 + k * 13 + 40000);
      const options = { tint: type.tints[Math.floor(random() * type.tints.length)], along: [c, s], offset: random() * 10, top: TOP - random() * 0.002 };
      for (const part of parts) plate(clipToRectangle(part, joint(k) + GAP / 2, row * PLANK, joint(k + 1) - GAP / 2, (row + 1) * PLANK), options);
    }
  }
  const floor = new THREE.Mesh(boxes.build(), materials.of(0).forWall({ ...defaultFinish('wood'), type: type.id }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = rank * 0.004;
  floor.receiveShadow = true;
  return floor;
}
