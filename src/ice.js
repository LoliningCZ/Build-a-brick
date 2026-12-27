// Winter on the outside of a wall: a few large icicles on the ledge, and patches of snow on top and at the foot.
import * as THREE from 'three';
import { strength } from './finishes.js';
import { createRandom } from './random.js';
import { ledge, roomBelow } from './surface.js';

/** An icicle one metre long, hanging from y = 0, with slight rings and a bend. */
function icicleGeometry(seed) {
  const random = createRandom(seed);
  const points = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    points.push(new THREE.Vector2(Math.max(0.0001, (1 - t) ** 0.8 * (1 + 0.16 * Math.sin(t * 24 + seed) + 0.08 * (random() - 0.5))), -t));
  }
  points.unshift(new THREE.Vector2(0.0001, 0.01));
  const g = new THREE.LatheGeometry(points.reverse(), 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + 0.5 * p.getY(i) ** 2 * (seed % 2 ? 1 : -1));
  g.computeVertexNormals();
  return g;
}

/** A soft heap of snow, thin at the edges, on a flat place. */
function snowPatch(width, depth, high, seed) {
  const g = new THREE.PlaneGeometry(width, depth, Math.max(8, Math.round(width / 0.035)), 12);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const edge = Math.max(0, 1 - Math.abs(x / (width / 2)) ** 2.4) * Math.max(0, 1 - Math.abs(z / (depth / 2)) ** 3);
    const lumps = 0.72 + 0.18 * Math.sin(x * 9 + seed) + 0.1 * Math.sin(x * 23 + z * 19 + seed * 2);
    p.setY(i, -0.012 + high * lumps * Math.sqrt(edge));
  }
  g.computeVertexNormals();
  return g;
}

export function buildIce(wall, materials) {
  const { length, height, openings, finish } = wall;
  const much = strength(finish);
  const group = new THREE.Group();
  const random = createRandom(33);
  const top = ledge(wall);
  const shapes = [icicleGeometry(1), icicleGeometry(2), icicleGeometry(3)];

  const addIcicle = (x, long, shape) => {
    const fits = Math.min(long, roomBelow(openings, x, top.y));
    if (fits < 0.07) return;
    const icicle = new THREE.Mesh(shapes[shape], materials.ice);
    // Icicles share their shapes, so at a corner they stay whole or go.
    icicle.userData.whole = true;
    const wide = 0.016 + fits * 0.062;
    icicle.scale.set(wide, fits, wide);
    icicle.position.set(x - length / 2, top.y + 0.004, top.out - wide - 0.004);
    group.add(icicle);
  };

  // Small groups at uneven distances: one long icicle with a shorter one or two beside it. Every place has its
  // own numbers, so more ice only adds to what is already there.
  const every = 0.4;
  for (let i = 0; i < length / every - 1; i++) {
    const random = createRandom(400 + i * 2);
    const [rank, place, big, beside] = [random(), random(), random(), Math.floor(random() * 3)];
    if (rank > 0.27 * much ** 1.3 + 0.01) continue;
    const x = 0.25 + (i + place * 0.8) * every;
    const long = (0.3 + big * 0.42) * (0.45 + 0.55 * much);
    addIcicle(x, long, Math.floor(random() * 3));
    for (let k = 0; k < beside; k++) {
      addIcicle(x + (k ? -1 : 1) * (0.055 + random() * 0.05), long * (0.25 + random() * 0.35), Math.floor(random() * 3));
    }
  }

  const addSnow = (x, y, z, width, depth, high) => {
    const patch = new THREE.Mesh(snowPatch(width, depth, high, random() * 9), materials.snow);
    patch.position.set(x - length / 2, y, z);
    group.add(patch);
  };
  // Patches of snow grow towards each other until the whole ledge is white.
  const room = length + top.reach * 2;
  const count = Math.round(room / 1.45);
  for (let i = 0; i < count; i++) {
    const [move, size, deep] = [random() - 0.5, random(), random()];
    const width = Math.min(room, (room / count) * (0.5 + size * 0.5) * (0.35 + 0.65 * much) * (much > 1 ? 1 + (much - 1) * 0.45 : 1));
    const middle = -top.reach + ((i + 0.5 + move * 0.35) / count) * room;
    const x = Math.max(-top.reach + width / 2, Math.min(length + top.reach - width / 2, middle));
    // It lies on the outer part of the ledge, so the inside of the wall stays bare.
    const wide = top.out * 1.45;
    addSnow(x, height, top.out - 0.005 - wide / 2, width, wide, (0.085 + deep * 0.06) * (0.4 + 0.6 * much));
  }
  return group;
}
