import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MeshBasicMaterial, Vector3 } from 'three';
import { createCommands } from '../src/commands.js';
import { BEAMS, FINISHES, defaultFinish } from '../src/finishes.js';
import { applyFinish, createModel } from '../src/model.js';
import { ledge } from '../src/surface.js';
import { buildWall } from '../src/walls.js';

const plain = new MeshBasicMaterial();
const materials = { forFrame: () => plain, forWall: () => plain, wood: plain, iron: plain, glass: plain, snow: plain, ice: plain, moss: plain, leaf: plain, web: plain, thread: plain };
const openings = [
  { id: 1, type: 'door', x: 0.7, y: 0, width: 2.9, height: 2.3 },
  { id: 2, type: 'window', x: 4.4, y: 0.9, width: 2.6, height: 1.7 },
];

/** Checks every point of every wall part, apart from doors, windows, moss and ice. */
function checkWall(finish, name) {
  const [wall] = createModel().walls;
  wall.openings = openings;
  applyFinish(wall, finish);
  const parts = buildWall(wall, materials).children.filter((o) => o.isMesh);
  assert.ok(parts.length);
  for (const { geometry } of parts) {
    const { position, normal } = geometry.attributes;
    assert.ok(position.count > 20, name);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i) + wall.length / 2;
      const y = position.getY(i);
      const long = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
      if (!(Number.isFinite(x + y + position.getZ(i)) && Math.abs(long - 1) < 0.02)) assert.fail(`${name}: broken point`);
      if (!(y >= -1e-6 && y <= wall.height + 1e-6 && x > -0.2 && x < wall.length + 0.2)) assert.fail(`${name}: outside the wall`);
      for (const o of openings) {
        if (x > o.x + 1e-4 && x < o.x + o.width - 1e-4 && y > o.y + 1e-4 && y < o.y + o.height - 1e-4) assert.fail(`${name}: blocks an opening`);
      }
    }
  }
}

for (const [material, { shapes, types, specials }] of Object.entries(FINISHES)) {
  test(`${material}: every shape and special finish leaves the openings free`, () => {
    for (const shape of shapes) {
      for (const special of specials) {
        checkWall({ ...defaultFinish(material), beams: 'none', shape: shape.id, type: types[0].id, special: special.id, amount: 1 }, `${shape.id} ${special.id}`);
      }
    }
  });
}

test('every special finish works from very little to the most', () => {
  for (const [material, { shapes, specials }] of Object.entries(FINISHES)) {
    for (const special of specials) {
      for (const amount of [0.05, 0.75, 1]) checkWall({ ...defaultFinish(material), shape: shapes[0].id, special: special.id, amount }, `${special.id} ${amount}`);
    }
  }
});

test('moving the slider is a single step for undo', () => {
  const model = createModel();
  const commands = createCommands(model, () => {});
  commands.setFinish(1, { ...model.walls[0].finish, special: 'vines' });
  for (const amount of [0.55, 0.7, 0.9]) commands.tryFinish(1, { ...model.walls[0].finish, amount });
  commands.keepFinish();
  assert.equal(model.walls[0].finish.amount, 0.9);
  commands.undo();
  assert.equal(model.walls[0].finish.amount, 0.5);
  commands.redo();
  assert.equal(model.walls[0].finish.amount, 0.9);
});

test('on a wall without posts, cobwebs only end at the ledge or on the ground', () => {
  const web = new MeshBasicMaterial();
  for (const material of ['stone', 'plaster']) {
    for (const amount of [0.05, 0.5, 1]) {
      const [wall] = createModel().walls;
      applyFinish(wall, { ...defaultFinish(material), beams: 'none', special: 'cobwebs', amount });
      const webs = [];
      buildWall(wall, { ...materials, web }).traverse((o) => o.material === web && webs.push(o.geometry.attributes.position));
      assert.ok(webs.length, `${material} ${amount}`);
      for (const p of webs) {
        const points = Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i)]).sort((a, b) => a[0] - b[0]);
        for (const [, y] of [points[0], points.at(-1)]) assert.ok(y > ledge(wall).y - 0.02 || y < 0.03, `${material} ${amount}: hangs in the air`);
      }
    }
  }
});

