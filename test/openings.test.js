import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCommands } from '../src/commands.js';
import { createModel, MARGIN } from '../src/model.js';
import { findSpot } from '../src/openings.js';
import { createRandom } from '../src/random.js';

function assertInside(wall) {
  for (const o of wall.openings) {
    assert.ok(o.x >= MARGIN.side - 1e-6 && o.x + o.width <= wall.length - MARGIN.side + 1e-6, 'inside left and right');
    assert.ok(o.y + o.height <= wall.height - MARGIN.top + 1e-6, 'below the top');
    assert.ok(o.type === 'door' ? o.y === 0 : o.y >= MARGIN.bottom - 1e-6, 'right height');
    for (const p of wall.openings) {
      if (p === o) continue;
      const apart = o.x + o.width <= p.x || p.x + p.width <= o.x || o.y + o.height <= p.y || p.y + p.height <= o.y;
      assert.ok(apart, 'no overlap');
    }
  }
}

test('pointing past any edge still gives a spot inside the wall', () => {
  const [wall] = createModel().walls;
  for (const type of ['door', 'window']) {
    for (const [x, y] of [[-5, -5], [0, 0], [8, 3], [20, 20], [4, 1.5]]) {
      assertInside({ ...wall, openings: [{ type, ...findSpot(wall, type, x, y) }] });
    }
  }
});

test('random placing, moving and scaling never overlaps or leaves the wall', () => {
  const random = createRandom(42);
  for (let round = 0; round < 40; round++) {
    const model = createModel();
    const commands = createCommands(model, () => {});
    for (let i = 0; i < 60; i++) {
      const [x, y] = [random() * 10 - 1, random() * 5 - 1];
      const edges = { [random() < 0.5 ? 'left' : 'right']: random() < 0.7, [random() < 0.5 ? 'top' : 'bottom']: random() < 0.7 };
      const id = 1 + Math.floor(random() * model.nextId);
      if (random() < 0.4) commands.resizeOpening(id, edges, x, y);
      else if (random() < 0.5) commands.addOpening(1, random() < 0.4 ? 'door' : 'window', x, y);
      else commands.moveOpening(id, x, y);
      assertInside(model.walls[0]);
    }
  }
});

test('width and height scale separately, up to the whole wall', () => {
  const model = createModel();
  const commands = createCommands(model, () => {});
  const id = commands.addOpening(1, 'door', 4, 1);
  const [door] = model.walls[0].openings;
  commands.resizeOpening(id, { right: true }, 99, 0);
  assert.equal(door.height, 2.1);
  commands.resizeOpening(id, { left: true, top: true }, -99, 99);
  assert.ok(Math.abs(door.width - (8 - 2 * MARGIN.side)) < 1e-6);
  assert.ok(Math.abs(door.height - (3 - MARGIN.top)) < 1e-6);
  commands.resizeOpening(id, { left: true, top: true }, 99, -99);
  assert.ok(door.width > 0.6 && door.height > 1);
});

test('a full wall refuses another door', () => {
  const model = createModel();
  const commands = createCommands(model, () => {});
  for (let i = 0; i < 20; i++) commands.addOpening(1, 'door', 0, 0);
  const count = model.walls[0].openings.length;
  assert.equal(commands.addOpening(1, 'door', 4, 1), null);
  assert.equal(model.walls[0].openings.length, count);
});

test('undo and redo', () => {
  const model = createModel();
  const commands = createCommands(model, () => {});
  const id = commands.addOpening(1, 'window', 4, 1.5);
  commands.moveOpening(id, 2, 1.5);
  const moved = JSON.stringify(model);
  commands.undo();
  assert.equal(model.walls[0].openings[0].x, 4 - 0.6);
  commands.undo();
  assert.equal(model.walls[0].openings.length, 0);
  commands.redo();
  commands.redo();
  assert.equal(JSON.stringify(model), moved);
});
