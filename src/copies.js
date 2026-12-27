import * as THREE from 'three';

/** Collects many copies of one shape, each with its own place and colour. */
export class Copies {
  constructor(room = 20000) {
    this.matrices = new Float32Array(room * 16);
    this.colors = new Float32Array(room * 3);
    this.room = room;
    this.count = 0;
  }

  clear() {
    this.count = 0;
  }

  add(matrix, color) {
    if (this.count === this.room) return;
    matrix.toArray(this.matrices, this.count * 16);
    color.toArray(this.colors, this.count * 3);
    this.count++;
  }

  /** Adds the copies of another collection whose place on the wall passes the test. */
  addFrom(other, test) {
    for (let i = 0; i < other.count; i++) {
      if (this.count === this.room || !test(other.matrices[i * 16 + 12], other.matrices[i * 16 + 13])) continue;
      this.matrices.set(other.matrices.subarray(i * 16, i * 16 + 16), this.count * 16);
      this.colors.set(other.colors.subarray(i * 3, i * 3 + 3), this.count * 3);
      this.count++;
    }
  }

  mesh(geometry, material) {
    const mesh = new THREE.InstancedMesh(geometry, material, 0);
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(this.matrices.slice(0, this.count * 16), 16);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(this.colors.slice(0, this.count * 3), 3);
    mesh.count = this.count;
    return mesh;
  }
}

/** Goes softly from 0 to 1 while v goes from one number to the other. */
export const smooth = (from, to, v) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
