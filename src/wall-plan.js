// Decides where a new wall goes while you drag it: it holds on to other walls, straightens itself a
// little, and lines up with what is already there.
import { MARGIN } from './model.js';
import { crossings, directionAt, lengthOf, placeAt, placeOn, stepsAlong } from './curve.js';
import { wallsThrough } from './joints.js';
import { SAME, add, aside, cross, distance, dot, samePlace, subtract, towards } from './plane.js';

export const SHORTEST_WALL = 0.8;
/** How far from the middle of the land you can build. */
export const BUILD_REACH = 24;
const SHARPEST = Math.sin((25 * Math.PI) / 180);
const EIGHTH = Math.PI / 4;

const keepInReach = (point) => {
  const far = Math.hypot(...point);
  return far > BUILD_REACH ? [(point[0] * BUILD_REACH) / far, (point[1] * BUILD_REACH) / far] : point;
};
/** The angle at which a wall runs past a place on it. */
const angleOf = (wall, point) => {
  const [dx, dz] = directionAt(wall, placeOn(wall, point).along);
  return Math.atan2(dz, dx);
};
const round = (v, step) => Math.round(v / step) * step;

/** The free place on a wall closest to along, away from its ends, doors and windows; null when there is none. */
function freeAlong(wall, along) {
  const room = MARGIN.side + 0.1;
  const taken = wall.openings.map((o) => [o.x - MARGIN.between - 0.1, o.x + o.width + MARGIN.between + 0.1]);
  const spots = [along, ...taken.flat()].map((s) => Math.min(wall.length - room, Math.max(room, s)));
  return spots
    .filter((s) => wall.length > room * 2 && !taken.some(([from, to]) => s > from + 1e-6 && s < to - 1e-6))
    .sort((p, q) => Math.abs(p - along) - Math.abs(q - along))[0] ?? null;
}

/** The wall end or the place along a wall within reach of a point, as { point, joined, end }. */
function hold(walls, point, reach, start = null) {
  let best = null;
  let nearest = reach;
  for (const wall of walls) {
    for (const end of ['a', 'b']) {
      const far = distance(wall[end], point);
      if (far < nearest && !(start && samePlace(wall[end], start))) [best, nearest] = [{ point: [...wall[end]], joined: wall.id, end }, far];
    }
  }
  if (best) return best;
  nearest = Infinity;
  for (const wall of walls) {
    const { along, off } = placeOn(wall, point);
    if (Math.abs(off) > reach || along < -reach || along > wall.length + reach) continue;
    // Coming from somewhere else, meeting the wall squarely is the likely wish.
    const square = start && placeOn(wall, start).along;
    const spot = freeAlong(wall, start && Math.abs(square - along) < reach ? square : along);
    if (spot === null || Math.abs(spot - along) > reach * 2) continue;
    const place = placeAt(wall, spot);
    if (start && !wall.bend && Math.abs(placeOn(wall, start).off) < SAME) continue;
    if (distance(place, point) < nearest) [best, nearest] = [{ point: place, joined: wall.id, end: null }, distance(place, point)];
  }
  return best;
}

/** Where a new wall starts. reach is how close is close enough, in metres. */
export function planStart(walls, point, reach) {
  return hold(walls, point, reach) ?? { point: keepInReach(point).map((v) => round(v, 0.1)), joined: null, end: null };
}

/**
 * The end of another wall that a wall from start could stop level with, so the next wall can close the shape
 * squarely. long is how far it reaches now. Returns { place, level }, or null when none is close enough.
 */
function levelWith(walls, start, direction, long, reach) {
  let guide = null;
  let nearest = reach;
  for (const wall of walls) {
    for (const place of [wall.a, wall.b]) {
      const level = dot(subtract(place, start), direction);
      if (Math.abs(level) > SHORTEST_WALL && Math.abs(level - long) < nearest) [guide, nearest] = [{ place, level }, Math.abs(level - long)];
    }
  }
  return guide;
}

/**
 * Where a wall that started at start ends when the pointer is at point.
 * Returns { point, joined, end, guides }; guides are places it lines up with.
 */
export function planEnd(walls, start, point, reach) {
  const held = hold(walls, point, reach, start.point);
  if (held) return { ...held, guides: [] };

  const target = keepInReach(point);
  let angle = Math.atan2(target[1] - start.point[1], target[0] - start.point[0]);
  let long = distance(start.point, target);
  // Straight, square or halfway in between, seen from the land and from the wall it starts on.
  const own = walls.find((w) => w.id === start.joined);
  const bases = [0, ...(own ? [angleOf(own, start.point)] : [])];
  let pull = 0.11;
  let straight = null;
  for (const base of bases) {
    const near = base + round(angle - base, EIGHTH);
    if (Math.abs(near - angle) < pull) [straight, pull] = [near, Math.abs(near - angle)];
  }
  if (straight !== null) {
    long *= Math.cos(straight - angle);
    angle = straight;
  }
  const direction = [Math.cos(angle), Math.sin(angle)];

  const guide = straight === null ? null : levelWith(walls, start.point, direction, long, reach);
  long = guide ? guide.level : round(long, 0.1);
  const end = add(start.point, direction, long);
  return { point: end, joined: null, end: null, guides: guide && distance(end, guide.place) > 0.1 ? [guide.place] : [] };
}

