// The land around the building: ground, grass, flowers, sky and sunlight, all built from a biome.
import * as THREE from 'three';
import { placeAt, stepsAlong } from './curve.js';
import { createFixedRandom } from './random.js';

// Grass fills two squares around the place you look at, dense nearby and thinner further out.
// They move along with you. Beyond them, the painted ground takes over.
const GRASS_NEAR = 14;
const GRASS_FAR = 40;
const GROUND_RADIUS = 330;
/** Width of the square in which building keeps the grass away. */
const BUILT_SIZE = 64;
/** How far from a wall the grass still knows that it is there, how finely that is drawn, and how much air stays between them. */
const WALL_NEAR = 0.9;
const WALL_STEPS = 27;
const WALL_AIR = 0.08;

/** Flat where you build, rolling hills further out. */
export function groundHeight(x, z, hillHeight) {
  const far = THREE.MathUtils.smoothstep(Math.hypot(x, z), 28, 84);
  const waves = Math.sin(x * 0.055 + 1.3) * Math.cos(z * 0.047) + 0.6 * Math.sin(x * 0.021 - z * 0.034);
  return far * hillHeight * (waves * 0.6 + 0.45);
}

/** Short strokes in the grass colours, so the ground looks grown over from far away. */
function groundTexture(biome) {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const random = createFixedRandom(4);
  ctx.fillStyle = biome.ground;
  ctx.fillRect(0, 0, size, size);
  const color = new THREE.Color();
  for (let i = 0; i < 15000; i++) {
    color.set(biome.grassColors[Math.floor(random() * biome.grassColors.length)]).multiplyScalar(0.5 + random() * 0.6);
    ctx.strokeStyle = `#${color.getHexString()}`;
    ctx.lineWidth = 2 + random() * 3;
    const [x, y, angle, long] = [random() * size, random() * size, random() * Math.PI * 2, 10 + random() * 16];
    // Strokes that cross an edge come back on the other side.
    for (const sx of [0, x > size / 2 ? -size : size]) {
      for (const sy of [0, y > size / 2 ? -size : size]) {
        ctx.beginPath();
        ctx.moveTo(x + sx, y + sy);
        ctx.lineTo(x + sx + Math.cos(angle) * long, y + sy + Math.sin(angle) * long);
        ctx.stroke();
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function createGround(biome) {
  // Rings give the hills enough points to bend.
  const geometry = new THREE.RingGeometry(0.01, GROUND_RADIUS, 160, 90);
  geometry.rotateX(-Math.PI / 2);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, groundHeight(p.getX(i), p.getZ(i), biome.hillHeight));
  geometry.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({ map: groundTexture(biome) });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `varying vec2 vGround;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position.xz;');
    // Two sizes of the same texture hide the repeats, and wide patches break up the hills.
    shader.fragmentShader = `varying vec2 vGround;\n${shader.fragmentShader}`
      .replace('#include <map_fragment>', `
        vec2 g = vGround;
        vec3 fine = texture2D(map, g / 7.0).rgb;
        vec3 wide = texture2D(map, vec2(g.y, -g.x) / 31.0).rgb;
        float patches = 0.5 + 0.25 * sin(g.x * 0.31 + 2.0 * sin(g.y * 0.11)) + 0.25 * cos(g.y * 0.27 + 1.5 * sin(g.x * 0.09));
        diffuseColor.rgb *= mix(fine, wide, 0.4) * (0.9 + 0.3 * patches);`);
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

/** One small tuft of bent blades. Each blade is darker at its foot. */
function tuftGeometry() {
  const position = [];
  const color = [];
  const index = [];
  const random = createFixedRandom(7);
  for (let b = 0; b < 4; b++) {
    const angle = (b / 4) * Math.PI * 2 + random();
    const [dx, dz] = [Math.cos(angle), Math.sin(angle)];
    const height = 0.6 + random() * 0.4;
    const lean = 0.12 + random() * 0.3;
    const start = position.length / 3;
    for (const [t, half] of [[0, 0.045], [0.5, 0.035], [1, 0]]) {
      const out = 0.06 + lean * t * t;
      for (const side of half ? [-1, 1] : [0]) {
        position.push(dx * out - dz * half * side, height * t, dz * out + dx * half * side);
        const shade = 0.62 + 0.5 * t;
        color.push(shade, shade, shade);
      }
    }
    index.push(start, start + 1, start + 2, start + 1, start + 3, start + 2, start + 2, start + 3, start + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  // Upward normals light the grass like the ground, so it reads as one soft surface.
  g.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  return g;
}

function flowerGeometry() {
  const g = new THREE.CircleGeometry(0.05, 6);
  g.rotateX(-Math.PI / 2 + 0.35);
  g.translate(0, 1, 0);
  g.attributes.normal.array.forEach((_, i, n) => { n[i] = i % 3 === 1 ? 1 : 0; });
  return g;
}

/** Plants sway in the wind, stand on the hills, and repeat endlessly around the centre. */
function plantMaterial(shared, biome, reach, vertexColors) {
  const material = new THREE.MeshLambertMaterial({ vertexColors, side: THREE.DoubleSide });
  material.customProgramCacheKey = () => `plant-${reach}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, {
      uWind: { value: biome.wind },
      uHills: { value: biome.hillHeight },
    });
    // The height must match groundHeight() above.
    shader.vertexShader = `uniform float uTime; uniform float uWide; uniform float uWind; uniform float uHills; uniform sampler2D uBuilt; uniform vec2 uCentre;
      float groundHeight(vec2 g) {
        float far = smoothstep(28.0, 84.0, length(g));
        float waves = sin(g.x * 0.055 + 1.3) * cos(g.y * 0.047) + 0.6 * sin(g.x * 0.021 - g.y * 0.034);
        return far * uHills * (waves * 0.6 + 0.45);
      }
      ${shader.vertexShader}`
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        const float reach = ${reach.toFixed(1)};
        mat4 placed = instanceMatrix;
        vec2 at = uCentre + mod(placed[3].xz - uCentre + reach, 2.0 * reach) - reach;
        placed[3].xyz = vec3(at.x, groundHeight(at), at.y);
        // Shrink towards the edge of the square, and leave out the places that are built on.
        vec2 edge = abs(at - uCentre) / reach;
        float size = 1.0 - smoothstep(0.7, 1.0, max(edge.x, edge.y));
        if (texture2D(uBuilt, at / ${BUILT_SIZE.toFixed(1)} + 0.5).r > 0.5) size = 0.0;
        float wide = uWide * (1.0 + distance(cameraPosition.xz, at) * 0.035);
        transformed *= vec3(wide, 1.0, wide) * size;
        float gust = sin(uTime * 1.6 + at.x * 0.45 + at.y * 0.3) + 0.5 * sin(uTime * 3.1 + at.x * 1.7);
        transformed.xz += vec2(0.11, 0.05) * gust * uWind * position.y * position.y * size;
        // Near a wall the blades stand up straighter, so none of them touches it, also not in the wind.
        float room = (1.0 - texture2D(uBuilt, at / ${BUILT_SIZE.toFixed(1)} + 0.5).b) * ${WALL_NEAR.toFixed(2)} - ${WALL_AIR.toFixed(2)};
        float lean = length(mat2(placed[0].xz, placed[2].xz) * transformed.xz);
        if (room < ${(WALL_NEAR - WALL_AIR - 0.04).toFixed(2)}) transformed.xz *= min(1.0, max(room, 0.0) / max(lean, 0.001));
        // No blade leans through a gap into a room.
        if (texture2D(uBuilt, (placed * vec4(transformed, 1.0)).xz / ${BUILT_SIZE.toFixed(1)} + 0.5).g > 0.5) transformed = vec3(0.0);`)
      .replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * placed * vec4(transformed, 1.0);\ngl_Position = projectionMatrix * mvPosition;')
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = modelMatrix * placed * vec4(transformed, 1.0);');
    // Both sides of a blade use the upward normal.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
  };
  return material;
}

/** Scatters copies over one square of the field. The material repeats that square. */
function scatter({ geometry, material, reach, amount, colors, seed, place }) {
  const mesh = new THREE.InstancedMesh(geometry, material, amount);
  const random = createFixedRandom(seed);
  const palette = colors.map((c) => new THREE.Color(c));
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();
  // Whole waves over the square, so the colour patches meet at its edges.
  const wave = Math.PI / reach;
  for (let i = 0; i < amount; i++) {
    const x = (random() * 2 - 1) * reach;
    const z = (random() * 2 - 1) * reach;
    const { width, height } = place(random);
    rotation.setFromAxisAngle(up, random() * Math.PI * 2);
    matrix.compose(new THREE.Vector3(x, 0, z), rotation, new THREE.Vector3(width, height, width));
    mesh.setMatrixAt(i, matrix);
    // Broad patches of colour with a little variation inside each.
    const patch = 0.5 + 0.25 * Math.sin(x * wave * 6 + 2) + 0.25 * Math.cos(z * wave * 5 + x * wave * 2);
    const pick = Math.min(palette.length - 1, Math.floor((patch * 0.6 + random() * 0.4) * palette.length));
    color.copy(palette[pick]).multiplyScalar(0.92 + random() * 0.16);
    mesh.setColorAt(i, color);
  }
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

function createSky(biome) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { top: { value: new THREE.Color(biome.skyTop) }, horizon: { value: new THREE.Color(biome.skyHorizon) } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vDir; uniform vec3 top; uniform vec3 horizon;
      void main() {
        gl_FragColor = vec4(mix(horizon, top, smoothstep(0.02, 0.6, normalize(vDir).y)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), material);
}

function createLight(biome) {
  const sun = new THREE.DirectionalLight(biome.sunColor, biome.sunStrength);
  sun.position.set(...biome.sunDirection);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 1, far: 40 });
  sun.shadow.normalBias = 0.03;
  sun.shadow.bias = -0.0004;
  return [sun, new THREE.HemisphereLight(biome.shadeSky, biome.shadeGround, biome.shadeStrength)];
}

/**
 * A map of the land seen from above: red where walls and floors keep the grass away, and also green inside a room,
 * except where a meadow grows in it. Blue is how close the nearest wall is: full at the wall, none at WALL_NEAR.
 */
function createBuiltMap() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 768;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  const scale = canvas.width / BUILT_SIZE;
  const fill = (points) => {
    ctx.beginPath();
    for (const [x, z] of points) ctx.lineTo(x, z);
    ctx.fill();
  };
  function draw(walls, gaps, rooms) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
    ctx.lineCap = 'square';
    // From the largest room to the smallest, because one can stand inside another.
    for (const { points, grass } of rooms) {
      ctx.fillStyle = '#ff0';
      fill(points);
      ctx.fillStyle = '#000';
      grass?.forEach(fill);
    }
    ctx.strokeStyle = '#f00';
    ctx.globalCompositeOperation = 'lighter';
    for (const [wall, wide] of [...walls.map((w) => [w, 0.38]), ...gaps.map((g) => [g, 0.1])]) {
      ctx.lineWidth = wall.thickness + wide;
      ctx.beginPath();
      for (const s of stepsAlong(wall)) ctx.lineTo(...placeAt(wall, s));
      ctx.stroke();
    }
    // Wide strokes first and narrower ones over them make the blue rise towards each wall.
    ctx.globalCompositeOperation = 'lighten';
    for (let i = WALL_STEPS; i > 0; i--) {
      ctx.strokeStyle = `rgb(0, 0, ${Math.round(255 * (1 - (i - 1) / WALL_STEPS))})`;
      for (const wall of walls) {
        ctx.lineWidth = wall.thickness + 2 * WALL_NEAR * (i / WALL_STEPS);
        ctx.beginPath();
        for (const s of stepsAlong(wall)) ctx.lineTo(...placeAt(wall, s));
        ctx.stroke();
      }
    }
    texture.needsUpdate = true;
  }
  return { draw, texture };
}

export function createField(scene, biome) {
  const group = new THREE.Group();
  const built = createBuiltMap();
  const shared = { uTime: { value: 0 }, uCentre: { value: new THREE.Vector2() }, uBuilt: { value: built.texture }, uWide: { value: 1 } };
  let share = 1;
  let light = [];
  let sunDirection = null;
  let hillHeight = 0;
  let sky = null;
  scene.add(group);

  function setBiome(next) {
    hillHeight = next.hillHeight;
    group.traverse((o) => {
      o.geometry?.dispose();
      o.material?.map?.dispose();
      o.material?.dispose();
      if (o.isInstancedMesh || o.isLight) o.dispose();
    });
    group.clear();
    sky = createSky(next);
    light = createLight(next);
    sunDirection = new THREE.Vector3(...next.sunDirection);
    group.add(
      sky,
      createGround(next),
      ...light,
      light[0].target,
      ...[[GRASS_NEAR, 0.28, 1], [GRASS_FAR, 0.72, 3]].map(([reach, share, seed]) => scatter({
        geometry: tuftGeometry(), material: plantMaterial(shared, next, reach, true), reach,
        amount: Math.round(next.grassAmount * share), colors: next.grassColors, seed,
        place: (random) => ({ width: 0.8 + random() * 0.4, height: next.grassHeight * (0.55 + random() * 0.7) }),
      })),
      scatter({
        geometry: flowerGeometry(), material: plantMaterial(shared, next, GRASS_FAR, false), reach: GRASS_FAR,
        amount: next.flowerAmount, colors: next.flowerColors, seed: 2,
        place: (random) => ({ width: 0.8 + random() * 0.6, height: next.grassHeight * (0.9 + random() * 0.5) }),
      }),
    );
    setGrass(share);
    scene.fog = new THREE.Fog(next.skyHorizon, ...next.fog);
  }

  /** Shows a share of the plants. Fewer tufts are a little wider, so the land stays green. */
  function setGrass(next) {
    share = next;
    shared.uWide.value = share ** -0.4;
    group.traverse((o) => {
      if (!o.isInstancedMesh) return;
      o.userData.all ??= o.count;
      o.count = Math.round(o.userData.all * share);
    });
  }

  function setShadowSize(size) {
    const { shadow } = light[0];
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.set(size, size);
    shadow.map?.dispose();
    shadow.map = null;
  }

  setBiome(biome);
  return {
    setBiome,
    setGrass,
    setShadowSize,
    groundAt: (x, z) => groundHeight(x, z, hillHeight),
    /** Clears the grass under the building and lets the sun's shadows reach all of it. */
    setBuilding(walls, gaps, rooms, { x, z, radius }) {
      built.draw(walls, gaps, rooms);
      const [sun] = light;
      const wide = Math.max(11, radius + 5);
      Object.assign(sun.shadow.camera, { left: -wide, right: wide, top: wide * 0.82, bottom: -wide * 0.82, far: 40 + wide * 2 });
      sun.shadow.camera.updateProjectionMatrix();
      const away = Math.max(1, wide / 11);
      sun.position.copy(sunDirection).multiplyScalar(away).add({ x, y: 0, z });
      sun.target.position.set(x, 0, z);
    },
    /** centre is the place to keep covered with grass. */
    update(seconds, centre) {
      shared.uTime.value = seconds;
      shared.uCentre.value.set(centre.x, centre.z);
      sky.position.copy(centre).setY(0);
    },
  };
}
