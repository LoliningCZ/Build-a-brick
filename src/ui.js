// The left panel, the add menu, the hint line and the keyboard shortcuts.
import { doorKind } from './doors.js';
import { createWallPanel } from './wall-panel.js';
import { findSpot } from './openings.js';

export function createUi({ model, commands, getPlacement, goHome }) {
  const $ = (id) => document.getElementById(id);
  const [add, menu, undo, redo, remove, hint] = ['add', 'add-menu', 'undo', 'redo', 'remove', 'hint'].map($);

  const wallPanel = createWallPanel({ model, commands, onClose: () => getPlacement().cancel() });

  function toggleMenu(open) {
    menu.hidden = !open;
    add.setAttribute('aria-expanded', String(open));
  }

  add.addEventListener('click', () => {
    getPlacement().cancel();
    toggleMenu(menu.hidden);
  });
  for (const choice of menu.querySelectorAll('[data-type]')) {
    choice.addEventListener('click', () => {
      toggleMenu(false);
      getPlacement().startPlacing(choice.dataset.type);
      choice.blur();
    });
  }
  $('home').addEventListener('click', goHome);
  undo.addEventListener('click', () => commands.undo());
  redo.addEventListener('click', () => commands.redo());
  remove.addEventListener('click', () => getPlacement().removeSelected());
  $('scene').addEventListener('pointerdown', () => toggleMenu(false));

  addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'escape') {
      toggleMenu(false);
      getPlacement().cancel();
    } else if (key === 'delete' || key === 'backspace') {
      getPlacement().removeSelected();
    } else if ((event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y')) {
      event.preventDefault();
      if (key === 'y' || event.shiftKey) commands.redo();
      else commands.undo();
    }
  });

  function hintFor({ placing, selectedId, dragging, wallSelected }) {
    if (dragging?.edges && dragging.rect) {
      const { width, height } = dragging.rect;
      const name = dragging.type === 'door' ? doorKind(width) : 'window';
      return `${name[0].toUpperCase()}${name.slice(1)}, ${width.toFixed(2)} × ${height.toFixed(2)} m`;
    }
    if (placing) {
      const { length, height } = model.wall;
      if (!findSpot(model.wall, placing, length / 2, height / 2)) return `There is no room left for another ${placing}. Press Esc to stop.`;
      return `Click the wall to place the ${placing}. Press Esc to stop.`;
    }
    if (selectedId) return 'Drag to move it. Drag a dot to scale it. Press Delete to remove it.';
    if (wallSelected) return '';
    if (!model.wall.openings.length) return 'Press + to add a door or a window. Hold the wall to change what it is made of.';
    return 'Tap a door or window to open it. Hold it, or the wall, to change it.';
  }

  return {
    update(state) {
      undo.disabled = !commands.canUndo();
      redo.disabled = !commands.canRedo();
      remove.disabled = !state.selectedId;
      wallPanel.update(state.wallSelected);
      hint.textContent = hintFor(state);
    },
  };
}
