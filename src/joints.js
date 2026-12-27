// How walls meet. A wall that ends where another one ends is cut slantwise, so the two form a clean
// corner at any angle. A wall that ends against the side of another one stops just inside it.
import { SAME, add, aside, cross, dot, placeOn, samePlace, towards } from './plane.js';

/** The ledge sticks out further than the wall, and reaches past its end. */
const LEDGE_OUT = 0.07;
const LEDGE_END = 0.1;
/** Very sharp corners would grow a long spike. */
const LONGEST_SPIKE = 4;

const ends = (wall) => [[wall.a, towards(wall.a, wall.b)], [wall.b, towards(wall.b, wall.a)]];

/** All walls that touch the place, except by their ends: { wall, along }. */
export function wallsThrough(point, walls, ignoreId) {
  return walls.flatMap((wall) => {
    if (wall.id === ignoreId) return [];
    const { along, off } = placeOn(wall, point);
    return Math.abs(off) < SAME && along > SAME && along < wall.length - SAME ? [{ wall, along }] : [];
  });
}

/**
 * What to do at one end of a wall: how far to build past that end (extend, may be negative), and where
 * to cut. A cut keeps the places p where (p - end) · normal <= limit.
 */
function joinEnd(wall, point, into, walls) {
  const half = wall.thickness / 2;
  const left = aside(into);
  const cuts = [];
  let extend = null;

  const neighbours = walls.flatMap((other) => (other.id === wall.id ? [] : ends(other)
    .filter(([end]) => samePlace(end, point))
    .map(([, direction]) => ({ half: other.thickness / 2, direction, angle: (Math.atan2(cross(into, direction), dot(into, direction)) + Math.PI * 2) % (Math.PI * 2) }))));
  if (neighbours.length) {
    neighbours.sort((p, q) => p.angle - q.angle);
    // On both sides, the cut runs from the end through the place where the faces of the two walls meet.
    for (const [side, next] of [[1, neighbours[0]], [-1, neighbours.at(-1)]]) {
      const other = aside(next.direction);
      const turn = cross(into, next.direction);
      let corner;
      if (Math.abs(turn) < 0.05) corner = add([0, 0], left, side * half);
      else {
        // corner · left = side * half and corner · other = -side * next.half
        const [p, q] = [side * half, -side * next.half];
        corner = [(p * other[1] - q * left[1]) / turn, (left[0] * q - other[0] * p) / turn];
      }
      const long = Math.hypot(...corner);
      const across = aside(corner);
      cuts.push({ normal: [(side * across[0]) / long, (side * across[1]) / long], limit: 0 });
      const past = Math.min(LONGEST_SPIKE * half, -dot(corner, into));
      extend = Math.max(extend ?? 0, past, (past * (half + LEDGE_OUT)) / half - LEDGE_END);
    }
  }

  for (const { wall: through } of wallsThrough(point, walls, wall.id)) {
    let normal = aside(towards(through.a, through.b));
    if (dot(normal, into) < 0) normal = [-normal[0], -normal[1]];
    const deep = through.thickness / 2 - 0.02;
    const [steep, slant] = [Math.max(0.2, dot(normal, into)), Math.abs(dot(normal, left))];
    cuts.push({ normal: [-normal[0], -normal[1]], limit: -deep });
    extend = Math.max(extend ?? -Infinity, (half * slant - deep) / steep, ((half + LEDGE_OUT) * slant - deep) / steep - LEDGE_END);
  }
  return { extend: extend ?? 0, cuts };
}

/** Both ends of a wall, as { extend, cuts }. */
export const joinWall = (wall, walls) => ends(wall).map(([point, into]) => joinEnd(wall, point, into, walls));

/** Where other walls touch a wall, as pieces that doors and windows must stay away from. */
export function touchesOn(wall, walls) {
  const touches = [];
  const block = (along, half) => touches.push({ x: along - half, y: 0, width: half * 2, height: wall.height });
  for (const other of walls) {
    if (other.id === wall.id) continue;
    for (const end of [other.a, other.b]) {
      const { along, off } = placeOn(wall, end);
      if (Math.abs(off) < SAME && along > SAME && along < wall.length - SAME) block(along, other.thickness / 2);
    }
    const crossing = crossWalls(wall, other);
    if (crossing) block(crossing.along, other.thickness / 2);
  }
  return touches;
}

/** Where two walls cross in the middle of both, or null. */
export function crossWalls(wall, other) {
  const [d, e] = [towards(wall.a, wall.b), towards(other.a, other.b)];
  const turn = cross(d, e);
  if (Math.abs(turn) < 1e-4) return null;
  const between = [other.a[0] - wall.a[0], other.a[1] - wall.a[1]];
  const along = cross(between, e) / turn;
  const otherAlong = cross(between, d) / turn;
  if (along < SAME || along > wall.length - SAME || otherAlong < SAME || otherAlong > other.length - SAME) return null;
  return { along, otherAlong };
}
