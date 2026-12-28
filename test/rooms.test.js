import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { createCommands } from '../src/commands.js';
import { bulgeOf, placeAt, placeOn, widestOpening } from '../src/curve.js';
import { FINISHES, defaultFinish } from '../src/finishes.js';
import { joinWall, touchesOn } from '../src/joints.js';
import { createModel, createWall, turnAround } from '../src/model.js';
import { add, aside, distance, insidePolygon, towards } from '../src/plane.js';
import { createRandom } from '../src/random.js';
import { bendWall, mostBend, reshape } from '../src/reshape.js';
import { findRooms } from '../src/rooms.js';
import { buildWallGroup, describeWall, standOn } from '../src/wall-group.js';
import { planCorner, planEnd, planStart, wallProblem } from '../src/wall-plan.js';

const plain = new MeshBasicMaterial();
const materials = Object.fromEntries(['wood', 'iron', 'glass', 'snow', 'ice', 'moss', 'leaf', 'web', 'thread'].map((name) => [name, plain]));
materials.forWall = materials.forFrame = () => plain;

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

test('half circles make a round tower, with the outside all around', () => {
  const { model, commands } = build([[-2, 0], [2, 0]]);
  commands.bendWall(model.walls[0].id, Math.PI);
  commands.addWall([2, 0], [-2, 0]);
  assert.equal(model.walls.length, 2);
  commands.bendWall(model.walls[1].id, model.walls[0].bend > 0 === (model.walls[0].a[0] < 0) ? Math.PI : -Math.PI);
  const rooms = findRooms(model.walls);
  assert.equal(rooms.length, 1);
  assert.ok(Math.abs(rooms[0].area - Math.PI * 4) < 0.05);
  for (const wall of model.walls) {
    assert.ok(wall.bend > 0, 'bulges to the outside');
    assert.ok(Math.abs(wall.length - Math.PI * 2) < 1e-9);
    for (let s = 0; s <= wall.length; s += 0.3) assert.ok(Math.abs(Math.hypot(...placeAt(wall, s, 0.1)) - 2.1) < 1e-9);
  }
  // A wall straight through the middle makes two rooms of it.
  commands.addWall([0, -3], [0, 3]);
  assert.deepEqual(areas(model.walls).map((v) => Math.round(v * 10) / 10), [6.3, 6.3]);
});

test('places on a curved wall can be found back, and it turns around in place', () => {
  for (const bend of [-3.1, -1, 0, 0.4, Math.PI / 2, Math.PI]) {
    const wall = createWall(1, [1, 2], [4, -1], undefined, 3, bend);
    assert.ok(distance(placeAt(wall, 0), wall.a) < 1e-9 && distance(placeAt(wall, wall.length), wall.b) < 1e-9);
    for (const [along, off] of [[0.1, 0.2], [wall.length / 2, -0.3], [wall.length - 0.2, 0.05]]) {
      const place = placeAt(wall, along, off);
      const found = placeOn(wall, place);
      assert.ok(Math.abs(found.along - along) < 1e-6 && Math.abs(found.off - off) < 1e-6);
      const turned = structuredClone(wall);
      turnAround(turned);
      assert.ok(distance(placeAt(turned, wall.length - along, -off), place) < 1e-9);
    }
  }
});

test('walls that stand against a wall follow when it bends, and undo puts them back', () => {
  const { model, commands } = build(SQUARE, [[2.5, 0], [2.5, 4]]);
  const front = model.walls[0];
  const before = JSON.stringify(model);
  commands.bendWall(front.id, 0.8);
  const middle = model.walls.at(-1);
  assert.ok([middle.a, middle.b].some((p) => distance(p, placeAt(model.walls[0], model.walls[0].length / 2)) < 1e-9));
  assert.ok(Math.abs(Math.abs(middle.length - 4) - Math.abs(bulgeOf(model.walls[0]))) < 1e-9);
  assert.equal(findRooms(model.walls).length, 2);
  commands.undo();
  assert.equal(JSON.stringify(model), before);
});

test('a wall stops bending when a door no longer fits, but windows bend along', () => {
  const { model, commands } = build([[0, 0], [4, 0]]);
  const { id } = model.walls[0];
  assert.equal(mostBend(model.walls[0]), Math.PI);
  commands.addOpening(id, 'window', 2, 1.5);
  commands.resizeOpening(model.walls[0].openings[0].id, { right: true }, 3.4, 1.5);
  assert.ok(model.walls[0].openings[0].width > 1.9);
  assert.equal(mostBend(model.walls[0]), Math.PI);
  assert.equal(bendWall(model.walls, id, Math.PI).problem, null);
  commands.removeOpening(model.walls[0].openings[0].id);
  commands.addOpening(id, 'door', 2, 1);
  commands.resizeOpening(model.walls[0].openings[0].id, { right: true }, 3.4, 1);
  const most = mostBend(model.walls[0]);
  assert.ok(most > 0.1 && most < 2);
  assert.equal(bendWall(model.walls, id, most * 0.99).problem, null);
  assert.equal(bendWall(model.walls, id, most * 1.02).problem, 'openings');
  // In a very tight curve, windows stay flat and narrow.
  const { model: post, commands: change } = build([[0, 0], [1.2, 0]]);
  change.bendWall(post.walls[0].id, Math.PI);
  change.addOpening(post.walls[0].id, 'window', 0.9, 1.5);
  const [window] = post.walls[0].openings;
  change.resizeOpening(window.id, { right: true }, 9, 1.5);
  assert.ok(post.walls[0].openings[0].width <= widestOpening(post.walls[0], 'window') + 1e-9);
});