test('special finishes stay on the outside of the wall', () => {
  const marked = new MeshBasicMaterial();
  for (const material of ['wood', 'stone', 'plaster']) {
    const build = (special) => {
      const [wall] = createModel().walls;
      wall.openings = openings;
      applyFinish(wall, { ...defaultFinish(material), special, amount: 1 });
      const built = buildWall(wall, { ...materials, web: marked, ice: marked });
      built.updateMatrixWorld(true);
      return built;
    };
    for (const special of ['cobwebs', 'icy']) {
      let found = 0;
      build(special).traverse((o) => {
        if (o.material !== marked) return;
        found++;
        const p = o.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) if (new Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).z < 0) assert.fail(`${material} ${special}: on the inside`);
      });
      assert.ok(found, `${material} ${special}`);
    }
    // The faded colours of a weathered wall: every inside colour is also one of a natural wall.
    const inside = (special) => {
      const colors = new Set();
      build(special).traverse((o) => {
        const { position, color } = o.geometry?.attributes ?? {};
        if (!color) return;
        for (let i = 0; i < color.count; i++) if (position.getZ(i) < 0) colors.add([color.getX(i), color.getY(i), color.getZ(i)].map((v) => v.toFixed(3)).join());
      });
      return colors;
    };
    const natural = inside('none');
    for (const color of inside('weathered')) assert.ok(natural.has(color), `${material}: faded on the inside`);
  }
});

test('every beam pattern leaves the openings free', () => {
  for (const { id } of BEAMS) checkWall({ ...defaultFinish('plaster'), beams: id }, id);
});

/** Everything on the left end of a wall, as text: each corner of each part, and each leaf and vine. */
function leftEnd(wall) {
  const found = [];
  for (const part of buildWall(wall, materials).children) {
    part.traverse((o) => {
      if (o.isInstancedMesh) {
        const m = o.instanceMatrix.array;
        for (let i = 0; i < o.count; i++) if (m[i * 16 + 12] < -2) found.push(m.slice(i * 16, i * 16 + 16).join());
      } else if (o.isMesh && part.isMesh) {
        const { position, color, uv } = o.geometry.attributes;
        for (let i = 0; i < position.count; i++) {
          if (position.getX(i) < -2.2) found.push([position.getX(i), position.getY(i), position.getZ(i), color.getX(i), uv.getX(i), uv.getY(i)].join());
        }
      }
    });
  }
  return found;
}

test('moss, vines and stones stay where they are when a window moves elsewhere', () => {
  for (const [material, { shapes }] of Object.entries(FINISHES)) {
    for (const { id } of shapes) {
      const [wall] = createModel().walls;
      for (const [special, amount] of [['vines', 0.5], ['mossy', 0.5], ...(id === shapes[0].id ? [['vines', 1], ['mossy', 1], ['icy', 1]] : [])]) {
        applyFinish(wall, { ...defaultFinish(material), shape: id, special, amount });
        const at = (x) => leftEnd({ ...wall, openings: [{ id: 1, type: 'window', x, y: 1, width: 1.2, height: 1.3 }] });
        const first = at(4);
        assert.ok(first.length > 100, id);
        assert.ok(first.join() === at(4).join(), `${id} ${special}: changed without a reason`);
        assert.ok(first.join() === at(5.3).join(), `${id} ${special}: changed when the window moved`);
      }
    }
  }
});

test('moss and vines grow on the outside only, and vines hang over a window', () => {
  const [wall] = createModel().walls;
  applyFinish(wall, { ...defaultFinish('stone'), special: 'vines' });
  wall.openings = [{ id: 1, type: 'window', x: 3, y: 0.9, width: 2, height: 1.2 }];
  let overWindow = 0;
  buildWall(wall, materials).traverse((o) => {
    if (!o.isInstancedMesh) return;
    for (let i = 0; i < o.count; i++) {
      const [x, y, z] = o.instanceMatrix.array.slice(i * 16 + 12, i * 16 + 15);
      assert.ok(z > 0 || y >= wall.height, 'something grows on the inside');
      if (x > -1 && x < 1 && y > 0.9 && y < 2) {
        assert.ok(z > wall.thickness / 2 + 0.05, 'a vine cuts through the window');
        overWindow++;
      }
    }
  });
  assert.ok(overWindow > 20);
});

test('changing the finish can be undone and keeps doors and windows', () => {
  const model = createModel();
  const commands = createCommands(model, () => {});
  commands.addOpening(1, 'window', 4, 1.5);
  const before = JSON.stringify(model);
  commands.setFinish(1, { ...defaultFinish('stone'), special: 'icy' });
  assert.equal(model.walls[0].finish.material, 'stone');
  assert.ok(model.walls[0].thickness > 0.3);
  assert.equal(model.walls[0].openings.length, 1);
  commands.undo();
  assert.equal(JSON.stringify(model), before);
});
