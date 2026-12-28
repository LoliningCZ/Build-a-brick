// Builds the floor of a room: pieces of a pattern that are cut to fit, with a border along the walls.
// A floor is built lying in the x and y of its own pattern, with z pointing up, and then laid on the land.
import * as THREE from 'three';
import { createBoxes } from './boxes.js';
import { borderMaterial, contrastTo, describeFloor, paletteOf } from './floor-finishes.js';
import { growOnFloor, litter } from './floor-growth.js';
import { PATTERNS, chance, tintOf } from './floor-patterns.js';
import { boundsOf, createFitter, distanceToOutline, inset, middleOf, signedArea } from './outline.js';
import { clip } from './polygons.js';
import { insidePolygon } from './plane.js';

const TOP = 0.04;
const BED = 0.027;
/** How far the foot of a wall sticks out over the floor. */
const FOOT = 0.03;
const BORDER = 0.4;
const EIGHTH = Math.PI / 4;

const next = (list, i) => list[(i + 1) % list.length];

/** Makes a convex piece a little smaller on all sides. */
function shrink(shape, by) {
  const turn = Math.sign(signedArea(shape));
  let result = shape;
  shape.forEach((a, i) => {
    const b = next(shape, i);
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (long < 1e-6) return;
    const [nx, ny] = [(turn * (b[1] - a[1])) / long, (turn * (a[0] - b[0])) / long];
    result = clip(result, nx, ny, nx * a[0] + ny * a[1] - by);
  });
  return result;
}

/** On a cracked floor some stones and tiles are broken into two or three. */
function shatter(shape, at, much) {
  const [x0, y0, x1, y1] = boundsOf(shape);
  const size = Math.min(x1 - x0, y1 - y0);
  if (size < 0.09 || chance(at[0], at[1], (at[2] ?? 0) + 610) > 0.24 * much) return [shape];
  const pick = (k) => chance(at[0], at[1], (at[2] ?? 0) + 620 + k);
  const first = pick(0) * Math.PI;
  const cut = (part, k) => {
    // The second crack runs across the first one.
    const angle = first + (k ? 1.1 + pick(k) * 0.9 : 0);
    const [nx, ny] = [Math.cos(angle), Math.sin(angle)];
    const middle = [0, 1].map((i) => part.reduce((sum, p) => sum + p[i], 0) / part.length);
    const level = nx * middle[0] + ny * middle[1] + (pick(k + 1) - 0.5) * size * 0.4;
    return [clip(part, nx, ny, level - 0.002), clip(part, -nx, -ny, -level - 0.002)].filter((p) => p.length > 2);
  };
  const [half, ...rest] = cut(shape, 0);
  return pick(5) < 0.5 ? [half, ...rest] : [...cut(half, 7), ...rest];
}

