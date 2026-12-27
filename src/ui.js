// The left panel, the add menu, the hint line and the keyboard shortcuts.
import { doorKind } from './doors.js';
import { createFloorPanel } from './floor-panel.js';
import { createWallPanel } from './wall-panel.js';
import { touchesOn } from './joints.js';
import { findSpot } from './openings.js';

export function createUi({ model, commands, getPlacement, goHome }) {
  const $ = (id) => document.getElementById(id);
  const [add, menu, undo, redo, remove, hint] = ['add', 'add-menu', 'undo', 'redo', 'remove', 'hint'].map($);

  const wallPanel = createWallPanel({ model, commands, onClose: () => getPlacement().cancel() });

  const floorPanel = createFloorPanel({ model, commands, onClose: () => getPlacement().cancel() });

  function toggleMenu(open) {
    menu.hidden = !open;
    add.setAttribute('aria-expanded', String(open));
  }

  add.addEventListener('click', () => {
    const busy = getPlacement().state.placing !== null;
    getPlacement().cancel();
    toggleMenu(!busy && menu.hidden);
  });
  for (const choice of menu.querySelectorAll('[data-type]')) {
    choice.addEventListener('click', () => {
      toggleMenu(false);
      getPlacement().startPlacing(choice.dataset.type);
      choice.blur();
    });
  }
  $('cut-start').addEventListener('click', () => getPlacement().startCut());
  $('cut-stop').addEventListener('click', () => getPlacement().stopCut());
  $('cut-done').addEventListener('click', () => getPlacement().finishCut());
  $('home').addEventListener('click', goHome);
  undo.addEventListener('click', () => commands.undo());
  redo.addEventListener('click', () => commands.redo());
  remove.addEventListener('click', () => getPlacement().removeSelected());
  $('scene').addEventListener('pointerdown', () => toggleMenu(false));

  addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'escape') {
      toggleMenu(false);
      if (getPlacement().state.cut) getPlacement().stopCut();
      else getPlacement().cancel();
    } else if (key === 'enter' && getPlacement().state.cut && event.target.tagName !== 'BUTTON') {
      getPlacement().finishCut();
    } else if (key === 'delete' || key === 'backspace') {
      getPlacement().removeSelected();
    } else if ((event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y')) {
      event.preventDefault();
      if (key === 'y' || event.shiftKey) commands.redo();
      else commands.undo();
    }
  });

  // What to press depends on whether you play with a finger or a mouse.
  let touch = matchMedia('(pointer: coarse)').matches;
  addEventListener('pointerdown', ({ pointerType }) => { touch = pointerType === 'touch'; }, { capture: true });
  const stop = () => (touch ? 'Tap the cross' : 'Press Esc');
  const removeIt = () => (touch ? 'Tap the bin' : 'Press Delete');

  const PROBLEMS = {
    short: 'Drag a little further to make a wall.',
    far: 'That is too far from the building.',
    overlap: 'There is already a wall there.',
    opening: 'A door or window is in the way there.',
    bend: 'It cannot bend further around its doors and windows.',
    openings: 'Its doors and windows would no longer fit.',
  };
  const roomFor = (type) => model.walls.some((wall) => findSpot(wall, type, wall.length / 2, wall.height / 2, { touches: touchesOn(wall, model.walls) }));

  function hintFor({ placing, selectedId, dragging, selectedWallId, selectedFloorId, start, held, drawing, corner, cut, pieces }) {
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
    if (start) {
      if (held?.wallId) return 'Let go to change this wall, or drag to build on to it.';
      if (held?.floorId) return 'Let go to change this floor, or drag to build a wall here.';
      return 'Keep holding, then drag to build a wall.';
    }
    if (cut) return `Slide the two markers around the part to take out. ${touch ? 'Tap the tick' : 'Press Enter'} to cut.`;
    if (pieces !== null) return ['The wall is gone.', 'Cut. Hold the wall to change it.', 'Two walls now. Hold either one to change it.'][pieces];
    if (placing) {
      if (!model.walls.length) return `Build a wall first, then put the ${placing} in it. ${stop()} to stop.`;
      if (!roomFor(placing)) return `There is no room left for another ${placing}. ${stop()} to stop.`;
      return `${touch ? 'Tap' : 'Click'} a wall to place the ${placing}. ${stop()} to stop.`;
    }
    if (selectedId) return `Drag to move it. Drag a dot to scale it. ${removeIt()} to remove it.`;
    if (selectedWallId) return `Drag an end to reshape the room, or the middle to bend the wall. ${touch ? 'Tap' : 'Click'} the scissors to cut a piece out.`;
    if (selectedFloorId && getPlacement().hasGap(selectedFloorId)) return `Choose how this floor looks. ${removeIt()} to remove it.`;
    if (selectedFloorId) return `Choose how this floor looks. ${touch ? 'Tap' : 'Click'} outside it when you are done.`;
    if (!model.walls.length) return 'Hold the grass, then drag to build a wall.';
    if (!model.walls.some((wall) => wall.openings.length)) return 'Hold the grass, then drag to build a wall. Press + to add a door or a window.';
    if (model.floors.some((f) => !f.open)) return 'Hold the grass and drag to build. Hold a wall, floor, door or window to change it.';
    return 'Hold the grass and drag to build. Hold a wall, door or window to change it.';
  }

  return {
    update(state) {
      undo.disabled = !commands.canUndo();
      redo.disabled = !commands.canRedo();
      remove.disabled = state.cut !== null || (!state.selectedId && !state.selectedWallId && !getPlacement().hasGap(state.selectedFloorId));
      wallPanel.update(state.cut ? null : state.selectedWallId);
      floorPanel.update(state.selectedFloorId);
      // While you place something, the plus is the way to stop.
      const busy = state.placing !== null;
      add.classList.toggle('stop', busy);
      add.setAttribute('aria-label', busy ? 'Stop' : 'Add');
      add.title = busy ? 'Stop (Esc)' : 'Add';
      hint.textContent = hintFor(state);
    },
  };
}
