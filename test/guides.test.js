import assert from 'node:assert/strict';
import test from 'node:test';
import { createWall } from '../src/model.js';
import { alignEdges, alignMove } from '../src/opening-guides.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const size = { type: 'window', width: 1, height: 1 };
function wallWith(...openings) {
  const wall = createWall(1, [0, 0], [10, 0]);
  wall.openings = openings.map(([x, y, width, height], i) => ({ id: 10 + i, type: 'window', x, y, width, height }));
  return wall;
}

test('a window lines up with others, with the middle of the wall and with other walls', () => {
  const wall = wallWith([1, 1, 1.2, 1.4]);
  const other = createWall(2, [0, 5], [6, 5]);
  other.openings.push({ id: 20, type: 'window', x: 1, y: 0.6, width: 1, height: 0.8 });
  const walls = [wall, other];
  // Tops level.
  const top = alignMove(wall, walls, size, 7, 1.94, 0.1);
  near(top.y, 1.9);
  near(top.x, 7);
  assert.equal(top.lines({ x: 6.5, y: 1.4, width: 1, height: 1 }).length, 1);
  assert.equal(top.lines({ x: 6.5, y: 1.3, width: 1, height: 1 }).length, 0, 'no line when it had to make way');
  near(alignMove(wall, walls, size, 5.04, 1.5, 0.1).x, 5);
  near(alignMove(wall, walls, size, 7, 1.13, 0.05).y, 1.1);
  near(alignMove(wall, walls, size, 7.3, 2.2, 0.05).x, 7.3);
});

test('windows are spaced evenly', () => {
  const wall = wallWith([1, 1, 1, 1], [3.5, 1, 1, 1]);
  near(alignMove(wall, [wall], size, 6.55, 1.5, 0.1).x, 6.5);
  const ends = wallWith([1, 1, 1, 1], [7, 1, 1, 1]);
  near(alignMove(ends, [ends], size, 4.46, 1.5, 0.1).x, 4.5);
});

test('scaling stops at the edges and the size of other windows', () => {
  const wall = wallWith([1, 1, 1.2, 1.4], [5, 1, 1, 1]);
  const mine = wall.openings[1];
  const wider = alignEdges(wall, [wall], mine, { right: true, top: true }, 6.17, 2.43, 0.06);
  near(wider.x, 6.2);
  near(wider.y, 2.4);
  assert.ok(wider.lines({ x: 5, y: 1, width: 1.2, height: 1.4 }).length >= 2);
  near(alignEdges(wall, [wall], mine, { left: true }, 4.2, 0, 0.05).x, 4.2);
});