/** The order of the two ends decides which side is the outside. */
export function orderEnds(start, end, camera) {
  // Carry on from the wall next to it, so the outside runs around the corner.
  if (start.end) return start.end === 'b' ? [start.point, end.point] : [end.point, start.point];
  if (end.end) return end.end === 'a' ? [start.point, end.point] : [end.point, start.point];
  const outside = aside(towards(start.point, end.point));
  return dot(outside, subtract(camera, start.point)) >= 0 ? [start.point, end.point] : [end.point, start.point];
}

/** Whether a wall runs along another one, too close to it. Used when one of them is curved. */
function hugs(wall, other) {
  return stepsAlong(wall, 0, wall.length, 0.001).some((s) => {
    const { along, off } = placeOn(other, placeAt(wall, s));
    return Math.abs(off) < 0.3 && along > 0.05 && along < other.length - 0.05
      && Math.abs(cross(directionAt(wall, s), directionAt(other, along))) < SHARPEST;
  });
}

/** Why a wall cannot stand between two places, or null when it can. */
export function wallProblem(walls, a, b, bend = 0) {
  if (distance(a, b) < SHORTEST_WALL) return 'short';
  if (Math.max(Math.hypot(...a), Math.hypot(...b)) > BUILD_REACH + 0.01) return 'far';
  const wall = { id: null, a, b, bend, length: lengthOf(a, b, bend) };
  const direction = towards(a, b);
  for (const other of walls) {
    if ((wall.bend || other.bend) && (hugs(wall, other) || hugs(other, wall))) return 'overlap';
    const along = towards(other.a, other.b);
    const turn = Math.abs(cross(direction, along));
    if (!wall.bend && !other.bend && turn < SHARPEST) {
      // Nearly parallel walls may meet end to end, but not lie on top of each other.
      const [p, q] = [placeOn(other, a), placeOn(other, b)];
      const [from, to] = [Math.max(0, Math.min(p.along, q.along)), Math.min(other.length, Math.max(p.along, q.along))];
      const offAt = (s) => Math.abs(p.off + ((q.off - p.off) * (s - p.along)) / (q.along - p.along));
      if (to - from > 0.05 && Math.min(offAt(from), offAt(to)) < 0.35) return 'overlap';
    }
    const hits = [...crossings(other, wall).map((hit) => hit.along), ...[a, b].map((end) => wallsThrough(end, [other])[0]?.along)];
    for (const hit of hits) {
      if (hit !== undefined && other.openings.some((o) => hit > o.x - MARGIN.between && hit < o.x + o.width + MARGIN.between)) return 'opening';
    }
  }
  return null;
}

/** Where a corner goes that you drag from one place to a point. Returns { point, joined, end, guides }. */
export function planCorner(walls, from, point, reach) {
  const moving = walls.filter((w) => samePlace(w.a, from) || samePlace(w.b, from));
  const others = walls.filter((w) => !moving.includes(w));
  const held = hold(others, point, reach);
  if (held) return { ...held, guides: [] };

  const target = keepInReach(point);
  // Lines on which one of the moving walls stands straight or square, seen from its other end.
  const lines = moving.flatMap((wall) => {
    const far = samePlace(wall.a, from) ? wall.b : wall.a;
    const bases = [0, ...others.filter((w) => samePlace(w.a, far) || samePlace(w.b, far)).map((w) => angleOf(w, far))];
    return bases.flatMap((base) => [0, 1, 2, 3].map((i) => {
      const direction = [Math.cos(base + i * EIGHTH), Math.sin(base + i * EIGHTH)];
      const level = dot(subtract(target, far), direction);
      return { far, direction, level, foot: add(far, direction, level) };
    }));
  }).filter(({ foot }) => distance(foot, target) < reach).sort((p, q) => distance(p.foot, target) - distance(q.foot, target));
  if (!lines.length) return { point: target.map((v) => round(v, 0.1)), joined: null, end: null, guides: [] };

  const [first] = lines;
  for (const { far, direction } of lines) {
    const turn = cross(first.direction, direction);
    if (Math.abs(turn) < 0.1) continue;
    const both = add(first.far, first.direction, cross(subtract(far, first.far), direction) / turn);
    if (distance(both, target) < reach * 1.4) return { point: both, joined: null, end: null, guides: [first.far, far] };
  }
  // The same alignment with other walls as while drawing a new one.
  const guide = levelWith(others, first.far, first.direction, first.level, reach);
  const end = add(first.far, first.direction, guide ? guide.level : round(first.level, 0.1));
  return { point: end, joined: null, end: null, guides: guide && distance(end, guide.place) > 0.1 ? [first.far, guide.place] : [first.far] };
}
