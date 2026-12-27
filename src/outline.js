// Works on outlines of rooms seen from above: closed lists of [x, y] corners of any shape, in order
// against the clock. The pieces of a floor bulge outwards everywhere, but the rooms they go into may not.
import { ShapeUtils, Vector2 } from 'three';
import { clip } from './polygons.js';
import { insidePolygon } from './plane.js';

const next = (list, i) => list[(i + 1) % list.length];
const FLAT = 1e-9;

export const signedArea = (points) => points.reduce((sum, [x, y], i) => sum + x * next(points, i)[1] - next(points, i)[0] * y, 0) / 2;

export function boundsOf(points) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}

function distanceToEdge(x, y, [ax, ay], [bx, by]) {
  const [dx, dy] = [bx - ax, by - ay];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(ax + dx * t - x, ay + dy * t - y);
}

/** How far a place is from the nearest side of an outline. */
export function distanceToOutline(points, x, y) {
  let nearest = Infinity;
  for (let i = 0; i < points.length; i++) nearest = Math.min(nearest, distanceToEdge(x, y, points[i], next(points, i)));
  return nearest;
}

function crossing([ax, ay], [bx, by], [cx, cy], [dx, dy]) {
  const turn = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (Math.abs(turn) < 1e-12) return null;
  const s = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / turn;
  const t = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / turn;
  return s > FLAT && s < 1 - FLAT && t > FLAT && t < 1 - FLAT ? [ax + (bx - ax) * s, ay + (by - ay) * s] : null;
}

/** Takes a line that crosses itself apart into loops that do not. */
function untangle(points) {
  const loops = [];
  const waiting = [points];
  while (waiting.length) {
    const path = waiting.pop();
    let place = null;
    for (let i = 0; i < path.length && !place; i++) {
      for (let j = i + 2; j < path.length && !place; j++) {
        if (i === 0 && j === path.length - 1) continue;
        const at = crossing(path[i], path[i + 1], path[j], next(path, j));
        if (at) place = [i, j, at];
      }
    }
    if (!place) {
      loops.push(path);
      continue;
    }
    const [i, j, at] = place;
    waiting.push([...path.slice(0, i + 1), at, ...path.slice(j + 1)], [at, ...path.slice(i + 1, j + 1)]);
  }
  return loops;
}

/**
 * Moves every side of an outline inwards by its own distance. Gives a list of outlines, because a narrow
 * room can fall apart into several, or disappear.
 */
export function inset(points, distances) {
  // A hair of difference between the sides, so that no two of them end up exactly on top of each other.
  const sides = points
    .map((a, i) => ({ a, b: next(points, i), distance: distances[i] + ((i * 7) % 11) * 1e-5 }))
    .filter(({ a, b }) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-4)
    .map(({ a, b, distance }) => {
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const normal = [(a[1] - b[1]) / long, (b[0] - a[0]) / long];
      return { a, b, distance, normal, level: normal[0] * a[0] + normal[1] * a[1] + distance };
    });
  const moved = sides.flatMap((side, i) => {
    const before = sides.at(i - 1);
    const [n, m] = [before.normal, side.normal];
    const turn = n[0] * m[1] - n[1] * m[0];
    const straight = n[0] * m[0] + n[1] * m[1];
    const beside = ({ normal, distance }) => [side.a[0] + normal[0] * distance, side.a[1] + normal[1] * distance];
    // Sides in one line, and points so sharp that their tip would land far away.
    if (Math.abs(turn) < 1e-3 || (turn < 0 && straight < -0.8)) return Math.abs(before.distance - side.distance) < 1e-6 && straight > 0 ? [beside(side)] : [beside(before), beside(side)];
    return [[(before.level * m[1] - side.level * n[1]) / turn, (side.level * n[0] - before.level * m[0]) / turn]];
  });
  // Where a thick wall goes on as a thin one, the corner between them is only as far away as the thin one asks for.
  const all = sides.map(({ distance }) => distance);
  const spare = Math.max(...all) - Math.min(...all) + 0.012;
  const farEnough = ([x, y]) => sides.every(({ a, b, distance }) => distanceToEdge(x, y, a, b) > distance - spare);
  return untangle(moved).filter((loop) => signedArea(loop) > 0.02 && loop.every(farEnough));
}

