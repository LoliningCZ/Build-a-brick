// Stands walls on the ground: builds each one, cuts its ends to fit its neighbours, bends it,
// and puts it in place.
import * as THREE from 'three';
import { bendGroup, rememberPlaces } from './bend.js';
import { bulgeOf, crossings, dipOf, directionAt, placeAt, radiusOf } from './curve.js';
import { beyondCurve, joinWall, touchesOn } from './joints.js';
import { aside, distance, dot } from './plane.js';
import { withSalt } from './random.js';
import { trim } from './trim.js';
import { buildWall } from './walls.js';

/**
 * Moves an object to a place on a wall, at first its middle, with its x along the wall and its z to the outside.
 * off is how far it stands to the outside.
 */
export function standOn(object, wall, along = wall.length / 2, off = 0) {
  const [dx, dz] = directionAt(wall, along);
  const [x, z] = placeAt(wall, along, off);
  object.position.set(x, 0, z);
  object.rotation.set(0, Math.atan2(-dz, dx), 0);
  object.updateMatrixWorld(true);
}

/** Walls reach this far into each other, so no light comes through where they meet. */
const OVERLAP = 0.001;
/** Around a curved joint, this is how far things are cut along the curve, and split into pieces of this size for that. */
const CURVED_CUT = { reach: 1.5, before: 0.6, step: 0.06 };

/** Everything about a wall and its neighbours that decides what it looks like, apart from its place. */
export function describeWall(wall, walls) {
  const joints = joinWall(wall, walls).map(({ extend, cuts }, i) => {
    const direction = directionAt(wall, i ? wall.length : 0);
    const round = (v) => Math.round(v * 1e4) / 1e4;
    // Seen from the end of the wall, with x along the wall and y to its outside.
    const seen = (v) => [round(dot(v, direction)), round(dot(v, aside(direction)))];
    const arm = (line) => line && { ...line, into: seen(line.into), curve: round(line.curve) };
    return {
      extend: round(extend),
      cuts: cuts.map(({ normal, limit, curve }) => ({ normal: seen(normal), limit: round(limit), ...(curve && { curve: { ...curve, own: arm(curve.own), other: arm(curve.other) } }) })),
    };
  });
  // The tops of walls that run into each other must not lie at exactly the same height.
  const sinks = cutsInto(wall, walls) ? 0.003 * (1 + (wall.id % 3)) : 0;
  const { id, length, bend, height, thickness, finish, openings } = wall;
  // Shutters need to know where another wall stands in their way.
  const touches = openings.some((o) => o.look?.shutters && o.look.shutters !== 'none') ? touchesOn(wall, walls) : [];
  return { id, touches, length: Math.round(length * 1e4) / 1e4, bend: Math.round(bend * 1e5) / 1e5, height, thickness, finish, openings, joints, sinks };
}

const cutsInto = (wall, walls) => walls.some((other) => other.id !== wall.id && crossings(wall, other).length)
  || joinWall(wall, walls).some(({ cuts }) => cuts.some(({ limit }) => limit < 0));

/** Builds a wall from its description. The result is centred on the middle of the wall, as standOn expects. */
export function buildWallGroup({ joints, sinks, ...wall }, materials) {
  const [before, after] = joints.map(({ extend }) => extend);
  const longer = {
    ...wall,
    length: wall.length + before + after,
    // The curve stays as tight as it was.
    bend: (wall.bend * (wall.length + before + after)) / wall.length,
    openings: wall.openings.map((o) => ({ ...o, x: o.x + before })),
    touches: wall.touches.map((o) => ({ ...o, x: o.x + before })),
  };
  const built = withSalt(wall.id - 1, () => buildWall(longer, materials));
  // A straight wall between straight walls is cut before anything else. Where something curves, the cut has to wait
  // until the wall is bent.
  const late = joints.map(({ cuts }) => wall.bend !== 0 || cuts.some(({ curve }) => curve));
  trim(built, joints.flatMap(({ cuts }, i) => (late[i] ? [] : cuts.map(({ normal: [nx, nz], limit }) => {
    const x = i ? longer.length / 2 - after : before - longer.length / 2;
    return (point) => nx * (point.x - x) + nz * point.z - limit - OVERLAP;
  }))));
  built.position.set((after - before) / 2, -sinks, 0);
  const group = new THREE.Group().add(built);
  const extra = joints.flatMap(({ cuts }, i) => {
    if (!cuts.some(({ curve }) => curve)) return [];
    const { reach, before: out, step } = CURVED_CUT;
    const count = Math.floor(Math.min(reach, wall.length / 2) / step);
    return Array.from({ length: count + out / step }, (_, k) => (i ? 1 : -1) * (wall.length / 2 + out - (k + 0.5) * step));
  });
  if (wall.bend || extra.length) bendGroup(group, wall.length, radiusOf(wall), (width) => dipOf(wall, width), extra);
  else rememberPlaces(group);

  // The wall as a line in the group's own measures, to find its ends after bending.
  const half = wall.length * (wall.bend ? Math.sin(wall.bend / 2) / wall.bend : 0.5);
  const flat = { a: [-half, 0], b: [half, 0], length: wall.length, bend: wall.bend };
  const low = bulgeOf(flat);
  trim(group, joints.flatMap(({ cuts }, i) => {
    if (!late[i]) return [];
    const along = i ? wall.length : 0;
    const end = placeAt(flat, along);
    const direction = directionAt(flat, along);
    const outside = aside(direction);
    const near = Math.min(CURVED_CUT.reach, distance(flat.a, flat.b) / 2);
    return cuts.map(({ normal, limit, curve }) => ({ x, z }) => {
      const from = [x - end[0], z + low - end[1]];
      // The other end of a curved wall may well lie on the far side of the cut.
      if (Math.hypot(...from) > near) return -1;
      const place = [dot(from, direction), dot(from, outside)];
      return (curve ? beyondCurve(curve, place) : dot(place, normal) - limit) - OVERLAP;
    });
  }));
  return group;
}
