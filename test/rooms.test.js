import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MeshBasicMaterial } from 'three';
import { createCommands } from '../src/commands.js';
import { FINISHES, defaultFinish } from '../src/finishes.js';
import { joinWall, touchesOn } from '../src/joints.js';
import { createModel, createWall } from '../src/model.js';
import { add, aside, distance, insidePolygon, towards } from '../src/plane.js';
import { createRandom } from '../src/random.js';
import { reshape } from '../src/reshape.js';
import { findRooms } from '../src/rooms.js';
import { buildFloor } from '../src/floors.js';
import { buildWallGroup, describeWall, standOn } from '../src/wall-group.js';
import { planEnd, planStart, wallProblem } from '../src/wall-plan.js';

const plain = new MeshBasicMaterial();
const materials = Object.fromEntries(['wood', 'iron', 'glass', 'snow', 'ice', 'moss', 'leaf', 'web', 'thread'].map((name) => [name, plain]));
materials.forWall = () => plain;

/** A model with one wall between each pair of neighbours in a list of places. */
function build(...lines) {
  const model = createModel();
  model.walls = [];
  const commands = createCommands(model, () => {});
  for (const line of lines) line.slice(1).forEach((b, i) => commands.addWall(line[i], b));
  return { model, commands };
}
const SQUARE = [[0, 0], [5, 0], [5, 4], [0, 4], [0, 0]];
const areas = (walls) => findRooms(walls).map((r) => Math.round(r.area * 100) / 100).sort((a, b) => a - b);

test('a closed shape is a room, an open one is not', () => {
  assert.deepEqual(areas(build(SQUARE.slice(0, 4)).model.walls), []);
  assert.deepEqual(areas(build(SQUARE).model.walls), [20]);
  assert.deepEqual(areas(build([...SQUARE].reverse()).model.walls), [20]);
  assert.deepEqual(areas(build([[0, 0], [4, 0], [0, 3], [0, 0]]).model.walls), [6]);
  // An L, and a square with a wall that ends inside it.
  assert.deepEqual(areas(build([[0, 0], [6, 0], [6, 2], [2, 2], [2, 5], [0, 5], [0, 0]]).model.walls), [18]);
  assert.deepEqual(areas(build(SQUARE, [[2, 0], [2, 2]]).model.walls), [20]);
});

test('walls across a room divide it', () => {
  assert.deepEqual(areas(build(SQUARE, [[2, 0], [2, 4]]).model.walls), [8, 12]);
  assert.deepEqual(areas(build(SQUARE, [[2, 0], [2, 4]], [[0, 1], [5, 1]]).model.walls), [2, 3, 6, 9]);
  assert.deepEqual(areas(build(SQUARE, [[5, 0], [9, 0], [9, 4], [5, 4]]).model.walls), [16, 20]);
});

test('the outside of every wall faces away from the room, and undo opens it again', () => {
  for (const places of [SQUARE, [...SQUARE].reverse()]) {
    const { model, commands } = build(places);
    const [room] = findRooms(model.walls);
    for (const { a, b, length } of model.walls) {
      const middle = add(a, towards(a, b), length / 2);
      assert.ok(!insidePolygon(room.points, add(middle, aside(towards(a, b)), 0.3)));
    }
    commands.undo();
    assert.equal(findRooms(model.walls).length, 0);
    commands.redo();
    commands.removeWall(model.walls[1].id);
    assert.equal(findRooms(model.walls).length, 0);
    assert.equal(model.walls.length, 3);
  }
});

test('turning a wall around leaves its doors and windows where they are', () => {
  const { model, commands } = build([[0, 4], [0, 0]].reverse(), [[5, 0], [5, 4]]);
  const place = () => {
    const wall = model.walls.find((w) => w.openings.length);
    return add(wall.a, towards(wall.a, wall.b), wall.openings[0].x + wall.openings[0].width / 2);
  };
  const turned = [];
  for (const { id } of [...model.walls]) {
    commands.addOpening(id, 'window', 1.2, 1.5);
    const [before, start] = [place(), JSON.stringify(model.walls.find((w) => w.id === id).a)];
    commands.addWall([0, 0], [5, 0]);
    commands.addWall([0, 4], [5, 4]);
    assert.ok(distance(before, place()) < 1e-9);
    turned.push(JSON.stringify(model.walls.find((w) => w.id === id).a) !== start);
    for (let i = 0; i < 3; i++) commands.undo();
  }
  assert.ok(turned.includes(true), 'one of them had to turn around');
});

