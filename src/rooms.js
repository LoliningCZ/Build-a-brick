// Finds the rooms: every shape on the ground that is completely closed in by walls.
import { crossings, placeAt, stepsAlong } from './curve.js';
import { wallsThrough } from './joints.js';
import { insidePolygon, samePlace, towards } from './plane.js';
import { turnAround } from './model.js';

const SMALLEST_ROOM = 0.5;

/** The size of a room in square metres, measured between the middles of its walls. */
export const roomSize = (points) => Math.abs(signedArea(points));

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
    const stops = [0, wall.length];
    for (const other of walls) {
      if (other === wall) continue;
      for (const { along } of crossings(wall, other)) stops.push(along);
      for (const end of [other.a, other.b]) for (const hit of wallsThrough(end, [wall])) stops.push(hit.along);
    }
    stops.sort((p, q) => p - q);
    for (let i = 1; i < stops.length; i++) {
      const [from, to] = [stops[i - 1], stops[i]].map((s) => placeId(s === 0 ? wall.a : s === wall.length ? wall.b : placeAt(wall, s)));
      if (from === to) continue;
      const between = stepsAlong(wall, stops[i - 1], stops[i]).slice(1, -1).map((s) => placeAt(wall, s));
      // Two curved walls can lead from one place to the same other place.
      const key = `${Math.min(from, to)},${Math.max(from, to)},${wall.bend ? wall.id : ''}`;
      const near = Math.min(0.05, (stops[i] - stops[i - 1]) / 2);
      links.set(key, { from, to, wallId: wall.id, between, first: placeAt(wall, stops[i - 1] + near), last: placeAt(wall, stops[i] - near) });
    }
  }
  return { places, links: [...links.values()] };
}

/**
 * All rooms, as { points, sides, area, wallIds }. points are [x, z] places on the middle lines of the walls,
 * and sides has the id of the wall from each point to the next.
 */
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
  for (const link of kept) {
    const { from, to, wallId, between, first, last } = link;
    for (const [p, q, points, near] of [[from, to, between, first], [to, from, [...between].reverse(), last]]) {
      const [dx, dz] = towards(places[p], near);
      if (!ways.has(p)) ways.set(p, []);
      ways.get(p).push({ from: p, to: q, points, link, wallId, angle: Math.atan2(dz, dx), used: false });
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
      const back = list.findIndex((w) => w.link === way.link);
      way = list[(back - 1 + list.length) % list.length];
    }
    const points = loop.flatMap((way) => [places[way.from], ...way.points]);
    const sides = loop.flatMap((way) => Array(way.points.length + 1).fill(way.wallId));
    const area = signedArea(points);
    // The one loop that goes the other way around is the outline of the whole building.
    if (area > SMALLEST_ROOM) rooms.push({ points, sides, area, wallIds: [...new Set(loop.map((way) => way.wallId))] });
  }
  return rooms;
}

/** Turns walls around where needed, so their outside faces away from the room, which may have gaps. Walls between two rooms stay as they are. */
export function faceOutwards(walls, gaps = []) {
  const rooms = findRooms([...walls, ...gaps]);
  for (const wall of walls) {
    const near = [0, 0];
    for (const room of rooms) {
      if (!room.wallIds.includes(wall.id)) continue;
      for (let i = 0; i < 9; i++) {
        const along = ((i + 0.5) / 9) * wall.length;
        if (insidePolygon(room.points, placeAt(wall, along, 0.05))) near[0]++;
        if (insidePolygon(room.points, placeAt(wall, along, -0.05))) near[1]++;
      }
    }
    if (near[0] && !near[1]) turnAround(wall);
  }
}
