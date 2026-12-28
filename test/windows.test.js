import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { createCommands } from '../src/commands.js';
import { cutHoles } from '../src/holes.js';
import { createModel, MARGIN } from '../src/model.js';
import { SHAPES, defaultLook, shapeIn } from '../src/window-looks.js';
import { outlineOf, stepsOf, widen } from '../src/window-shapes.js';

const areaOf = (points) => points.reduce((sum, [x, y], i) => sum + x * points[(i + 1) % points.length][1] - points[(i + 1) % points.length][0] * y, 0) / 2;
const SIZES = [[1, 1.6], [2.4, 0.5], [0.4, 2.2], [3, 2.3]];

test('every shape fills its width and height, and a wall loses exactly that shape', () => {
  for (const { id } of SHAPES) for (const [width, height] of SIZES) {
    const outline = outlineOf(id, width, height);
    const [xs, ys] = [0, 1].map((k) => outline.map((p) => p[k]));
    const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${id} ${width} × ${height}: ${a} is not ${b}`);
    near(Math.max(...xs), width / 2);
    near(Math.min(...xs), -width / 2);
    near(Math.min(...ys), 0);
    near(Math.max(...ys), height);
    assert.ok(areaOf(outline) > 0);
    assert.ok(areaOf(widen(outline, 0.05)) > areaOf(outline) && areaOf(widen(outline, -0.02)) < areaOf(outline));

    const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 3));
    wall.position.y = 1.5;
    const group = new THREE.Group().add(wall);
    cutHoles(group, [{ x: 0.7, y: 0.4, steps: stepsOf(outline) }]);
    const { position } = wall.geometry.attributes;
    const { array } = wall.geometry.index;
    let left = 0;
    for (let i = 0; i < array.length; i += 3) left += areaOf([0, 1, 2].map((k) => [position.getX(array[i + k]), position.getY(array[i + k])]));
    assert.ok(Math.abs(left - (24 - areaOf(outline))) < 1e-4, `${id}: ${left}`);
  }
});

test('a new shape brings its best size until you scale the window yourself, and always fits', () => {
  const model = createModel();
  const commands = createCommands(model, () => {});
  const id = commands.addOpening(1, 'window', 4, 1.5);
  const now = () => model.walls[0].openings[0];
  for (const { id: shape, size } of SHAPES) {
    commands.setWindow(id, { ...defaultLook('stone'), shape });
    assert.deepEqual([now().width, now().height], size);
    assert.ok(now().y >= MARGIN.bottom - 1e-9 && now().y + now().height <= 3 - MARGIN.top + 1e-9);
  }
  commands.resizeOpening(id, { right: true }, now().x + 2, 0);
  const { width, height } = now();
  commands.setWindow(id, { ...defaultLook(), shape: 'round' });
  assert.deepEqual([now().width, now().height], [width, height]);
  commands.undo();
  assert.equal(now().look.shape, 'slit');
});

test('windows are straight in a curved wall and get their shape back with a straight one', () => {
  const opening = { type: 'window', look: { ...defaultLook(), shape: 'ogee' } };
  assert.equal(shapeIn({ bend: 1 }, opening), 'straight');
  assert.equal(shapeIn({ bend: 0 }, opening), 'ogee');
  assert.equal(shapeIn({ bend: 0 }, { type: 'window' }), 'straight');
});
