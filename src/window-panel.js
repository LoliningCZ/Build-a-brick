// The settings on the right for a window. Built from the lists in window-looks.js.
import { wallOfOpening } from './model.js';
import { createSettingsPanel, swatches } from './settings-panel.js';
import { GLASS, SHAPES, WINDOWS, defaultLook, frameOf, lookOf } from './window-looks.js';
import { glassPicture, shapePicture } from './window-pictures.js';

const TABS = [
  { id: 'shape', title: 'Shape' },
  { id: 'glass', title: 'Glass' },
];

const pictureOf = (address) => `<img class="tall" src="${address}" alt="">`;
const note = (text) => `<p class="note">${text}</p>`;

export function createWindowPanel({ model, commands, onClose }) {
  let wall = null;
  let look = null;

  function tabOf(tab, finish) {
    if (tab === 'glass') return { list: GLASS, icon: (id) => pictureOf(glassPicture(finish, id)), more: finish.shape === 'slit' ? note('An arrow slit is open, so it has no glass.') : '' };
    const frames = swatches('frame', finish.material === 'stone' ? 'Frame stone' : 'Frame wood', WINDOWS[finish.material].frames, frameOf(finish));
    return { list: SHAPES, icon: (id) => pictureOf(shapePicture(finish, id)), more: `${wall.bend ? note('In a curved wall, windows keep a straight top.') : ''}${frames}` };
  }

  return createSettingsPanel({
    panel: document.getElementById('window-panel'),
    title: 'Window',
    materials: WINDOWS,
    tabs: TABS,
    tabOf,
    read: (id) => {
      wall = wallOfOpening(model, id);
      look = lookOf(wall.openings.find((o) => o.id === id));
      return look;
    },
    set: commands.setWindow,
    first: defaultLook,
    adjust: ({ material, shape, glass, frame }, key) => (key === 'material'
      // Another material only changes the frame.
      ? { ...look, material, frame }
      : { material, shape, glass, frame }),
    onClose,
  });
}
