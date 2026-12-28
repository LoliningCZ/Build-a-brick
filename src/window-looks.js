// Every look a window can have, as plain data: material, then shape, glass and the colour of its frame.
// The outlines of the shapes are in window-shapes.js, and the glass is drawn in glass.js.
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

const FIRST_FRAME = { wood: 'dark-oak', stone: 'limestone' };
export const WINDOWS = Object.fromEntries(['wood', 'stone'].map((id) => [id, { name: FINISHES[id].name, frames: FINISHES[id].types }]));

export const defaultLook = (material = 'wood') => ({ material, shape: 'straight', glass: 'bars', frame: FIRST_FRAME[material] });
/** The look of a window. Older ones have none yet. */
export const lookOf = (opening) => opening.look ?? defaultLook();
export const frameOf = ({ material, frame }) => WINDOWS[material].frames.find(({ id }) => id === frame);

/** In a curved wall a window is a row of flat panes, so it keeps a straight top there. Its own shape comes back with a straight wall. */
export const shapeIn = (wall, opening) => (opening.type !== 'window' || wall.bend ? 'straight' : lookOf(opening).shape);

const isSize = ({ width, height }, [w, h]) => Math.abs(width - w) < 0.005 && Math.abs(height - h) < 0.005;
/** The size a window gets with another shape: the best one for it, unless you have scaled the window yourself. */
export function sizeFor(opening, shape) {
  const best = (id) => SHAPES.find((s) => s.id === id).size;
  if (!isSize(opening, best(lookOf(opening).shape))) return null;
  const [width, height] = best(shape);
  return { width, height };
}
