// Every look a door can have, as plain data: the material and colour of its frame, its shape, how the door itself is
// made and its colour, where it has glass and which kind, and its hinges, handles, details and metal.
// The shapes are shared with windows, so their outlines are in window-shapes.js.
import { FINISHES } from './finishes.js';

/** size is how a new shape looks best, as [width, height] in metres. Every shape can be scaled freely from there. */
export const DOOR_SHAPES = [
  { id: 'straight', name: 'Straight', size: [1.05, 2.1] },
  { id: 'round-arch', name: 'Round arch', size: [1.15, 2.25] },
  { id: 'low-arch', name: 'Low arch', size: [1.15, 2.15] },
  { id: 'pointed', name: 'Pointed arch', size: [1.6, 2.6] },
  { id: 'tudor', name: 'Tudor arch', size: [1.25, 2.2] },
  { id: 'ogee', name: 'Ogee', size: [1.55, 2.65] },
  { id: 'trefoil', name: 'Trefoil', size: [1.25, 2.45] },
  { id: 'horseshoe', name: 'Horseshoe', size: [1.7, 2.4] },
  { id: 'triangle', name: 'Triangle top', size: [1.1, 2.3] },
  { id: 'shouldered', name: 'Shouldered', size: [1.25, 2.3] },
  { id: 'leaning', name: 'Leaning', size: [1.3, 2.2] },
  { id: 'round', name: 'Burrow', size: [2.1, 2.1] },
];

export const BODIES = [
  { id: 'planks', name: 'Planks' },
  { id: 'braced', name: 'Braced' },
  { id: 'strips', name: 'Strips over joints' },
  { id: 'crossed', name: 'Crossed boards' },
  { id: 'studded', name: 'Studded' },
  { id: 'ironbound', name: 'Ironbound' },
  { id: 'panelled', name: 'Panelled' },
  { id: 'linenfold', name: 'Linenfold' },
  { id: 'carved', name: 'Carved' },
  { id: 'lattice', name: 'Wooden lattice' },
  { id: 'painted', name: 'Painted pattern' },
  { id: 'logs', name: 'Rough logs' },
];

/** Where a door has glass. kind is the glass that suits it best at first, and grow is how much larger a door gets with it. */
export const LIGHTS = [
  { id: 'none', name: 'None' },
  { id: 'peephole', name: 'Peephole' },
  { id: 'pane', name: 'Small pane', kind: 'diamonds' },
  { id: 'circle', name: 'Round pane', kind: 'bullseye' },
  { id: 'slits', name: 'Slits', kind: 'horn' },
  { id: 'top', name: 'Top half', kind: 'diamonds' },
  { id: 'arched', name: 'Arched light', kind: 'rectangles' },
  { id: 'all', name: 'All glass', kind: 'rectangles' },
  { id: 'screen', name: 'Paper screen', kind: 'paper' },
  { id: 'coloured', name: 'Coloured glass', kind: 'coloured' },
  { id: 'mosaic', name: 'Mosaic', kind: 'sea' },
  { id: 'fan', name: 'Fan above', kind: 'bars', grow: [0, 0.4] },
  { id: 'sides', name: 'Side windows', kind: 'diamonds', grow: [0.9, 0] },
];
/** With these the whole door is glass, so nothing of how it is made can be seen. */
export const ONLY_GLASS = ['all', 'screen', 'mosaic'];

