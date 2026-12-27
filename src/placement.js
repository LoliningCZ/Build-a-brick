// Mouse and touch. A tap opens or closes a door or window; holding it selects it, and a selected one
// can be moved, or scaled by its dots. Holding a wall selects that, with its settings and a handle at
// each end, and one in the middle that bends it. Holding a floor opens its settings. Also places new doors
// and windows, and draws new walls.
import { MOST_BEND, bendFor, directionAt, placeAt, placeOn } from './curve.js';
import { findFloor, floorAt } from './floor-plan.js';
import { touchesOn } from './joints.js';
import { createWall, findWall, wallOfOpening } from './model.js';
import { findSpot, resizeSpot } from './openings.js';
import { middleOf } from './outline.js';
import { aside, distance, dot, samePlace, subtract, towards } from './plane.js';
import { bendWall, mostBend, reshape } from './reshape.js';
import { findRooms, roomSize } from './rooms.js';
import { orderEnds, planCorner, planEnd, planStart, wallProblem } from './wall-plan.js';

const CLICK_DISTANCE = 6;
const HOLD_TIME = 380;
/** How close the pointer must be to a wall for a new one to hold on to it, in pixels and in metres. */
const REACH = { pixels: 26, finger: 38, least: 0.3, most: 0.9 };
const HANDLE_HEIGHT = 0.12;
/** A wall that is almost straight, a quarter or half a circle becomes exactly that: [angle, how close]. */
const CATCHES = [[0, 0.16], [Math.PI / 2, 0.12], [Math.PI, 0.2]];
const GREENERY = ['vines', 'mossy'];

