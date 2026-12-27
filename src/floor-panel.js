// The settings on the right for a floor. Built from the lists in floor-finishes.js.
import { FINISHES } from './finishes.js';
import { BORDERS, FLOORS, borderMaterial, defaultFloor, describeFloor } from './floor-finishes.js';
import { findFloor } from './floor-plan.js';
import { borderPicture, floorPicture } from './floor-pictures.js';
import { createSettingsPanel, swatches } from './settings-panel.js';

const TABS = [
  { id: 'shape', title: 'Shape' },
  { id: 'type', title: 'Type' },
  { id: 'border', title: 'Border' },
  { id: 'special', title: 'Special' },
];

const pictureOf = (address) => `<img src="${address}" alt="">`;

/** The look a floor gets when you choose this shape. */
function withShape(finish, id) {
  const shape = FLOORS[finish.material].shapes.find((s) => s.id === id);
  const { specials } = describeFloor({ ...finish, shape: id });
  return {
    ...finish,
    shape: id,
    type: shape.best ?? finish.type,
    turn: finish.turn < (shape.turns ?? 1) ? finish.turn : 0,
    border: shape.grass ? 'none' : finish.border,
    special: specials.some((s) => s.id === finish.special) ? finish.special : 'none',
  };
}

function directions({ turns = 1 }, turn) {
  if (turns < 2) return '';
  const names = ['Along the longest wall', 'Slanted', 'Across', 'Slanted the other way'];
  const arrow = (i) => `<button data-key="turn" data-value="${i}" aria-pressed="${i === turn}" aria-label="${names[i]}" title="${names[i]}"><svg viewBox="0 0 24 24"><path transform="rotate(${-45 * i} 12 12)" d="M3 12h18M17 8l4 4-4 4" /></svg></button>`;
  return `<div class="direction" role="group" aria-label="Direction"><span>Direction</span>${Array.from({ length: turns }, (_, i) => arrow(i)).join('')}</div>`;
}

const note = (text) => ({ list: [], more: `<p class="note">${text}</p>` });

function tabOf(tab, finish) {
  const { shapes, types } = FLOORS[finish.material];
  const { shape, type, second, borderType, specials } = describeFloor(finish);
  if (tab === 'shape') return { list: shapes, icon: (id) => pictureOf(floorPicture(withShape(finish, id))), more: directions(shape, finish.turn) };
  if (shape.grass) return note('A meadow takes its grass and flowers from the land around the building.');
  if (tab === 'type') return { list: types, more: second ? swatches('second', 'Second colour', types, second) : '' };
  if (tab === 'special') return { list: specials.map((o) => (o.id === 'none' ? { ...o, color: type.tints[0] } : o)) };
  const made = borderMaterial(finish.material);
  const more = finish.border === 'none' ? '' : swatches('borderType', made === 'wood' ? 'Border wood' : 'Border stone', FINISHES[made].types, borderType);
  return { list: BORDERS, icon: (id) => pictureOf(borderPicture({ ...finish, border: id })), more };
}

export const createFloorPanel = ({ model, commands, onClose }) => createSettingsPanel({
  panel: document.getElementById('floor-panel'),
  title: 'Floor',
  materials: FLOORS,
  tabs: TABS,
  tabOf,
  read: (id) => findFloor(model, id).finish,
  set: commands.setFloor,
  tryOut: commands.tryFloor,
  keep: commands.keepFinish,
  first: defaultFloor,
  adjust: (finish, key, value) => {
    if (key === 'turn') return { ...finish, turn: Number(value) };
    if (key === 'shape') return withShape(finish, value);
    // Another material may not have the same special finish.
    return key === 'material' ? { ...withShape(finish, finish.shape), type: finish.type } : finish;
  },
  onClose,
});