/** The middle of a room: of its bounds if that is roomy enough, or else the place furthest from all walls. */
export function middleOf(points) {
  const [x0, y0, x1, y1] = boundsOf(points);
  const roomAt = (x, y) => (insidePolygon(points, [x, y]) ? distanceToOutline(points, x, y) : 0);
  let best = { at: [(x0 + x1) / 2, (y0 + y1) / 2], room: 0 };
  best.room = roomAt(...best.at);
  const centre = best;
  const steps = 24;
  for (let i = 1; i < steps; i++) {
    for (let j = 1; j < steps; j++) {
      const at = [x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * j) / steps];
      const room = roomAt(...at);
      if (room > best.room + 1e-6) best = { at, room };
    }
  }
  return centre.room > best.room * 0.85 ? centre : best;
}

/** Splits an outline with holes into parts that bulge outwards everywhere. */
export function convexParts(points, holes = []) {
  const vectors = (list) => list.map(([x, y]) => new Vector2(x, y));
  const corners = [points, ...holes].flat();
  const parts = ShapeUtils.triangulateShape(vectors(points), holes.map(vectors));
  const turn = (i, j, k) => {
    const [a, b, c] = [corners[i], corners[j], corners[k]];
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
  };
  for (const part of parts) if (turn(...part) < 0) part.reverse();
  // Two parts with a side in common become one, as long as it still bulges outwards.
  const join = (p, q) => {
    for (let i = 0; i < p.length; i++) {
      const [a, b] = [p[i], next(p, i)];
      const j = q.findIndex((c, k) => c === b && next(q, k) === a);
      if (j < 0) continue;
      const joined = [...p.slice(i + 1), ...p.slice(0, i + 1), ...Array.from({ length: q.length - 2 }, (_, k) => q[(j + 2 + k) % q.length])];
      return joined.every((c, k) => turn(c, next(joined, k), next(joined, k + 1)) > -1e-9) ? joined : null;
    }
    return null;
  };
  for (let p = 0; p < parts.length; p++) {
    for (let q = p + 1; q < parts.length; q++) {
      const joined = join(parts[p], parts[q]);
      if (!joined) continue;
      parts[p] = joined;
      parts.splice(q, 1);
      q = p;
    }
  }
  return parts.map((part) => part.map((i) => corners[i]));
}

/** Cuts pieces to fit into outlines, around the holes in them. A piece can come back in several parts. */
export function createFitter(outlines, holes = []) {
  const all = outlines.map((points) => {
    const inside = holes.filter((hole) => insidePolygon(points, hole[0])).map((hole) => (signedArea(hole) > 0 ? hole : [...hole].reverse()));
    return { points, holes: inside, bounds: boundsOf(points), parts: convexParts(points, inside) };
  });
  const within = ({ points, holes: gaps }, place) => insidePolygon(points, place) && !gaps.some((gap) => insidePolygon(gap, place));
  const crossed = (part, shape) => {
    let result = shape;
    for (let i = 0; i < part.length && result.length > 2; i++) {
      const [a, b] = [part[i], next(part, i)];
      const [nx, ny] = [b[1] - a[1], a[0] - b[0]];
      result = clip(result, nx, ny, nx * a[0] + ny * a[1]);
    }
    return result;
  };
  return {
    contains: (x, y) => all.some((outline) => within(outline, [x, y])),
    fit(shape) {
      const [x0, y0, x1, y1] = boundsOf(shape);
      const [x, y, radius] = [(x0 + x1) / 2, (y0 + y1) / 2, Math.hypot(x1 - x0, y1 - y0) / 2];
      return all.flatMap((outline) => {
        const { points, holes: gaps, bounds, parts } = outline;
        if (x1 <= bounds[0] || x0 >= bounds[2] || y1 <= bounds[1] || y0 >= bounds[3]) return [];
        if ([points, ...gaps].every((line) => distanceToOutline(line, x, y) >= radius)) return within(outline, [x, y]) ? [shape] : [];
        return parts.map((part) => crossed(part, shape)).filter((part) => part.length > 2 && Math.abs(signedArea(part)) > 1e-5);
      });
    },
  };
}