/** Calls lay(shape, along, k, row) for stones or boards in rows along the inside of an outline, with slanted joints at the corners. */
function layAlong(outline, { depth, long, rows = 1 }, lay) {
  const sides = outline.map((a, i) => {
    const b = next(outline, i);
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { a, length, way: [(b[0] - a[0]) / length, (b[1] - a[1]) / length] };
  }).filter(({ length }) => length > 1e-4);
  const bend = (p, q) => Math.abs(p.way[0] * q.way[1] - p.way[1] * q.way[0]) > 0.35 || p.way[0] * q.way[0] + p.way[1] * q.way[1] < 0;
  // Start at a corner, and share the length of every stretch between two corners evenly.
  const first = Math.max(0, sides.findIndex((side, i) => bend(sides.at(i - 1), side)));
  const stretches = [];
  for (let n = 0; n < sides.length; n++) {
    const i = (first + n) % sides.length;
    if (!n || bend(sides.at(i - 1), sides[i])) stretches.push([]);
    stretches.at(-1).push({ ...sides[i], before: sides.at(i - 1), after: next(sides, i) });
  }
  stretches.forEach((stretch, number) => {
    const total = stretch.reduce((sum, { length }) => sum + length, 0);
    const size = total / Math.max(1, Math.round(total / long));
    let done = 0;
    for (const { a, length, way, before, after } of stretch) {
      const [ux, uy] = way;
      const at = (s, t) => [a[0] + ux * s - uy * t, a[1] + uy * s + ux * t];
      // The joint between two sides lies halfway between their directions.
      const joint = (p, q) => {
        const [x, y] = [p.way[0] + q.way[0], p.way[1] + q.way[1]];
        const far = Math.hypot(x, y);
        return far < 0.05 ? way : [x / far, y / far];
      };
      const [from, to] = [joint(before, { way }), joint({ way }, after)];
      const end = at(length, 0);
      const count = Math.round(total / size);
      for (let k = Math.floor(done / size + 1e-6); k * size < done + length - 1e-6; k++) {
        const s0 = k * size <= done + 1e-6 ? -depth * 3 : k * size - done;
        const s1 = (k + 1) * size >= done + length - 1e-6 ? length + depth * 3 : (k + 1) * size - done;
        for (let row = 0; row < rows; row++) {
          const [t0, t1] = [(depth * row) / rows, (depth * (row + 1)) / rows];
          let shape = [at(s0, t0), at(s1, t0), at(s1, t1), at(s0, t1)];
          shape = clip(shape, -from[0], -from[1], -from[0] * a[0] - from[1] * a[1]);
          shape = clip(shape, to[0], to[1], to[0] * end[0] + to[1] * end[1]);
          if (shape.length > 2) lay(shape, way, number * 50 + (k % count), row);
        }
      }
      done += length;
    }
  });
}

/** A small picture of how far every place is from the walls: 0 at a wall, 1 from a good metre away. */
function measureEdges(outline) {
  const size = 64;
  const [x0, y0, x1, y1] = boundsOf(outline);
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const place = [x0 + ((x1 - x0) * (i + 0.5)) / size, y0 + ((y1 - y0) * (j + 0.5)) / size];
      const far = insidePolygon(outline, place) ? distanceToOutline(outline, ...place) : 0;
      data[(j * size + i) * 4] = Math.min(255, (far / 1.2) * 255);
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const at = (x, y) => {
    const [i, j] = [((x - x0) / (x1 - x0)) * size, ((y - y0) / (y1 - y0)) * size].map((v) => Math.max(0, Math.min(size - 1, Math.floor(v))));
    return data[(j * size + i) * 4] / 255;
  };
  return { texture, area: [x0, y0, 1 / (x1 - x0), 1 / (y1 - y0)], at };
}

/**
 * What a floor looks like as plain data. rooms has all floors to show, each with sides, and thicknessOf gives the
 * thickness of a wall. rank lifts a floor a hair, for rooms that stand inside another one.
 */
export function describeRoomFloor(floor, rank, floors, thicknessOf) {
  const holes = floors.filter((other) => other !== floor && other.area < floor.area && !other.wallIds.some((id) => floor.wallIds.includes(id))
    && other.points.every((p) => insidePolygon(floor.points, p))).map(({ points }) => points);
  const { id, points, sides, angle, anchor, finish } = floor;
  return { id, points, halves: sides.map((wallId) => thicknessOf(wallId) / 2), holes, angle, anchor, finish, rank };
}

/** The visible outline of a floor, along the faces of its walls, as [x, z] places on the land. */
export const visibleOutline = ({ points, halves }) => {
  const seen = points.map(([x, z]) => [x, -z]);
  const loops = signedArea(seen) > 0 ? inset(seen, halves) : inset([...seen].reverse(), [...halves.slice(0, -1).reverse(), halves.at(-1)]);
  return loops.map((loop) => loop.map(([x, y]) => [x, -y]));
};

