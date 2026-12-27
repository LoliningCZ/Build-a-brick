// Every look a floor can have, as plain data: material, then shape, type, border and special finish.
// To add a colour of tiles or a kind of earth, add a line here. The patterns are drawn in floor-patterns.js.
import { FINISHES } from './finishes.js';

const SPECIALS = [
  { id: 'none', name: 'Natural', color: '#c9b48c' },
  { id: 'cracked', name: 'Cracked', color: '#6d6358' },
  { id: 'dusty', name: 'Dusty', color: '#c4b79f' },
  { id: 'mossy', name: 'Mossy', color: '#7f9a2e' },
];
const only = (...ids) => SPECIALS.filter(({ id }) => id === 'none' || ids.includes(id));

/**
 * turns is in how many directions a pattern can lie. two means it has a second colour to choose, and
 * second is the one it starts with, if that is not simply the best contrast.
 */
export const FLOORS = {
  wood: {
    name: 'Wood',
    shapes: [
      { id: 'boards', name: 'Long boards', turns: 4 },
      { id: 'wide', name: 'Wide old boards', turns: 4 },
      { id: 'diagonal', name: 'Diagonal boards', turns: 2 },
      { id: 'rounds', name: 'Log slices' },
    ],
    types: FINISHES.wood.types,
    specials: SPECIALS,
  },
  parquet: {
    name: 'Parquet',
    shapes: [
      { id: 'herringbone', name: 'Herringbone', turns: 4 },
      { id: 'double', name: 'Double herringbone', turns: 4 },
      { id: 'chevron', name: 'Chevron', turns: 4 },
      { id: 'basket', name: 'Basket weave', turns: 2 },
      { id: 'bond', name: 'Brick pattern', turns: 4 },
      { id: 'checker', name: 'Checkerboard', turns: 2, two: true },
      { id: 'versailles', name: 'Versailles panels', turns: 2 },
      { id: 'chantilly', name: 'Chantilly panels', turns: 2 },
    ],
    types: FINISHES.wood.types,
    specials: SPECIALS,
  },
  stone: {
    name: 'Stone',
    shapes: [
      { id: 'flags', name: 'Flagstones', turns: 4 },
      { id: 'slabs', name: 'Square slabs', turns: 2 },
      { id: 'diamond', name: 'Diagonal slabs', turns: 2 },
      { id: 'chequer', name: 'Two-colour chequers', turns: 2, two: true },
      { id: 'crazy', name: 'Natural paving' },
      { id: 'cobbles', name: 'Cobbles' },
      { id: 'pebbles', name: 'Pebble mosaic', turns: 2, two: true },
      { id: 'bricks', name: 'Bricks', turns: 4 },
      { id: 'brick-herringbone', name: 'Herringbone bricks', turns: 4 },
      { id: 'brick-basket', name: 'Basket weave bricks', turns: 2 },
      { id: 'rosette', name: 'Inlaid rosette', turns: 2, two: true, second: 'honey' },
    ],
    types: FINISHES.stone.types,
    specials: SPECIALS,
  },
  tile: {
    name: 'Tile',
    shapes: [
      { id: 'tiles', name: 'Clay squares', turns: 2 },
      { id: 'hexagon', name: 'Hexagons', turns: 4 },
      { id: 'octagon', name: 'Octagon and dot', turns: 2 },
      { id: 'star', name: 'Star and cross', turns: 2 },
      { id: 'inlaid', name: 'Medieval inlaid', turns: 2 },
      { id: 'mosaic', name: 'Small mosaic', turns: 2 },
      { id: 'scales', name: 'Fish scales', turns: 4 },
    ],
    // The main colour, the one between or inlaid, and two more for the mosaic.
    types: [
      ['terracotta', 'Terracotta', ['#b5623f', '#a85636', '#c06d48', '#9d4f33'], ['#e5cf98'], ['#7a3a28'], ['#d9a066']],
      ['medieval', 'Medieval red', ['#8f3f28', '#9b4830', '#843822'], ['#e5cf98'], ['#4a2a22'], ['#c79a4c']],
      ['ivory', 'Ivory and blue', ['#ebe2cf', '#e2d8c2', '#e6dcc6'], ['#2f4c63', '#355468'], ['#a84b33'], ['#c79a4c']],
      ['teal', 'Teal and gold', ['#2f6f78', '#357a82', '#2a656e'], ['#e4c885', '#dcbd77'], ['#eadfc4'], ['#a85636']],
      ['cobalt', 'Cobalt and white', ['#2c4f8c', '#34599a', '#26467d'], ['#eef0ee', '#e4e8e8'], ['#7fa3c9'], ['#d9b04c']],
      ['sea', 'Sea green', ['#3e7a6c', '#4a8a78', '#356a5e', '#5a9a86'], ['#e9e3cd'], ['#24443f'], ['#c9a659']],
      ['mustard', 'Mustard', ['#c9953a', '#d3a148', '#bd8a31'], ['#5b3a26'], ['#efe2c0'], ['#7a8a4a']],
      ['olive', 'Olive', ['#77813f', '#828c49', '#6b7437'], ['#e8dcb8'], ['#3f4526'], ['#b5623f']],
      ['rose', 'Rose', ['#c98d82', '#d39a8f', '#bd8076'], ['#f1e6d8'], ['#7d4a48'], ['#8fa08a']],
      ['black', 'Black and white', ['#2f3034', '#38393e', '#28292c'], ['#ece9e2', '#e2dfd8'], ['#8a8780'], ['#a84b33']],
      ['white', 'White and black', ['#ece9e2', '#e2dfd8', '#f2efe9'], ['#2f3034', '#38393e'], ['#8a8780'], ['#a84b33']],
      ['moon', 'Moonlight', ['#8f9fc8', '#9dacd2', '#8292bd'], ['#e8ecf6'], ['#4a5585'], ['#c9b8e0']],
    ].map(([id, name, ...colours]) => ({ id, name, tints: [colours[0][0], colours[0][1], colours[1][0]], colours })),
    specials: SPECIALS,
  },
  earth: {
    name: 'Earth',
    // best is the kind of earth that suits a shape. It is chosen along with it.
    shapes: [
      { id: 'packed', name: 'Packed earth', best: 'loam' },
      { id: 'straw', name: 'Straw', best: 'loam', specials: only('dusty') },
      { id: 'sand', name: 'Sand', best: 'golden', specials: only('mossy') },
      { id: 'gravel', name: 'Gravel', best: 'grey', specials: only('dusty', 'mossy') },
      { id: 'leaves', name: 'Forest floor', best: 'humus', specials: only('mossy') },
      { id: 'meadow', name: 'Meadow', best: 'loam', specials: only(), grass: true },
    ],
    types: [
      { id: 'loam', name: 'Brown', tints: ['#8b6c4a', '#97774f', '#7d6144'] },
      { id: 'humus', name: 'Dark', tints: ['#5d4a35', '#68543d', '#51402d'] },
      { id: 'red', name: 'Red clay', tints: ['#9c5a3c', '#a86546', '#8d4f34'] },
      { id: 'golden', name: 'Golden', tints: ['#d9bf8d', '#e3cb9c', '#ccb07c'] },
      { id: 'grey', name: 'Grey', tints: ['#8d8475', '#9b9283', '#7e7668'] },
      { id: 'chalk', name: 'Chalk white', tints: ['#cfc8b8', '#dcd6c8', '#c1b9a7'] },
    ],
    specials: SPECIALS,
  },
};

