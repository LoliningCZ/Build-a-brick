// A plank door in a timber frame that suits any width and height:
// a single door, then a double door, then a braced gate as it gets wider.
// Built around x = 0, standing on y = 0.
import * as THREE from 'three';
import { createBoxes } from './boxes.js';
import { addFromHinge, createLeaf, divide } from './leaf.js';
import { createRandom } from './random.js';

const FRAME_TINT = '#5d3b22';
const DOUBLE_FROM = 1.5;
const GATE_FROM = 2.7;
/** High enough to cover the edge of any floor behind it. */
const THRESHOLD = 0.065;

export function doorKind(width) {
  if (width >= GATE_FROM) return 'gate';
  return width >= DOUBLE_FROM ? 'double door' : 'door';
}

function buildLeaf(side, width, height, isGate, materials) {
  const wood = createBoxes();
  const iron = createBoxes();
  const random = createRandom(5);
  const thick = isGate ? 0.075 : 0.055;

  const planks = divide(width, isGate ? 0.24 : 0.18, 2);
  for (let i = 0; i < planks.count; i++) {
    addFromHinge(wood, side,
      [i * planks.size + 0.003, 0, -thick],
      [(i + 1) * planks.size - 0.003, height, -random() * 0.006],
      { tint: i % 2 ? '#7f5230' : '#8a5b37', offset: i * 1.3 });
  }

  // A dark layer inside, so no daylight shows between the planks.
  addFromHinge(wood, side, [0.01, 0.01, -thick * 0.7], [width - 0.01, height - 0.01, -thick * 0.3], { tint: '#3a2616' });

  // Battens across the back, with an iron strap in front of each.
  const half = isGate ? 0.08 : 0.055;
  const inset = Math.min(0.32, height * 0.2);
  const spaces = divide(height - inset * 2, 0.95).count;
  const rows = Array.from({ length: spaces + 1 }, (_, i) => inset + ((height - inset * 2) * i) / spaces);
  rows.forEach((y, i) => {
    addFromHinge(wood, side, [0.03, y - half, -thick - 0.03], [width - 0.03, y + half, -thick], { tint: '#6b4327', grain: 0, offset: y });
    if (i > 0 && i < rows.length - 1 && !isGate) return;
    const reach = width * (isGate ? 0.85 : 0.7);
    addFromHinge(iron, side, [0, y - 0.025, -0.004], [reach, y + 0.025, 0.012]);
    if (!isGate) return;
    const studs = divide(reach, 0.24);
    for (let s = 0; s < studs.count; s++) {
      const x = (s + 0.5) * studs.size;
      addFromHinge(iron, side, [x - 0.017, y - 0.017, 0.012], [x + 0.017, y + 0.017, 0.024]);
    }
  });

  // A gate gets a slanted brace between each pair of battens.
  if (isGate) {
    for (let i = 0; i < rows.length - 1; i++) {
      const rise = rows[i + 1] - rows[i] - half * 2;
      const run = width - 0.16;
      const length = Math.hypot(rise, run) - 0.1;
      const turn = new THREE.Matrix4()
        .makeRotationZ(side * Math.atan2(rise, run))
        .setPosition(side * (width / 2), (rows[i] + rows[i + 1]) / 2, 0);
      wood.add([-length / 2, -0.055, -thick - 0.024], [length / 2, 0.055, -thick], { tint: '#6b4327', grain: 0, offset: i, transform: turn });
    }
  }

  const parts = [new THREE.Mesh(wood.build(), materials.wood), new THREE.Mesh(iron.build(), materials.iron)];
  const radius = isGate ? 0.085 : 0.055;
  for (const z of [0.012, -thick - 0.012]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.2, 8, 24), materials.iron);
    ring.position.set(side * (width - radius - 0.06), Math.min(1.05, height * 0.48), z);
    parts.push(ring);
  }
  return parts;
}

export function buildDoor({ width, height }, thickness, materials) {
  const kind = doorKind(width);
  const isGate = kind === 'gate';
  const frame = isGate ? 0.15 : 0.09;
  const w = width / 2;
  const d = thickness / 2 + (isGate ? 0.055 : 0.035);
  const boxes = createBoxes();

  // The frame covers the cut edge of the wall on both faces.
  boxes.add([-w - 0.05, 0, -d], [-w + frame, height, d], { tint: FRAME_TINT, offset: 1 });
  boxes.add([w - frame, 0, -d], [w + 0.05, height, d], { tint: FRAME_TINT, offset: 2 });
  boxes.add([-w - 0.1, height - frame, -d - 0.015], [w + 0.1, height + 0.07, d + 0.015], { tint: FRAME_TINT, grain: 0, offset: 3 });
  boxes.add([-w + frame, 0, -d], [w - frame, THRESHOLD, d], { tint: FRAME_TINT, grain: 0, offset: 4 });

  // Strips behind the leaves close the gap around them.
  const stop = w - frame - 0.035;
  const strip = { tint: FRAME_TINT, offset: 5 };
  boxes.add([-w + frame, 0, -d + 0.01], [-stop, height - frame, -0.075], strip);
  boxes.add([stop, 0, -d + 0.01], [w - frame, height - frame, -0.075], strip);
  boxes.add([-stop, height - frame - 0.035, -d + 0.01], [stop, height - frame, -0.075], { ...strip, grain: 0 });

  const group = new THREE.Group();
  group.add(new THREE.Mesh(boxes.build(), materials.wood));

  const inner = w - frame - 0.012;
  const leafWidth = kind === 'door' ? inner * 2 : inner - 0.004;
  for (const side of kind === 'door' ? [1] : [1, -1]) {
    const leaf = createLeaf(-side * inner, THRESHOLD + 0.01, 0.04, side);
    leaf.add(...buildLeaf(side, leafWidth, height - frame - THRESHOLD - 0.02, isGate, materials));
    group.add(leaf);
  }
  return group;
}
