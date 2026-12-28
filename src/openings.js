// Works out where a door or window may sit in a wall.
import { widestOpening } from './curve.js';
import { MARGIN, OPENING_TYPES } from './model.js';

const EPS = 1e-6;

/** The range of positions (lower left corner) that keeps an opening inside the wall. */
function limits(wall, type, size) {
  const { onFloor } = OPENING_TYPES[type];
  return {
    minX: MARGIN.side,
    maxX: wall.length - MARGIN.side - size.width,
    minY: onFloor ? 0 : MARGIN.bottom,
    maxY: onFloor ? 0 : wall.height - MARGIN.top - size.height,
  };
}

function collides(a, b) {
  const gap = MARGIN.between - EPS;
  return a.x < b.x + b.width + gap && b.x < a.x + a.width + gap
    && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;
}

/** New doors are a little narrower in a wall that curves a lot. */
export const usualSize = (wall, type) => ({ ...OPENING_TYPES[type], width: Math.min(OPENING_TYPES[type].width, widestOpening(wall, type)) });

/**
 * Finds the free position closest to where the user points.
 * centreX and centreY are the wanted centre. touches are places where other walls stand against this one. Returns null when the wall has no room left.
 */
export function findSpot(wall, type, centreX, centreY, { ignoreId = null, size = usualSize(wall, type), touches = [] } = {}) {
  const { width, height } = size;
  const { minX, maxX, minY, maxY } = limits(wall, type, size);
  if (width > widestOpening(wall, type) + EPS || width < OPENING_TYPES[type].minWidth || maxX < minX || maxY < minY || (OPENING_TYPES[type].onFloor && height > wall.height - MARGIN.top)) return null;

  const wantX = centreX - width / 2;
  const wantY = centreY - height / 2;
  const others = [...wall.openings.filter((o) => o.id !== ignoreId), ...touches];

  // The nearest free spot is either the wanted one or flush against a limit or a neighbour.
  const xs = [wantX];
  const ys = [wantY];
  for (const o of others) {
    xs.push(o.x - MARGIN.between - width, o.x + o.width + MARGIN.between);
    ys.push(o.y - MARGIN.between - height, o.y + o.height + MARGIN.between);
  }

  let best = null;
  let bestDistance = Infinity;
  for (const rawX of xs) {
    for (const rawY of ys) {
      const spot = {
        x: Math.min(maxX, Math.max(minX, rawX)),
        y: Math.min(maxY, Math.max(minY, rawY)),
        width,
        height,
      };
      const distance = Math.hypot(spot.x - wantX, spot.y - wantY);
      if (distance < bestDistance && !others.some((o) => collides(spot, o))) {
        best = spot;
        bestDistance = distance;
      }
    }
  }
  return best;
}

/**
 * Scales an opening by dragging some of its edges to (x, y); the other edges stay where they are.
 * edges is for example { right: true, top: true }. Width and height are independent.
 * The result stays inside the wall and stops in front of other openings.
 */
export function resizeSpot(wall, opening, edges, x, y, touches = []) {
  const { minWidth, minHeight, onFloor } = OPENING_TYPES[opening.type];
  const others = [...wall.openings.filter((o) => o.id !== opening.id), ...touches];
  let left = opening.x;
  let right = opening.x + opening.width;
  let bottom = opening.y;
  let top = opening.y + opening.height;
  const gap = MARGIN.between;

  // Sideways first, then up and down with the new width, so a corner drag cannot slip past a neighbour.
  const beside = others.filter((o) => o.y < top + gap - EPS && o.y + o.height > bottom - gap + EPS);
  if (edges.right) {
    const stops = beside.filter((o) => o.x >= right).map((o) => o.x - gap);
    right = Math.max(left + minWidth, Math.min(x, wall.length - MARGIN.side, left + widestOpening(wall, opening.type), ...stops));
  } else if (edges.left) {
    const stops = beside.filter((o) => o.x + o.width <= left).map((o) => o.x + o.width + gap);
    left = Math.min(right - minWidth, Math.max(x, MARGIN.side, right - widestOpening(wall, opening.type), ...stops));
  }

  const stacked = others.filter((o) => o.x < right + gap - EPS && o.x + o.width > left - gap + EPS);
  if (edges.top) {
    const stops = stacked.filter((o) => o.y >= top).map((o) => o.y - gap);
    top = Math.max(bottom + minHeight, Math.min(y, wall.height - MARGIN.top, ...stops));
  } else if (edges.bottom && !onFloor) {
    const stops = stacked.filter((o) => o.y + o.height <= bottom).map((o) => o.y + o.height + gap);
    bottom = Math.min(top - minHeight, Math.max(y, MARGIN.bottom, ...stops));
  }
  return { x: left, y: bottom, width: right - left, height: top - bottom };
}

export function openingAt(wall, x, y) {
  return wall.openings.find((o) => x >= o.x && x <= o.x + o.width && y >= o.y && y <= o.y + o.height) ?? null;
}
