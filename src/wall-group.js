// Stands walls on the ground: builds each one, cuts its ends to fit its neighbours, bends it,
// and puts it in place.
import * as THREE from 'three';
import { bendGroup, rememberPlaces } from './bend.js';
import { crossings, dipOf, directionAt, placeAt, radiusOf } from './curve.js';
import { joinWall } from './joints.js';
import { aside, dot } from './plane.js';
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

/** Everything about a wall and its neighbours that decides what it looks like, apart from its place. */
export function describeWall(wall, walls) {
  const joints = joinWall(wall, walls).map(({ extend, cuts }, i) => {
    const direction = directionAt(wall, i ? wall.length : 0);
    return {
      extend: Math.round(extend * 1e4) / 1e4,
      cuts: cuts.map(({ normal, limit }) => [dot(normal, direction), dot(normal, aside(direction)), limit].map((v) => Math.round(v * 1e4) / 1e4)),
    };
  });
  // The tops of walls that run into each other must not lie at exactly the same height.
  const sinks = cutsInto(wall, walls) ? 0.003 * (1 + (wall.id % 3)) : 0;
  const { id, length, bend, height, thickness, finish, openings } = wall;
  return { id, length: Math.round(length * 1e4) / 1e4, bend: Math.round(bend * 1e5) / 1e5, height, thickness, finish, openings, joints, sinks };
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
  };
  const built = withSalt(wall.id - 1, () => buildWall(longer, materials));
  trim(built, joints.flatMap(({ cuts }, i) => cuts.map(([nx, nz, limit]) => {
    const x = i ? longer.length / 2 - after : before - longer.length / 2;
    return new THREE.Plane(new THREE.Vector3(nx, 0, nz), -nx * x - limit);
  })));
  built.position.set((after - before) / 2, -sinks, 0);
  const group = new THREE.Group().add(built);
  if (wall.bend) bendGroup(group, wall.length, radiusOf(wall), (width) => dipOf(wall, width));
  else rememberPlaces(group);
  return group;
}
