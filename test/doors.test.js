import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { createCommands } from '../src/commands.js';
import { BODIES, DETAILS, DOOR_SHAPES, HANDLES, HINGES, LIGHTS, METALS, bestDoorSize, defaultDoor, doorKind, doorLookOf } from '../src/door-looks.js';
import { buildDoor } from '../src/doors.js';
import { createModel, MARGIN } from '../src/model.js';
import { buildWall } from '../src/walls.js';
import { shapeIn } from '../src/window-looks.js';
import { outlineOf } from '../src/window-shapes.js';

// The glass is drawn on a canvas, which only a browser has.
const paper = new Proxy({}, { get: () => () => {}, set: () => true });
globalThis.document ??= { createElement: () => ({ getContext: () => paper }) };
const plain = new THREE.MeshBasicMaterial();
const materials = { forFrame: () => plain, forMetal: () => plain, forWall: () => plain, wood: plain, iron: plain, glass: plain };
const doorOf = (look, [width, height]) => buildDoor({ type: 'door', width, height, look: { ...defaultDoor(look.material), ...look } }, 0.2, materials);
const SIZES = [[0.65, 1.1], [0.65, 2.6], [1.05, 2.1], [1.7, 2.4], [2.2, 1.1], [3.2, 2.6]];

/** All triangles as three corners. */
function trianglesOf(group) {
  const all = [];
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    if (!o.isMesh) return;
    const { position } = o.geometry.attributes;
    const { array } = o.geometry.index;
    for (let i = 0; i < array.length; i += 3) all.push([0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(position, array[i + k]).applyMatrix4(o.matrixWorld).toArray()));
  });
  return all;
}
const covers = ([a, b, c], x, y) => {
  const side = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
  const [s, t, u] = [side(a, b), side(b, c), side(c, a)];
  return (s > -1e-9 && t > -1e-9 && u > -1e-9) || (s < 1e-9 && t < 1e-9 && u < 1e-9);
};
const isIn = (points, x, y) => points.reduce((inside, [x0, y0], i) => {
  const [x1, y1] = points[(i + 1) % points.length];
  return y0 > y !== y1 > y && x < x0 + ((x1 - x0) * (y - y0)) / (y1 - y0) ? !inside : inside;
}, false);
const isSound = (group, name) => assert.ok(trianglesOf(group).flat(2).every(Number.isFinite), name);

test('every shape goes with every kind of door, at any size', () => {
  for (const { id: shape } of DOOR_SHAPES) for (const { id: body } of BODIES) for (const size of SIZES) isSound(doorOf({ shape, body }, size), `${shape} ${body} ${size}`);
});

test('every shape goes with glass in every place, and with all metal, at any size', () => {
  for (const { id: shape } of DOOR_SHAPES) for (const size of SIZES) {
    for (const { id: light } of LIGHTS) isSound(doorOf({ shape, light, handle: HANDLES.map(({ id }) => id), details: DETAILS.map(({ id }) => id) }, size), `${shape} ${light} ${size}`);
    for (const { id: hinge } of HINGES) isSound(doorOf({ shape, hinge, material: 'stone', metal: METALS[2].id }, size), `${shape} ${hinge} ${size}`);
  }
});

test('a closed door lets no daylight through, in any shape', () => {
  for (const { id: shape } of DOOR_SHAPES) for (const body of ['planks', 'panelled', 'crossed', 'painted', 'logs', 'carved']) for (const size of [[0.65, 1.1], [1.05, 2.1], [1.7, 2.5], [3.1, 2.6]]) {
    const triangles = trianglesOf(doorOf({ shape, body }, size));
    const outline = outlineOf(shape, ...size);
    for (let i = 0; i < 37; i++) for (let j = 0; j < 29; j++) {
      const [x, y] = [(-0.5 + (i + 0.513) / 37) * size[0], ((j + 0.527) / 29) * size[1]];
      if (isIn(outline, x, y)) assert.ok(triangles.some((t) => covers(t, x, y)), `${shape} ${body} ${size}: a hole at ${x.toFixed(3)}, ${y.toFixed(3)}`);
    }
  }
});

test('an open door leaves its way free', () => {
  for (const { id: shape, size } of DOOR_SHAPES) for (const wide of [size, [2, 2.4]]) {
    const door = doorOf({ shape, handle: [] }, wide);
    const leaves = door.children.filter((o) => o.userData.move);
    assert.equal(leaves.length, doorKind(wide[0], { ...defaultDoor(), shape }) === 'door' ? 1 : 2);
    for (const leaf of leaves) leaf.userData.move(1);
    const inWay = leaves.flatMap(trianglesOf).flat().filter(([x]) => Math.abs(x) < wide[0] * 0.2);
    assert.equal(inWay.length, 0, shape);
  }
});

test('a door without a look, or with a part of one, is still a plank door', () => {
  assert.deepEqual(doorLookOf({}), defaultDoor());
  assert.equal(shapeIn({ bend: 0 }, { type: 'door' }), 'straight');
  assert.equal(shapeIn({ bend: 1 }, { type: 'door', look: { shape: 'ogee' } }), 'ogee');
  assert.deepEqual([1, 1.6, 2.8].map((width) => doorKind(width)), ['door', 'double door', 'gate']);
  assert.equal(doorKind(2.1, { ...defaultDoor(), shape: 'round' }), 'door');
});

test('a door stays on the floor and inside its wall with every look, and undo brings the old one back', () => {
  const model = createModel();
  const commands = createCommands(model, () => {});
  const id = commands.addOpening(1, 'door', 4, 1);
  const now = () => model.walls[0].openings[0];
  for (const { id: shape } of DOOR_SHAPES) for (const light of ['none', 'fan', 'sides']) {
    const look = { ...defaultDoor(), shape, light };
    commands.setDoor(id, look);
    assert.deepEqual({ width: now().width, height: now().height }, bestDoorSize(look), `${shape} ${light}`);
    assert.ok(now().y === 0 && now().height <= 3 - MARGIN.top + 1e-9);
    buildWall(model.walls[0], materials);
  }
  const before = structuredClone(now());
  commands.setDoor(id, { ...before.look, handle: ['lion', 'ring'], details: ['bell'] });
  assert.equal(commands.latestLook('door').details[0], 'bell');
  commands.undo();
  assert.deepEqual(now(), before);
  // One that was scaled by hand keeps its size.
  commands.resizeOpening(id, { top: true }, 0, 1.9);
  commands.setDoor(id, { ...before.look, shape: 'ogee', light: 'none' });
  assert.ok(Math.abs(now().height - 1.9) < 1e-9);
});
