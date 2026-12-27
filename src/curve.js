// The line a wall follows over the ground: straight from a to b, or part of a circle.
// wall.bend is the angle it turns through, in radians: 0 is straight, a quarter circle is PI / 2 and
// PI is the most, half a circle. Above 0 the wall bulges to its outside, below 0 to its inside.
import { add, aside, distance, dot, subtract, towards } from './plane.js';

export const MOST_BEND = Math.PI;
/** Doors stay flat. This is how far the wall may curve away from them. */
const DEEPEST_DIP = 0.09;
/** Windows follow the curve, unless it is tighter than this radius: then their panes would get too narrow. */
const TIGHTEST_WINDOW = 0.7;

export const lengthOf = (a, b, bend = 0) => distance(a, b) * (bend ? bend / 2 / Math.sin(bend / 2) : 1);
/** The radius of the curve, below 0 when it bulges to the inside; Infinity when the wall is straight. */
export const radiusOf = ({ length, bend }) => (bend ? length / bend : Infinity);
/** How far the middle of a wall lies outside the straight line between its ends. */
export const bulgeOf = ({ a, b, bend }) => (distance(a, b) / 2) * Math.tan((bend ?? 0) / 4);
/** The bend that brings the middle of the wall this far outside. */
export const bendFor = ({ a, b }, bulge) => 4 * Math.atan((bulge * 2) / distance(a, b));

/** Whether windows in this wall curve along with it. */
export const curvesWindows = (wall) => Boolean(wall.bend) && Math.abs(radiusOf(wall)) >= TIGHTEST_WINDOW - 1e-9;
/** The widest door or window that still fits in the curve. */
export function widestOpening(wall, type) {
  if (!wall.bend || (type === 'window' && curvesWindows(wall))) return Infinity;
  return Math.sqrt(8 * DEEPEST_DIP * Math.abs(radiusOf(wall)));
}
/** The most a wall between a and b can bend around a door or window. */
export function mostBendAround({ a, b }, { type, width }) {
  const smallest = Math.min(width ** 2 / (8 * DEEPEST_DIP), type === 'window' ? TIGHTEST_WINDOW : Infinity);
  const share = distance(a, b) / 2 / smallest;
  return share >= 1 ? MOST_BEND : 2 * Math.asin(share);
}
/** How far to move a flat door or window, so it lies halfway in the curve of the wall. */
export const dipOf = (wall, width) => (wall.bend ? -(width ** 2) / 16 / radiusOf(wall) : 0);

/**
 * The place on the middle line of a wall, along metres from a, and off metres to the outside.
 * Past its ends, a curved wall goes straight on.
 */
export function placeAt(wall, along, off = 0) {
  const direction = towards(wall.a, wall.b);
  const outside = aside(direction);
  if (!wall.bend) return add(add(wall.a, direction, along), outside, off);
  const radius = radiusOf(wall);
  const from = along - wall.length / 2;
  const kept = Math.max(-wall.length / 2, Math.min(wall.length / 2, from));
  const [c, s] = [Math.cos(kept / radius), Math.sin(kept / radius)];
  const x = (radius + off) * s + (from - kept) * c;
  const z = (radius + off) * c - radius - (from - kept) * s + bulgeOf(wall);
  const middle = [(wall.a[0] + wall.b[0]) / 2, (wall.a[1] + wall.b[1]) / 2];
  return add(add(middle, direction, x), outside, z);
}

/** Which way a wall runs at some distance from a. */
export function directionAt(wall, along) {
  const direction = towards(wall.a, wall.b);
  if (!wall.bend) return direction;
  const angle = (Math.max(0, Math.min(wall.length, along)) - wall.length / 2) / radiusOf(wall);
  return subtract(direction.map((v) => v * Math.cos(angle)), aside(direction).map((v) => v * Math.sin(angle)));
}

/** Where on a wall a place is: along is the distance from a, off the distance to its middle line. */
export function placeOn(wall, point) {
  const direction = towards(wall.a, wall.b);
  const outside = aside(direction);
  const from = subtract(point, wall.a);
  if (!wall.bend) return { along: dot(from, direction), off: dot(from, outside) };
  const radius = radiusOf(wall);
  const side = Math.sign(radius);
  const x = dot(from, direction) - distance(wall.a, wall.b) / 2;
  const z = dot(from, outside) - bulgeOf(wall) + radius;
  return { along: wall.length / 2 + Math.atan2(side * x, side * z) * radius, off: side * Math.hypot(x, z) - radius };
}

/** Distances from a, close enough together to draw the line of the wall between two of them. */
export function stepsAlong(wall, from = 0, to = wall.length, error = 0.004) {
  const count = wall.bend ? Math.max(1, Math.ceil(Math.abs(to - from) / Math.sqrt(8 * error * Math.abs(radiusOf(wall))))) : 1;
  return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
}

/** The places where a wall crosses another one, as distances along both. Ends that only touch do not count. */
export function crossings(wall, other) {
  const places = wall.bend ? (other.bend ? circles(wall, other) : lineCircle(other, wall)) : other.bend ? lineCircle(wall, other) : lines(wall, other);
  const inside = (w, along) => along > 0.01 && along < w.length - 0.01;
  return places
    .map((place) => ({ along: placeOn(wall, place).along, otherAlong: placeOn(other, place).along }))
    .filter(({ along, otherAlong }) => inside(wall, along) && inside(other, otherAlong));
}

function lines(wall, other) {
  const [d, e] = [towards(wall.a, wall.b), towards(other.a, other.b)];
  const turn = d[0] * e[1] - d[1] * e[0];
  if (Math.abs(turn) < 1e-4) return [];
  const between = subtract(other.a, wall.a);
  return [add(wall.a, d, (between[0] * e[1] - between[1] * e[0]) / turn)];
}

/** The middle of the circle that a curved wall is part of. */
const centreOf = (wall) => placeAt(wall, wall.length / 2, -radiusOf(wall));

function lineCircle(straight, curved) {
  const direction = towards(straight.a, straight.b);
  const from = subtract(centreOf(curved), straight.a);
  const near = dot(from, direction);
  const half = Math.sqrt(radiusOf(curved) ** 2 - dot(from, aside(direction)) ** 2);
  return Number.isNaN(half) ? [] : [near - half, near + half].map((along) => add(straight.a, direction, along));
}

function circles(wall, other) {
  const [p, q] = [centreOf(wall), centreOf(other)];
  const [r, s, far] = [Math.abs(radiusOf(wall)), Math.abs(radiusOf(other)), distance(p, q)];
  if (far < 1e-6) return [];
  const near = (far ** 2 + r ** 2 - s ** 2) / (2 * far);
  const half = Math.sqrt(r ** 2 - near ** 2);
  if (Number.isNaN(half)) return [];
  const direction = towards(p, q);
  return [half, -half].map((off) => add(add(p, direction, near), aside(direction), off));
}
