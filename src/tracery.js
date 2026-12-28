// The stone patterns inside pointed arches and round windows, as lines over a window that is 1 wide.
// In an arch, y = 0 is where its straight sides end. A round window has its middle at 0, 0.

const range = (from, to, step) => {
  const count = Math.max(1, Math.ceil(Math.abs(to - from) / step));
  return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
};
const arc = (x, y, r, from, to) => range(from, to, Math.min(0.22, 0.05 / r)).map((t) => [x + r * Math.cos(t), y + r * Math.sin(t)]);
const circle = (x, y, r) => arc(x, y, r, 0, Math.PI * 2);
const straight = (a, b) => range(0, 1, 0.02).map((t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
const curve = (p, q, r, s) => range(0, 1, 0.07).map((t) => [0, 1].map((k) => (1 - t) ** 3 * p[k] + 3 * (1 - t) ** 2 * t * q[k] + 3 * (1 - t) * t * t * r[k] + t ** 3 * s[k]));

/** A small arch around x that starts at low, with its straight sides up to y. radius is in widths. */
function arch(x, y, wide, radius, low) {
  const r = wide * radius;
  const turn = Math.acos((r - wide / 2) / r);
  return [[x - wide / 2, low], ...arc(x - wide / 2 + r, y, r, Math.PI, Math.PI - turn), ...arc(x + wide / 2 - r, y, r, turn, 0).slice(1), [x + wide / 2, low]];
}

/** Four round leaves around a middle. */
function foil(x, y, r) {
  const [off, lobe] = [r * 0.46, r * 0.54];
  return [0, 1, 2, 3].flatMap((i) => {
    const turn = (i * Math.PI) / 2;
    return arc(x + off * Math.cos(turn), y + off * Math.sin(turn), lobe, turn - 2.1, turn + 2.1);
  });
}

/** The circle that just fits on the middle line, between an arch and the two smaller ones inside it. */
function roundel(radius) {
  let [low, high] = [0, radius];
  for (let i = 0; i < 40; i++) {
    const y = (low + high) / 2;
    if (radius - Math.hypot(radius - 0.5, y) > Math.hypot(radius / 2, y) - radius / 2) low = y;
    else high = y;
  }
  return { y: low, r: radius - Math.hypot(radius - 0.5, low) };
}

/** A curved leaf like a flame, from a foot along a direction. */
function flame(x, y, long, turn, bend) {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const at = (u, v) => [x + u * c + v * s, y + u * s - v * c];
  return [
    ...curve(at(0, 0), at(long * 0.12, -long * 0.34), at(long * 0.55, bend - long * 0.3), at(long, bend)),
    ...curve(at(long, bend), at(long * 0.62, bend + long * 0.16), at(long * 0.3, long * 0.36), at(0, 0)).slice(1),
  ];
}

const QUARTERS = [-0.25, 0, 0.25];

/** Every pattern gets the radius of its arch, how high that is, and how far down the window goes. */
const LINES = {
  geometric: ({ radius, low }) => {
    const { y, r } = roundel(radius);
    return [arch(-0.25, 0, 0.5, radius, low), arch(0.25, 0, 0.5, radius, low), circle(0, y, r), foil(0, y, r * 0.86)];
  },
  y: ({ radius, low }) => [
    [...straight([0, low], [0, 0]), ...arc(radius, 0, radius, Math.PI, Math.PI / 2)],
    arc(-radius, 0, radius, 0, Math.PI / 2),
  ],
  intersecting: ({ radius, low }) => QUARTERS.flatMap((x) => [
    [...straight([x, low], [x, 0]), ...arc(x + radius, 0, radius, Math.PI, Math.PI / 2)],
    arc(x - radius, 0, radius, 0, Math.PI / 2),
  ]),
  net: ({ rise, low }) => [-0.5, ...QUARTERS, 0.5].flatMap((x, i) => {
    const wave = (side) => range(0, rise + 0.1, 0.02).map((y) => [x + side * 0.0625 * (1 - Math.cos((Math.PI * y) / (rise * 0.3))), y]);
    const side = i % 2 ? 1 : -1;
    return [[...straight([x, low], [x, 0]), ...wave(side)], wave(-side)];
  }),
  panel: ({ rise, low }) => {
    const middles = [-0.375, -0.125, 0.125, 0.375];
    const lines = QUARTERS.map((x) => straight([x, low], [x, rise]));
    lines.push(...middles.map((x) => arch(x, -0.06, 0.25, 0.8, -0.1)));
    lines.push(...middles.map((x) => straight([x, 0.13], [x, rise])), straight([-0.5, rise * 0.42], [0.5, rise * 0.42]));
    // A second row of small arches where the window is high enough.
    if (low < -0.5) lines.push(...middles.map((x) => arch(x, low * 0.55, 0.25, 0.8, low * 0.55 - 0.04)), straight([-0.5, low * 0.55 + 0.2], [0.5, low * 0.55 + 0.2]));
    return lines;
  },
  flame: ({ rise, low }) => {
    const up = rise / 0.866;
    const leaves = [1, -1].flatMap((side) => [flame(side * 0.012, 0.21, 0.46, side > 0 ? 1 : Math.PI - 1, side * -0.12), flame(side * 0.27, 0.08, 0.25, side > 0 ? 1 : Math.PI - 1, side * -0.05)]);
    const middle = [...curve([0, 0.365], [-0.153, 0.506], [-0.08, 0.61], [0, 0.81]), ...curve([0, 0.81], [0.08, 0.61], [0.153, 0.506], [0, 0.365]).slice(1)];
    return [...[-1 / 3, 0, 1 / 3].map((x) => arch(x, -0.106, 1 / 3, 1, low)), ...[...leaves, middle].map((line) => line.map(([x, y]) => [x, y * up]))];
  },
  wheel: () => [circle(0, 0, 0.12), ...Array.from({ length: 8 }, (_, i) => {
    const [c, s] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
    return straight([c * 0.12, s * 0.12], [c * 0.52, s * 0.52]);
  })],
  rose: () => [circle(0, 0, 0.1), circle(0, 0, 0.33), ...Array.from({ length: 12 }, (_, i) => {
    const [a, b] = [(i * Math.PI) / 6, ((i + 0.5) * Math.PI) / 6];
    return [straight([Math.cos(a) * 0.1, Math.sin(a) * 0.1], [Math.cos(a) * 0.33, Math.sin(a) * 0.33]), circle(Math.cos(b) * 0.415, Math.sin(b) * 0.415, 0.075)];
  }).flat()],
};

/** The holes in a solid plate: two windows and an opening with four leaves above them. */
const platePieces = ({ rise, low }) => [
  arch(-0.235, -0.1, 0.34, 1.1, low + 0.06), arch(0.235, -0.1, 0.34, 1.1, low + 0.06), foil(0, rise * 0.52, 0.17),
];

function isInside([x, y], points) {
  let inside = false;
  points.forEach(([x0, y0], i) => {
    const [x1, y1] = points[(i + 1) % points.length];
    if ((y0 > y) !== (y1 > y) && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) inside = !inside;
  });
  return inside;
}

/**
 * The lines of a pattern for a real window, cut off at within, which is its outline.
 * size is { width, height, low, rise, radius } of the opening the pattern has to fill, where rise is how high the arch is.
 */
export function linesOf(pattern, { width, height, low, rise, radius }, within) {
  const round = !radius;
  const tall = round ? 0 : Math.sqrt(radius - 0.25);
  const up = round ? height : rise / tall;
  const foot = low + height - rise;
  const place = round ? ([x, y]) => [x * width, low + height / 2 + y * up] : ([x, y]) => [x * width, foot + y * (y > 0 ? up : width)];
  const given = { radius, rise: tall, low: (low - foot) / width };
  if (pattern === 'plate') return { holes: platePieces(given).map((line) => line.map(place)) };
  const lines = LINES[pattern](given).flatMap((line) => {
    const parts = [[]];
    for (const point of line.map(place)) {
      if (isInside(point, within)) parts.at(-1).push(point);
      else if (parts.at(-1).length) parts.push([]);
    }
    return parts.filter((part) => part.length > 1);
  });
  return { lines };
}
