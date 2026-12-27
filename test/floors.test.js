import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MeshBasicMaterial, Vector3 } from 'three';
import { createCommands } from '../src/commands.js';
import { BORDERS, FLOORS, defaultFloor, describeFloor } from '../src/floor-finishes.js';
import { floorAt } from '../src/floor-plan.js';
import { buildFloor, describeRoomFloor, visibleOutline } from '../src/floors.js';
import { createModel } from '../src/model.js';
import { convexParts, inset, signedArea } from '../src/outline.js';
import { distance, insidePolygon } from '../src/plane.js';
import { findRooms, roomSize } from '../src/rooms.js';

const plain = new MeshBasicMaterial();
const materials = { of: () => ({ forFloor: () => plain, moss: plain, leaf: plain }) };

function build(...lines) {
  const model = createModel();
  model.walls = [];
  const commands = createCommands(model, () => {});
  for (const line of lines) line.slice(1).forEach((b, i) => commands.addWall(line[i], b));
  return { model, commands };
}
const SQUARE = [[0, 0], [5, 0], [5, 4], [0, 4], [0, 0]];
const L = [[1, 1], [7, 1], [7, 3], [3, 3], [3, 6], [1, 6], [1, 1]];
const SLANTED = [[0, 0], [5, 1], [3, 5], [0, 0]];

function floorsOf(model) {
  const rooms = findRooms(model.walls).map((room, i) => ({ ...room, ...model.floors[i] }));
  const thicknessOf = (id) => model.walls.find((w) => w.id === id).thickness;
  return rooms.map((room) => describeRoomFloor(room, 0, rooms, thicknessOf));
}
/** Every corner of a floor and of what lies on it, as [x, z, height] on the land. */
function cornersOf(group) {
  const corners = [];
  const v = new Vector3();
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const { attributes: { position }, index } = o.geometry;
    for (let i = 0; i < index.count; i += 3) {
      const triangle = [0, 1, 2].map((k) => v.fromBufferAttribute(position, index.getX(i + k)).applyMatrix4(o.matrixWorld).toArray());
      const [a, b, c] = triangle.map((p) => new Vector3(...p));
      // Cuts can leave parts without any size, which nobody sees.
      if (b.sub(a).cross(c.sub(a)).length() > 1e-6) corners.push(...triangle.map(([x, y, z]) => [x, z, y]));
    }
  });
  return corners;
}
/** The size of everything that points up near the top of the floor. */
function covered(group) {
  let area = 0;
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const { attributes: { position, normal }, index } = o.geometry;
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => index.getX(i + k));
      if (position.getZ(a) < 0.033 || normal.getZ(a) < 0.7) continue;
      const part = ((position.getX(b) - position.getX(a)) * (position.getY(c) - position.getY(a)) - (position.getX(c) - position.getX(a)) * (position.getY(b) - position.getY(a))) / 2;
      assert.ok(part > -1e-9, 'every part can be seen from above');
      area += part;
    }
  });
  return area;
}

test('every floor fills a room of any shape and stays inside it', () => {
  for (const places of [SQUARE, L, SLANTED]) {
    const { model } = build(places);
    const [description] = floorsOf(model);
    const size = roomSize(description.points);
    for (const [material, { shapes }] of Object.entries(FLOORS)) {
      for (const shape of shapes) {
        for (const border of shape.grass ? ['none'] : ['none', 'chequer']) {
          const name = `${shape.id}, border ${border}`;
          const group = buildFloor({ ...description, finish: { ...defaultFloor(material), shape: shape.id, type: shape.best ?? FLOORS[material].types[0].id, border } }, materials);
          const corners = cornersOf(group);
          for (const [x, z, y] of corners) {
            assert.ok(Number.isFinite(x + y + z), name);
            const near = description.points.some((p, i) => {
              const q = description.points[(i + 1) % description.points.length];
              return Math.abs(distance(p, [x, z]) + distance([x, z], q) - distance(p, q)) < 1e-3;
            });
            // Round stones are not cut, and the walls cover their edges.
            const loose = ['rounds', 'cobbles', 'pebbles'].includes(shape.id) && border === 'none';
            assert.ok(loose || near || insidePolygon(description.points, [x, z]), `${name}: ${x}, ${z}`);
            assert.ok(y < 0.085, name);
          }
          if (!shape.grass) assert.ok(covered(group) > size * 0.35, `${name}: ${covered(group)} of ${size}`);
        }
      }
    }
    const boards = covered(buildFloor(description, materials));
    assert.ok(boards > size * 0.93 && boards < size, `${boards} of ${size}`);
  }
});

test('special finishes and borders build in round rooms too', () => {
  const { model, commands } = build([[-2, 0], [2, 0]]);
  commands.bendWall(model.walls[0].id, Math.PI);
  commands.addWall([2, 0], [-2, 0]);
  const [description] = floorsOf(model);
  for (const material of Object.keys(FLOORS)) {
    for (const { id: border } of BORDERS) {
      for (const { id: special } of describeFloor(defaultFloor(material)).specials) {
        const corners = cornersOf(buildFloor({ ...description, finish: { ...defaultFloor(material), border, special, amount: 1 } }, materials));
        assert.ok(corners.length > 2 && corners.every((p) => p.every(Number.isFinite)));
      }
    }
  }
});