export const HINGES = [
  { id: 'none', name: 'None' },
  { id: 'plain', name: 'Plain strap' },
  { id: 'strap', name: 'Spear strap' },
  { id: 'c', name: 'C-shaped' },
  { id: 'scroll', name: 'Scroll' },
  { id: 'cockerel', name: 'Cockerel' },
];
/** A door can have any of these together. */
export const HANDLES = [
  { id: 'ring', name: 'Ring handle' },
  { id: 'latch', name: 'Thumb latch' },
  { id: 'lion', name: 'Lion knocker' },
  { id: 'hand', name: 'Hand knocker' },
];
export const DETAILS = [
  { id: 'lock', name: 'Lock and key plate' },
  { id: 'bolt', name: 'Sliding bolt' },
  { id: 'stars', name: 'Star studs' },
  { id: 'bell', name: 'Bell pull' },
];
export const METALS = [
  { id: 'black', name: 'Black iron', tints: ['#2f2d2c', '#4a4745', '#262423'], color: '#2f2d2c', roughness: 0.5, metalness: 0.6 },
  { id: 'rusty', name: 'Rusty iron', tints: ['#7a4427', '#94583a', '#6b3a22'], color: '#7d4629', roughness: 0.9, metalness: 0.25 },
  { id: 'brass', name: 'Brass', tints: ['#c99a35', '#e3bd5c', '#b3852a'], color: '#d3a441', roughness: 0.34, metalness: 0.7, glow: '#5e420f' },
  { id: 'bronze', name: 'Bronze', tints: ['#8a6237', '#a67c4b', '#75512c'], color: '#93683a', roughness: 0.42, metalness: 0.65, glow: '#33210d' },
  { id: 'silver', name: 'Silver', tints: ['#c3c8cc', '#e0e4e6', '#a9aeb3'], color: '#cfd4d8', roughness: 0.3, metalness: 0.6, glow: '#40454a' },
];

const FIRST_FRAME = { wood: 'dark-oak', stone: 'limestone' };
export const DOORS = Object.fromEntries(['wood', 'stone'].map((id) => [id, { name: FINISHES[id].name, frames: FINISHES[id].types }]));

export const defaultDoor = (material = 'wood') => ({
  material, shape: 'straight', frame: FIRST_FRAME[material], body: 'planks', paint: 'dark-oak', light: 'none', glass: 'diamonds', hinge: 'plain', handle: ['ring'], details: [], metal: 'black',
});
/** The look of a door. Older ones have none yet, or only a part of it. */
export const doorLookOf = ({ look }) => ({ ...defaultDoor(look?.material), ...look });

const DOUBLE_FROM = 1.5;
const GATE_FROM = 2.7;
/** A burrow keeps its single round door for longer. */
const ROUND_FROM = 2.4;

/** The width of the windows on both sides of a door, which it only has when it is wide enough. */
export const sidesOf = ({ light, shape }, width) => (light === 'sides' && shape !== 'round' && width >= 1.3 ? Math.min(0.42, width * 0.2) : 0);

/** What a door is called at some width. With windows beside it, only the part between them counts. */
export function doorKind(width, look = defaultDoor()) {
  const inner = width - sidesOf(look, width) * 2;
  if (inner >= GATE_FROM) return 'gate';
  return inner >= (look.shape === 'round' ? ROUND_FROM : DOUBLE_FROM) ? 'double door' : 'door';
}

/** Walls are 3 m high, and need some space above a door. */
const TALLEST = 2.65;

/** The size that suits a look best. */
export function bestDoorSize({ shape, light }) {
  const [width, height] = DOOR_SHAPES.find(({ id }) => id === shape).size;
  // An arch has room for a fan already.
  const [wider, higher] = shape === 'round' ? [0, 0] : LIGHTS.find(({ id }) => id === light).grow ?? [0, 0];
  return { width: width + wider, height: Math.min(TALLEST, height + (['straight', 'leaning', 'shouldered'].includes(shape) ? higher : 0)) };
}
/** The size a door gets with another look: the best one for it, unless you have scaled the door yourself. */
export function doorSizeFor(opening, look) {
  const [old, best] = [bestDoorSize(doorLookOf(opening)), bestDoorSize(look)];
  const same = (a, b) => Math.abs(a.width - b.width) < 0.005 && Math.abs(a.height - b.height) < 0.005;
  return same(opening, old) && !same(old, best) ? best : null;
}
