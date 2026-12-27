// Moving around: drag to turn, right-drag or two fingers to move, wheel or pinch to zoom, and the keyboard.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const EYE = 1.35;
const REACH = 70;
const HOME = { camera: [-4.2, 3.1, 11], target: [0, EYE, 0] };
const KEYS = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createCamera(canvas, groundAt) {
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 900);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.screenSpacePanning = false;
  controls.minDistance = 2;
  controls.maxDistance = 65;
  controls.maxPolarAngle = Math.PI / 2 - 0.03;

  const held = new Set();
  addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Home') goHome();
    if (KEYS[event.code] || event.code === 'KeyQ' || event.code === 'KeyE') held.add(event.code);
    held.fast = event.shiftKey;
  });
  addEventListener('keyup', (event) => {
    held.delete(event.code);
    held.fast = event.shiftKey;
  });
  addEventListener('blur', () => held.clear());

  function goHome() {
    camera.position.set(...HOME.camera);
    controls.target.set(...HOME.target);
  }
  goHome();

  const speed = new THREE.Vector2();
  const wanted = new THREE.Vector2();
  const forward = new THREE.Vector3();
  const offset = new THREE.Vector3();
  let turning = 0;

  function update(seconds) {
    // Keys: speed up and slow down softly, and go faster when zoomed out.
    wanted.set(0, 0);
    for (const code of held) if (KEYS[code]) wanted.add(offset.set(...KEYS[code], 0));
    const distance = camera.position.distanceTo(controls.target);
    if (wanted.lengthSq()) wanted.normalize().multiplyScalar((2.5 + distance * 0.45) * (held.fast ? 2.2 : 1));
    const ease = 1 - Math.exp(-seconds * 9);
    speed.lerp(wanted, ease);
    turning += (((held.has('KeyQ') ? -1 : 0) + (held.has('KeyE') ? 1 : 0)) * 1.4 - turning) * ease;

    forward.subVectors(controls.target, camera.position).setY(0).normalize();
    const x = (-forward.z * speed.x + forward.x * speed.y) * seconds;
    const z = (forward.x * speed.x + forward.z * speed.y) * seconds;
    camera.position.x += x;
    camera.position.z += z;
    controls.target.x += x;
    controls.target.z += z;
    if (Math.abs(turning) > 0.001) {
      offset.subVectors(camera.position, controls.target).applyAxisAngle(camera.up, turning * seconds);
      camera.position.addVectors(controls.target, offset);
    }

    // Stay within reach of the building, and follow the hills up and down.
    const away = Math.hypot(controls.target.x, controls.target.z);
    if (away > REACH) {
      const back = REACH / away - 1;
      offset.set(controls.target.x * back, 0, controls.target.z * back);
      controls.target.add(offset);
      camera.position.add(offset);
    }
    const rise = groundAt(controls.target.x, controls.target.z) + EYE - controls.target.y;
    controls.target.y += rise;
    camera.position.y += rise;
    controls.update();
    camera.position.y = Math.max(camera.position.y, groundAt(camera.position.x, camera.position.z) + 0.45);
  }

  return { camera, controls, goHome, update };
}