/** Builds a floor from its description. With quick, what lies or grows on it is left out. */
export function buildFloor({ id, points, halves, holes, angle, anchor, finish, rank }, all, quick = false) {
  const materials = all.of(id);
  const { material, special, amount } = finish;
  const { shape, type, borderType } = describeFloor(finish);
  const pattern = PATTERNS[shape.id];
  const turn = angle + finish.turn * EIGHTH + (pattern?.tilt ?? 0);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const lay = (list) => list.map(([x, z]) => {
    const [dx, dy] = [x - anchor[0], anchor[1] - z];
    return [dx * c + dy * s, dy * c - dx * s];
  });
  // Every side keeps its own wall, also when the order of the corners is turned around.
  let outline = lay(points);
  let away = halves;
  if (signedArea(outline) < 0) {
    outline = outline.reverse();
    away = [...halves.slice(0, -1).reverse(), halves.at(-1)];
  }
  const inner = holes.map(lay);
  const much = special === 'none' ? 0 : amount * 2;

  const group = new THREE.Group();
  group.rotation.set(-Math.PI / 2, 0, turn);
  group.position.set(anchor[0], Math.min(rank, 4) * 0.004, anchor[1]);
  const addMesh = (boxes, look) => {
    const mesh = new THREE.Mesh(boxes.build(), materials.forFloor(look));
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  const edges = special === 'none' ? null : measureEdges(outline);
  const paint = new THREE.Color();
  const lit = ({ tint, light }, more = 1) => `#${paint.set(tint).multiplyScalar(light * more).getHexString()}`;

  // The border. Small rooms get a narrower one, and a room that is too small for it goes without.
  let fields = [outline];
  if (finish.border !== 'none') {
    const middle = middleOf(outline);
    const wide = BORDER * Math.min(1, middle.room / 1.3);
    const at = (part) => inset(outline, away.map((half) => half + FOOT + wide * part));
    const kept = at(1);
    if (kept.length) {
      fields = kept;
      const boxes = createBoxes();
      const around = at(0);
      const wood = borderMaterial(material) === 'wood';
      const ring = (from, depth, level, options, tintFor) => {
        const loops = at(from);
        const fitter = createFitter(from === 0 ? around : loops, inner);
        for (const loop of loops) {
          layAlong(loop, { depth: depth * wide, ...options }, (part, way, k, row) => {
            for (const fitted of fitter.fit(shrink(part, options.gap))) {
              boxes.addPlate(fitted, () => TOP + level, BED - 0.01, 1, { tint: tintFor(k, row), along: way, offset: chance(k, row, 5) * 10 });
            }
          });
        }
      };
      const frameTint = (k) => lit({ tint: borderType.tints[Math.floor(chance(k, 1) * borderType.tints.length)], light: 0.94 + chance(k, 2) * 0.12 });
      const contrast = contrastTo(borderType.tints[0]);
      const joints = { tint: wood ? '#24170d' : borderType.mortar, sides: false };
      for (const part of createFitter([outline], inner).fit(squareAround(outline))) boxes.addPlate(part, () => BED - 0.002, 0, 1, joints);
      ring(0, 1, 0, { long: wood ? 1.9 : 0.55, gap: wood ? 0.0015 : 0.004 }, frameTint);
      if (finish.border === 'line') ring(0.66, 0.13, 0.0014, { long: 1.9, gap: 0 }, () => contrast);
      if (finish.border === 'chequer') ring(0.22, 0.56, 0.0014, { long: 0.28 * wide, rows: 2, gap: 0.001 }, (k, row) => ((k + row) & 1 ? contrast : lit({ tint: borderType.tints[0], light: 0.8 })));
      addMesh(boxes, { kind: wood ? 'wood' : 'stone', type: borderType, special, amount, edges });
    }
  }

  const fitter = createFitter(fields, inner);
  const kind = { wood: 'wood', parquet: 'wood' }[material] ?? material;
  const earth = material === 'earth';
  const area = fields.reduce(([a, b, d, e], field) => {
    const [x0, y0, x1, y1] = boundsOf(field);
    return [Math.min(a, x0), Math.min(b, y0), Math.max(d, x1), Math.max(e, y1)];
  }, [Infinity, Infinity, -Infinity, -Infinity]);

  const seams = [];
  if (!shape.grass) {
    const boxes = createBoxes();
    // What shows between the pieces, or the ground itself.
    const under = earth ? type.tints[0] : kind === 'wood' ? '#24170d' : kind === 'tile' ? '#b9ab90' : type.mortar;
    for (const part of fitter.fit(squareAround([[area[0], area[1]], [area[2], area[3]]]))) {
      boxes.addPlate(part, () => (earth ? TOP - 0.004 : BED), 0, 1, { tint: under, sides: false });
    }
    if (pattern) {
      const middle = pattern.centred ? middleOf(fields.reduce((p, q) => (signedArea(p) > signedArea(q) ? p : q))) : { at: [0, 0], room: 1 };
      const [mx, my] = middle.at;
      const palette = paletteOf(finish);
      const add = (piece) => {
        const { at, gap = 0.004, bevel, dome, lift = 0, uneven = 0, grain, thin = false, seam = true } = piece;
        const full = piece.shape.map(([x, y]) => [x + mx, y + my]);
        const tint = lit(tintOf(piece, palette), piece.shade);
        const offset = chance(at[0], at[1], (at[2] ?? 0) + 500) * 10;
        if (piece.whole) {
          const [x0, y0, x1, y1] = boundsOf(full);
          if (!fitter.contains((x0 + x1) / 2, (y0 + y1) / 2)) return;
          if (seam && special === 'mossy') seams.push(full);
          if (dome) {
            const foot = TOP - dome * 0.55;
            boxes.addDome(full, [[1, 0, 1.2], [0.9, 0.62, 0.9], [0.62, 0.92, 0.4]].map(([size, high, lean]) => ({ size, z: foot + dome * high, lean })), 1, { tint, offset });
          } else boxes.addPlate(full, () => TOP + lift, BED - 0.01, 1, { tint, offset, sides: !thin });
          return;
        }
        const small = gap ? shrink(full, gap / 2) : full;
        const broken = special === 'cracked' && kind !== 'wood' && !thin && !lift ? shatter(small, at, much) : [small];
        broken.forEach((part, k) => {
          const pieces = fitter.fit(part);
          for (const fitted of pieces) {
            if (seam && special === 'mossy') seams.push(fitted);
            const top = TOP + lift + (chance(at[0], at[1], (at[2] ?? 0) + 300 + k) - 0.5) * (uneven + (broken.length > 1 ? 0.005 : 0));
            if (bevel && pieces.length === 1) {
              const [x0, y0, x1, y1] = boundsOf(fitted);
              const size = 1 - (bevel * 2) / Math.max(bevel * 4, Math.min(x1 - x0, y1 - y0));
              boxes.addDome(fitted, [{ size: 1, z: top - 0.012, lean: 1 }, { size, z: top, lean: 0.12 }], 1, { tint, offset });
            } else boxes.addPlate(fitted, () => top, BED - 0.01, 1, { tint, along: grain ?? [1, 0], offset, sides: !thin });
          }
        });
      };
      pattern.draw([area[0] - mx, area[1] - my, area[2] - mx, area[3] - my], add, { radius: Math.min(1.45, middle.room * 0.72) });
    }
    addMesh(boxes, { kind, shape: shape.id, type, special, amount, edges });
  }

  if (!quick) {
    const land = { area, contains: fitter.contains, near: edges?.at, top: earth ? TOP - 0.004 : TOP, bed: BED, seams, much };
    const things = [
      ...(earth ? litter(shape.id, type, land, materials) : []),
      ...(special === 'mossy' ? growOnFloor(land, materials, earth) : []),
      ...(special === 'dusty' ? litter('dust', type, land, materials) : []),
    ];
    for (const thing of things) group.add(thing);
  }
  group.userData.grass = shape.grass ? fields.map((field) => field.map(([x, y]) => [anchor[0] + x * c - y * s, anchor[1] - x * s - y * c])) : null;
  group.userData.release = () => edges?.texture.dispose();
  return group;
}

/** A square that is larger than an outline on all sides. */
function squareAround(points) {
  const [x0, y0, x1, y1] = boundsOf(points);
  return [[x0 - 1, y0 - 1], [x1 + 1, y0 - 1], [x1 + 1, y1 + 1], [x0 - 1, y1 + 1]];
}
