// The three.js scene: renderer, the field and the building, and what the pointer touches in it.
import * as THREE from 'three';
import { createBuilding } from './building.js';
import { createCamera } from './camera.js';
import { curvesWindows, dipOf, placeAt, placeOn, stepsAlong } from './curve.js';
import { openingAt } from './openings.js';
import { createField } from './field.js';
import { createMarkers } from './markers.js';
import { createMaterials } from './materials.js';
import { createHandles } from './handles.js';
import { createQuality } from './quality.js';
import { createClearance } from './small-screen.js';
import { standOn } from './wall-group.js';

export function createView(canvas, biome) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  // The sun stands still, so shadows are only drawn again when something in the building changes.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const field = createField(scene, biome);
  const rig = createCamera(canvas, field.groundAt);
  const { camera, controls } = rig;
  const clearance = createClearance(camera, canvas);
  const building = createBuilding(scene, createMaterials());
  const handles = createHandles(scene, camera, canvas);
  const markers = createMarkers(scene, camera, canvas);

  // How far each door or window is open, from 0 to 1. It is a look, not a change to the building.
  const openness = new Map();
  // Shutters have their own: 0 while they stand open and 1 when they are closed.
  const keyOf = (id, part) => (part ? `${id} ${part}` : id);
  const opennessOf = (id, part) => openness.get(keyOf(id, part)) ?? { value: 0, target: 0 };
  const easedOpenness = (id, part) => {
    const t = opennessOf(id, part).value;
    return t * t * (3 - 2 * t);
  };

  /** Opens or closes a door, a window or its shutters. A window and its shutters are in each other's way, so only one can be out. */
  function toggleOpen(id, part) {
    if (!building.canMove(id, part)) return;
    const other = part ? undefined : 'shutters';
    const wanted = opennessOf(id, part).target ? 0 : 1;
    openness.set(keyOf(id, part), { ...opennessOf(id, part), target: wanted });
    if (wanted && openness.has(keyOf(id, other))) openness.set(keyOf(id, other), { ...opennessOf(id, other), target: 0 });
  }
  /** Whether something has to wait until what is in its way has moved. */
  const waits = (key) => {
    const [id, part] = String(key).split(' ');
    return opennessOf(Number(id), part ? undefined : 'shutters').value > 0;
  };

  function animateLeaves(seconds) {
    let moving = false;
    for (const [key, state] of openness) {
      if (state.value === state.target) continue;
      if (state.target && waits(key)) continue;
      const step = Math.min(seconds / 0.7, Math.abs(state.target - state.value));
      state.value += Math.sign(state.target - state.value) * step;
      moving = true;
    }
    if (moving) {
      building.swing(easedOpenness);
      renderer.shadowMap.needsUpdate = true;
    }
    return moving;
  }

  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
    new THREE.LineBasicMaterial({ color: '#fff3b8' }),
  );
  const outlineFrame = new THREE.Group().add(outline);
  outline.visible = false;
  const wallOutline = new THREE.LineSegments(new THREE.BufferGeometry(), outline.material);
  wallOutline.frustumCulled = false;
  scene.add(outlineFrame, wallOutline);

  /** Lines along all edges of a wall, or of a part of it, a little outside it. */
  function outlineWall(wall, { from = -0.18, to = wall.length + 0.18, bottom = -0.04, top = wall.height + 0.08, out = wall.thickness / 2 + 0.15 } = {}) {
    const steps = stepsAlong(wall, from, to);
    const lines = [];
    for (const off of [-out, out]) {
      const places = steps.map((s) => placeAt(wall, s, off));
      for (const y of [bottom, top]) {
        for (let i = 1; i < places.length; i++) lines.push([places[i - 1], y], [places[i], y]);
      }
      for (const place of [places[0], places.at(-1)]) lines.push([place, bottom], [place, top]);
    }
    for (const s of [steps[0], steps.at(-1)]) for (const y of [bottom, top]) for (const off of [-out, out]) lines.push([placeAt(wall, s, off), y]);
    wallOutline.geometry.dispose();
    wallOutline.geometry = new THREE.BufferGeometry().setFromPoints(lines.map(([[x, z], y]) => new THREE.Vector3(x, y, z)));
  }

  // The part of a wall that a cut takes away, in red.
  const taken = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#d8331a', transparent: true, opacity: 0.5, depthWrite: false }));
  taken.frustumCulled = false;
  scene.add(taken);
  /** parts are { from, to, bottom, top } on the wall. */
  function showTaken(wall, parts) {
    const points = [];
    const out = wall.thickness / 2 + 0.13;
    const quad = (a, b, c, d) => points.push(a, b, c, a, c, d);
    for (const { from, to, bottom, top } of parts) {
      const steps = stepsAlong(wall, from, to);
      const at = (s, y, side) => {
        const [x, z] = placeAt(wall, s, side * out);
        return new THREE.Vector3(x, y, z);
      };
      for (let i = 1; i < steps.length; i++) {
        const [s, t] = [steps[i - 1], steps[i]];
        quad(at(s, bottom, 1), at(t, bottom, 1), at(t, top, 1), at(s, top, 1));
        quad(at(t, bottom, -1), at(s, bottom, -1), at(s, top, -1), at(t, top, -1));
        quad(at(s, top, 1), at(t, top, 1), at(t, top, -1), at(s, top, -1));
      }
      quad(at(from, bottom, -1), at(from, bottom, 1), at(from, top, 1), at(from, top, -1));
      quad(at(to, bottom, 1), at(to, bottom, -1), at(to, top, -1), at(to, top, 1));
    }
    taken.geometry.dispose();
    taken.geometry = new THREE.BufferGeometry().setFromPoints(points);
  }

  const floorOutline = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#fff3b8', depthTest: false, transparent: true }));
  floorOutline.frustumCulled = false;
  floorOutline.renderOrder = 8;
  scene.add(floorOutline);
  function outlineFloor(loops) {
    const lines = loops.flatMap((loop) => loop.flatMap((p, i) => [p, loop[(i + 1) % loop.length]]));
    floorOutline.geometry.dispose();
    floorOutline.geometry = new THREE.BufferGeometry().setFromPoints(lines.map(([x, z]) => new THREE.Vector3(x, 0.06, z)));
  }

  /**
   * Shows the building. marked is { wall, opening }, { wall } or { floor } to outline, scalable adds the dots to a
   * door or window, draft is the wall being drawn as { wall, wrong }, signs are for the markers,
   * moving is true while walls are being reshaped, and cut is what will be taken out of a wall, as { wall, parts }.
   */
  function show({ walls, gaps, floors }, { marked = null, scalable = false, draft = null, signs = {}, moving = false, steady = false, cut = null } = {}) {
    clearance.keepStill(steady);
    const { rooms, changed } = building.show(walls, gaps, floors, moving);
    if (changed) {
      renderer.shadowMap.needsUpdate = true;
      building.swing(easedOpenness);
      const places = walls.flatMap((w) => stepsAlong(w).map((s) => placeAt(w, s)));
      const middle = [0, 1].map((k) => (places.length ? (Math.min(...places.map((p) => p[k])) + Math.max(...places.map((p) => p[k]))) / 2 : 0));
      const radius = Math.max(0, ...places.map((p) => Math.hypot(p[0] - middle[0], p[1] - middle[1])));
      const site = { x: middle[0], z: middle[1], radius };
      field.setBuilding(walls, gaps, rooms, site);
      rig.setHome(site);
    }
    building.showDraft(draft?.wall, walls, draft?.wrong);

    const opening = marked?.opening;
    handles.show(scalable && opening ? opening : null, marked?.wall);
    const curved = opening?.type === 'window' && curvesWindows(marked.wall);
    outline.visible = Boolean(opening) && !curved;
    wallOutline.visible = Boolean(marked?.wall) && !outline.visible;
    taken.visible = Boolean(cut);
    if (cut) showTaken(cut.wall, cut.parts);
    const room = rooms.find(({ id }) => id === marked?.floor);
    floorOutline.visible = Boolean(room);
    if (room) outlineFloor(room.outline);
    if (room) clearance.setSubject({ id: `floor ${room.id}`, points: room.outline.flat().map(([x, z]) => new THREE.Vector3(x, 0, z)) });
    else if (marked?.wall && !opening) {
      const { wall } = marked;
      const places = stepsAlong(wall).map((s) => placeAt(wall, s));
      clearance.setSubject({ id: `wall ${wall.id}`, points: places.flatMap(([x, z]) => [0, wall.height].map((y) => new THREE.Vector3(x, y, z))) });
    } else if (marked?.wall && opening.type === 'window' && scalable) {
      const { x, y, width, height } = opening;
      const places = [x, x + width].map((s) => placeAt(marked.wall, s));
      clearance.setSubject({ id: `window ${opening.id}`, points: places.flatMap(([px, pz]) => [y, y + height].map((up) => new THREE.Vector3(px, up, pz))) });
    } else clearance.setSubject(null);
    if (curved) {
      const { x, y, width, height } = opening;
      outlineWall(marked.wall, { from: x - 0.13, to: x + width + 0.13, bottom: y - 0.09, top: y + height + 0.11, out: marked.wall.thickness / 2 + 0.12 });
    } else if (wallOutline.visible) outlineWall(marked.wall);
    if (outline.visible) {
      const { wall } = marked;
      standOn(outlineFrame, wall, opening.x + opening.width / 2, dipOf(wall, opening.width));
      outline.scale.set(opening.width + 0.26, opening.height + 0.2, wall.thickness + 0.24);
      outline.position.set(0, opening.y + opening.height / 2 + 0.01, 0);
    }
    markers.show(signs);
  }

  const raycaster = new THREE.Raycaster();
  const hit = new THREE.Vector3();

  function aim(event) {
    const box = canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    camera.updateMatrixWorld();
    raycaster.setFromCamera(pointer, camera);
  }

  // Helps to look at the pointer's line of sight from the point of view of one part of a wall.
  const stand = new THREE.Object3D();
  const inverse = new THREE.Matrix4();
  const localRay = new THREE.Ray();
  function lookFrom(wall, along) {
    standOn(stand, wall, along);
    localRay.copy(raycaster.ray).applyMatrix4(inverse.copy(stand.matrixWorld).invert());
  }
  /** A curved wall is looked at in short flat parts, each with its middle and half its length. */
  function partsOf(wall) {
    const steps = stepsAlong(wall, 0, wall.length, 0.01);
    return steps.slice(1).map((to, i) => ({ along: (steps[i] + to) / 2, half: (to - steps[i]) / 2 }));
  }

  /** The nearest wall under the pointer, as { wall, x, y, distance } in that wall's own measures, or null. */
  function wallUnder(event, walls) {
    aim(event);
    let nearest = null;
    for (const wall of walls) {
      for (const { along, half } of partsOf(wall)) {
        lookFrom(wall, along);
        const corner = new THREE.Vector3(half + (wall.bend ? 0.02 : 0), wall.height, wall.thickness / 2);
        const bounds = new THREE.Box3(new THREE.Vector3(-corner.x, 0, -corner.z), corner);
        if (!localRay.intersectBox(bounds, hit)) continue;
        const distance = localRay.origin.distanceTo(hit);
        if (!nearest || distance < nearest.distance) nearest = { wall, x: hit.x + along, y: hit.y, distance };
      }
    }
    return nearest;
  }

  /** Where the pointer is on the face of a wall. Carries on past its edges. Used while dragging. */
  function planePoint(event, wall) {
    aim(event);
    let nearest = null;
    for (const { along, half } of partsOf(wall)) {
      lookFrom(wall, along);
      const facing = Math.sign(localRay.origin.z) || 1;
      const plane = new THREE.Plane(new THREE.Vector3(0, 0, facing), -wall.thickness / 2);
      if (!localRay.intersectPlane(plane, hit)) continue;
      const x = hit.x + along;
      if (Math.abs(hit.x) > half + 0.02 && x > 0 && x < wall.length) continue;
      // The parts at both ends reach further, but only count when the pointer is on none of the others.
      const distance = localRay.origin.distanceTo(hit) + (x < 0 || x > wall.length ? 1000 : 0);
      if (!nearest || distance < nearest.distance) nearest = { x, y: hit.y, distance };
    }
    return nearest;
  }

  /** The [x, z] place under the pointer at some height above the ground, or null when it points at the sky. */
  function placeUnder(event, height = 0) {
    aim(event);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -height);
    if (!raycaster.ray.intersectPlane(plane, hit) || raycaster.ray.origin.distanceTo(hit) > 120) return null;
    return [hit.x, hit.z];
  }

  /** The door or window under the pointer, including a leaf that stands open, as { wall, opening, part }, or null. part is 'shutters' for those. */
  function openingUnder(event, walls) {
    const point = wallUnder(event, walls);
    const leaves = building.getLeaves();
    const [leafHit] = raycaster.intersectObjects(leaves.map(({ leaf }) => leaf), true);
    if (leafHit && leafHit.distance < (point?.distance ?? Infinity) + 0.3) {
      let o = leafHit.object;
      while (!o.userData.openingId) o = o.parent;
      const wall = walls.find((w) => w.id === leaves.find(({ leaf }) => leaf === o)?.wallId);
      const opening = wall?.openings.find(({ id }) => id === o.userData.openingId);
      return opening ? { wall, opening, part: o.userData.part } : null;
    }
    const opening = point && openingAt(point.wall, point.x, point.y);
    return opening ? { wall: point.wall, opening } : null;
  }

  /** The side of a wall that you look at: 1 for its outside, -1 for its inside. */
  const sideOf = (wall) => (placeOn(wall, [camera.position.x, camera.position.z]).off < 0 ? -1 : 1);

  /** How many metres a number of pixels is, at a place on the ground. */
  const metresFor = (pixels, [x, z]) => {
    const far = Math.hypot(camera.position.x - x, camera.position.y, camera.position.z - z);
    return (pixels * far * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / canvas.clientHeight;
  };

  /** While you draw, one finger or the left button no longer turns the view. */
  function setDrawing(drawing) {
    controls.enableRotate = !drawing;
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    rig.setShape(width / height);
    clearance.apply();
    // A new size empties the picture, so it is drawn again at once.
    quality.wake();
  }
  const quality = createQuality(({ pixels, grass, shadow }) => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, pixels));
    field.setGrass(grass);
    field.setShadowSize(shadow);
    renderer.shadowMap.needsUpdate = true;
  });
  // Safari on iPhones tells the new size late when the phone is turned, so the canvas itself is watched.
  new ResizeObserver(resize).observe(canvas);
  resize();
  for (const name of ['pointerdown', 'pointermove', 'wheel', 'keydown']) addEventListener(name, quality.wake, { passive: true, capture: true });
  // A phone may take the graphics away while the page is in the background. Three.js puts everything back but the shadows.
  canvas.addEventListener('webglcontextrestored', () => { renderer.shadowMap.needsUpdate = true; });

  let last = 0;
  const centre = new THREE.Vector3();
  const seen = new THREE.Vector3();
  let moving = false;
  function frame(time) {
    if (!quality.frame(time, moving)) return;
    const seconds = Math.min(0.1, (time - last) / 1000);
    last = time;
    seen.copy(camera.position);
    const swinging = animateLeaves(seconds);
    rig.update(seconds);
    const sliding = clearance.update(seconds);
    moving = swinging || sliding || seen.distanceToSquared(camera.position) > 1e-8;
    camera.updateMatrixWorld();
    handles.update();
    markers.update();
    // Look a little ahead, where most of the grass on screen is.
    centre.subVectors(controls.target, camera.position).setY(0).setLength(10).add(controls.target);
    field.update(time / 1000, centre);
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(frame);

  return {
    camera, controls, field, frame, goHome: rig.goHome, handles, markers, metresFor, openingUnder, placeUnder, quality,
    planePoint, renderer, setDrawing, show, sideOf, toggleOpen, wallUnder,
  };
}
