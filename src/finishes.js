// Every look a wall can have, as plain data: material, then shape, type, beams and special finish.
// To add a wood or a stone, add a line here. The settings panel and the builders pick it up.

const SPECIALS = [
  { id: 'none', name: 'Natural', color: '#c9b48c' },
  { id: 'weathered', name: 'Weathered', color: '#9a9890' },
  { id: 'mossy', name: 'Mossy', color: '#7f9a2e' },
  { id: 'vines', name: 'Vines', color: '#44702d' },
  { id: 'icy', name: 'Icy', color: '#7f9aa6' },
  { id: 'cobwebs', name: 'Cobwebs', color: '#d6d4cd' },
];

export const FINISHES = {
  wood: {
    name: 'Wood',
    shapes: [
      { id: 'vertical', name: 'Vertical planks', thickness: 0.2 },
      { id: 'horizontal', name: 'Horizontal planks', thickness: 0.2 },
      { id: 'diagonal', name: 'Diagonal planks', thickness: 0.2 },
      { id: 'chevron', name: 'Chevron', thickness: 0.2 },
      { id: 'battens', name: 'Board and batten', thickness: 0.2 },
      { id: 'clapboard', name: 'Clapboard', thickness: 0.22 },
      { id: 'logs', name: 'Logs', thickness: 0.28 },
      { id: 'shingles', name: 'Shingles', thickness: 0.22 },
      { id: 'scales', name: 'Round shingles', thickness: 0.22 },
      { id: 'wattle', name: 'Woven branches', thickness: 0.2 },
    ],
    // tints are mixed from piece to piece; beam colours the posts and beams.
    // grain is how strong the lines are, flecks adds the dark dashes of birch.
    types: [
      { id: 'oak', name: 'Oak', tints: ['#b98a55', '#c79763', '#ab7d4b', '#bf9059'], beam: '#7a5533', grain: 1 },
      { id: 'dark-oak', name: 'Dark oak', tints: ['#6b472c', '#775033', '#5f3e26', '#70492d'], beam: '#40291a', grain: 1.1 },
      { id: 'acacia', name: 'Acacia', tints: ['#bf6d3c', '#cc7a45', '#ad5f33', '#c4703a'], beam: '#7b3f22', grain: 1.2 },
      { id: 'spruce', name: 'Spruce', tints: ['#94683f', '#a07247', '#875d37', '#9a6c42'], beam: '#59391f', grain: 0.9 },
      { id: 'birch', name: 'Birch', tints: ['#e6d5ae', '#eedfbc', '#dbc99f', '#e9d9b4'], beam: '#b59c70', grain: 0.5, flecks: 1 },
      { id: 'walnut', name: 'Walnut', tints: ['#7d5a45', '#8a6650', '#6f4e3b', '#83604a'], beam: '#493226', grain: 1.4 },
      { id: 'cherry', name: 'Cherry', tints: ['#a4523a', '#b05d43', '#974932', '#aa573d'], beam: '#652d1f', grain: 0.8 },
      { id: 'pine', name: 'Pine', tints: ['#d3a566', '#dcb176', '#c89a5b', '#d7ab6d'], beam: '#94693a', grain: 0.9 },
      { id: 'ash', name: 'Ash', tints: ['#c9b898', '#d3c3a5', '#bdab8a', '#cdbd9e'], beam: '#8b7a5d', grain: 1 },
      { id: 'mahogany', name: 'Mahogany', tints: ['#7a3426', '#853c2d', '#6d2d20', '#803828'], beam: '#4a1c14', grain: 0.9 },
      { id: 'tarred', name: 'Tarred black', tints: ['#2f2a27', '#36302c', '#292422', '#332d2a'], beam: '#1f1b19', grain: 1.2 },
      { id: 'cream', name: 'Cream paint', tints: ['#e9dfc6', '#ece3cc', '#e4d9be', '#e9dfc6'], beam: '#c9bb98', grain: 0.35 },
      { id: 'sage', name: 'Sage paint', tints: ['#8ba383', '#92aa8a', '#849c7c', '#8ba383'], beam: '#5f7559', grain: 0.35 },
      { id: 'blue', name: 'Blue paint', tints: ['#5f7f99', '#6686a0', '#587891', '#5f7f99'], beam: '#3d566b', grain: 0.35 },
      { id: 'barn-red', name: 'Barn red paint', tints: ['#94392c', '#9b3f31', '#8c3428', '#94392c'], beam: '#5f221a', grain: 0.35 },
      { id: 'elderwood', name: 'Elderwood', tints: ['#8fa7a0', '#9cb4ac', '#819a94', '#a6b8ad'], beam: '#4d6664', grain: 1.3 },
    ],
    specials: [SPECIALS[0], { id: 'charred', name: 'Scorched', color: '#a3917b' }, ...SPECIALS.slice(1)],
  },
  stone: {
    name: 'Stone',
    shapes: [
      { id: 'large', name: 'Large blocks', thickness: 0.34 },
      { id: 'small', name: 'Small bricks', thickness: 0.34 },
      { id: 'mixed', name: 'Mixed stones', thickness: 0.34 },
      { id: 'fieldstone', name: 'Round fieldstone', thickness: 0.34 },
      { id: 'rubble', name: 'Natural rubble', thickness: 0.34 },
      { id: 'drystone', name: 'Flat dry stone', thickness: 0.34 },
      { id: 'rustic', name: 'Rough palace blocks', thickness: 0.34 },
      { id: 'herringbone', name: 'Herringbone bricks', thickness: 0.34 },
      { id: 'panels', name: 'Inlaid panels', thickness: 0.34 },
    ],
    // pattern is one of speckled, layered or veined (see materials.js). accent is the inlay of the panels.
    types: [
      { id: 'granite', name: 'Granite', tints: ['#9b9a98', '#a8a6a3', '#8d8c8b', '#a19a95'], mortar: '#6f6b66', pattern: 'speckled' },
      { id: 'limestone', name: 'Limestone', tints: ['#d8ccb0', '#e1d6bc', '#cbbea1', '#d3c5a6'], mortar: '#a89c82', pattern: 'speckled' },
      { id: 'sandstone', name: 'Sandstone', tints: ['#d2a566', '#dbb176', '#c69858', '#d6aa6f'], mortar: '#9c7a4b', pattern: 'layered' },
      { id: 'slate', name: 'Slate', tints: ['#5f6b76', '#6b7782', '#545f69', '#666f7c'], mortar: '#3d444b', pattern: 'layered' },
      { id: 'basalt', name: 'Basalt', tints: ['#4a494d', '#545357', '#403f43', '#4e4b50'], mortar: '#2a292b', pattern: 'speckled' },
      { id: 'marble', name: 'Marble', tints: ['#eceae6', '#f4f2ee', '#e2e0dd', '#efebe5'], mortar: '#b9b5ae', accent: '#4c6a58', pattern: 'veined' },
      { id: 'clay', name: 'Red clay', tints: ['#a9533a', '#b86046', '#984731', '#b1583f'], mortar: '#b3a48f', pattern: 'speckled' },
      { id: 'river', name: 'River stone', tints: ['#b9a888', '#8f8c86', '#cdbb98', '#a38f6f', '#77787a', '#d8cbb0'], mortar: '#a3957a', pattern: 'speckled' },
      { id: 'village', name: 'Village mix', tints: ['#a8957a', '#8d8172', '#b7a68a', '#565c68', '#9b8266', '#a89f92'], mortar: '#b5a88e', pattern: 'speckled' },
      { id: 'honey', name: 'Honey stone', tints: ['#cfae72', '#d9ba80', '#c19f63', '#d4b57c'], mortar: '#b1976a', pattern: 'speckled' },
      { id: 'red-sandstone', name: 'Red sandstone', tints: ['#a8644c', '#b47058', '#9a5842', '#ad6a53'], mortar: '#7e4a39', pattern: 'layered' },
      { id: 'flint', name: 'Flint', tints: ['#3f444a', '#5b6067', '#8b8d8c', '#34383d', '#c9c6bd'], mortar: '#b6ad9b', pattern: 'speckled' },
      { id: 'green-marble', name: 'Green marble', tints: ['#58786a', '#638375', '#4e6d5f', '#5d7e6f'], mortar: '#37493f', accent: '#e6e2d8', pattern: 'veined' },
      { id: 'moonstone', name: 'Moonstone', tints: ['#a9b7d6', '#b8c5e2', '#9aa8ca', '#b5b4dc'], mortar: '#6b7599', pattern: 'veined' },
    ],
    specials: [SPECIALS[0], { id: 'charred', name: 'Scorched', color: '#6b645c' }, ...SPECIALS.slice(1)],
  },
  plaster: {
    name: 'Plaster',
    shapes: [
      { id: 'smooth', name: 'Smooth', thickness: 0.26 },
      { id: 'rough', name: 'Rough', thickness: 0.26 },
      { id: 'swept', name: 'Hand-swept', thickness: 0.26 },
      { id: 'exposed', name: 'Bricks showing', thickness: 0.26 },
    ],
    types: [
      ['white', 'White', '#fbf8f2'], ['ivory', 'Cream', '#e8d9b5'], ['ochre', 'Ochre', '#d4a457'], ['terracotta', 'Terracotta', '#c07a55'],
      ['rose', 'Rose', '#d6a398'], ['mint', 'Mint', '#a9c2a4'], ['sky', 'Sky blue', '#a0b8c6'], ['clay-grey', 'Clay', '#a9977f'],
    ].map(([id, name, tint]) => ({ id, name, tints: [tint, tint, tint] })),
    specials: [SPECIALS[0], { id: 'charred', name: 'Scorched', color: '#6b645c' }, ...SPECIALS.slice(1)],
  },
};

