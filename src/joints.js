// How walls meet. A wall that ends where another one ends is cut slantwise, so the two form a clean
// corner at any angle. A wall that ends against the side of another one stops just inside it.
import { crossings, directionAt, placeOn, radiusOf } from './curve.js';
import { SAME, add, aside, cross, dot, samePlace } from './plane.js';

/** The ledge sticks out further than the wall, and reaches past its end. */
const LEDGE_OUT = 0.07;
const LEDGE_END = 0.1;
/** Very sharp corners would grow a long spike. */
const LONGEST_SPIKE = 2.2;
/** Nearly in one line, walls meet along a straight cut, also when they are curved. */
const IN_LINE = 0.42;

/** Both ends of a wall, with the direction from there into the wall, and how much it curves to its left on the way. */
const ends = (wall) => [[wall.a, directionAt(wall, 0), -1 / radiusOf(wall)], [wall.b, directionAt(wall, wall.length).map((v) => -v), 1 / radiusOf(wall)]];

/**
 * How far a place lies to the left of a line that starts at [0, 0] in direction into and turns with curve,
 * which is 1 / its radius. Before its start, the line is straight.
 */
function offLine({ into, curve }, place) {
  const left = dot(aside(into), place);
  if (!curve || dot(into, place) < 0) return left;
  const square = dot(place, place);
  return (2 * left - curve * square) / (1 + Math.sqrt(Math.max(0, 1 - 2 * curve * left + curve * curve * square)));
}

/**
 * How far a place lies outside a curved cut; below 0 it is kept. Two walls that end at the same place share the line
 * that is as far from the one as from the other. Against the side of a wall, the cut follows its face.
 */
export function beyondCurve({ own, other, side, turn, deep }, place) {
  if (deep !== undefined) {
    // A line that goes on to both sides.
    const [ahead, behind] = [offLine(other, place), -offLine({ into: other.into.map((v) => -v), curve: -other.curve }, place)];
    return deep - side * (dot(other.into, place) < 0 ? behind : ahead);
  }
  return (turn * side * (offLine(own, place) / own.half + offLine(other, place) / other.half)) / Math.hypot(...add(aside(own.into), aside(other.into), own.half / other.half)) * own.half;
}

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
 * Where one of the walls is curved, it also has curve, for beyondCurve.
 */
function joinEnd(wall, point, into, curve, walls) {
  const half = wall.thickness / 2;
  const left = aside(into);
  const cuts = [];
  let extend = null;

  const neighbours = walls.flatMap((other) => (other.id === wall.id ? [] : ends(other)
    .filter(([end]) => samePlace(end, point))
    .map(([, direction, turning]) => ({ curve: turning, half: other.thickness / 2, direction, angle: (Math.atan2(cross(into, direction), dot(into, direction)) + Math.PI * 2) % (Math.PI * 2) }))));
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
      const cut = { normal: [(side * across[0]) / long, (side * across[1]) / long], limit: 0 };
      if ((curve || next.curve) && Math.abs(turn) > IN_LINE) {
        cut.curve = { own: { into, curve, half }, other: { into: next.direction, curve: next.curve, half: next.half }, side, turn: Math.sign(side * turn) };
      }
      cuts.push(cut);
      const past = Math.min(LONGEST_SPIKE * half, -dot(corner, into));
      extend = Math.max(extend ?? 0, past, (past * (half + LEDGE_OUT)) / half - LEDGE_END);
    }
  }

  for (const { wall: through, along } of wallsThrough(point, walls, wall.id)) {
    let normal = aside(directionAt(through, along));
    if (dot(normal, into) < 0) normal = [-normal[0], -normal[1]];
    const deep = through.thickness / 2 - 0.02;
    const [steep, slant] = [Math.max(0.2, dot(normal, into)), Math.abs(dot(normal, left))];
    const cut = { normal: [-normal[0], -normal[1]], limit: -deep };
    const other = { into: directionAt(through, along), curve: -1 / radiusOf(through) };
    if (other.curve) cut.curve = { other, side: Math.sign(dot(aside(other.into), into)) || 1, deep };
    cuts.push(cut);
    // The face of a curved wall may be a little further away. What is too long is cut off.
    const spare = other.curve ? 0.08 / steep : 0;
    extend = Math.max(extend ?? -Infinity, (half * slant - deep) / steep + spare, ((half + LEDGE_OUT) * slant - deep) / steep - LEDGE_END + spare);
  }
  return { extend: extend ?? 0, cuts };
}

/** Both ends of a wall, as { extend, cuts }. */
export const joinWall = (wall, walls) => ends(wall).map(([point, into, curve]) => joinEnd(wall, point, into, curve, walls));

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
    for (const { along } of crossings(wall, other)) block(along, other.thickness / 2);
  }
  return touches;
}
