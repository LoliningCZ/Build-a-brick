// The dots around a selected door or window that scale it.
import * as THREE from 'three';
import { curvesWindows, placeAt } from './curve.js';
import { standOn } from './wall-group.js';

const EDGES = [
  { left: true }, { right: true }, { top: true }, { bottom: true },
  { left: true, top: true }, { right: true, top: true }, { left: true, bottom: true }, { right: true, bottom: true },
];

function dotTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.arc(32, 32, 24, 0, Math.PI * 2);
  ctx.fillStyle = '#fff8e8';
  ctx.fill();
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#55803a';
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createHandles(scene, camera, canvas) {
  const material = new THREE.SpriteMaterial({ map: dotTexture(), depthTest: false, fog: false });
  // Lies on the wall, so the dots can be placed in the wall's own measures.
  const frame = new THREE.Group();
  scene.add(frame);
  const local = new THREE.Vector3();
  const world = new THREE.Vector3();
  const dots = EDGES.map((edges) => {
    const sprite = new THREE.Sprite(material);
    sprite.renderOrder = 10;
    sprite.visible = false;
    frame.add(sprite);
    return { edges, sprite };
  });
  let shown = null;
  let around = null;
  let depth = 0;
  let side = 1;

  /** Shows the dots on an opening, or hides them when opening is null. */
  function show(opening, wall) {
    shown = opening;
    around = opening?.type === 'window' && curvesWindows(wall) ? wall : null;
    if (opening) standOn(frame, wall, opening.x + opening.width / 2);
    for (const { edges, sprite } of dots) {
      // A door stands on the ground, so it has no lower dots.
      sprite.visible = Boolean(opening) && !(edges.bottom && opening.type === 'door');
      if (!sprite.visible) continue;
      const x = edges.left ? 0 : edges.right ? 1 : 0.5;
      const y = edges.bottom ? 0 : edges.top ? 1 : 0.5;
      sprite.userData.x = opening.width * (x - 0.5);
      sprite.position.set(sprite.userData.x, opening.y + opening.height * y, 0);
      depth = wall.thickness / 2 + 0.05;
    }
    update();
  }

  /** Keeps the dots on the side of the wall you look at, and the same size on screen. */
  function update() {
    if (!shown) return;
    side = Math.sign(frame.worldToLocal(local.copy(camera.position)).z) || 1;
    const perPixel = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / canvas.clientHeight;
    for (const { sprite } of dots) {
      sprite.position.z = side * depth;
      if (around) {
        // Along a curved window, the dots follow the wall.
        const [x, z] = placeAt(around, shown.x + shown.width / 2 + sprite.userData.x, side * depth);
        frame.worldToLocal(local.set(x, 0, z));
        sprite.position.set(local.x, sprite.position.y, local.z);
      }
      sprite.scale.setScalar(sprite.getWorldPosition(world).distanceTo(camera.position) * perPixel * 22);
    }
  }

  const screen = new THREE.Vector3();
  function onScreen({ sprite }) {
    const box = canvas.getBoundingClientRect();
    sprite.getWorldPosition(screen).project(camera);
    return { x: box.left + ((screen.x + 1) / 2) * box.width, y: box.top + ((1 - screen.y) / 2) * box.height };
  }

  /** The edges to drag when the pointer is on a dot, or null. */
  function at(event) {
    if (!shown) return null;
    const [left, right] = [onScreen(dots[0]), onScreen(dots[1])];
    // On a tiny opening the dots leave room in the middle for moving it.
    const room = Math.hypot(right.x - left.x, right.y - left.y) * 0.3;
    let nearest = null;
    let distance = Math.max(8, Math.min(event.pointerType === 'touch' ? 26 : 16, room));
    for (const dot of dots) {
      if (!dot.sprite.visible) continue;
      const p = onScreen(dot);
      const d = Math.hypot(event.clientX - p.x, event.clientY - p.y);
      if (d < distance) [nearest, distance] = [dot.edges, d];
    }
    return nearest;
  }

  function cursorFor(edges) {
    if (!edges.left && !edges.right) return 'ns-resize';
    if (!edges.top && !edges.bottom) return 'ew-resize';
    const fromBehind = side < 0;
    return Boolean(edges.left) === Boolean(edges.top) !== fromBehind ? 'nwse-resize' : 'nesw-resize';
  }

  return { at, cursorFor, show, update };
}