export const BORDERS = [
  { id: 'none', name: 'None' },
  { id: 'plain', name: 'Plain frame' },
  { id: 'line', name: 'Inlaid line' },
  { id: 'chequer', name: 'Chequered' },
];

const isWood = (material) => material === 'wood' || material === 'parquet';
/** What the border can be made of: wood around wood, and stone around everything else. */
export const borderMaterial = (material) => (isWood(material) ? 'wood' : 'stone');

export const defaultFloor = (material = 'wood') => {
  const [shape] = FLOORS[material].shapes;
  return {
    material, shape: shape.id, type: shape.best ?? FLOORS[material].types[0].id, second: null, turn: 0,
    border: 'none', borderType: isWood(material) ? 'walnut' : 'slate', special: 'none', amount: 0.5,
  };
};

const brightness = (tint) => [1, 3, 5].reduce((sum, i, k) => sum + parseInt(tint.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][k], 0) / 255;

/** Looks up the full descriptions behind a floor. second is null for a pattern with one colour. */
export function describeFloor(finish) {
  const { shapes, types, specials } = FLOORS[finish.material];
  const shape = shapes.find((s) => s.id === finish.shape);
  const type = types.find((t) => t.id === finish.type);
  const contrast = () => {
    const dark = brightness(type.tints[0]) < 0.5;
    return isWood(finish.material) ? (dark ? 'birch' : 'dark-oak') : dark ? 'marble' : 'basalt';
  };
  const second = shape.two ? types.find((t) => t.id === (finish.second ?? shape.second ?? contrast())) : null;
  const borderType = FINISHES[borderMaterial(finish.material)].types.find((t) => t.id === finish.borderType);
  return { shape, type, second, borderType, specials: shape.specials ?? specials };
}

/** The colours for each part of a pattern: the main one, the second one, and two accents. */
export function paletteOf(finish) {
  const { type, second } = describeFloor(finish);
  return type.colours ?? [type.tints, second?.tints ?? type.tints, ['#7a2f2b', '#863733'], ['#41644f', '#4a6f59']];
}

/** A light line in a dark border, or a dark one in a light border. */
export const contrastTo = (tint) => (brightness(tint) < 0.55 ? '#e2cf9f' : '#3f2718');
