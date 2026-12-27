// Stands walls on the ground: builds each one, cuts its ends to fit its neighbours, and puts it in place.
import * as THREE from 'three';
import { crossWalls, joinWall } from './joints.js';
import { aside, dot, towards } from './plane.js';
import { withSalt } from './random.js';
import { trim } from './trim.js';
import { buildWall } from './walls.js';

/** Moves an object to the middle of a wall, with its x along the wall and its z to the outside. */
export function standOn(object, { a, b }) {
  const [dx, dz] = towards(a, b);
  object.position.set((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2);
  object.rotation.set(0, Math.atan2(-dz, dx), 0);
  object.updateMatrixWorld(true);
}

/** Everything about a wall and its neighbours that decides what it looks like, apart from its place. */
export function describeWall(wall, walls) {
  const direction = towards(wall.a, wall.b);
  const outside = aside(direction);
  const joints = joinWall(wall, walls).map(({ extend, cuts }) => ({
    extend: Math.round(extend * 1e4) / 1e4,
    cuts: cuts.map(({ normal, limit }) => [dot(normal, direction), dot(normal, outside), limit].map((v) => Math.round(v * 1e4) / 1e4)),
  }));
  // The tops of walls that run into each other must not lie at exactly the same height.
  const sinks = cutsInto(wall, walls) ? 0.003 * (1 + (wall.id % 3)) : 0;
  const { id, length, height, thickness, finish, openings } = wall;
  return { id, length: Math.round(length * 1e4) / 1e4, height, thickness, finish, openings, joints, sinks };
}

const cutsInto = (wall, walls) => walls.some((other) => other.id !== wall.id && crossWalls(wall, other))
  || joinWall(wall, walls).some(({ cuts }) => cuts.some(({ limit }) => limit < 0));

/** Builds a wall from its description. The result is centred, like the wall itself. */
export function buildWallGroup({ joints, sinks, ...wall }, materials) {
  const [before, after] = joints.map(({ extend }) => extend);
  const longer = {
    ...wall,
    length: wall.length + before + after,
    openings: wall.openings.map((o) => ({ ...o, x: o.x + before })),
  };
  const built = withSalt(wall.id - 1, () => buildWall(longer, materials));
  trim(built, joints.flatMap(({ cuts }, i) => cuts.map(([nx, nz, limit]) => {
    const x = i ? longer.length / 2 - after : before - longer.length / 2;
    return new THREE.Plane(new THREE.Vector3(nx, 0, nz), -nx * x - limit);
  })));
  built.position.set((after - before) / 2, -sinks, 0);
  return new THREE.Group().add(built);
}
