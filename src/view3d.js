// The three.js scene: renderer, the field and the building, and what the pointer touches in it.
import * as THREE from 'three';
import { createBuilding } from './building.js';
import { createCamera } from './camera.js';
import { openingAt } from './openings.js';
import { createField } from './field.js';
import { createMarkers } from './markers.js';
import { createMaterials } from './materials.js';
import { createHandles } from './handles.js';
import { standOn } from './wall-group.js';

export function createView(canvas, biome) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const field = createField(scene, biome);
  const rig = createCamera(canvas, field.groundAt);
  const { camera, controls } = rig;
  const building = createBuilding(scene, createMaterials());
  const handles = createHandles(scene, camera, canvas);
  const markers = createMarkers(scene, camera, canvas);

  // How far each door or window is open, from 0 to 1. It is a look, not a change to the building.
  const openness = new Map();
  const opennessOf = (id) => openness.get(id) ?? { value: 0, target: 0 };
  const easedOpenness = (id) => {
    const t = opennessOf(id).value;
    return t * t * (3 - 2 * t);
  };

  function toggleOpen(id) {
    const { value, target } = opennessOf(id);
    openness.set(id, { value, target: target ? 0 : 1 });
  }

  function animateLeaves(seconds) {
    let moving = false;
    for (const state of openness.values()) {
      if (state.value === state.target) continue;
      const step = Math.min(seconds / 0.7, Math.abs(state.target - state.value));
      state.value += Math.sign(state.target - state.value) * step;
      moving = true;
    }
    if (moving) building.swing(easedOpenness);
  }

  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
    new THREE.LineBasicMaterial({ color: '#fff3b8' }),
  );
  const outlineFrame = new THREE.Group().add(outline);
  outline.visible = false;
  scene.add(outlineFrame);

  /**
   * Shows the building. marked is { wall, opening } or { wall } to outline, scalable adds the dots to a
   * door or window, draft is the wall being drawn as { wall, wrong }, and signs are for the markers.
   */
  function show(walls, { marked = null, scalable = false, draft = null, signs = {} } = {}) {
    const { rooms, changed } = building.show(walls);
    if (changed) {
      building.swing(easedOpenness);
      const places = walls.flatMap((w) => [w.a, w.b]);
      const middle = [0, 1].map((k) => (places.length ? (Math.min(...places.map((p) => p[k])) + Math.max(...places.map((p) => p[k]))) / 2 : 0));
      const radius = Math.max(0, ...places.map((p) => Math.hypot(p[0] - middle[0], p[1] - middle[1])));
      const site = { x: middle[0], z: middle[1], radius };
      field.setBuilding(walls, rooms, site);
      rig.setHome(site);
    }
    building.showDraft(draft?.wall, walls, draft?.wrong);

    const opening = marked?.opening;
    handles.show(scalable && opening ? opening : null, marked?.wall);
    outline.visible = Boolean(marked);
    if (marked) {
      const { wall } = marked;
      standOn(outlineFrame, wall);
      if (opening) {
        outline.scale.set(opening.width + 0.26, opening.height + 0.2, wall.thickness + 0.24);
        outline.position.set(opening.x + opening.width / 2 - wall.length / 2, opening.y + opening.height / 2 + 0.01, 0);
      } else {
        outline.scale.set(wall.length + 0.36, wall.height + 0.12, wall.thickness + 0.3);
        outline.position.set(0, wall.height / 2 + 0.02, 0);
      }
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

  // Helps to look at the pointer's line of sight from the point of view of one wall.
  const stand = new THREE.Object3D();
  const inverse = new THREE.Matrix4();
  const localRay = new THREE.Ray();
  function lookFrom(wall) {
    standOn(stand, wall);
    localRay.copy(raycaster.ray).applyMatrix4(inverse.copy(stand.matrixWorld).invert());
  }

  /** The nearest wall under the pointer, as { wall, x, y, distance } in that wall's own measures, or null. */
  function wallUnder(event, walls) {
    aim(event);
    let nearest = null;
    for (const wall of walls) {
      lookFrom(wall);
      const half = new THREE.Vector3(wall.length / 2, wall.height, wall.thickness / 2);
      const bounds = new THREE.Box3(new THREE.Vector3(-half.x, 0, -half.z), half);
      if (!localRay.intersectBox(bounds, hit)) continue;
      const distance = localRay.origin.distanceTo(hit);
      if (!nearest || distance < nearest.distance) nearest = { wall, x: hit.x + wall.length / 2, y: hit.y, distance };
    }
    return nearest;
  }

  /** Where the pointer is on the face of a wall. Carries on past its edges. Used while dragging. */
  function planePoint(event, wall) {
    aim(event);
    lookFrom(wall);
    const facing = Math.sign(localRay.origin.z) || 1;
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, facing), -wall.thickness / 2);
    if (!localRay.intersectPlane(plane, hit)) return null;
    return { x: hit.x + wall.length / 2, y: hit.y };
  }

  /** The [x, z] place under the pointer at some height above the ground, or null when it points at the sky. */
  function placeUnder(event, height = 0) {
    aim(event);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -height);
    if (!raycaster.ray.intersectPlane(plane, hit) || raycaster.ray.origin.distanceTo(hit) > 120) return null;
    return [hit.x, hit.z];
  }

  /** The door or window under the pointer, including a leaf that stands open, as { wall, opening }, or null. */
  function openingUnder(event, walls) {
    const point = wallUnder(event, walls);
    const leaves = building.getLeaves();
    const [leafHit] = raycaster.intersectObjects(leaves.map(({ leaf }) => leaf), true);
    if (leafHit && leafHit.distance < (point?.distance ?? Infinity) + 0.3) {
      let o = leafHit.object;
      while (!o.userData.openingId) o = o.parent;
      const wall = walls.find((w) => w.id === leaves.find(({ leaf }) => leaf === o)?.wallId);
      const opening = wall?.openings.find(({ id }) => id === o.userData.openingId);
      return opening ? { wall, opening } : null;
    }
    const opening = point && openingAt(point.wall, point.x, point.y);
    return opening ? { wall: point.wall, opening } : null;
  }

  /** How many metres a number of pixels is, at a place on the ground. */
  const metresFor = (pixels, [x, z]) => {
    const far = Math.hypot(camera.position.x - x, camera.position.y, camera.position.z - z);
    return (pixels * far * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / canvas.clientHeight;
  };

  /** While you draw, one finger or the left button no longer turns the view. */
  function setDrawing(drawing) {
    controls.mouseButtons.LEFT = drawing ? null : THREE.MOUSE.ROTATE;
    controls.touches.ONE = drawing ? null : THREE.TOUCH.ROTATE;
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  let last = 0;
  const centre = new THREE.Vector3();
  function frame(time) {
    const seconds = Math.min(0.1, (time - last) / 1000);
    last = time;
    animateLeaves(seconds);
    rig.update(seconds);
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
    camera, controls, field, frame, goHome: rig.goHome, handles, markers, metresFor, openingUnder, placeUnder,
    planePoint, renderer, setDrawing, show, toggleOpen, wallUnder,
  };
}