test('walls at a corner do not run through each other and leave no gap, at any angle', () => {
  for (const degrees of [40, 60, 90, 120, 135, 170, 180, 250]) {
    const angle = (degrees * Math.PI) / 180;
    const walls = [createWall(1, [-3, 0], [0, 0]), createWall(2, [0, 0], [-3 * Math.cos(angle), 3 * Math.sin(angle)])];
    const inside = (wall, p) => {
      const into = wall.id === 1 ? wall.b : wall.a;
      const { extend, cuts } = joinWall(wall, walls)[wall.id === 1 ? 1 : 0];
      const direction = towards(wall.a, wall.b);
      const from = [p[0] - wall.a[0], p[1] - wall.a[1]];
      const along = from[0] * direction[0] + from[1] * direction[1];
      const off = Math.abs(direction[0] * from[1] - direction[1] * from[0]);
      const start = wall.id === 1 ? 0 : -extend;
      return off < 0.1 && along > start && along < wall.length + (wall.id === 1 ? extend : 0)
        && cuts.every(({ normal, limit }) => (p[0] - into[0]) * normal[0] + (p[1] - into[1]) * normal[1] <= limit);
    };
    const uncut = (wall, [x, z]) => {
      const direction = towards(wall.a, wall.b);
      const along = (x - wall.a[0]) * direction[0] + (z - wall.a[1]) * direction[1];
      return along > 0 && along < wall.length && Math.abs(direction[0] * (z - wall.a[1]) - direction[1] * (x - wall.a[0])) < 0.1;
    };
    for (let x = -0.6; x < 0.6; x += 0.0137) {
      for (let z = -0.6; z < 0.6; z += 0.0131) {
        const found = walls.filter((w) => inside(w, [x, z])).length;
        assert.ok(found < 2, `${degrees}: both walls at ${x} ${z}`);
        if (!found) assert.ok(!walls.some((w) => uncut(w, [x, z])), `${degrees}: gap at ${x} ${z}`);
      }
    }
  }
});

test('every material joins every other, and nothing is broken by the cuts', () => {
  for (const [first, { shapes, specials }] of Object.entries(FINISHES)) {
    for (const special of specials) {
      const { model } = build(SQUARE, [[2, 0], [2, 4]]);
      model.walls.forEach((wall, i) => {
        const material = i % 2 ? first : 'stone';
        Object.assign(wall, createWall(wall.id, wall.a, wall.b, { ...defaultFinish(material), shape: (material === first ? shapes : FINISHES.stone.shapes)[i % 3].id, special: special.id, amount: 0.8 }));
      });
      for (const wall of model.walls) {
        const group = buildWallGroup(describeWall(wall, model.walls), materials);
        standOn(group, wall);
        group.traverse((o) => {
          if (!o.geometry || o.isInstancedMesh) return;
          const p = o.geometry.attributes.position;
          const index = o.geometry.index?.array ?? [];
          for (const i of index) if (!(i < p.count && Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i)))) assert.fail(`${first} ${special.id}: broken point`);
        });
      }
    }
  }
});

