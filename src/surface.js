// Where the face of a finished wall is, so things can grow on it and hang from it.

/** How far the ledge on top sticks out from the middle of the wall, and where its lower edge is. */
export function ledge({ height, thickness, finish }) {
  return finish.material === 'stone'
    ? { out: thickness / 2 + 0.07, y: height - 0.155, reach: 0.1 }
    : { out: thickness / 2 + 0.06, y: height - 0.2, reach: 0.12 };
}

/** Distance from the middle of the wall to its face, at a place on it. */
export function faceAt({ length, height, thickness, finish }, x, y) {
  const half = thickness / 2;
  const top = ledge({ height, thickness, finish });
  if (y > top.y) return top.out;
  if (finish.material === 'stone') return x < 0.24 || x > length - 0.24 ? half + 0.03 : half - 0.004;
  if (finish.material === 'plaster') return y < 0.24 ? half + 0.03 : half;
  if (x < 0.21 || x > length - 0.21) return half + 0.05;
  if (y < 0.18) return half + 0.04;
  if (finish.shape !== 'logs') return half - 0.004;
  const pitch = (height - 0.05) / Math.round((height - 0.05) / 0.25);
  const fromMiddle = (y / pitch - Math.floor(y / pitch) - 0.5) * pitch;
  return Math.sqrt(half ** 2 - fromMiddle ** 2);
}

/** Whether a place is on a door, a window or its frame. */
export function onOpening(openings, x, y, border = 0.1) {
  return openings.some((o) => x > o.x - border && x < o.x + o.width + border && y > o.y - border && y < o.y + o.height + border);
}

/** How far something can hang down from y before it reaches a door or window. */
export function roomBelow(openings, x, y, border = 0.14) {
  const tops = openings.filter((o) => x > o.x - border && x < o.x + o.width + border && o.y < y).map((o) => o.y + o.height + 0.08);
  return y - Math.max(0, ...tops);
}
