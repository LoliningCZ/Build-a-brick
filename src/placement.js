// Mouse and touch. A tap opens or closes a door or window; holding it selects it, and a selected one
// can be moved, or scaled by its dots. Holding the wall opens its settings. Also places new ones.
import { findSpot, resizeSpot } from './openings.js';

const CLICK_DISTANCE = 6;
const HOLD_TIME = 380;

export function createPlacement({ canvas, model, commands, view, onUpdate }) {
  const state = { placing: null, preview: null, selectedId: null, wallSelected: false, dragging: null };
  let pressed = null;

  const find = (id) => model.wall.openings.find((o) => o.id === id);

  /** The wall as it should look right now, including anything not yet placed. */
  function visibleWall() {
    const { wall } = model;
    if (state.dragging?.rect) {
      const { id, rect } = state.dragging;
      return { ...wall, openings: wall.openings.map((o) => (o.id === id ? { ...o, ...rect } : o)) };
    }
    if (state.placing && state.preview) {
      return { ...wall, openings: [...wall.openings, { id: 'preview', type: state.placing, ...state.preview }] };
    }
    return wall;
  }

  function refresh() {
    if (!find(state.selectedId)) state.selectedId = null;
    const wall = visibleWall();
    const markedId = state.placing ? 'preview' : state.selectedId;
    view.showWall(wall, {
      marked: wall.openings.find((o) => o.id === markedId),
      scalable: !state.placing,
      wallMarked: state.wallSelected,
    });
    onUpdate(state);
  }

  function startPlacing(type) {
    Object.assign(state, { placing: type, preview: null, selectedId: null, wallSelected: false });
    refresh();
  }

  function release() {
    clearTimeout(pressed?.holdTimer);
    pressed = null;
    state.dragging = null;
    view.controls.enabled = true;
  }

  function cancel() {
    release();
    Object.assign(state, { placing: null, preview: null, selectedId: null, wallSelected: false });
    canvas.style.cursor = '';
    refresh();
  }

  function updatePreview(point) {
    const next = point && findSpot(model.wall, state.placing, point.x, point.y);
    const same = next === state.preview || (next && state.preview && next.x === state.preview.x && next.y === state.preview.y);
    if (same) return;
    state.preview = next;
    refresh();
  }

  /** Starts moving an opening, or scaling it when edges are given. */
  function startDragging(opening, event, edges = null) {
    const point = view.planePoint(event, model.wall);
    if (!point) return;
    // Remember the distance to the grabbed spot, so nothing jumps when the drag starts.
    const { x, y, width, height } = opening;
    const from = edges
      ? { x: edges.left ? x : x + width, y: edges.bottom ? y : y + height }
      : { x: x + width / 2, y: y + height / 2 };
    state.selectedId = opening.id;
    state.wallSelected = false;
    state.dragging = { id: opening.id, type: opening.type, edges, grabX: point.x - from.x, grabY: point.y - from.y, target: null, rect: null };
    view.controls.enabled = false;
    canvas.style.cursor = edges ? view.handles.cursorFor(edges) : 'grabbing';
    refresh();
  }

  /** Runs an action when the current press stays in place long enough. */
  function hold(action) {
    const press = pressed;
    press.holdTimer = setTimeout(() => {
      if (press.moved || pressed !== press) return;
      press.held = true;
      navigator.vibrate?.(15);
      action();
    }, HOLD_TIME);
  }

  function selectWall() {
    Object.assign(state, { selectedId: null, wallSelected: true });
    refresh();
  }

  function drag(event) {
    const { dragging } = state;
    const point = view.planePoint(event, model.wall);
    if (!point) return;
    const opening = find(dragging.id);
    const target = { x: point.x - dragging.grabX, y: point.y - dragging.grabY };
    dragging.target = target;
    dragging.rect = dragging.edges
      ? resizeSpot(model.wall, opening, dragging.edges, target.x, target.y)
      : findSpot(model.wall, dragging.type, target.x, target.y, { ignoreId: dragging.id, size: opening });
    refresh();
  }

  // Runs before the camera controls see the event, so a drag on a selected opening does not turn the view.
  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) {
      // A second finger means zooming, not holding.
      clearTimeout(pressed?.holdTimer);
      if (pressed) pressed.moved = true;
      return;
    }
    if (event.button !== 0) return;
    pressed = { x: event.clientX, y: event.clientY, id: event.pointerId, moved: false, openingId: null, held: false };
    if (state.placing) {
      updatePreview(view.wallPoint(event, model.wall));
      return;
    }

    const edges = view.handles.at(event);
    if (edges) {
      pressed.held = true;
      startDragging(find(state.selectedId), event, edges);
      return;
    }
    const opening = view.openingUnder(event, model.wall);
    if (!opening) {
      if (view.wallPoint(event, model.wall)) hold(selectWall);
      return;
    }
    pressed.openingId = opening.id;
    if (opening.id === state.selectedId) {
      startDragging(opening, event);
      return;
    }
    hold(() => {
      if (find(opening.id)) startDragging(find(opening.id), event);
    });
  }, { capture: true });

  addEventListener('pointermove', (event) => {
    if (!event.isPrimary) return;
    if (pressed && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > CLICK_DISTANCE) {
      pressed.moved = true;
    }
    if (state.dragging) {
      if (pressed?.moved) drag(event);
      return;
    }
    // Leave the scene alone while the camera is being turned or the pointer is over the panel.
    if (event.target !== canvas || event.buttons) return;
    if (state.placing) {
      updatePreview(view.wallPoint(event, model.wall));
      canvas.style.cursor = 'crosshair';
      return;
    }
    const edges = view.handles.at(event);
    const over = edges ? null : view.openingUnder(event, model.wall);
    canvas.style.cursor = edges ? view.handles.cursorFor(edges) : !over ? '' : over.id === state.selectedId ? 'grab' : 'pointer';
  });

  addEventListener('pointerup', (event) => {
    if (!pressed || event.pointerId !== pressed.id) return;
    const { moved, held, openingId } = pressed;
    const { dragging } = state;
    release();
    canvas.style.cursor = '';

    if (dragging?.target) {
      const { id, edges, target } = dragging;
      if (edges) commands.resizeOpening(id, edges, target.x, target.y);
      else commands.moveOpening(id, target.x, target.y);
    }
    if (!moved && state.placing) {
      const point = view.wallPoint(event, model.wall);
      const id = point && commands.addOpening(state.placing, point.x, point.y);
      if (id) Object.assign(state, { placing: null, preview: null, selectedId: id });
    } else if (!moved && !held) {
      if (openingId) view.toggleOpen(openingId);
      if (openingId !== state.selectedId) state.selectedId = null;
      // A tap on open land puts the settings away; a tap on the wall keeps them.
      if (!openingId && !view.wallPoint(event, model.wall)) state.wallSelected = false;
    }
    refresh();
  });

  addEventListener('pointercancel', () => {
    release();
    refresh();
  });

  function removeSelected() {
    if (state.selectedId && !state.dragging) commands.removeOpening(state.selectedId);
  }

  return { state, refresh, startPlacing, cancel, removeSelected };
}