export function createPlacement({ canvas, model, commands, view, onUpdate }) {
  const state = {
    placing: null, preview: null, selectedId: null, selectedWallId: null, selectedFloorId: null, dragging: null,
    // While drawing: where the wall would start, and the wall itself.
    start: null, drawing: null,
    // While reshaping: the corner that moves, or the wall that bends.
    corner: null,
  };
  let pressed = null;
  let redraw = 0;

  const findOpening = (id) => wallOfOpening(model, id)?.openings.find((o) => o.id === id);

  /** A wall that is being reshaped leaves its greenery out until you let go, so that it follows the pointer smoothly. */
  function lighter(wall) {
    const before = findWall(model, wall.id);
    if (samePlace(wall.a, before.a) && samePlace(wall.b, before.b) && wall.bend === before.bend) return wall;
    return GREENERY.includes(wall.finish.special) ? { ...wall, finish: { ...wall.finish, special: 'none' } } : wall;
  }

  /** The walls as they should look right now, including anything not yet placed. */
  function visibleWalls() {
    const { dragging, corner, placing, preview } = state;
    if (corner) return corner.walls.map(lighter);
    if (dragging?.rect) {
      return model.walls.map((wall) => ({ ...wall, openings: wall.openings.map((o) => (o.id === dragging.id ? { ...o, ...dragging.rect } : o)) }));
    }
    if (placing && preview) {
      const { wallId, ...spot } = preview;
      return model.walls.map((wall) => (wall.id === wallId ? { ...wall, openings: [...wall.openings, { id: 'preview', type: placing, ...spot }] } : wall));
    }
    return model.walls;
  }

  const metres = (length) => `${length.toFixed(1)} m`;
  const angleNote = (wall, end) => {
    const other = model.walls.find((w) => w.id !== wall.id && [w.a, w.b].some((p) => samePlace(p, end)));
    if (!other) return '';
    const [d, e] = [wall, other].map((w) => directionAt(w, placeOn(w, end).along));
    return Math.abs(dot(d, e)) < 0.002 ? 'square corner' : '';
  };

  const curveNote = (bend) => ({ [Math.PI / 2]: 'quarter circle', [Math.PI]: 'half circle' })[Math.abs(bend)] ?? '';

  /** Dots, dashed lines and the length that belong to what you are doing. */
  function signs(walls) {
    const { drawing, start, corner } = state;
    const up = ([x, z], y) => [x, y, z];
    if (drawing) {
      const { from, to, wall } = drawing;
      const high = (plan) => up(plan.point, plan.joined ? wall.height + 0.05 : 0.05);
      return {
        dots: [{ at: high(from), kind: from.joined ? 'held' : 'dot' }, { at: high(to), kind: to.joined ? 'held' : 'dot' }],
        lines: [[up(from.point, 0.05), up(to.point, 0.05)], ...to.guides.map((p) => [up(to.point, 0.05), up(p, 0.05)])],
        label: {
          at: [(from.point[0] + to.point[0]) / 2, wall.height + 0.25, (from.point[1] + to.point[1]) / 2],
          text: metres(wall.length),
          note: angleNote(wall, from.point) || angleNote(wall, to.point),
        },
      };
    }
    if (start) return { dots: [{ at: up(start.point, start.joined ? 3.05 : 0.05), kind: start.joined ? 'held' : 'dot' }] };
    const floor = findFloor(model, state.selectedFloorId);
    if (floor) {
      const [x, y] = middleOf(floor.points).at;
      return { label: { at: [x, 0.05, y], text: `${roomSize(floor.points).toFixed(1)} m²` } };
    }
    const wall = walls.find((w) => w.id === state.selectedWallId);
    if (!wall) return {};
    const middle = placeAt(wall, wall.length / 2);
    const kindAt = (place) => (corner?.plan?.joined && samePlace(place, corner.to) ? 'held' : 'handle');
    return {
      dots: [
        ...['a', 'b'].map((end) => ({ at: up(wall[end], wall.height + HANDLE_HEIGHT), kind: kindAt(wall[end]), name: end })),
        { at: up(middle, wall.height + HANDLE_HEIGHT), kind: 'bend', name: 'middle' },
      ],
      lines: (corner?.plan?.guides ?? []).map((p) => [up(corner.to, 0.08), up(p, 0.08)]),
      label: { at: up(middle, wall.height + 0.4), text: metres(wall.length), note: curveNote(wall.bend) },
    };
  }

  function refresh() {
    cancelAnimationFrame(redraw);
    redraw = 0;
    if (!findOpening(state.selectedId)) state.selectedId = null;
    if (!findWall(model, state.selectedWallId)) state.selectedWallId = null;
    if (!findFloor(model, state.selectedFloorId)) state.selectedFloorId = null;
    const walls = visibleWalls();
    const markedId = state.placing ? 'preview' : state.selectedId;
    const holder = walls.find((w) => w.openings.some((o) => o.id === markedId));
    const wall = walls.find((w) => w.id === state.selectedWallId);
    view.show(walls, model.floors, {
      marked: holder ? { wall: holder, opening: holder.openings.find((o) => o.id === markedId) } : wall ? { wall } : state.selectedFloorId ? { floor: state.selectedFloorId } : null,
      moving: Boolean(state.corner),
      scalable: !state.placing,
      draft: state.drawing && { wall: state.drawing.wall, wrong: Boolean(state.drawing.problem) },
      signs: signs(walls),
    });
    onUpdate(state);
  }

  /** Draws again with the next frame, however many times the pointer moves until then. */
  function refreshSoon() {
    redraw ||= requestAnimationFrame(refresh);
  }

  function select(change = {}) {
    Object.assign(state, { placing: null, preview: null, selectedId: null, selectedWallId: null, selectedFloorId: null, start: null, drawing: null }, change);
    view.setDrawing(state.placing === 'wall');
  }

  function startPlacing(type) {
    select({ placing: type });
    refresh();
  }

  function release() {
    clearTimeout(pressed?.holdTimer);
    pressed = null;
    state.dragging = null;
    state.corner = null;
    state.drawing = null;
    view.controls.enabled = true;
  }

  function cancel() {
    release();
    select();
    canvas.style.cursor = '';
    refresh();
  }

  function updatePreview(event) {
    const point = view.wallUnder(event, model.walls);
    const spot = point && findSpot(point.wall, state.placing, point.x, point.y, { touches: touchesOn(point.wall, model.walls) });
    const next = spot && { wallId: point.wall.id, ...spot };
    if (JSON.stringify(next) === JSON.stringify(state.preview)) return;
    state.preview = next;
    refresh();
  }

  /** The place on the ground that the pointer means, and how close is close enough there. */
  function groundPlace(event, walls, height = 0) {
    // Pointing at a wall means the foot of that wall, not the grass far behind it.
    const onWall = height ? null : view.wallUnder(event, walls);
    const place = onWall ? placeAt(onWall.wall, onWall.x) : view.placeUnder(event, height);
    return place && { place, reach: Math.min(REACH.most, Math.max(REACH.least, view.metresFor(event.pointerType === 'touch' ? REACH.finger : REACH.pixels, place))) };
  }

  function updateStart(event) {
    const spot = groundPlace(event, model.walls);
    state.start = spot && planStart(model.walls, spot.place, spot.reach);
    refreshSoon();
  }

  function draw(event) {
    const from = state.start;
    // The walls it starts on are no goal, even when the pointer passes over them.
    const others = model.walls.filter((w) => {
      const { along, off } = placeOn(w, from.point);
      return Math.abs(off) > 0.01 || along < -0.01 || along > w.length + 0.01;
    });
    const spot = groundPlace(event, others);
    if (!spot) return;
    const to = planEnd(model.walls, from, spot.place, spot.reach);
    if (distance(from.point, to.point) < 0.3) {
      state.drawing = null;
    } else {
      const { x, z } = view.camera.position;
      const [a, b] = orderEnds(from, to, [x, z]);
      const like = findWall(model, from.joined ?? to.joined);
      const wall = createWall(null, a, b, like?.finish, like?.height);
      const problem = wallProblem(model.walls, a, b);
      const closes = !problem && to.joined && findRooms([...model.walls, wall]).length > findRooms(model.walls).length;
      state.drawing = { from, to, like, wall, problem, closes };
    }
    refreshSoon();
  }

  /** Starts moving an opening, or scaling it when edges are given. */
  function startDragging(wall, opening, event, edges = null) {
    const point = view.planePoint(event, wall);
    if (!point) return;
    // Remember the distance to the grabbed spot, so nothing jumps when the drag starts.
    const { x, y, width, height } = opening;
    const from = edges
      ? { x: edges.left ? x : x + width, y: edges.bottom ? y : y + height }
      : { x: x + width / 2, y: y + height / 2 };
    select({ selectedId: opening.id });
    state.dragging = { id: opening.id, type: opening.type, edges, grabX: point.x - from.x, grabY: point.y - from.y, target: null, rect: null };
    view.controls.enabled = false;
    canvas.style.cursor = edges ? view.handles.cursorFor(edges) : 'grabbing';
    refresh();
  }

  function startReshaping(name) {
    const wall = findWall(model, state.selectedWallId);
    state.corner = name === 'middle' ? { bending: wall, bend: wall.bend, height: wall.height + HANDLE_HEIGHT, walls: model.walls, problem: null } : { from: wall[name], to: wall[name], height: wall.height + HANDLE_HEIGHT, walls: model.walls, plan: null, problem: null };
    view.controls.enabled = false;
    canvas.style.cursor = 'grabbing';
  }

  /** Bends the wall so its middle follows the pointer, as far as its doors and windows allow. */
  function bendTo(place) {
    const { corner } = state;
    const wall = corner.bending;
    const bulge = dot(subtract(place, wall.a), aside(towards(wall.a, wall.b)));
    const most = mostBend(wall);
    let bend = Math.max(-MOST_BEND, Math.min(MOST_BEND, bendFor(wall, bulge)));
    const [caught] = CATCHES.find(([angle, close]) => Math.abs(Math.abs(bend) - angle) < close) ?? [];
    if (caught !== undefined) bend = caught && Math.sign(bend) * caught;
    const tooFar = Math.abs(bend) > most;
    if (tooFar) bend = Math.sign(bend) * most * 0.999;
    const { walls, problem } = bendWall(model.walls, wall.id, bend);
    corner.problem = problem ?? (tooFar ? 'bend' : null);
    if (!problem) Object.assign(corner, { walls, bend });
    refreshSoon();
  }

  function dragCorner(event) {
    const { corner } = state;
    const spot = groundPlace(event, model.walls, corner.height);
    if (!spot) return;
    if (corner.bending) {
      bendTo(spot.place);
      return;
    }
    const plan = planCorner(model.walls, corner.from, spot.place, spot.reach);
    const { walls, problem } = reshape(model.walls, corner.from, plan.point);
    corner.problem = problem;
    // Where the building cannot follow, it waits in its last good shape.
    if (!problem) Object.assign(corner, { walls, plan, to: plan.point });
    refreshSoon();
  }

  const floorUnder = (event) => {
    const place = view.placeUnder(event, 0.04);
    return place && floorAt(model.floors, place);
  };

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

  function drag(event) {
    const { dragging } = state;
    const wall = wallOfOpening(model, dragging.id);
    const point = wall && view.planePoint(event, wall);
    if (!point) return;
    const opening = findOpening(dragging.id);
    const target = { x: point.x - dragging.grabX, y: point.y - dragging.grabY };
    const touches = touchesOn(wall, model.walls);
    dragging.target = target;
    dragging.rect = dragging.edges
      ? resizeSpot(wall, opening, dragging.edges, target.x, target.y, touches)
      : findSpot(wall, dragging.type, target.x, target.y, { ignoreId: dragging.id, size: opening, touches });
    refreshSoon();
  }

  // Runs before the camera controls see the event, so a drag on a selected opening does not turn the view.
  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) {
      // A second finger means zooming, not holding or drawing.
      clearTimeout(pressed?.holdTimer);
      if (pressed) pressed.moved = true;
      if (state.placing === 'wall') {
        pressed = null;
        state.start = null;
        state.drawing = null;
        refresh();
      }
      return;
    }
    if (event.button !== 0) return;
    pressed = { x: event.clientX, y: event.clientY, id: event.pointerId, moved: false, openingId: null, held: false };
    if (state.placing === 'wall') {
      updateStart(event);
      return;
    }
    if (state.placing) {
      updatePreview(event);
      return;
    }

    const end = view.markers.at(event);
    if (end) {
      pressed.held = true;
      startReshaping(end);
      return;
    }
    const edges = view.handles.at(event);
    if (edges) {
      pressed.held = true;
      startDragging(wallOfOpening(model, state.selectedId), findOpening(state.selectedId), event, edges);
      return;
    }
    const under = view.openingUnder(event, model.walls);
    if (!under) {
      const point = view.wallUnder(event, model.walls);
      if (point) {
        hold(() => {
          select({ selectedWallId: point.wall.id });
          refresh();
        });
        return;
      }
      const floor = floorUnder(event);
      if (floor) {
        hold(() => {
          select({ selectedFloorId: floor.id });
          refresh();
        });
      }
      return;
    }
    const { id } = under.opening;
    pressed.openingId = id;
    if (id === state.selectedId) {
      startDragging(under.wall, under.opening, event);
      return;
    }
    hold(() => {
      if (findOpening(id)) startDragging(wallOfOpening(model, id), findOpening(id), event);
    });
  }, { capture: true });

  addEventListener('pointermove', (event) => {
    if (!event.isPrimary) return;
    if (pressed && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > CLICK_DISTANCE) {
      pressed.moved = true;
    }
    if (state.dragging || state.corner) {
      if (pressed?.moved) (state.corner ? dragCorner : drag)(event);
      return;
    }
    if (state.placing === 'wall' && pressed) {
      if (pressed.moved && state.start) draw(event);
      return;
    }
    // Leave the scene alone while the camera is being turned or the pointer is over the panel.
    if (event.target !== canvas || event.buttons) return;
    if (state.placing) {
      (state.placing === 'wall' ? updateStart : updatePreview)(event);
      canvas.style.cursor = 'crosshair';
      return;
    }
    if (view.markers.at(event)) {
      canvas.style.cursor = 'grab';
      return;
    }
    const edges = view.handles.at(event);
    const over = edges ? null : view.openingUnder(event, model.walls)?.opening;
    canvas.style.cursor = edges ? view.handles.cursorFor(edges) : !over ? '' : over.id === state.selectedId ? 'grab' : 'pointer';
  });

  addEventListener('pointerup', (event) => {
    if (!pressed || event.pointerId !== pressed.id) return;
    const { moved, held, openingId } = pressed;
    const { dragging, corner, drawing } = state;
    release();
    canvas.style.cursor = '';

    if (state.placing === 'wall') {
      // Stay ready for the next wall.
      state.start = null;
      if (drawing && !drawing.problem) commands.addWall(drawing.wall.a, drawing.wall.b, drawing.like);
      refresh();
      return;
    }
    if (corner?.bending) commands.bendWall(corner.bending.id, corner.bend);
    else if (corner && !samePlace(corner.from, corner.to)) commands.moveCorner(corner.from, corner.to);
    if (dragging?.target) {
      const { id, edges, target } = dragging;
      if (edges) commands.resizeOpening(id, edges, target.x, target.y);
      else commands.moveOpening(id, target.x, target.y);
    }
    if (!moved && state.placing) {
      const point = view.wallUnder(event, model.walls);
      const id = point && commands.addOpening(point.wall.id, state.placing, point.x, point.y);
      if (id) select({ selectedId: id });
    } else if (!moved && !held) {
      if (openingId) view.toggleOpen(openingId);
      if (openingId !== state.selectedId) state.selectedId = null;
      // A tap on open land puts the settings away; a tap on a wall keeps them.
      const onWall = openingId || view.wallUnder(event, model.walls);
      if (!onWall) state.selectedWallId = null;
      if (state.selectedFloorId && (onWall || floorUnder(event)?.id !== state.selectedFloorId)) state.selectedFloorId = null;
    }
    refresh();
  });

  addEventListener('pointercancel', () => {
    release();
    refresh();
  });

  function removeSelected() {
    if (state.dragging || state.corner) return;
    if (state.selectedId) commands.removeOpening(state.selectedId);
    else if (state.selectedWallId) commands.removeWall(state.selectedWallId);
  }

  return { state, refresh, startPlacing, cancel, removeSelected };
}
