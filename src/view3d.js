// The three.js scene: renderer, the field and the wall.
import * as THREE from 'three';
import { createCamera } from './camera.js';
import { openingAt } from './openings.js';
import { createField } from './field.js';
import { createMaterials } from './materials.js';
import { createHandles } from './handles.js';
import { buildWall } from './walls.js';

export function createView(canvas, wall, biome) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const field = createField(scene, biome, wall);
  const rig = createCamera(canvas, field.groundAt);
  const { camera, controls } = rig;
  const materials = createMaterials();
  const handles = createHandles(scene, camera, canvas);
  let wallGroup = null;
  let leaves = [];
  let moveSoftThings = null;

  // How far each door or window is open, from 0 to 1. It is a look, not a change to the building.
  const openness = new Map();
  const opennessOf = (id) => openness.get(id) ?? { value: 0, target: 0 };
  const easedOpenness = (id) => {
    const t = opennessOf(id).value;
    return t * t * (3 - 2 * t);
  };
  /** Puts all doors and windows, and the vines or cobwebs in front of them, where they belong right now. */
  function swingAll() {
    for (const leaf of leaves) leaf.rotation.y = leaf.userData.openAngle * easedOpenness(leaf.userData.openingId);
    // Vines and cobwebs are out of the way before the window reaches them.
    moveSoftThings?.((id) => Math.min(1, easedOpenness(id) * 3));
  }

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
    if (moving) swingAll();
  }

  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
    new THREE.LineBasicMaterial({ color: '#fff3b8' }),
  );
  outline.visible = false;
  scene.add(outline);

  /** Shows the wall. marked is the opening to outline, if any; scalable adds the handles to it. */
  function showWall(data, { marked, scalable, wallMarked }) {
    if (wallGroup) {
      scene.remove(wallGroup);
      wallGroup.traverse((o) => {
        o.geometry?.dispose();
        if (o.isInstancedMesh) o.dispose();
      });
    }
    wallGroup = buildWall(data, materials);
    scene.add(wallGroup);
    leaves = [];
    moveSoftThings = null;
    wallGroup.traverse((o) => {
      if (o.userData.openingId) leaves.push(o);
      if (o.userData.makeWay) moveSoftThings = o.userData.makeWay;
    });
    swingAll();
    handles.show(scalable ? marked : null, data);
    outline.visible = Boolean(marked);
    if (marked) {
      outline.scale.set(marked.width + 0.26, marked.height + 0.2, data.thickness + 0.24);
      outline.position.set(marked.x + marked.width / 2 - data.length / 2, marked.y + marked.height / 2 + 0.01, 0);
    } else if (wallMarked) {
      outline.visible = true;
      outline.scale.set(data.length + 0.36, data.height + 0.12, data.thickness + 0.3);
      outline.position.set(0, data.height / 2 + 0.02, 0);
    }
  }

  const raycaster = new THREE.Raycaster();
  const hit = new THREE.Vector3();

  function aim(event) {
    const box = canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    raycaster.setFromCamera(pointer, camera);
  }

  /** Where the pointer touches the wall, in wall coordinates, or null when it misses. */
  function wallPoint(event, data) {
    aim(event);
    const half = new THREE.Vector3(data.length / 2, data.height, data.thickness / 2);
    const bounds = new THREE.Box3(new THREE.Vector3(-half.x, 0, -half.z), half);
    if (!raycaster.ray.intersectBox(bounds, hit)) return null;
    return { x: hit.x + data.length / 2, y: hit.y };
  }

  /** Like wallPoint, but carries on past the wall's edges. Used while dragging. */
  function planePoint(event, data) {
    aim(event);
    const facing = Math.sign(camera.position.z) || 1;
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, facing), -data.thickness / 2);
    if (!raycaster.ray.intersectPlane(plane, hit)) return null;
    return { x: hit.x + data.length / 2, y: hit.y };
  }

  /** The door or window under the pointer, including a leaf that stands open in front of the wall. */
  function openingUnder(event, data) {
    const point = wallPoint(event, data);
    const wallDistance = point ? raycaster.ray.origin.distanceTo(hit) : Infinity;
    const [leafHit] = raycaster.intersectObjects(leaves, true);
    if (leafHit && leafHit.distance < wallDistance + 0.3) {
      let o = leafHit.object;
      while (!o.userData.openingId) o = o.parent;
      return data.openings.find((opening) => opening.id === o.userData.openingId) ?? null;
    }
    return point && openingAt(data, point.x, point.y);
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
    handles.update();
    // Look a little ahead, where most of the grass on screen is.
    centre.subVectors(controls.target, camera.position).setY(0).setLength(10).add(controls.target);
    field.update(time / 1000, centre);
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(frame);

  return { camera, controls, field, frame, goHome: rig.goHome, handles, openingUnder, planePoint, renderer, showWall, toggleOpen, wallPoint };
}