test('a new wall holds on to others, straightens itself and refuses bad places', () => {
  const { model, commands } = build([[0, 0], [5, 0]]);
  const { walls } = model;
  assert.deepEqual(planStart(walls, [5.2, 0.1], 0.4).point, [5, 0]);
  const start = planStart(walls, [5.1, -0.1], 0.4);
  const end = planEnd(walls, start, [5.15, 4.03], 0.4);
  assert.ok(distance(end.point, [5, 4]) < 1e-9, 'square');
  assert.equal(planStart(walls, [2.52, 0.2], 0.4).joined, walls[0].id);
  // The fourth wall of a rectangle stops level with the first.
  const corner = { point: [5, 4], joined: null, end: null };
  assert.ok(distance(planEnd(walls, corner, [0.2, 4.1], 0.4).point, [0, 4]) < 1e-9);
  assert.equal(wallProblem(walls, [1, 0], [4, 0]), 'overlap');
  assert.equal(wallProblem(walls, [0, 0], [5, 0.5]), 'overlap');
  assert.equal(wallProblem(walls, [5, 0], [9, 0]), null);
  assert.equal(wallProblem(walls, [0, 0], [0, 0.3]), 'short');
  commands.addOpening(walls[0].id, 'door', 2.5, 1);
  assert.equal(wallProblem(model.walls, [2.5, -2], [2.5, 2]), 'opening');
  const held = planStart(model.walls, [2.5, 0.1], 0.9);
  assert.ok(!held.joined || Math.abs(held.point[0] - 2.5) > 0.5, 'not in the door');
});

test('doors keep away from walls that stand against theirs', () => {
  const { model, commands } = build(SQUARE, [[2.5, 0], [2.5, 4]]);
  const [front] = model.walls;
  commands.addOpening(front.id, 'door', 2.5, 1);
  const [door] = front.openings;
  const [touch] = touchesOn(front, model.walls);
  assert.ok(door.x > touch.x + touch.width || door.x + door.width < touch.x);
});

test('moving corners at random keeps rooms closed and doors inside their walls', () => {
  const random = createRandom(9);
  let moved = 0;
  for (let round = 0; round < 30; round++) {
    const { model, commands } = build(SQUARE, [[2, 0], [2, 4]]);
    for (const { id } of [...model.walls]) commands.addOpening(id, random() < 0.5 ? 'door' : 'window', random() * 5, 1.4);
    const count = model.walls.reduce((sum, w) => sum + w.openings.length, 0);
    for (let i = 0; i < 25; i++) {
      const wall = model.walls[Math.floor(random() * model.walls.length)];
      const from = wall[random() < 0.5 ? 'a' : 'b'];
      const to = [from[0] + (random() - 0.5) * 4, from[1] + (random() - 0.5) * 4];
      if (reshape(model.walls, from, to).problem) continue;
      commands.moveCorner(from, to);
      moved++;
      for (const w of model.walls) {
        assert.ok(Math.abs(w.length - distance(w.a, w.b)) < 1e-9);
        for (const o of w.openings) assert.ok(o.x > 0.39 && o.x + o.width < w.length - 0.39, 'inside its wall');
      }
      assert.equal(model.walls.reduce((sum, w) => sum + w.openings.length, 0), count);
      assert.ok(findRooms(model.walls).length > 0, 'still a room');
    }
  }
  assert.ok(moved > 100);
});

test('the floor fills the room and stays inside it', () => {
  for (const places of [SQUARE, [[0, 0], [6, 0], [6, 2], [2, 2], [2, 5], [0, 5], [0, 0]], [[0, 0], [5, 1], [3, 5], [0, 0]]]) {
    const [room] = findRooms(build(places).model.walls);
    const { position, normal } = buildFloor(room, 0, { of: () => materials }).geometry.attributes;
    let area = 0;
    for (let i = 0; i < position.count; i++) {
      const p = [position.getX(i), -position.getY(i)];
      assert.ok(room.points.some((q) => distance(p, q) < 0.05) || [0, 1, 2, 3].some((k) => insidePolygon(room.points, add(p, [Math.cos(k * 1.57 + 0.4), Math.sin(k * 1.57 + 0.4)], 0.02))));
      assert.ok(Number.isFinite(normal.getX(i)));
    }
    const { index } = buildFloor(room, 0, { of: () => materials }).geometry;
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => index.getX(i + k));
      if (position.getZ(a) < 0.035 || normal.getZ(a) < 0.9) continue;
      area += ((position.getX(b) - position.getX(a)) * (position.getY(c) - position.getY(a)) - (position.getX(c) - position.getX(a)) * (position.getY(b) - position.getY(a))) / 2;
    }
    assert.ok(area > room.area * 0.93 && area < room.area, `${area} of ${room.area}`);
  }
});
