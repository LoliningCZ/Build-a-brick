// The left panel, the add menu, the hint line and the keyboard shortcuts.
import { doorKind } from './doors.js';
import { createWallPanel } from './wall-panel.js';
import { touchesOn } from './joints.js';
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
    const drawing = getPlacement().state.placing === 'wall';
    getPlacement().cancel();
    toggleMenu(!drawing && menu.hidden);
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

  const PROBLEMS = {
    short: 'Drag a little further to make a wall.',
    far: 'That is too far from the building.',
    overlap: 'There is already a wall there.',
    opening: 'A door or window is in the way there.',
    bend: 'It cannot bend further around its doors and windows.',
    openings: 'Its doors and windows would no longer fit.',
  };
  const roomFor = (type) => model.walls.some((wall) => findSpot(wall, type, wall.length / 2, wall.height / 2, { touches: touchesOn(wall, model.walls) }));

  function hintFor({ placing, selectedId, dragging, selectedWallId, start, drawing, corner }) {
    if (dragging?.edges && dragging.rect) {
      const { width, height } = dragging.rect;
      const name = dragging.type === 'door' ? doorKind(width) : 'window';
      return `${name[0].toUpperCase()}${name.slice(1)}, ${width.toFixed(2)} × ${height.toFixed(2)} m`;
    }
    if (corner) return PROBLEMS[corner.problem] ?? 'Let go to keep this shape.';
    if (drawing) {
      if (drawing.problem) return PROBLEMS[drawing.problem];
      if (drawing.closes) return 'The walls close a room, so it gets a floor.';
      if (drawing.like) return 'Connected. The new wall takes over the look of this one.';
      return 'Let go to build the wall.';
    }
    if (placing === 'wall') {
      return start?.joined ? 'Drag from here to build on to this wall.' : 'Drag to draw a wall. Let go to build it. Press Esc when you are done.';
    }
    if (placing) {
      if (!model.walls.length) return `Build a wall first, then put the ${placing} in it. Press Esc to stop.`;
      if (!roomFor(placing)) return `There is no room left for another ${placing}. Press Esc to stop.`;
      return `Click a wall to place the ${placing}. Press Esc to stop.`;
    }
    if (selectedId) return 'Drag to move it. Drag a dot to scale it. Press Delete to remove it.';
    if (selectedWallId) return 'Drag an end to reshape the room, or the middle to bend the wall. Press Delete to remove it.';
    if (!model.walls.length) return 'Press + to build a wall.';
    if (!model.walls.some((wall) => wall.openings.length)) return 'Press + to add a wall, a door or a window. Hold a wall to change it.';
    return 'Tap a door or window to open it. Hold it, or a wall, to change it.';
  }

  return {
    update(state) {
      undo.disabled = !commands.canUndo();
      redo.disabled = !commands.canRedo();
      remove.disabled = !state.selectedId && !state.selectedWallId;
      wallPanel.update(state.selectedWallId);
      // While you draw walls, the plus is the way to stop.
      const drawing = state.placing === 'wall';
      add.classList.toggle('stop', drawing);
      add.setAttribute('aria-label', drawing ? 'Stop building walls' : 'Add');
      add.title = drawing ? 'Stop building walls (Esc)' : 'Add';
      hint.textContent = hintFor(state);
    },
  };
}
