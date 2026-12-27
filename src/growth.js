// What settles on a wall: snow and icicles for an icy one, cushions of moss for a mossy one.
import * as THREE from 'three';
import { createRandom } from './random.js';

/** A soft uneven layer along the top. Where it would be thinner than nothing, it sinks into the wall. */
function buildLayer(length, depth, y, thicknessAt) {
  const g = new THREE.PlaneGeometry(length, depth, Math.round(length / 0.06), 8);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    const round = 1 - Math.abs(z / (depth / 2)) ** 3;
    p.setY(i, y - 0.02 + Math.max(0, thicknessAt(x, z)) * round);
  }
  g.computeVertexNormals();
  return g;
}

const waves = (x, z) => 0.5 + 0.28 * Math.sin(x * 3.1 + z * 4) + 0.22 * Math.sin(x * 7.3 + 1.7 + z * 9);

export function buildGrowth({ length, height, thickness, finish }, materials) {
  const group = new THREE.Group();
  const random = createRandom(21);
  const over = finish.material === 'stone' ? 0.14 : 0.12;
  const reach = finish.material === 'stone' ? 0.2 : 0.24;
  const depth = thickness + over;

  if (finish.special === 'icy') {
    group.add(new THREE.Mesh(buildLayer(length + reach, depth, height, (x, z) => 0.05 + 0.07 * waves(x, z)), materials.snow));
    const count = Math.round(length * 7);
    const cone = new THREE.ConeGeometry(0.016, 1, 6);
    cone.rotateX(Math.PI);
    cone.translate(0, -0.5, 0);
    const icicles = new THREE.InstancedMesh(cone, materials.ice, count * 2);
    const m = new THREE.Matrix4();
    const lip = finish.material === 'stone' ? 0.16 : 0.2;
    for (let i = 0; i < count * 2; i++) {
      const side = i % 2 ? 1 : -1;
      const long = 0.04 + 0.15 * random() ** 2;
      const wide = 0.6 + long * 4;
      m.makeScale(wide, long, wide);
      m.setPosition((random() - 0.5) * length, height - lip + 0.004, side * (depth / 2 - 0.02));
      icicles.setMatrixAt(i, m);
    }
    group.add(icicles);
  }

  if (finish.special === 'mossy') {
    group.add(new THREE.Mesh(buildLayer(length + reach - 0.03, depth - 0.02, height, (x, z) => 0.17 * waves(x, z) - 0.055), materials.moss));
  }
  return group;
}
