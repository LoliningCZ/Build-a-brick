// Bends a finished wall along part of a circle. Everything flat enough follows the curve: planks,
// stones, beams and what grows on them. Doors and the panes of windows stay flat and only turn with it.
import * as THREE from 'three';

const SIZES = { position: 3, normal: 3, uv: 2, color: 3 };
const UP = new THREE.Vector3(0, 1, 0);

/** Splits all triangles that cross one of the lines, which are places along the wall in order, so the shape can bend there. */
function slice(geometry, lines) {
  const names = Object.keys(geometry.attributes).filter((name) => SIZES[name]);
  const { array: place } = geometry.attributes.position;
  let count = geometry.attributes.position.count;
  const added = Object.fromEntries(names.map((name) => [name, []]));
  const old = geometry.index?.array ?? Uint32Array.from({ length: count }, (_, i) => i);
  const index = [];
  const first = place.length;
  const x = (i) => (i * 3 < first ? place[i * 3] : added.position[i * 3 - first]);
  const mix = (a, b, t) => {
    for (const name of names) {
      const { array } = geometry.attributes[name];
      const size = SIZES[name];
      const at = (i) => (i < array.length ? array[i] : added[name][i - array.length]);
      const values = Array.from({ length: size }, (_, k) => at(a * size + k) * (1 - t) + at(b * size + k) * t);
      added[name].push(...values);
    }
    return count++;
  };
  for (let i = 0; i < old.length; i += 3) {
    let rest = [old[i], old[i + 1], old[i + 2]];
    const xs = rest.map(x);
    const [low, high] = [Math.min(...xs) + 1e-6, Math.max(...xs) - 1e-6];
    for (const line of lines) {
      if (line <= low) continue;
      if (line >= high || rest.length < 3) break;
      const [before, after] = [[], []];
      rest.forEach((a, j) => {
        const b = rest[(j + 1) % rest.length];
        const [p, q] = [x(a) - line, x(b) - line];
        if (p <= 0) before.push(a);
        if (p >= 0) after.push(a);
        if (p * q < 0) {
          const middle = mix(a, b, p / (p - q));
          before.push(middle);
          after.push(middle);
        }
      });
      for (let j = 2; j < before.length; j++) index.push(before[0], before[j - 1], before[j]);
      rest = after;
    }
    for (let j = 2; j < rest.length; j++) index.push(rest[0], rest[j - 1], rest[j]);
  }
  for (const name of names) {
    const { array } = geometry.attributes[name];
    const all = new Float32Array(array.length + added[name].length);
    all.set(array);
    all.set(added[name], array.length);
    geometry.setAttribute(name, new THREE.BufferAttribute(all, SIZES[name]));
  }
  geometry.setIndex(index);
}

/** The shader of the special finishes looks at the place on the wall as if it were straight. */
export function rememberPlaces(group) {
  group.traverse((o) => {
    if (o.isMesh && o.geometry.attributes.position) o.geometry.setAttribute('place', o.geometry.attributes.position);
  });
}

/**
 * Bends group, whose x runs along the wall from -length / 2 to length / 2. radius is below 0 for a wall
 * that bulges to its inside, where z is below 0, and Infinity for one that stays straight. dip gives how far a flat
 * part of some width moves out. extra has more places along the wall where everything is split.
 */
export function bendGroup(group, length, radius, dip, extra = []) {
  const edge = length / 2;
  // An even number of steps on both sides of the middle, which ends exactly at the ends of the wall.
  const step = edge / Math.ceil(edge / Math.sqrt(8 * 0.002 * Math.abs(radius)));
  const bends = Number.isFinite(radius);
  const count = bends ? Math.round(edge / step) : 0;
  const lines = [...(bends ? Array.from({ length: count * 2 + 1 }, (_, i) => (i - count) * step) : []), ...extra].sort((p, q) => p - q)
    .filter((line, i, all) => !i || line - all[i - 1] > 1e-6);
  const turned = (s, z) => [(radius + z) * Math.sin(s / radius), (radius + z) * Math.cos(s / radius) - radius];
  const angleAt = (x) => Math.max(-edge, Math.min(edge, x)) / radius;
  /** Where a place on the straight wall ends up. Between two steps it stays on a straight line. */
  const move = (x, z) => {
    if (!bends) return [x, z];
    if (Math.abs(x) >= edge - 1e-9) {
      const [end, angle] = [Math.sign(x) * edge, angleAt(x)];
      const [u, w] = turned(end, z);
      return [u + (x - end) * Math.cos(angle), w - (x - end) * Math.sin(angle)];
    }
    const from = Math.floor(x / step) * step;
    const t = (x - from) / step;
    const [p, q] = [turned(from, z), turned(from + step, z)];
    return [p[0] * (1 - t) + q[0] * t, p[1] * (1 - t) + q[1] * t];
  };

  /** The matrix that moves something small and stiff from the straight wall to the curve. */
  const stiff = (x, off = 0) => {
    const [u, w] = move(x, off);
    return new THREE.Matrix4().makeRotationY(angleAt(x)).setPosition(u, 0, w)
      .multiply(new THREE.Matrix4().makeTranslation(-x, 0, 0));
  };

  const matrix = new THREE.Matrix4();
  const turn = new THREE.Matrix4();
  function bendCopies(array, count, toGroup) {
    for (let i = 0; i < count; i++) {
      matrix.fromArray(array, i * 16).premultiply(toGroup);
      const [x, y, z] = [matrix.elements[12], matrix.elements[13], matrix.elements[14]];
      const [u, w] = move(x, z);
      matrix.premultiply(turn.makeRotationY(angleAt(x))).setPosition(u, y, w).toArray(array, i * 16);
    }
  }

  function bendGeometry(geometry, withSlices) {
    if (withSlices) slice(geometry, lines);
    const position = geometry.attributes.position.clone();
    const { normal } = geometry.attributes;
    const n = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const [u, w] = move(x, position.getZ(i));
      if (normal) {
        n.fromBufferAttribute(normal, i).applyAxisAngle(UP, angleAt(x));
        normal.setXYZ(i, n.x, n.y, n.z);
      }
      position.setXYZ(i, u, position.getY(i), w);
    }
    if (withSlices) geometry.setAttribute('place', geometry.attributes.position);
    geometry.setAttribute('position', position);
    geometry.boundingSphere = geometry.boundingBox = null;
  }

  group.updateMatrixWorld(true);
  const back = group.matrixWorld.clone().invert();
  const place = new THREE.Vector3();
  (function visit(parent) {
    for (const o of parent.children) {
      const toGroup = new THREE.Matrix4().multiplyMatrices(back, o.matrixWorld);
      const { opening, whole } = o.userData;
      if (opening || whole) {
        const x = opening ? opening.x : place.setFromMatrixPosition(toGroup).x;
        toGroup.premultiply(stiff(x, opening ? dip(opening.width) : 0));
        toGroup.decompose(o.position, o.quaternion, o.scale);
      } else if (o.isInstancedMesh) {
        bendCopies(o.instanceMatrix.array, o.count, toGroup);
        // Vines in front of a window are drawn again when it opens, and have to be bent again.
        o.userData.bend = (array, count) => bendCopies(array, count, toGroup);
        o.position.set(0, 0, 0);
      } else if (o.geometry) {
        o.geometry.applyMatrix4(toGroup);
        bendGeometry(o.geometry, o.isMesh);
        o.position.set(0, 0, 0);
      } else {
        visit(o);
        // Its own place is now part of everything in it.
        new THREE.Matrix4().decompose(o.position, o.quaternion, o.scale);
      }
    }
  })(group);
}