/** Timber patterns that can go over any wall. They are drawn in beams.js. */
export const BEAMS = [
  { id: 'none', name: 'None' },
  { id: 'weaver', name: "Weavers' house" },
  { id: 'studs', name: 'Close posts' },
  { id: 'square', name: 'Squares' },
  { id: 'braced', name: 'Slanted braces' },
  { id: 'crosses', name: 'Crosses' },
  { id: 'arched', name: 'Arched braces' },
  { id: 'chevron', name: 'Chevron' },
  { id: 'diamonds', name: 'Diamonds' },
  { id: 'lattice', name: 'Lattice' },
  { id: 'fan', name: 'Fans' },
  { id: 'curved', name: 'Curved diamonds' },
];

/** How strong a special finish is: 0 is nothing, 1 is the usual look and 2 the most. finish.amount goes from 0 to 1. */
export const strength = ({ amount = 0.5 }) => amount * 2;

/** On a weathered wall, some planks or stones have lost part of their colour on the outside. chance goes from 0 to 1. */
export function fade(tint, finish, chance) {
  const much = strength(finish);
  if (finish.special !== 'weathered' || chance > 0.6 * much) return tint;
  const parts = [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16));
  const grey = (parts[0] + parts[1] + parts[2]) / 3 + 22;
  const amount = Math.min(0.92, (0.35 + (chance / much) * 0.75) * Math.min(1.3, much));
  const outside = `#${parts.map((v) => Math.min(255, Math.round(v + (grey - v) * amount)).toString(16).padStart(2, '0')).join('')}`;
  return { outside, inside: tint };
}

/** The first shape and type of a material. Plaster starts with beams, because that is how it is best known. */
export function defaultFinish(material) {
  const { shapes, types } = FINISHES[material];
  return { material, shape: shapes[0].id, type: types[0].id, beams: material === 'plaster' ? 'weaver' : 'none', beamWood: 'tarred', special: 'none', amount: 0.5 };
}

/** Looks up the full descriptions behind a finish. */
export function describe(finish) {
  const options = FINISHES[finish.material];
  return {
    shape: options.shapes.find((s) => s.id === finish.shape),
    type: options.types.find((t) => t.id === finish.type),
  };
}
