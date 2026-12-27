// Cuts everything on a wall off along a plane, so walls meet cleanly at a corner.
import * as THREE from 'three';

const SIZES = { position: 3, normal: 3, uv: 2, color: 3 };

/** Keeps the part of a geometry on the inner side of the plane. Triangles across it are split. */
function cutGeometry(geometry, plane) {
  const { position } = geometry.attributes;
  const far = new Float32Array(position.count);
  let [inside, outside] = [true, true];
  for (let i = 0; i < position.count; i++) {
    far[i] = plane.normal.x * position.getX(i) + plane.normal.y * position.getY(i) + plane.normal.z * position.getZ(i) + plane.constant;
    if (far[i] > 1e-5) inside = false;
    else outside = false;
  }
  if (inside) return;
  if (outside) {
    geometry.setIndex([]);
    return;
  }
  const names = Object.keys(geometry.attributes).filter((name) => SIZES[name]);
  const added = Object.fromEntries(names.map((name) => [name, []]));
  let count = position.count;
  const between = new Map();
  const split = (a, b) => {
    const key = a < b ? a * 4194304 + b : b * 4194304 + a;
    if (between.has(key)) return between.get(key);
    const t = far[a] / (far[a] - far[b]);
    for (const name of names) {
      const { array } = geometry.attributes[name];
      for (let k = 0; k < SIZES[name]; k++) added[name].push(array[a * SIZES[name] + k] * (1 - t) + array[b * SIZES[name] + k] * t);
    }
    between.set(key, count);
    return count++;
  };
  const index = [];
  const old = geometry.index.array;
  for (let i = 0; i < old.length; i += 3) {
    const shape = [];
    for (let k = 0; k < 3; k++) {
      const [a, b] = [old[i + k], old[i + ((k + 1) % 3)]];
      if (far[a] <= 0) shape.push(a);
      if (far[a] <= 0 !== far[b] <= 0) shape.push(split(a, b));
    }
    for (let k = 2; k < shape.length; k++) index.push(shape[0], shape[k - 1], shape[k]);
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

/** Leaves out every thread that reaches past the plane. */
function cutLines(geometry, plane) {
  const { array } = geometry.attributes.position;
  const kept = [];
  const point = new THREE.Vector3();
  for (let i = 0; i < array.length; i += 6) {
    if ([0, 3].every((k) => plane.distanceToPoint(point.fromArray(array, i + k)) <= 0)) kept.push(...array.subarray(i, i + 6));
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(kept, 3));
}

/** Removes everything in group on the outer side of each plane, which are given in the group's own space. */
export function trim(group, planes) {
  if (!planes.length) return;
  group.updateMatrixWorld(true);
  const toGroup = new THREE.Matrix4();
  const back = group.matrixWorld.clone().invert();
  const place = new THREE.Vector3();
  group.traverse((o) => {
    if (!o.geometry || o.frustumCulled === false) return;
    toGroup.multiplyMatrices(back, o.matrixWorld);
    for (const plane of planes) {
      if (o.isInstancedMesh) {
        let kept = 0;
        const [m, c] = [o.instanceMatrix.array, o.instanceColor.array];
        for (let i = 0; i < o.count; i++) {
          place.set(m[i * 16 + 12], m[i * 16 + 13], m[i * 16 + 14]).applyMatrix4(toGroup);
          if (plane.distanceToPoint(place) > 0.02) continue;
          m.copyWithin(kept * 16, i * 16, i * 16 + 16);
          c.copyWithin(kept * 3, i * 3, i * 3 + 3);
          kept++;
        }
        o.count = kept;
      } else if (o.userData.whole) {
        if (plane.distanceToPoint(place.setFromMatrixPosition(toGroup)) > -0.03) o.visible = false;
      } else if (o.isLineSegments) {
        cutLines(o.geometry, plane.clone().applyMatrix4(toGroup.clone().invert()));
      } else if (o.isMesh && o.geometry.index) {
        cutGeometry(o.geometry, plane.clone().applyMatrix4(toGroup.clone().invert()));
      }
    }
  });
}