test('a window in a curved wall has flat panes, and its frame follows the curve', () => {
  for (const bend of [2.4, -2.4]) {
    const wall = createWall(1, [-2, 0], [2, 0], defaultFinish('plaster'), 3, bend);
    wall.openings.push({ id: 5, type: 'window', x: 0.5, y: 0.8, width: wall.length - 1, height: 1.8 });
    const group = buildWallGroup(describeWall(wall, [wall]), materials);
    standOn(group, wall);
    group.updateMatrixWorld(true);
    const leaves = [];
    group.traverse((o) => o.userData.openingId === 5 && leaves.push(o));
    assert.ok(leaves.length > 4);
    const p = new Vector3();
    for (const leaf of leaves) {
      leaf.traverse((o) => {
        if (!o.isMesh) return;
        const { position } = o.geometry.attributes;
        for (let k = 0; k < position.count; k++) {
          p.fromBufferAttribute(position, k).applyMatrix4(o.matrixWorld);
          assert.ok(Math.abs(placeOn(wall, [p.x, p.z]).off) < 0.09, 'panes stay in the frame');
        }
      });
    }
  }
});

test('where a curved wall meets others, nothing is open and nothing sticks out', () => {
  // Two walls, connected, and then the connection bent; and three walls at one place.
  for (const [bend, ...lines] of [
    [-2.2, [[-2.2, 1.4], [-1.5, 0], [1.3, 0], [1.6, -3]]],
    [2.6, [[-2.2, 1.4], [-1.5, 0], [1.3, 0], [1.6, -3]]],
    [1.5, [[-3, 0.5], [0, 0], [3, 0]], [[0, 0], [0.2, 3]]],
    [-1.5, [[-3, 0.5], [0, 0], [3, 0]], [[0, 0], [0.2, 3]]],
  ]) {
    const { model } = build(...lines);
    const [first] = lines;
    const joint = first[1];
    const { id } = model.walls.find((w) => first.length === 4 ? [w.a, w.b].every((p) => p[1] === 0) : [w.a, w.b].some((p) => p[0] === 3));
    const { walls, problem } = bendWall(model.walls, id, bend);
    assert.equal(problem, null);
    const bent = walls.find((w) => w.id === id);
    const groups = walls.map((wall) => {
      const group = buildWallGroup(describeWall(wall, walls), materials);
      standOn(group, wall);
      group.updateMatrixWorld(true);
      return group;
    });
    const ray = new Raycaster();
    for (let i = -15; i <= 15; i++) {
      for (let j = -15; j <= 15; j++) {
        const place = [joint[0] + i * 0.0151 + 0.0007, joint[1] + j * 0.0151 + 0.0003];
        const on = walls.some((w) => {
          const { along, off } = placeOn(w, place);
          return along > 0 && along < w.length && Math.abs(off) < w.thickness / 2 + 0.04;
        });
        if (!on || distance(place, joint) > 0.23) continue;
        ray.set(new Vector3(place[0], 5, place[1]), new Vector3(0, -1, 0));
        assert.ok(ray.intersectObjects(groups, true)[0]?.point.y > 2.8, `${bend}: open at ${place}`);
      }
    }
    // The curved wall keeps its place, and does not run on past its ends.
    const p = new Vector3();
    groups[walls.indexOf(bent)].traverse((o) => {
      if (!o.isMesh) return;
      const { position } = o.geometry.attributes;
      for (const k of o.geometry.index.array) {
        p.fromBufferAttribute(position, k).applyMatrix4(o.matrixWorld);
        const { off } = placeOn(bent, [p.x, p.z]);
        const past = Math.min(distance([p.x, p.z], bent.a), distance([p.x, p.z], bent.b));
        assert.ok(Math.abs(off) < bent.thickness / 2 + 0.08 || past < 0.5, `${bend}: sticks out at ${p.x} ${p.z}`);
      }
    });
  }
});

test('a bent wall keeps its shape: nothing is lost, and everything lies on the curve', () => {
  for (const [material, { shapes, specials }] of Object.entries(FINISHES)) {
    for (const [i, special] of specials.entries()) {
      const wall = createWall(1, [-2, 0], [2, 0], { ...defaultFinish(material), shape: shapes[i % shapes.length].id, special: special.id, amount: 0.8 }, 3, i % 2 ? 2 : -2);
      wall.openings.push({ id: 5, type: 'window', x: 1.4, y: 1, width: 1, height: 1 });
      const group = buildWallGroup(describeWall(wall, [wall]), materials);
      standOn(group, wall);
      const p = new Vector3();
      group.traverse((o) => {
        if (!o.isMesh || o.isInstancedMesh) return;
        const { position } = o.geometry.attributes;
        for (let k = 0; k < position.count; k += 7) {
          p.fromBufferAttribute(position, k).applyMatrix4(o.matrixWorld);
          const { along, off } = placeOn(wall, [p.x, p.z]);
          assert.ok(along > -0.3 && along < wall.length + 0.3 && Math.abs(off) < 0.7, `${material} ${special.id}: ${along} ${off}`);
        }
      });
    }
  }
});

test('the end of a finished wall lines up with other walls when you drag it', () => {
  // Three sides of a room, whose bottom wall ends short of the top one.
  const { model } = build([[6, 0], [0, 0], [0, 4], [5.1, 4]]);
  const plan = planCorner(model.walls, [5.1, 4], [5.8, 4.15], 0.4);
  assert.ok(distance(plan.point, [6, 4]) < 1e-9);
  assert.ok(plan.guides.some((p) => distance(p, [6, 0]) < 1e-9));
  assert.ok(distance(planCorner(model.walls, [5.1, 4], [5.3, 4.1], 0.4).point, [5.3, 4]) < 1e-9, 'free further away');
});
