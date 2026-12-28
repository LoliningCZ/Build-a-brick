import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { createCommands } from '../src/commands.js';
import { cutHoles } from '../src/holes.js';
import { createModel, MARGIN } from '../src/model.js';
import { buildWall } from '../src/walls.js';
import { EXTRAS, OPENS, PATTERNS, SHAPES, SHUTTERS, defaultLook, lookOf, shapeIn, spaceOf } from '../src/window-looks.js';
import { buildWindow } from '../src/windows.js';
import { outlineOf, stepsOf, widen } from '../src/window-shapes.js';

const areaOf = (points) => points.reduce((sum, [x, y], i) => sum + x * points[(i + 1) % points.length][1] - points[(i + 1) % points.length][0] * y, 0) / 2;

// The glass is drawn on a canvas, which only a browser has.
const paper = new Proxy({}, { get: () => () => {}, set: () => true });
globalThis.document ??= { createElement: () => ({ getContext: () => paper }) };
const plain = new THREE.MeshBasicMaterial();
const materials = { forFrame: () => plain, forWall: () => plain, wood: plain, iron: plain, glass: plain };
const windowOf = (look, [width, height], shape = look.shape) => buildWindow({ width, height, look }, 0.2, materials, shape ?? 'straight');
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

test('no window has a hole in or around its frame, however narrow or low it is', () => {
  const tight = [[0.4, 0.4], [0.4, 0.8], [0.4, 1.6], [0.4, 2.2], [0.55, 1.2], [0.7, 0.5], [1.1, 1.6], [2.6, 0.4], [3, 2.2]];
  for (const { id } of SHAPES) for (const material of ['wood', 'stone']) for (const [width, height] of tight) {
    if (id === 'straight' || id === 'slit') continue;
    const triangles = trianglesOf(windowOf({ ...defaultLook(material), shape: id }, [width, height]));
    assert.ok(triangles.flat(2).every(Number.isFinite), `${id} ${width} × ${height}`);
    // Only what faces you from the outside counts.
    const front = triangles.filter(([a, b, c]) => (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) > 0);
    const outline = outlineOf(id, width, height);
    for (let i = 0; i < 40; i++) for (let j = 0; j < 50; j++) {
      const [x, y] = [(-0.5 + (i + 0.513) / 40) * width, ((j + 0.527) / 50) * height];
      if (isIn(outline, x, y)) assert.ok(front.some((t) => covers(t, x, y)), `${id} in ${material}, ${width} × ${height}: a hole at ${x.toFixed(3)}, ${y.toFixed(3)}`);
    }
  }
});

test('closed shutters cover the whole window, and open ones leave it free', () => {
  for (const { id } of SHUTTERS) for (const shape of ['straight', 'round-arch', 'pointed', 'horseshoe', 'round', 'ogee']) for (const size of [[1.1, 1.5], [0.4, 0.5], [2.4, 1.2]]) {
    if (id === 'none' || id === 'half') continue;
    const parts = windowOf({ ...defaultLook(), shape, shutters: id }, size).children.filter((o) => o.userData.part === 'shutters');
    assert.ok(parts.length);
    const outline = outlineOf(shape, ...size);
    const missed = (state) => {
      for (const part of parts) part.userData.move(state);
      const triangles = parts.flatMap(trianglesOf);
      assert.ok(triangles.flat(2).every(Number.isFinite));
      let [free, all] = [0, 0];
      for (let i = 0; i < 91; i++) for (let j = 0; j < 9; j++) {
        const [x, y] = [(-0.5 + (i + 0.4213) / 91) * size[0], ((j + 0.527) / 9) * size[1]];
        if (!isIn(outline, x, y) || y < 0.1) continue;
        all++;
        if (!triangles.some((t) => covers(t, x, y))) free++;
      }
      return free / all;
    };
    // The heart is a hole on purpose, and there is a narrow gap between two boards.
    const most = id === 'heart' ? 0.14 : id === 'slatted' ? 0.12 : 0.08;
    const closed = missed(1);
    assert.ok(closed <= most, `${id} on ${shape} ${size}: ${closed} is not covered`);
    assert.ok(missed(0) > 0.45, `${id} on ${shape} ${size} stands in the way`);
  }
});

test('every pattern, extra and way to open can be built at any size', () => {
  const looks = [
    ...PATTERNS.flatMap((p) => p.for.map((shape) => ({ shape, pattern: p.id }))),
    ...SHAPES.flatMap(({ id: shape }) => [...OPENS.map(({ id: opens }) => ({ shape, opens })), { shape, extras: EXTRAS.map(({ id }) => id), shutters: 'plank' }, ...EXTRAS.map(({ id }) => ({ shape, extras: [id] }))]),
  ];
  for (const look of looks) for (const size of SIZES) {
    const group = windowOf({ ...defaultLook('stone'), ...look }, size);
    for (const part of group.children) for (const open of [0, 0.5, 1]) part.userData.move?.(open);
    assert.ok(trianglesOf(group).flat(2).every(Number.isFinite), JSON.stringify([look, size]));
    const moves = group.children.filter((o) => o.userData.move && !o.userData.part).length;
    assert.equal(moves > 0, look.opens !== 'fixed' && look.shape !== 'slit', JSON.stringify(look));
  }
});

test('shutters stand away from the wall where another window is close', () => {
  const model = createModel();
  const commands = createCommands(model, () => {});
  const turnsOf = () => {
    const turns = [];
    buildWall(model.walls[0], materials).traverse((o) => o.userData.part === 'shutters' && turns.push(Math.abs(Math.round(THREE.MathUtils.radToDeg(o.rotation.y)))));
    return turns;
  };
  const id = commands.addOpening(1, 'window', 4, 1.5);
  commands.setWindow(id, { ...defaultLook(), shutters: 'plank' });
  assert.deepEqual(turnsOf(), [170, 170]);
  commands.addOpening(1, 'window', 5.5, 1.5);
  assert.deepEqual(turnsOf(), [170, 98]);
  const { x, width } = spaceOf(model.walls[0], model.walls[0].openings[0]);
  assert.ok(x < 3 && x + width > 5);
});

test('a window from an older version keeps what it had, and gets nothing new', () => {
  const look = { material: 'stone', shape: 'ogee', glass: 'sea', frame: 'granite' };
  assert.deepEqual(lookOf({ look }), { ...defaultLook('stone'), ...look });
});
