// Mouse and touch. A tap opens or closes a door or window; holding it selects it, and a selected one
// can be moved, or scaled by its dots. Holding the grass, a wall or a floor and then dragging draws a wall
// from there; letting go right away selects the wall or floor, with its settings. A selected wall has a
// handle at each end and one in the middle that bends it, and a piece can be cut out of it.
// Also places new doors and windows.
import { MOST_BEND, bendFor, directionAt, placeAt, placeOn, stepsAlong, widestOpening } from './curve.js';
import { bestDoorSize } from './door-looks.js';
import { findFloor, floorAt } from './floor-plan.js';
import { SMALLEST_CUT, fillGaps, findOpenRooms, followGaps, planCut } from './gaps.js';
import { createHoldRing } from './hold-ring.js';
import { touchesOn } from './joints.js';
import { createWall, findWall, wallOfOpening } from './model.js';
import { alignEdges, alignMove } from './opening-guides.js';
import { findSpot, resizeSpot, usualSize } from './openings.js';
import { middleOf } from './outline.js';
import { aside, distance, dot, samePlace, subtract, towards } from './plane.js';
import { bendWall, mostBend, reshape } from './reshape.js';
import { roomSize } from './rooms.js';
import { SHAPES } from './window-looks.js';
import { BUILD_REACH, orderEnds, planCorner, planEnd, planStart, wallProblem } from './wall-plan.js';

/** How far the pointer may move in a tap or while holding, in pixels. A finger is less steady. */
const SLACK = { pixels: 6, finger: 14 };
const HOLD_TIME = 380;
/** How close the pointer must be to a wall for a new one to hold on to it, in pixels and in metres. */
const REACH = { pixels: 26, finger: 38, least: 0.3, most: 0.9 };
/** How close is close enough for a door or window to line up with another one. */
const ALIGN = { pixels: 9, finger: 13, least: 0.03, most: 0.18 };
const HANDLE_HEIGHT = 0.12;
/** A wall that is almost straight, a quarter or half a circle becomes exactly that: [angle, how close]. */
const CATCHES = [[0, 0.16], [Math.PI / 2, 0.12], [Math.PI, 0.2]];
const GREENERY = ['vines', 'mossy'];

