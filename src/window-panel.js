// The settings on the right for a window. Built from the lists in window-looks.js.
import { wallOfOpening } from './model.js';
import { FINISHES } from './finishes.js';
import { createSettingsPanel, pictures, swatches, words } from './settings-panel.js';
import { EXTRAS, GLASS, OPENS, PATTERNS, SHAPES, SHUTTERS, WINDOWS, defaultLook, frameOf, lookOf, paintOf, patternOf } from './window-looks.js';
import { builtPicture, glassPicture, shapePicture } from './window-pictures.js';

const TABS = [
  { id: 'shape', title: 'Shape' },
  { id: 'glass', title: 'Glass' },
  { id: 'shutters', title: 'Shutters' },
  { id: 'extras', title: 'Extras' },
];

const pictureOf = (address) => `<img class="tall" src="${address}" alt="">`;
const note = (text) => `<p class="note">${text}</p>`;

export function createWindowPanel({ model, commands, onClose }) {
  let wall = null;
  let look = null;

  function tabOf(tab, finish) {
    if (tab === 'glass') return { list: GLASS, icon: (id) => pictureOf(glassPicture(finish, id)), more: finish.shape === 'slit' ? note('An arrow slit is open, so it has no glass.') : '' };
    if (tab === 'shutters') {
      const more = [
        ...(wall.bend && finish.shutters === 'sliding' ? [note('A rail needs a straight wall, so here they hang as a pair.')] : []),
        ...(finish.shutters === 'none' ? [] : [swatches('paint', 'Shutter colour', FINISHES.wood.types, paintOf(finish))]),
      ];
      return { list: SHUTTERS, icon: (id) => pictureOf(builtPicture(finish, 'shutters', id)), more: more.join('') };
    }
    if (tab === 'extras') return { list: [{ id: 'none', name: 'None' }, ...EXTRAS], icon: (id) => pictureOf(builtPicture(finish, 'extras', id)), more: finish.shape === 'slit' ? '' : words('opens', 'How it opens', OPENS, finish.opens) };
    const patterns = wall.bend ? [] : PATTERNS.filter((p) => p.for.includes(finish.shape));
    const inside = patterns.length ? pictures('pattern', 'Pattern inside', patterns, (id) => pictureOf(builtPicture(finish, 'pattern', id)), patternOf(finish, finish.shape)) : '';
    const frames = swatches('frame', finish.material === 'stone' ? 'Frame stone' : 'Frame wood', WINDOWS[finish.material].frames, frameOf(finish));
    return { list: SHAPES, icon: (id) => pictureOf(shapePicture(finish, id)), more: `${wall.bend ? note('In a curved wall, windows keep a straight top.') : ''}${frames}${inside}` };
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
    // The panel adds what only walls and floors have. Another material only changes the frame.
    adjust: ({ special, amount, ...next }, key) => (key === 'material' ? { ...look, material: next.material, frame: next.frame } : next),
    onClose,
  });
}
