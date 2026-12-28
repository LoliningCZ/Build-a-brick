// A bar that follows a line over the wall: stone patterns, iron rods and rain hoods.

const length = ([x0, y0], [x1, y1]) => Math.hypot(x1 - x0, y1 - y0);

/** A line without corners that lie on top of each other. */
const clean = (line) => line.filter((p, i) => !i || length(p, line[i - 1]) > 1e-5);

/** Profiles are [aside, z] corners, counterclockwise. This one has its front edges cut off. */
export const moulding = (wide, back, front, cut = wide * 0.3) => [
  [-wide / 2, back], [wide / 2, back], [wide / 2, front - cut], [wide / 2 - cut, front], [cut - wide / 2, front], [-wide / 2, front - cut],
];
export const rod = (radius, z) => Array.from({ length: 6 }, (_, i) => {
  const angle = ((i + 0.5) * Math.PI) / 3;
  return [radius * Math.cos(angle), z + radius * Math.sin(angle)];
});

/** Adds a bar along a line of [x, y] places. closed joins its ends. */
export function addRibbon(boxes, line, profile, { closed = false, tint = '#ffffff', offset = 0 } = {}) {
  const places = clean(line);
  if (closed && length(places[0], places.at(-1)) < 1e-5) places.pop();
  const count = places.length;
  if (count < 2) return;
  const directionFrom = (i) => {
    const [a, b] = [places[(i + count) % count], places[(i + 1 + count) % count]];
    const long = length(a, b);
    return [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  };
  const asides = places.map((_, i) => {
    const into = closed || i > 0 ? directionFrom(i - 1) : directionFrom(0);
    const out = closed || i < count - 1 ? directionFrom(i) : into;
    const [x, y] = [-(into[1] + out[1]), into[0] + out[0]];
    const long = Math.hypot(x, y) || 1;
    // A corner reaches a little further, but a sharp one not endlessly.
    const far = 1 / Math.max(0.5, long / 2);
    return [(x / long) * far, (y / long) * far];
  });
  const at = (i, [off, z]) => [places[i][0] + asides[i][0] * off, places[i][1] + asides[i][1] * off, z];
  boxes.setTint(tint);
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const j = (i + 1) % count;
    const [dx, dy] = directionFrom(i);
    const options = { grain: Math.abs(dx) > Math.abs(dy) ? 0 : 1, offset };
    profile.forEach((a, k) => {
      const b = profile[(k + 1) % profile.length];
      const [off, out] = [b[1] - a[1], a[0] - b[0]];
      boxes.quad([at(i, a), at(j, a), at(j, b), at(i, b)], [-dy * off, dx * off, out], options);
    });
  }
  if (closed) return;
  for (const [i, way] of [[0, -1], [count - 1, 1]]) {
    const [dx, dy] = directionFrom(i ? i - 1 : 0);
    const corners = profile.map((p) => at(i, p));
    for (let k = 2; k < corners.length; k += 2) boxes.quad([corners[0], corners[k - 1], corners[k], corners[k + 1] ?? corners[0]], [dx * way, dy * way, 0], { offset });
  }
}
