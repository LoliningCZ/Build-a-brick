// Finds the rooms: every shape on the ground that is completely closed in by walls.
import { crossWalls, wallsThrough } from './joints.js';
import { add, aside, insidePolygon, samePlace, towards } from './plane.js';
import { turnAround } from './model.js';

const SMALLEST_ROOM = 0.5;

const signedArea = (points) => points.reduce((sum, [x, z], i) => {
  const [u, w] = points[(i + 1) % points.length];
  return sum + x * w - u * z;
}, 0) / 2;

/** Every wall cut into pieces at the places where others touch or cross it. */
function network(walls) {
  const places = [];
  const placeId = (point) => {
    let id = places.findIndex((p) => samePlace(p, point));
    if (id < 0) id = places.push(point) - 1;
    return id;
  };
  const links = new Map();
  for (const wall of walls) {
    const direction = towards(wall.a, wall.b);
    const stops = [0, wall.length];
    for (const other of walls) {
      if (other === wall) continue;
      const crossing = crossWalls(wall, other);
      if (crossing) stops.push(crossing.along);
      for (const end of [other.a, other.b]) for (const hit of wallsThrough(end, [wall])) stops.push(hit.along);
    }
    stops.sort((p, q) => p - q);
    for (let i = 1; i < stops.length; i++) {
      const [from, to] = [stops[i - 1], stops[i]].map((s) => placeId(s === 0 ? wall.a : s === wall.length ? wall.b : add(wall.a, direction, s)));
      if (from !== to) links.set(`${Math.min(from, to)},${Math.max(from, to)}`, { from, to, wallId: wall.id });
    }
  }
  return { places, links: [...links.values()] };
}

/** All rooms, as { points, area, wallIds }. points are [x, z] places on the middle lines of the walls. */
export function findRooms(walls) {
  const { places, links } = network(walls);
  let kept = links;
  // Walls that end in the open do not close anything.
  for (;;) {
    const count = new Map();
    for (const { from, to } of kept) for (const p of [from, to]) count.set(p, (count.get(p) ?? 0) + 1);
    const next = kept.filter(({ from, to }) => count.get(from) > 1 && count.get(to) > 1);
    if (next.length === kept.length) break;
    kept = next;
  }

  // From every place, the ways on, sorted by direction.
  const ways = new Map();
  for (const { from, to, wallId } of kept) {
    for (const [p, q] of [[from, to], [to, from]]) {
      const [dx, dz] = towards(places[p], places[q]);
      if (!ways.has(p)) ways.set(p, []);
      ways.get(p).push({ from: p, to: q, wallId, angle: Math.atan2(dz, dx), used: false });
    }
  }
  for (const list of ways.values()) list.sort((p, q) => p.angle - q.angle);

  // Follow the walls and always take the sharpest turn to the same side. That goes around each room once.
  const rooms = [];
  for (const start of [...ways.values()].flat()) {
    if (start.used) continue;
    const loop = [];
    for (let way = start; !way.used;) {
      way.used = true;
      loop.push(way);
      const list = ways.get(way.to);
      const back = list.findIndex((w) => w.to === way.from);
      way = list[(back - 1 + list.length) % list.length];
    }
    const points = loop.map((way) => places[way.from]);
    const area = signedArea(points);
    // The one loop that goes the other way around is the outline of the whole building.
    if (area > SMALLEST_ROOM) rooms.push({ points, area, wallIds: [...new Set(loop.map((way) => way.wallId))] });
  }
  return rooms;
}

/** Turns walls around where needed, so their outside faces away from the room. Walls between two rooms stay as they are. */
export function faceOutwards(walls) {
  const rooms = findRooms(walls);
  for (const wall of walls) {
    const outside = aside(towards(wall.a, wall.b));
    const direction = towards(wall.a, wall.b);
    const near = [0, 0];
    for (const room of rooms) {
      if (!room.wallIds.includes(wall.id)) continue;
      for (let i = 0; i < 9; i++) {
        const middle = add(wall.a, direction, ((i + 0.5) / 9) * wall.length);
        if (insidePolygon(room.points, add(middle, outside, 0.05))) near[0]++;
        if (insidePolygon(room.points, add(middle, outside, -0.05))) near[1]++;
      }
    }
    if (near[0] && !near[1]) turnAround(wall);
  }
}
