// Every look a window can have, as plain data: material, shape, glass, the colour of its frame, a pattern inside
// the arch, shutters with their own colour, extras around it, and how it opens.
// The outlines of the shapes are in window-shapes.js, and the glass is drawn in glass.js.
import { doorLookOf } from './door-looks.js';
import { FINISHES } from './finishes.js';

/** size is how a new shape looks best, as [width, height] in metres. Every shape can be scaled freely from there. */
export const SHAPES = [
  { id: 'straight', name: 'Straight', size: [1.2, 1.15] },
  { id: 'round-arch', name: 'Round arch', size: [1, 1.55] },
  { id: 'low-arch', name: 'Low arch', size: [1.2, 1.35] },
  { id: 'pointed', name: 'Pointed arch', size: [1.1, 1.75] },
  { id: 'lancet', name: 'Lancet', size: [0.65, 1.8] },
  { id: 'tudor', name: 'Tudor arch', size: [1.35, 1.45] },
  { id: 'ogee', name: 'Ogee', size: [1.05, 1.8] },
  { id: 'trefoil', name: 'Trefoil', size: [1.05, 1.6] },
  { id: 'horseshoe', name: 'Horseshoe', size: [1.2, 1.65] },
  { id: 'triangle', name: 'Triangle top', size: [1, 1.55] },
  { id: 'round', name: 'Round', size: [1.3, 1.3] },
  { id: 'slit', name: 'Arrow slit', size: [0.5, 1.6] },
];

export const GLASS = [
  { id: 'bars', name: 'Wooden bars' },
  { id: 'diamonds', name: 'Diamonds' },
  { id: 'rectangles', name: 'Rectangles' },
  { id: 'bricks', name: 'Bricks' },
  { id: 'honeycomb', name: 'Honeycomb' },
  { id: 'scales', name: 'Fish scales' },
  { id: 'octagons', name: 'Octagons' },
  { id: 'stars', name: 'Stars' },
  { id: 'bullseye', name: 'Bullseye' },
  { id: 'border', name: 'Coloured border' },
  { id: 'coloured', name: 'Coloured diamonds' },
  { id: 'medallion', name: 'Medallion' },
  { id: 'grisaille', name: 'Silver and grey' },
  { id: 'rose', name: 'Rose' },
  { id: 'star-pattern', name: 'Star pattern' },
  { id: 'sunset', name: 'Mosaic, sunset' },
  { id: 'sea', name: 'Mosaic, sea' },
  { id: 'landscape', name: 'Landscape' },
  { id: 'lily', name: 'Lily' },
  { id: 'moon', name: 'Moon and stars' },
  { id: 'dragon', name: 'Dragon scales' },
  { id: 'horn', name: 'Horn' },
  { id: 'cloth', name: 'Oiled cloth' },
  { id: 'paper', name: 'Paper' },
  { id: 'lattice', name: 'Wooden lattice' },
];

/** Stone patterns inside an arch, or inside a round window. for tells which shapes can have it. */
const ARCHES = ['pointed', 'lancet'];
export const PATTERNS = [
  { id: 'none', name: 'None', for: [...ARCHES, 'round'] },
  { id: 'plate', name: 'Plate', for: ARCHES },
  { id: 'geometric', name: 'Geometric', for: ARCHES },
  { id: 'y', name: 'Y', for: ARCHES },
  { id: 'intersecting', name: 'Intersecting', for: ARCHES },
  { id: 'net', name: 'Net', for: ARCHES },
  { id: 'panel', name: 'Panel', for: ARCHES },
  { id: 'flame', name: 'Flame', for: ARCHES },
  { id: 'wheel', name: 'Wheel', for: ['round'] },
  { id: 'rose', name: 'Rose', for: ['round'] },
];

