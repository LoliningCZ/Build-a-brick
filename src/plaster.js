// Plastered walls on a low stone foot, with a timber ledge on top. The old kind has lost some plaster.
import * as THREE from 'three';
import { createBoxes } from './boxes.js';
import { FINISHES, fade } from './finishes.js';
import { createRandom } from './random.js';

const FOOT = 0.24;
const FOOT_TINTS = ['#8f8a80', '#a09a8e', '#7f7b74', '#968c7e'];

export function buildPlaster({ wall, type, boxes, each, group, materials }) {
  const { length, height, thickness, finish } = wall;
  const random = createRandom(13);
  const [clay, stone] = [createBoxes(), createBoxes()];
  const add = (target, rect, depth, options) => {
    each(rect, (p) => target.add([p.x0, p.y0, -depth / 2], [p.x1, p.y1, depth / 2], options));
  };


  add(boxes, { x0: 0, x1: length, y0: FOOT - 0.02, y1: height - 0.1 }, thickness, { tint: type.tints[0] });

  if (finish.shape === 'exposed') {
    const rows = Math.round((height - 0.12 - FOOT) / 0.09);
    const high = (height - 0.12 - FOOT) / rows;
    const bricks = FINISHES.stone.types.find((t) => t.id === 'clay');
    add(clay, { x0: 0.02, x1: length - 0.02, y0: FOOT, y1: height - 0.12 }, thickness - 0.05, { tint: bricks.mortar });
    for (let row = 0; row < rows; row++) {
      for (let x = 0.02 - (row % 2 ? 0.12 : 0); x < length - 0.02; x += 0.24) {
        const rect = { x0: Math.max(0.02, x + 0.005), x1: Math.min(length - 0.02, x + 0.235), y0: FOOT + row * high + 0.005, y1: FOOT + (row + 1) * high - 0.005 };
        const tint = bricks.tints[Math.floor(random() * bricks.tints.length)];
        const front = thickness / 2 - 0.014 - random() * 0.004;
        const options = { grain: 0, offset: random() * 10 };
        if (rect.x1 - rect.x0 < 0.02) continue;
        // Only the faces: the sides of these bricks can never be seen.
        each(rect, (p) => {
          clay.setTint(tint);
          for (const side of [1, -1]) {
            const z = side * front;
            clay.quad([[p.x0, p.y0, z], [p.x1, p.y0, z], [p.x1, p.y1, z], [p.x0, p.y1, z]], [0, 0, side], options);
          }
        });
      }
    }
    const bricksMesh = new THREE.Mesh(clay.build(), materials.forWall({ material: 'stone', type: 'clay', shape: 'small', special: 'none' }));
    // The bricks lie so close behind the plaster that their shadows would show through it.
    bricksMesh.userData.noShadow = true;
    group.add(bricksMesh);
  }

  let x = -0.03;
  while (x < length + 0.03) {
    let to = x + 0.3 + random() * 0.4;
    if (length + 0.03 - to < 0.25) to = length + 0.03;
    const tint = fade(FOOT_TINTS[Math.floor(random() * FOOT_TINTS.length)], finish, random());
    each({ x0: x + 0.006, x1: to - 0.006, y0: 0, y1: FOOT }, (p) => {
      stone.addStone([p.x0, p.y0, -thickness / 2 - 0.03], [p.x1, p.y1, thickness / 2 + 0.03], 0.025, { tint, grain: 0, offset: random() * 10 });
    });
    x = to;
  }
  group.add(new THREE.Mesh(stone.build(), materials.forWall({ material: 'stone', type: 'granite', shape: 'large', special: finish.special })));

  const timber = FINISHES.wood.types.find((t) => t.id === finish.beamWood);
  const ledge = createBoxes();
  add(ledge, { x0: -0.12, x1: length + 0.12, y0: height - 0.2, y1: height }, thickness + 0.12, { tint: timber.tints[0], grain: 0, offset: 0.6 });
  group.add(new THREE.Mesh(ledge.build(), materials.forWall({ material: 'wood', type: timber.id, shape: 'horizontal', special: finish.special })));
}
