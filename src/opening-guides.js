// Lines a door or window up with what is already there while you place, move or scale it.
import { OPENING_TYPES } from './model.js';

const EXACT = 1e-4;
/** How far the dashed lines reach past the doors and windows they connect. */
const PAST = 0.14;

const sidesOf = ({ x, y, width, height }) => ({ x: [x, x + width / 2, x + width], y: [y, y + height / 2, y + height] });

/**
 * Everything an opening of this size can line up with, along the wall and up and down, as { value, draw }.
 * value is where its left or lower edge would be, and draw(rect) gives the dashed lines, as [x, y, x, y] on the wall.
 */
function alignments(wall, walls, type, { width, height }, ignoreId) {
  const others = wall.openings.filter((o) => o.id !== ignoreId).sort((p, q) => p.x - q.x);
  const [xs, ys] = [[], []];
  const upright = (at, o) => (rect) => [[at, Math.min(o.y, rect.y) - PAST, at, Math.max(o.y + o.height, rect.y + rect.height) + PAST]];
  const level = (at, o) => (rect) => [[Math.min(o.x, rect.x) - PAST, at, Math.max(o.x + o.width, rect.x + rect.width) + PAST, at]];
  // Left to left, middle to middle and right to right count first, then the left of one to the right of the other.
  const pairs = [[0, 0], [1, 1], [2, 2], [0, 2], [2, 0]];
  xs.push({ value: (wall.length - width) / 2, draw: () => [[wall.length / 2, 0.05, wall.length / 2, wall.height - 0.05]] });
  for (const o of others) {
    const { x, y } = sidesOf(o);
    for (const [mine, its] of pairs) xs.push({ value: x[its] - (width * mine) / 2, draw: upright(x[its], o) });
    for (const [mine, its] of pairs) ys.push({ value: y[its] - (height * mine) / 2, draw: level(y[its], o) });
  }
  // The same height as in other walls, so windows run around a building at one level.
  for (const other of walls) {
    if (other.id === wall.id) continue;
    for (const o of other.openings) {
      for (const side of [0, 1, 2]) ys.push({ value: sidesOf(o).y[side] - (height * side) / 2, far: true, draw: () => [[0, sidesOf(o).y[side], wall.length, sidesOf(o).y[side]]] });
    }
  }

  // Evenly spaced: between two neighbours, or as far from the last one as those are from each other.
  const between = (left, right) => (rect) => [[left, rect.y + rect.height / 2, rect.x, rect.y + rect.height / 2], [rect.x + rect.width, rect.y + rect.height / 2, right, rect.y + rect.height / 2]];
  const stops = [{ x: 0, width: 0 }, ...others, { x: wall.length, width: 0 }];
  for (let i = 1; i < stops.length; i++) {
    const [from, to] = [stops[i - 1].x + stops[i - 1].width, stops[i].x];
    if (others.length) xs.push({ value: (from + to - width) / 2, draw: between(from, to) });
  }
  for (let i = 1; i < others.length; i++) {
    const [p, q] = [others[i - 1], others[i]];
    const gap = q.x - p.x - p.width;
    if (gap <= 0) continue;
    const showGap = (rect, from, to) => [[p.x + p.width, rect.y + rect.height / 2, q.x, rect.y + rect.height / 2], [from, rect.y + rect.height / 2, to, rect.y + rect.height / 2]];
    xs.push({ value: q.x + q.width + gap, draw: (rect) => showGap(rect, q.x + q.width, rect.x) });
    xs.push({ value: p.x - gap - width, draw: (rect) => showGap(rect, rect.x + rect.width, p.x) });
  }
  return { xs, ys: OPENING_TYPES[type].onFloor ? [] : ys };
}

/** The one closest to a value, if it is within reach. The first of several at the same place counts. */
function nearest(list, value, reach) {
  let best = null;
  for (const one of list) {
    const off = Math.abs(one.value - value) + (one.far ? reach * 0.2 : 0);
    if (off < (best ? best.off - EXACT : reach)) best = { ...one, off };
  }
  return best;
}

/**
 * Lines up an opening that you place or move. centreX and centreY are where its middle would be, and reach is how close
 * is close enough, in metres. Returns { x, y, lines }, with the new middle; lines(rect) gives the dashed lines for the
 * place it really got, because it may have had to make way.
 */
export function alignMove(wall, walls, { id = null, type, width, height }, centreX, centreY, reach) {
  const { xs, ys } = alignments(wall, walls, type, { width, height }, id);
  const [x, y] = [nearest(xs, centreX - width / 2, reach), nearest(ys, centreY - height / 2, reach)];
  return {
    x: x ? x.value + width / 2 : centreX,
    y: y ? y.value + height / 2 : centreY,
    lines: (rect) => [...(x && Math.abs(rect.x - x.value) < EXACT ? x.draw(rect) : []), ...(y && Math.abs(rect.y - y.value) < EXACT ? y.draw(rect) : [])],
  };
}

/** The same while you scale an opening by some of its edges, whose new places are x and y. Also finds equal sizes. */
export function alignEdges(wall, walls, opening, edges, x, y, reach) {
  const { onFloor } = OPENING_TYPES[opening.type];
  const others = walls.flatMap((w) => w.openings.filter((o) => o.id !== opening.id).map((o) => ({ o, here: w.id === wall.id })));
  const [right, top] = [opening.x + opening.width, opening.y + opening.height];
  const [xs, ys] = [[], []];
  for (const { o, here } of others) {
    const sides = sidesOf(o);
    for (const side of [0, 2]) {
      if (here) xs.push({ value: sides.x[side], draw: (r) => [[sides.x[side], Math.min(o.y, r.y) - PAST, sides.x[side], Math.max(o.y + o.height, r.y + r.height) + PAST]] });
      const at = sides.y[side];
      ys.push({ value: at, far: !here, draw: (r) => [here ? [Math.min(o.x, r.x) - PAST, at, Math.max(o.x + o.width, r.x + r.width) + PAST, at] : [0, at, wall.length, at]] });
    }
    // As wide or as high as another one.
    const wide = (r) => [r, ...(here ? [o] : [])].map((p) => [p.x, p.y + p.height / 2, p.x + p.width, p.y + p.height / 2]);
    const high = (r) => [r, ...(here ? [o] : [])].map((p) => [p.x + p.width / 2, p.y, p.x + p.width / 2, p.y + p.height]);
    xs.push({ value: edges.right ? opening.x + o.width : right - o.width, far: !here, draw: wide });
    ys.push({ value: edges.top ? opening.y + o.height : top - o.height, far: !here, draw: high });
  }
  // As far from this end of the wall as the other side is from the other end.
  xs.push({ value: wall.length - (edges.right ? opening.x : right), draw: () => [[wall.length / 2, 0.05, wall.length / 2, wall.height - 0.05]] });

  const across = edges.left || edges.right ? nearest(xs, x, reach) : null;
  const up = edges.top || (edges.bottom && !onFloor) ? nearest(ys, y, reach) : null;
  return {
    x: across?.value ?? x,
    y: up?.value ?? y,
    lines: (rect) => [
      ...(across && Math.abs((edges.right ? rect.x + rect.width : rect.x) - across.value) < EXACT ? across.draw(rect) : []),
      ...(up && Math.abs((edges.top ? rect.y + rect.height : rect.y) - up.value) < EXACT ? up.draw(rect) : []),
    ],
  };
}