/** A pair hangs on both sides of the window. The others cover it in one piece, or in two above each other. */
export const SHUTTERS = [
  { id: 'none', name: 'None' },
  { id: 'plank', name: 'Plank', pair: true },
  { id: 'braced', name: 'Braced', pair: true },
  { id: 'panelled', name: 'Panelled', pair: true },
  { id: 'slatted', name: 'Slatted', pair: true },
  { id: 'heart', name: 'Cut-out', pair: true },
  { id: 'stripes', name: 'Castle stripes', pair: true },
  { id: 'ironbound', name: 'Ironbound', pair: true },
  { id: 'arched', name: 'Arched', pair: true },
  { id: 'half', name: 'Half height', pair: true },
  { id: 'top', name: 'Hinged at the top' },
  { id: 'counter', name: 'Shop counter' },
  { id: 'sliding', name: 'Sliding' },
];

/** A window can have any of these together. */
export const EXTRAS = [
  { id: 'blocks', name: 'Stone blocks' },
  { id: 'hood', name: 'Rain hood' },
  { id: 'roof', name: 'Little roof' },
  { id: 'bars', name: 'Iron bars' },
  { id: 'curls', name: 'Curled ironwork' },
];

export const OPENS = [
  { id: 'side', name: 'Side hinged' },
  { id: 'up', name: 'Slides up' },
  { id: 'tips', name: 'Tips out' },
  { id: 'fixed', name: 'Fixed' },
];

const FIRST_FRAME = { wood: 'dark-oak', stone: 'limestone' };
export const WINDOWS = Object.fromEntries(['wood', 'stone'].map((id) => [id, { name: FINISHES[id].name, frames: FINISHES[id].types }]));

export const defaultLook = (material = 'wood') => ({
  material, shape: 'straight', glass: 'bars', frame: FIRST_FRAME[material], pattern: 'none', shutters: 'none', paint: 'oak', extras: [], opens: 'side',
});
/** The look of a window. Older ones have none yet, or only a part of it. */
export const lookOf = ({ look }) => ({ ...defaultLook(look?.material), ...look });
export const frameOf = ({ material, frame }) => WINDOWS[material].frames.find(({ id }) => id === frame);

/**
 * The shape of a door or window. In a curved wall a window is a row of flat panes, so it keeps a straight top there.
 * Its own shape comes back with a straight wall.
 */
export function shapeIn(wall, opening) {
  if (opening.type === 'door') return doorLookOf(opening).shape;
  return wall.bend ? 'straight' : lookOf(opening).shape;
}

/** The pattern inside a window, as far as its shape can have it. */
export const patternOf = ({ pattern }, shape) => (PATTERNS.find(({ id }) => id === pattern).for.includes(shape) ? pattern : 'none');
/** A rail cannot follow a curved wall, so a sliding shutter becomes a pair there. */
export const shuttersIn = (wall, opening) => {
  const { shutters } = opening.type === 'window' ? lookOf(opening) : { shutters: 'none' };
  return wall.bend && shutters === 'sliding' ? 'braced' : shutters;
};
export const isPair = (shutters) => Boolean(SHUTTERS.find(({ id }) => id === shutters).pair);
export const paintOf = ({ paint }) => FINISHES.wood.types.find(({ id }) => id === paint);

/** The space a window needs on the wall, with everything around it. Vines, moss and webs stay out of it. */
export function spaceOf(wall, opening) {
  if (opening.type !== 'window') return opening;
  const shutters = shuttersIn(wall, opening);
  const { extras } = lookOf(opening);
  const side = isPair(shutters) ? opening.width / 2 + 0.06 : extras.includes('blocks') ? 0.2 : shutters === 'none' ? 0 : 0.08;
  const above = shutters === 'sliding' ? 0.2 : ['blocks', 'hood', 'roof'].some((id) => extras.includes(id)) ? 0.22 : 0;
  return side || above ? { ...opening, x: opening.x - side, width: opening.width + side * 2, height: opening.height + above } : opening;
}

const isSize = ({ width, height }, [w, h]) => Math.abs(width - w) < 0.005 && Math.abs(height - h) < 0.005;
/** The size a window gets with another shape: the best one for it, unless you have scaled the window yourself. */
export function sizeFor(opening, shape) {
  const best = (id) => SHAPES.find((s) => s.id === id).size;
  if (!isSize(opening, best(lookOf(opening).shape))) return null;
  const [width, height] = best(shape);
  return { width, height };
}
