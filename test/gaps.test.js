import assert from 'node:assert/strict';
import test from 'node:test';
import { createCommands } from '../src/commands.js';
import { placeAt } from '../src/curve.js';
import { findOpenRooms, planCut } from '../src/gaps.js';
import { MARGIN, createModel } from '../src/model.js';
import { roomSize } from '../src/rooms.js';
import { distance } from '../src/plane.js';

function build(...lines) {
  const model = createModel();
  model.walls = [];
  const commands = createCommands(model, () => {});
  for (const line of lines) for (let i = 1; i < line.length; i++) commands.addWall(line[i - 1], line[i]);
  return { model, commands };
}
const SQUARE = [[0, 0], [6, 0], [6, 4], [0, 4], [0, 0]];
const shown = (model) => model.floors.filter((f) => !f.open);
const wallAt = (model, x, z) => model.walls.find((w) => [w.a, w.b].every((p) => (x === null || p[0] === x) && (z === null || p[1] === z)));

test('a cut leaves two walls with their doors and windows, and the floor stays', () => {
  const { model, commands } = build(SQUARE);
  const wall = wallAt(model, null, 0);
  commands.addOpening(wall.id, 'window', 1.1, 1.5);
  commands.addOpening(wall.id, 'door', 4.5, 1);
  const [floor] = model.floors;
  commands.setFloor(floor.id, { ...floor.finish, amount: 0.3 });
  const places = model.walls.find((w) => w.id === wall.id).openings.map((o) => placeAt(wall, o.x));
  const before = JSON.stringify(model);
  assert.equal(commands.cutWall(wall.id, 2.4, 3.4), 2);
  assert.equal(model.walls.length, 5);
  assert.equal(new Set(model.walls.map((w) => w.id)).size, 5);
  const now = model.walls.flatMap((w) => w.openings.map((o) => placeAt(w, o.x)));
  assert.equal(now.length, 2);
  for (const p of places) assert.ok(now.some((q) => distance(p, q) < 1e-6), 'they stay in place');
  assert.equal(shown(model).length, 1);
  assert.equal(shown(model)[0].id, floor.id);
  assert.equal(shown(model)[0].finish.amount, 0.3);
  assert.ok(Math.abs(roomSize(shown(model)[0].points) - 24) < 1e-6);
  const after = JSON.stringify(model);
  commands.undo();
  assert.equal(JSON.stringify(model), before);
  commands.redo();
  assert.equal(JSON.stringify(model), after);
});

test('what a cut touches goes, and leftovers that are too short go too', () => {
  const { model, commands } = build([[0, 0], [6, 0]]);
  const [wall] = model.walls;
  commands.addOpening(wall.id, 'window', 3, 1.5);
  const [w] = model.walls[0].openings;
  assert.equal(planCut(model.walls[0], w.x + 0.3, w.x + 2).openings.length, 1);
  assert.equal(planCut(model.walls[0], w.x + w.width + 0.1, w.x + w.width + 1).openings.length, 0);
  assert.ok(Math.abs(planCut(model.walls[0], w.x + w.width + 0.1, w.x + w.width + 1).from - (w.x + w.width + MARGIN.side)) < 1e-9);
  assert.deepEqual(planCut(model.walls[0], 0.6, 1.5).pieces, [[1.5, 6]]);
  assert.equal(commands.cutWall(wall.id, 0.5, 5.5), 0);
  assert.equal(model.walls.length, 0);
  assert.equal(model.gaps.length, 0, 'a gap without a room is forgotten');
});

test('the floor follows an opened room, and closing the gap makes it whole', () => {
  const { model, commands } = build(SQUARE);
  commands.cutWall(wallAt(model, null, 0).id, 2, 4);
  commands.moveCorner([6, 0], [7, 0]);
  assert.ok(Math.abs(roomSize(shown(model)[0].points) - 26) < 1e-6);
  const [end] = model.gaps.map((g) => [g.a, g.b].sort((p, q) => p[0] - q[0])[0]);
  commands.moveCorner(end, [end[0], -1]);
  assert.ok(roomSize(shown(model)[0].points) > 26, 'it reaches to the moved end');
  commands.undo();
  // Half of the gap is filled, then all of it.
  commands.addWall([2, 0], [3, 0]);
  assert.ok(Math.abs(model.gaps[0].length - 1) < 1e-6);
  commands.addWall([3, 0], [4, 0]);
  assert.equal(model.gaps.length, 0);
  assert.equal(shown(model).length, 1);
  assert.equal(findOpenRooms(model.walls, []).length, 1);
  commands.undo();
  // Pulling an end up to the other one closes it as well.
  commands.moveCorner([3, 0], [4, 0]);
  assert.equal(model.gaps.length, 0);
  assert.equal(findOpenRooms(model.walls, []).length, 1);
});

test('walls beside a gap can go without the floor, and the floor can go by itself', () => {
  const { model, commands } = build(SQUARE, [[3, 0], [3, 4]]);
  commands.cutWall(wallAt(model, 3, null).id, 1, 3);
  assert.equal(shown(model).length, 2, 'a gap between two rooms keeps both floors');
  const middle = model.walls.filter((w) => w.a[0] === 3 && w.b[0] === 3);
  assert.equal(middle.length, 2);
  for (const { id } of middle) commands.removeWall(id);
  assert.equal(model.gaps.length, 1, 'gaps in one line become one');
  assert.equal(shown(model).length, 2);
  commands.removeFloor(shown(model)[0].id);
  assert.equal(model.gaps.length, 0);
  assert.equal(shown(model).length, 1, 'without the gap it is one closed room again');
  commands.cutWall(wallAt(model, null, 0).id, 2, 4);
  commands.removeFloor(shown(model)[0].id);
  assert.equal(shown(model).length, 0);
});

test('a curved wall is cut along its curve', () => {
  const { model, commands } = build([[-3, 0], [3, 0], [3, 4], [-3, 4], [-3, 0]]);
  const wall = wallAt(model, null, 0);
  commands.bendWall(wall.id, 2);
  const bent = model.walls.find((w) => w.id === wall.id);
  const area = roomSize(shown(model)[0].points);
  commands.cutWall(bent.id, 2, 4.5);
  const pieces = model.walls.filter((w) => w.bend);
  assert.equal(pieces.length, 2);
  for (const piece of pieces) assert.ok(Math.abs(piece.length / piece.bend - bent.length / bent.bend) < 1e-6);
  assert.ok(Math.abs(pieces[0].length + pieces[1].length + 2.5 - bent.length) < 1e-6);
  assert.ok(Math.abs(roomSize(shown(model)[0].points) - area) < 0.05);
});
