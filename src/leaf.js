// Shared by doors and windows: a hinged part that swings open towards the front of the wall.
import * as THREE from 'three';

/** Just under a right angle, so neighbouring leaves never cut into each other or the frame. */
const OPEN_ANGLE = THREE.MathUtils.degToRad(86);

/**
 * side is 1 when the hinge is on the left and the leaf reaches right, -1 for the mirror image.
 * Parts go in the returned pivot, measured from the hinge.
 */
export function createLeaf(x, y, z, side) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  // move gets how far it is open, from 0 to 1.
  pivot.userData.move = (open) => { pivot.rotation.y = -side * OPEN_ANGLE * open; };
  return pivot;
}

/** A box given by its distance from the hinge, so left and right leaves share the same code. */
export function addFromHinge(boxes, side, [near, y0, z0], [far, y1, z1], options) {
  const [a, b] = side > 0 ? [near, far] : [-far, -near];
  boxes.add([a, y0, z0], [b, y1, z1], options);
}

/** Splits a length into equal parts of roughly the wanted size. */
export function divide(length, wanted, least = 1) {
  const count = Math.max(least, Math.round(length / wanted));
  return { count, size: length / count };
}