export function createPlacement({ canvas, model, commands, view, onUpdate }) {
  const state = {
    placing: null, preview: null, selectedId: null, selectedWallId: null, selectedFloorId: null, dragging: null,
    // While drawing: where the wall would start, what is held there ({ wallId } or { floorId }), and the wall itself.
    start: null, held: null, drawing: null,
    // While reshaping: the corner that moves, or the wall that bends.
    corner: null,
    // While cutting: { wallId, from, to } along that wall, and what the last cut left.
    cut: null, pieces: null,
  };
  let pressed = null;
  let redraw = 0;
  const ring = createHoldRing(HOLD_TIME);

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
      const { wallId, spot, style } = preview;
      return model.walls.map((wall) => (wall.id === wallId ? { ...wall, openings: [...wall.openings, { id: 'preview', type: placing, ...spot, ...(style.look && { look: style.look }) }] } : wall));
    }
    return model.walls;
  }

  /** The sides of a cut, from both ends of the wall. */
  const cutPlan = () => planCut(findWall(model, state.cut.wallId), state.cut.from, state.cut.to);
  /** The parts of a wall that go, including all of a door or window that is only partly cut. */
  function takenParts(wall) {
    const { from, to, openings } = cutPlan();
    const parts = [{ from, to, bottom: 0.01, top: wall.height + 0.03 }];
    for (const { x, y, width, height } of openings) {
      if (x < from) parts.push({ from: x, to: from, bottom: y, top: y + height });
      if (x + width > to) parts.push({ from: to, to: x + width, bottom: y, top: y + height });
    }
    return parts;
  }

  const metres = (length) => `${length.toFixed(1)} m`;
  const angleNote = (wall, end) => {
    const other = model.walls.find((w) => w.id !== wall.id && [w.a, w.b].some((p) => samePlace(p, end)));
    if (!other) return '';
    const [d, e] = [wall, other].map((w) => directionAt(w, placeOn(w, end).along));
    return Math.abs(dot(d, e)) < 0.002 ? 'square corner' : '';
  };

  const curveNote = (bend) => ({ [Math.PI / 2]: 'quarter circle', [Math.PI]: 'half circle' })[Math.abs(bend)] ?? '';

  /** Dashed lines on the side of a wall that you see, from [x, y, x, y] on that wall. */
  function linesOn(wall, lines) {
    const off = view.sideOf(wall) * (wall.thickness / 2 + 0.16);
    return lines.flatMap(([x0, y0, x1, y1]) => {
      const steps = x0 === x1 ? [x0, x1] : stepsAlong(wall, Math.min(x0, x1), Math.max(x0, x1));
      const places = steps.map((x, i) => {
        const [px, pz] = placeAt(wall, x, off);
        return [px, y0 + ((y1 - y0) * i) / (steps.length - 1), pz];
      });
      return places.slice(1).map((place, i) => [places[i], place]);
    });
  }

  /** Dots, dashed lines and the length that belong to what you are doing. */
  function signs(walls) {
    const { drawing, start, corner, cut, dragging, placing, preview } = state;
    if (dragging?.lines) return { lines: linesOn(wallOfOpening(model, dragging.id), dragging.lines) };
    if (placing && preview) return { lines: linesOn(findWall(model, preview.wallId), preview.lines) };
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
    if (cut) {
      const { from, to } = cutPlan();
      const off = view.sideOf(wall) * (wall.thickness / 2 + 0.14);
      const sides = [['from', cut.from], ['to', cut.to]].map(([name, along]) => [name, placeAt(wall, along, off)]);
      return {
        dots: sides.map(([name, place]) => ({ at: up(place, wall.height * 0.45), kind: 'slide', name })),
        lines: sides.map(([, place]) => [up(place, 0.02), up(place, wall.height + 0.06)]),
        label: { at: up(placeAt(wall, (cut.from + cut.to) / 2), wall.height + 0.3), text: `${metres(to - from)} gap`, tools: 'cut' },
      };
    }
    const middle = placeAt(wall, wall.length / 2);
    const kindAt = (place) => (corner?.plan?.joined && samePlace(place, corner.to) ? 'held' : 'handle');
    return {
      dots: [
        ...['a', 'b'].map((end) => ({ at: up(wall[end], wall.height + HANDLE_HEIGHT), kind: kindAt(wall[end]), name: end })),
        { at: up(middle, wall.height + HANDLE_HEIGHT), kind: 'bend', name: 'middle' },
      ],
      lines: (corner?.plan?.guides ?? []).map((p) => [up(corner.to, 0.08), up(p, 0.08)]),
      label: { at: up(middle, wall.height + 0.4), text: metres(wall.length), note: curveNote(wall.bend), tools: corner ? null : 'wall' },
    };
  }

  function refresh() {
    cancelAnimationFrame(redraw);
    redraw = 0;
    if (!findOpening(state.selectedId)) state.selectedId = null;
    if (!findWall(model, state.selectedWallId)) state.selectedWallId = null;
    if (!findFloor(model, state.selectedFloorId)) state.selectedFloorId = null;
    if (state.cut && !(findWall(model, state.selectedWallId)?.length >= state.cut.to)) state.cut = null;
    const walls = visibleWalls();
    const markedId = state.placing ? 'preview' : state.selectedId;
    const holder = walls.find((w) => w.openings.some((o) => o.id === markedId));
    const wall = walls.find((w) => w.id === (state.selectedWallId ?? (state.drawing ? null : state.held?.wallId)));
    const floor = state.selectedFloorId ?? (state.drawing ? null : state.held?.floorId);
    const gaps = state.corner ? followGaps(model.gaps, model.walls, walls) : model.gaps;
    view.show({ walls, gaps, floors: model.floors }, {
      marked: holder ? { wall: holder, opening: holder.openings.find((o) => o.id === markedId) } : wall ? { wall } : floor ? { floor } : null,
      cut: state.cut && { wall, parts: takenParts(wall) },
      moving: Boolean(state.corner),
      steady: Boolean(state.corner || state.dragging),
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
    Object.assign(state, { placing: null, preview: null, selectedId: null, selectedWallId: null, selectedFloorId: null, start: null, held: null, drawing: null, cut: null, pieces: null }, change);
  }

  function startPlacing(type) {
    select({ placing: type });
    refresh();
  }

  function release() {
    clearTimeout(pressed?.holdTimer);
    ring.hide();
    pressed = null;
    Object.assign(state, { dragging: null, corner: null, start: null, held: null, drawing: null });
    view.controls.enabled = true;
    view.setDrawing(false);
  }

  function cancel() {
    release();
    select();
    canvas.style.cursor = '';
    refresh();
  }

  /** How close is close enough to line up, at a place on a wall. */
  const alignReach = (event, wall, x) => Math.min(ALIGN.most, Math.max(ALIGN.least, view.metresFor(event.pointerType === 'touch' ? ALIGN.finger : ALIGN.pixels, placeAt(wall, x))));

  /** What a new door or window is like in this wall: { size, look }. It takes over the look you chose last. */
  function newOpening(wall) {
    const look = commands.latestLook(state.placing);
    const usual = usualSize(wall, state.placing);
    if (look && state.placing === 'door') {
      const { width, height } = bestDoorSize(look);
      return { size: { ...usual, width: Math.min(width, widestOpening(wall, 'door')), height }, look };
    }
    if (!look || wall.bend) return { size: usual, look };
    const [width, height] = SHAPES.find(({ id }) => id === look.shape).size;
    return { size: { ...usual, width, height }, look };
  }

  /** Where a new door or window would go, as { wallId, x, y, spot, lines }. x and y are its middle, spot is the place it gets. */
  function planOpening(event) {
    const point = view.wallUnder(event, model.walls);
    if (!point) return null;
    const { wall } = point;
    const style = newOpening(wall);
    const { x, y, lines } = alignMove(wall, model.walls, { type: state.placing, ...style.size }, point.x, point.y, alignReach(event, wall, point.x));
    const spot = findSpot(wall, state.placing, x, y, { size: style.size, touches: touchesOn(wall, model.walls) });
    return spot && { wallId: wall.id, x, y, spot, style, lines: lines(spot) };
  }

  function updatePreview(event) {
    const next = planOpening(event);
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

  /** Gets ready to draw a wall from the place that is held. */
  function startDrawing(event, held) {
    const spot = groundPlace(event, model.walls);
    if (!spot) return;
    select({ start: planStart(model.walls, spot.place, spot.reach), held });
    view.setDrawing(true);
    refresh();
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
      const closes = !problem && to.joined
        && findOpenRooms([...model.walls, { ...wall, id: 0 }], fillGaps(model.gaps, wall, () => -1)).length > findOpenRooms(model.walls, model.gaps).length;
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
    // Pressing what you already hold may be just a tap, so its settings stay until it really moves.
    const again = state.selectedId === opening.id;
    select({ selectedId: opening.id });
    state.dragging = { again, id: opening.id, type: opening.type, edges, grabX: point.x - from.x, grabY: point.y - from.y, target: null, rect: null };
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

  function startCut() {
    const wall = findWall(model, state.selectedWallId);
    if (!wall) return;
    const wide = Math.min(2, wall.length * 0.4);
    select({ selectedWallId: wall.id, cut: { wallId: wall.id, from: (wall.length - wide) / 2, to: (wall.length + wide) / 2 } });
    refresh();
    // The markers are always on the side of the wall that you see.
    let side = view.sideOf(wall);
    const { cut } = state;
    const watch = () => {
      if (state.cut !== cut) return;
      if (view.sideOf(wall) !== side) {
        side = -side;
        refresh();
      }
      requestAnimationFrame(watch);
    };
    watch();
  }

  /** Goes back to the selected wall. */
  function stopCut() {
    release();
    state.cut = null;
    refresh();
  }

  function finishCut() {
    if (!state.cut) return;
    const { wallId, from, to } = state.cut;
    release();
    select();
    state.pieces = commands.cutWall(wallId, from, to);
    refresh();
  }

  /** Slides a marker of the cut, or both when you drag the red part between them. */
  function slideCut(event) {
    const { cut } = state;
    const wall = findWall(model, cut.wallId);
    const point = view.planePoint(event, wall);
    if (!point) return;
    const { name, grab, wide } = pressed.sliding;
    const x = point.x - grab;
    if (name === 'from') cut.from = Math.max(0, Math.min(cut.to - SMALLEST_CUT, x));
    else if (name === 'to') cut.to = Math.min(wall.length, Math.max(cut.from + SMALLEST_CUT, x));
    else {
      cut.from = Math.max(0, Math.min(wall.length - wide, x));
      cut.to = cut.from + wide;
    }
    refreshSoon();
  }

  /** What a press does while cutting. Everything else waits until the cut is done. */
  function pressWhileCutting(event) {
    const { cut } = state;
    const wall = findWall(model, cut.wallId);
    const point = view.planePoint(event, wall);
    const under = view.wallUnder(event, model.walls);
    const name = view.markers.at(event) ?? (under?.wall === wall && under.x > cut.from && under.x < cut.to ? 'both' : null);
    if (!name || !point) return;
    pressed.sliding = { name, grab: point.x - (name === 'to' ? cut.to : cut.from), wide: cut.to - cut.from };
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

  /** Whether a floor lies in a room with a gap. Only such a floor can be taken away. */
  const hasGap = (floorId) => Boolean(findFloor(model, floorId)?.wallIds.some((id) => model.gaps.some((gap) => gap.id === id)));

  /** Runs an action when the current press stays in place long enough. */
  function hold(action) {
    const press = pressed;
    ring.show(press.x, press.y);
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
    const wanted = [point.x - dragging.grabX, point.y - dragging.grabY, alignReach(event, wall, point.x)];
    const { lines, ...target } = dragging.edges
      ? alignEdges(wall, model.walls, opening, dragging.edges, ...wanted)
      : alignMove(wall, model.walls, opening, ...wanted);
    const touches = touchesOn(wall, model.walls);
    dragging.target = target;
    dragging.rect = dragging.edges
      ? resizeSpot(wall, opening, dragging.edges, target.x, target.y, touches)
      : findSpot(wall, dragging.type, target.x, target.y, { ignoreId: dragging.id, size: opening, touches });
    dragging.lines = dragging.rect ? lines(dragging.rect) : [];
    refreshSoon();
  }

  // Runs before the camera controls see the event, so a drag on a selected opening does not turn the view.
  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary) {
      // A second finger means zooming, not holding or drawing.
      clearTimeout(pressed?.holdTimer);
      ring.hide();
      if (pressed) pressed.moved = true;
      if (state.start) {
        release();
        refresh();
      }
      return;
    }
    if (event.button !== 0) return;
    pressed = { x: event.clientX, y: event.clientY, id: event.pointerId, moved: false, openingId: null, held: false };
    state.pieces = null;
    if (state.cut) {
      pressWhileCutting(event);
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
      const floor = point ? null : floorUnder(event);
      const place = point || view.placeUnder(event);
      if (!place || (!point && Math.hypot(...place) > BUILD_REACH + 1)) return;
      hold(() => startDrawing(event, point ? { wallId: point.wall.id } : floor && { floorId: floor.id }));
      return;
    }
    const { id } = under.opening;
    pressed.openingId = id;
    pressed.part = under.part;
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
    if (pressed && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > (event.pointerType === 'touch' ? SLACK.finger : SLACK.pixels)) {
      pressed.moved = true;
      ring.hide();
    }
    if (state.dragging || state.corner) {
      if (pressed?.moved) (state.corner ? dragCorner : drag)(event);
      return;
    }
    if (pressed?.sliding) {
      if (pressed.moved) slideCut(event);
      return;
    }
    if (state.start) {
      if (pressed?.moved) draw(event);
      return;
    }
    // Leave the scene alone while the camera is being turned or the pointer is over the panel.
    if (event.target !== canvas || event.buttons) return;
    if (state.placing) {
      updatePreview(event);
      canvas.style.cursor = 'crosshair';
      return;
    }
    if (view.markers.at(event)) {
      canvas.style.cursor = 'grab';
      return;
    }
    if (state.cut) {
      canvas.style.cursor = '';
      return;
    }
    const edges = view.handles.at(event);
    const over = edges ? null : view.openingUnder(event, model.walls)?.opening;
    canvas.style.cursor = edges ? view.handles.cursorFor(edges) : !over ? '' : over.id === state.selectedId ? 'grab' : 'pointer';
  });

  addEventListener('pointerup', (event) => {
    if (!pressed || event.pointerId !== pressed.id) return;
    const { moved, held, openingId, part } = pressed;
    const { dragging, corner, drawing, start, held: under } = state;
    release();
    canvas.style.cursor = '';

    if (state.cut) {
      refresh();
      return;
    }
    if (start) {
      if (drawing && !drawing.problem) commands.addWall(drawing.wall.a, drawing.wall.b, drawing.like);
      else if (!moved) select({ selectedWallId: under?.wallId ?? null, selectedFloorId: under?.floorId ?? null });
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
      const plan = planOpening(event);
      const id = plan && commands.addOpening(plan.wallId, state.placing, plan.x, plan.y, plan.style);
      if (id) select({ selectedId: id });
    } else if (!moved && !held) {
      if (openingId) view.toggleOpen(openingId, part);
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
    if (state.dragging || state.corner || state.cut) return;
    if (state.selectedId) commands.removeOpening(state.selectedId);
    else if (state.selectedWallId) commands.removeWall(state.selectedWallId);
    else if (hasGap(state.selectedFloorId)) commands.removeFloor(state.selectedFloorId);
  }

  /** The selected door or window, except while you move or scale it, when its settings would be in the way. */
  const inHand = (type) => {
    const { dragging, selectedId } = state;
    const still = !dragging || (dragging.again && !dragging.target);
    return still && findOpening(selectedId)?.type === type ? selectedId : null;
  };

  return { state, refresh, inHand, startPlacing, cancel, removeSelected, hasGap, startCut, stopCut, finishCut };
}
