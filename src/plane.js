// Small sums with places on the ground, which are [x, z] pairs.
export const add = (a, b, times = 1) => [a[0] + b[0] * times, a[1] + b[1] * times];
export const subtract = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
export const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** A quarter turn. For the direction of a wall from a to b, this points to its outside. */
export const aside = (v) => [-v[1], v[0]];
export const towards = (a, b) => {
  const long = distance(a, b) || 1;
  return [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
};

/** Places closer together than this are the same place. */
export const SAME = 0.01;
export const samePlace = (a, b) => distance(a, b) < SAME;

/** Where on a wall a place is: along is the distance from its a end, off the distance to its middle line. */
export function placeOn(wall, point) {
  const direction = towards(wall.a, wall.b);
  const from = subtract(point, wall.a);
  return { along: dot(from, direction), off: cross(direction, from) };
}

export function insidePolygon(points, [x, z]) {
  let inside = false;
  points.forEach(([ax, az], i) => {
    const [bx, bz] = points[(i + 1) % points.length];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  });
  return inside;
}
