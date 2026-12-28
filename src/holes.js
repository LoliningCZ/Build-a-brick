// Cuts holes of any shape into a finished wall, through its planks, stones, plaster and beams.
import * as THREE from 'three';

const SIZES = { position: 3, normal: 3, uv: 2, color: 3 };

/** Splits a shape along a line. far(p) is below 0 on the first side. A corner is a list of numbers that starts with x, y, z. */
function split(shape, far) {
  const [before, after] = [[], []];
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length];
    const [p, q] = [far(a), far(b)];
    if (p <= 0) before.push(a);
    if (p >= 0) after.push(a);
    if (p * q < 0) {
      const t = p / (p - q);
      const middle = a.map((v, k) => v + (b[k] - v) * t);
      before.push(middle);
      after.push(middle);
    }
  });
  return [before, after];
}

const solid = (shape) => shape.length > 2;

/** What stays of a shape around a hole, as a list of shapes. */
function around(shape, { x, y, steps }) {
  const kept = [];
  let rest = shape;
  for (const { y0, y1, x0, x1, a0 = -x0, a1 = -x1, b0 = x0, b1 = x1 } of steps) {
    const [below, above] = split(rest, (p) => p[1] - y - y0);
    if (solid(below)) kept.push(below);
    if (!solid(above)) return kept;
    const [level, higher] = split(above, (p) => p[1] - y - y1);
    if (solid(level)) {
      const side = (p, from, to) => x + from + ((to - from) * (p[1] - y - y0)) / (y1 - y0);
      const [left, middle] = split(level, (p) => p[0] - side(p, a0, a1));
      if (solid(left)) kept.push(left);
      const [, right] = split(middle, (p) => p[0] - side(p, b0, b1));
      if (solid(right)) kept.push(right);
    }
    if (!solid(higher)) return kept;
    rest = higher;
  }
  kept.push(rest);
  return kept;
}

/** Removes the insides of the holes from all meshes in group. A hole is { x, y, steps }, with steps from stepsOf or rowsOf. */
export function cutHoles(group, holes) {
  if (!holes.length) return;
  const bounds = holes.map(({ x, y, steps }) => {
    const left = Math.min(...steps.flatMap(({ x0, x1, a0 = -x0, a1 = -x1 }) => [a0, a1]));
    const right = Math.max(...steps.flatMap(({ x0, x1, b0 = x0, b1 = x1 }) => [b0, b1]));
    return [x + left, x + right, y + steps[0].y0, y + steps.at(-1).y1];
  });
  group.updateMatrixWorld(true);
  const back = group.matrixWorld.clone().invert();
  const matrix = new THREE.Matrix4();
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry.index) return;
    // Everything a wall is made of stands straight in it.
    matrix.multiplyMatrices(back, o.matrixWorld);
    const [moveX, moveY] = [matrix.elements[12], matrix.elements[13]];
    const { geometry } = o;
    const names = Object.keys(geometry.attributes).filter((name) => SIZES[name]).sort((p, q) => (q === 'position') - (p === 'position'));
    const arrays = names.map((name) => geometry.attributes[name].array);
    const place = geometry.attributes.position.array;
    const old = geometry.index.array;
    const index = [];
    const added = names.map(() => []);
    let count = geometry.attributes.position.count;
    let changed = false;
    for (let i = 0; i < old.length; i += 3) {
      const corners = [old[i], old[i + 1], old[i + 2]];
      const xs = corners.map((c) => place[c * 3] + moveX);
      const ys = corners.map((c) => place[c * 3 + 1] + moveY);
      const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const near = holes.filter((_, h) => right > bounds[h][0] && left < bounds[h][1] && high > bounds[h][2] && low < bounds[h][3]);
      if (!near.length) {
        index.push(...corners);
        continue;
      }
      changed = true;
      let shapes = [corners.map((c) => names.flatMap((name, n) => Array.from(arrays[n].subarray(c * SIZES[name], (c + 1) * SIZES[name]))))];
      for (const hole of near) shapes = shapes.flatMap((shape) => around(shape, { ...hole, x: hole.x - moveX, y: hole.y - moveY }));
      for (const shape of shapes) {
        for (const corner of shape) {
          let from = 0;
          names.forEach((name, n) => {
            for (let k = 0; k < SIZES[name]; k++) added[n].push(corner[from + k]);
            from += SIZES[name];
          });
        }
        for (let k = 2; k < shape.length; k++) index.push(count, count + k - 1, count + k);
        count += shape.length;
      }
    }
    if (!changed) return;
    names.forEach((name, n) => {
      const all = new Float32Array(arrays[n].length + added[n].length);
      all.set(arrays[n]);
      all.set(added[n], arrays[n].length);
      geometry.setAttribute(name, new THREE.BufferAttribute(all, SIZES[name]));
    });
    geometry.setIndex(index);
  });
}
