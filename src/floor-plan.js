// Which floor belongs to which room. The building remembers its floors as
// { id, points, wallIds, angle, anchor, finish }, and hands them on when walls move, divide a room or join two.
// anchor is a place on the land where the pattern starts, and angle the way it lies.
// open is set while a floor has no room: it is not shown, but comes back when its walls do.
import { defaultFloor } from './floor-finishes.js';
import { insidePolygon } from './plane.js';

const MOST_REMEMBERED = 12;
const QUARTER = Math.PI / 2;

const next = (list, i) => list[(i + 1) % list.length];
const round = (v) => Math.round(v * 1000) / 1000;
const fine = (v) => Math.round(v * 1e6) / 1e6;

/** The longer straight sides of a room, seen from above. A round room may have none. */
const straightSides = (points) => points.map(([x, z], i) => {
  const [u, w] = next(points, i);
  return { long: Math.hypot(u - x, w - z), angle: Math.atan2(-(w - z), u - x) };
}).filter(({ long }) => long > 0.8);

/** A new pattern lies along the longest wall. After that, it only turns when no wall fits its direction any more. */
function directionFor(points, before) {
  const sides = straightSides(points);
  if (!sides.length) return before ?? 0;
  const { angle } = sides.reduce((p, q) => (q.long > p.long + 0.01 ? q : p));
  if (before === undefined) return fine(angle);
  if (sides.some((side) => Math.abs(Math.sin(2 * (side.angle - before))) < 0.01)) return before;
  return fine(angle + Math.round((before - angle) / QUARTER) * QUARTER);
}

/** The share of one outline that lies in another. */
function shareInside(points, other) {
  const xs = points.map((p) => p[0]);
  const zs = points.map((p) => p[1]);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  let [all, inside] = [0, 0];
  for (let i = 0; i < 14; i++) {
    for (let j = 0; j < 14; j++) {
      const place = [x0 + ((x1 - x0) * (i + 0.5)) / 14, z0 + ((z1 - z0) * (j + 0.5)) / 14];
      if (!insidePolygon(points, place)) continue;
      all++;
      if (insidePolygon(other, place)) inside++;
    }
  }
  return all ? inside / all : 0;
}

/** Gives every room a floor: the one that was there before, as far as possible. newId is only called for new floors. */
export function settleFloors(floors, rooms, newId) {
  const outlines = rooms.map((room) => room.points.map((p) => p.map(round)));
  const taken = new Set();
  const claims = [];
  outlines.forEach((points, r) => {
    const text = JSON.stringify(points);
    for (const floor of floors) {
      if (JSON.stringify(floor.points) === text) {
        claims.push({ r, floor, score: 10 });
        continue;
      }
      const share = shareInside(points, floor.points);
      const sameWalls = rooms[r].wallIds.length === floor.wallIds.length && rooms[r].wallIds.every((id) => floor.wallIds.includes(id));
      // A floor without a room only comes back to a room much like its old one.
      if (floor.open ? share > 0.6 && shareInside(floor.points, points) > 0.6 : share > 0.1 || sameWalls) {
        claims.push({ r, floor, score: share + shareInside(floor.points, points) * 0.5 + (sameWalls ? 1 : 0) - (floor.open ? 2 : 0) });
      }
    }
  });
  claims.sort((p, q) => q.score - p.score);
  const settled = [];
  for (const { r, floor } of claims) {
    if (settled[r]) continue;
    const { open, ...kept } = floor;
    // When a room is divided, both parts keep the look.
    const id = taken.has(floor.id) ? newId() : floor.id;
    taken.add(floor.id);
    settled[r] = { ...kept, id, points: outlines[r], wallIds: rooms[r].wallIds, angle: directionFor(outlines[r], floor.angle) };
  }
  outlines.forEach((points, r) => {
    settled[r] ??= { id: newId(), points, wallIds: rooms[r].wallIds, angle: directionFor(points), anchor: points[0], finish: defaultFloor() };
  });
  const plain = JSON.stringify(defaultFloor());
  const waiting = floors
    .filter((f) => !taken.has(f.id) && JSON.stringify(f.finish) !== plain && !outlines.some((points) => shareInside(f.points, points) > 0.5))
    .map((f) => ({ ...f, open: true }));
  return [...settled, ...waiting.slice(-MOST_REMEMBERED)];
}

export const findFloor = (model, id) => model.floors.find((f) => f.id === id && !f.open);
/** The smallest floor at a place, because a room can stand inside another one. */
export function floorAt(floors, place) {
  const around = floors.filter((f) => !f.open && insidePolygon(f.points, place));
  const sizes = around.map(({ points }) => Math.abs(points.reduce((sum, [x, z], i) => sum + x * next(points, i)[1] - next(points, i)[0] * z, 0)));
  return around[sizes.indexOf(Math.min(...sizes))] ?? null;
}
