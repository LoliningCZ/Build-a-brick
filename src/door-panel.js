// The settings on the right for a door. Built from the lists in door-looks.js.
import { BODIES, DETAILS, DOORS, DOOR_SHAPES, HANDLES, HINGES, LIGHTS, METALS, ONLY_GLASS, defaultDoor, doorLookOf, sidesOf } from './door-looks.js';
import { choicePicture } from './door-pictures.js';
import { FINISHES } from './finishes.js';
import { wallOfOpening } from './model.js';
import { createSettingsPanel, pictures, swatches } from './settings-panel.js';
import { GLASS } from './window-looks.js';
import { glassPicture } from './window-pictures.js';

const TABS = [
  { id: 'shape', title: 'Shape' },
  { id: 'body', title: 'Door' },
  { id: 'light', title: 'Glass' },
  { id: 'hinge', title: 'Iron' },
];

const NONE = { id: 'none', name: 'None' };
const pictureOf = (address) => `<img class="tall" src="${address}" alt="">`;
const note = (text) => `<p class="note">${text}</p>`;

export function createDoorPanel({ model, commands, onClose }) {
  let door = null;
  let look = null;

  function tabOf(tab, finish) {
    const icon = (key) => (id) => pictureOf(choicePicture(finish, key, id));
    if (tab === 'body') {
      const hidden = ONLY_GLASS.includes(finish.light) ? note('This door is all glass, so only its colour shows.') : '';
      return { list: BODIES, icon: icon('body'), more: hidden + swatches('paint', 'Door colour', FINISHES.wood.types, FINISHES.wood.types.find(({ id }) => id === finish.paint)) };
    }
    if (tab === 'light') {
      const { kind } = LIGHTS.find(({ id }) => id === finish.light);
      const narrow = finish.light === 'sides' && !sidesOf(finish, door.width)
        ? note(finish.shape === 'round' ? 'A burrow has no room for side windows.' : 'Make the door wider to see its side windows.') : '';
      return { list: LIGHTS, icon: icon('light'), more: narrow + (kind ? pictures('glass', 'Kind of glass', GLASS, (id) => pictureOf(glassPicture(finish, id)), finish.glass) : '') };
    }
    if (tab === 'hinge') {
      return {
        list: HINGES,
        icon: icon('hinge'),
        more: [
          swatches('metal', 'Metal', METALS, METALS.find(({ id }) => id === finish.metal)),
          pictures('handle', 'Handle and knocker', [NONE, ...HANDLES], icon('handle'), finish.handle),
          pictures('details', 'Details', [NONE, ...DETAILS], icon('details'), finish.details),
        ].join(''),
      };
    }
    return { list: DOOR_SHAPES, icon: icon('shape'), more: swatches('frame', finish.material === 'stone' ? 'Frame stone' : 'Frame wood', DOORS[finish.material].frames, DOORS[finish.material].frames.find(({ id }) => id === finish.frame)) };
  }

  return createSettingsPanel({
    panel: document.getElementById('door-panel'),
    title: 'Door',
    materials: DOORS,
    tabs: TABS,
    tabOf,
    read: (id) => {
      door = wallOfOpening(model, id).openings.find((o) => o.id === id);
      look = doorLookOf(door);
      return look;
    },
    set: commands.setDoor,
    first: defaultDoor,
    // The panel adds what only walls and floors have. Another material only changes the frame.
    adjust: ({ special, amount, ...next }, key) => {
      if (key === 'material') return { ...look, material: next.material, frame: next.frame };
      // Every place starts with the glass that suits it.
      return key === 'light' ? { ...next, glass: LIGHTS.find(({ id }) => id === next.light).kind ?? next.glass } : next;
    },
    onClose,
  });
}