test('a floor keeps its look when walls move, and undo brings the old one back', () => {
  const { model, commands } = build(SQUARE);
  assert.equal(model.floors.length, 1);
  const [{ id, angle, anchor }] = model.floors;
  const marble = { ...defaultFloor('stone'), type: 'marble', border: 'line' };
  commands.setFloor(id, marble);
  commands.moveCorner([5, 4], [5, 9]);
  assert.deepEqual(model.floors.map((f) => [f.id, f.finish, f.angle, f.anchor]), [[id, marble, angle, anchor]]);
  commands.undo();
  commands.undo();
  assert.deepEqual(model.floors[0].finish, defaultFloor());
  commands.redo();
  assert.deepEqual(model.floors[0].finish, marble);
  commands.setFinish(model.walls[0].id, { ...model.walls[0].finish, type: 'birch' });
  assert.equal(model.floors[0].id, id);
});

test('a divided room gives its floor to both parts, and an opened room gets it back when it closes', () => {
  const { model, commands } = build(SQUARE);
  const sand = { ...defaultFloor('earth'), shape: 'sand', type: 'golden' };
  commands.setFloor(model.floors[0].id, sand);
  const across = commands.addWall([2, 0], [2, 4]);
  assert.deepEqual(model.floors.map((f) => f.finish), [sand, sand]);
  assert.notEqual(model.floors[0].id, model.floors[1].id);
  const large = floorAt(model.floors, [4, 2]);
  const small = floorAt(model.floors, [1, 2]);
  commands.setFloor(small.id, defaultFloor('tile'));
  commands.removeWall(across);
  assert.deepEqual(model.floors.map((f) => [f.id, f.finish]), [[large.id, sand]]);
  const { a, b } = model.walls[0];
  commands.removeWall(model.walls[0].id);
  assert.equal(floorAt(model.floors, [2, 2]), null);
  commands.addWall(a, b);
  assert.deepEqual(floorAt(model.floors, [2, 2]).finish, sand);
  assert.equal(model.floors.length, 1);
});

test('a room inside another one leaves a hole in the floor around it', () => {
  const { model } = build([[0, 0], [9, 0], [9, 9], [0, 9], [0, 0]], [[3, 3], [6, 3], [6, 6], [3, 6], [3, 3]]);
  const outer = floorsOf(model).find(({ points }) => roomSize(points) > 50);
  assert.equal(outer.holes.length, 1);
  for (const [x, z] of cornersOf(buildFloor(outer, materials))) assert.ok(!insidePolygon([[3.05, 3.05], [5.95, 3.05], [5.95, 5.95], [3.05, 5.95]], [x, z]), `${x}, ${z}`);
});

test('pieces stay where they are when a room grows', () => {
  const { model, commands } = build(SQUARE);
  const spots = (shape, material) => {
    commands.setFloor(model.floors[0].id, { ...defaultFloor(material), shape });
    return new Set(cornersOf(buildFloor(floorsOf(model)[0], materials)).filter(([x, z, y]) => x > 1 && x < 4 && z > 1 && z < 3 && y > 0.03).map((p) => p.map((v) => v.toFixed(3)).join()));
  };
  const all = [['wide', 'wood'], ['rounds', 'wood'], ['herringbone', 'parquet'], ['flags', 'stone'], ['crazy', 'stone'], ['scales', 'tile']];
  const before = all.map(([shape, material]) => spots(shape, material));
  commands.moveCorner([5, 4], [5, 8]);
  commands.moveCorner([5, 0], [8, 0]);
  all.forEach(([shape, material], i) => {
    const after = spots(shape, material);
    const kept = [...before[i]].filter((p) => after.has(p)).length;
    assert.ok(before[i].size > 30 && kept > before[i].size * 0.99, `${shape}: ${kept} of ${before[i].size}`);
  });
});

test('outlines move inwards, also where that uses up short sides', () => {
  const square = [[0, 0], [4, 0], [4, 4], [0, 4]];
  assert.ok(Math.abs(signedArea(inset(square, [0.5, 0.5, 0.5, 0.5])[0]) - 9) < 0.002);
  assert.deepEqual(inset(square, [2.1, 2.1, 2.1, 2.1]), []);
  // Two rooms that are joined by a narrow passage fall apart.
  const barbell = [[0, 0], [3, 0], [3, 1.3], [5, 1.3], [5, 0], [8, 0], [8, 3], [5, 3], [5, 1.7], [3, 1.7], [3, 3], [0, 3]];
  assert.equal(inset(barbell, barbell.map(() => 0.3)).length, 2);
  // A straight wall with a bay of many short sides.
  const bay = [[0, 0], [6, 0], [6, 3], ...Array.from({ length: 25 }, (_, i) => [3 + 1.5 * Math.cos((i / 24) * Math.PI), 3 + 1.5 * Math.sin((i / 24) * Math.PI)]), [0, 3]];
  const [smaller, ...rest] = inset(bay, bay.map(() => 0.4));
  assert.equal(rest.length, 0);
  assert.ok(signedArea(smaller) > 13 && signedArea(smaller) < 15.5, `${signedArea(smaller)}`);
  const uneven = inset([[0, 0], [2, 0], [4, 0], [4, 4], [0, 4]], [0.2, 0.3, 0.2, 0.2, 0.2]);
  assert.equal(uneven.length, 1);
  assert.ok(Math.abs(signedArea(uneven[0]) - (3.6 * 3.6 - 0.18)) < 0.002);
  const around = convexParts(square, [[[1, 1], [1, 2], [2, 2], [2, 1]]]);
  assert.ok(Math.abs(around.reduce((sum, part) => sum + signedArea(part), 0) - 15) < 1e-6 && around.length < 7);
  assert.equal(convexParts(square).length, 1);
  const { model } = build(L);
  const [seen] = visibleOutline(floorsOf(model)[0]);
  assert.ok(seen.length === 6 && roomSize(seen) < 18 && roomSize(seen) > 15);
});
