// Materials drawn in code, so the project needs no image files yet.
import * as THREE from 'three';
import { describe, strength } from './finishes.js';
import { createFixedRandom } from './random.js';

const SIZE = 512;

function makeTexture(base, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, SIZE, SIZE);
  draw(ctx, createFixedRandom(11));
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Wavy lines down the texture. Whole waves let it repeat without a seam. */
function drawLines(ctx, random, count, sway, style) {
  for (let i = 0; i < count; i++) {
    const x = random() * SIZE;
    const size = sway * (0.3 + random());
    const phase = random() * Math.PI * 2;
    ctx.strokeStyle = style();
    ctx.lineWidth = 0.5 + random() * 2;
    for (const shift of [-SIZE, 0, SIZE]) {
      ctx.beginPath();
      for (let y = 0; y <= SIZE; y += 16) ctx.lineTo(x + shift + Math.sin((y / SIZE) * Math.PI * 2 + phase) * size, y);
      ctx.stroke();
    }
  }
}

function drawSpots(ctx, random, count, size, style) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = style();
    const r = size * (0.3 + random());
    ctx.fillRect(random() * SIZE, random() * SIZE, r, r * (0.6 + random() * 0.8));
  }
}

function woodTexture({ grain = 1, flecks = 0 }) {
  return makeTexture('#e6d8c4', (ctx, random) => {
    drawLines(ctx, random, 420, 4, () => {
      const strength = (0.05 + random() * 0.2) * grain;
      return random() < 0.6 ? `rgba(70,42,20,${strength})` : `rgba(255,246,226,${strength})`;
    });
    if (!flecks) return;
    for (let i = 0; i < 46; i++) {
      ctx.fillStyle = `rgba(52,38,28,${0.35 + random() * 0.4})`;
      ctx.fillRect(random() * SIZE, random() * SIZE, 14 + random() * 38, 2 + random() * 3);
    }
  });
}

/**
 * How dense a cobweb is: white is thread, black is nothing. Left to right follows the web from one arm
 * to the other and repeats; the top is its free edge and the bottom its corner.
 */
function silkTexture() {
  const [wide, high] = [1024, 512];
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [wide, high];
  const ctx = canvas.getContext('2d');
  const random = createFixedRandom(81);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, wide, high);
  const silk = (strength) => `rgba(255,255,255,${strength})`;
  // Everything is drawn three times beside itself, so the sides meet.
  const repeat = (draw) => [-wide, 0, wide].forEach((move) => {
    ctx.save();
    ctx.translate(move, 0);
    draw();
    ctx.restore();
  });

  // Haze: uneven, with thin places, and thicker towards the corner.
  for (let i = 0; i < 90; i++) {
    const [x, y, r] = [random() * wide, high * (0.12 + 0.88 * random() ** 0.7), 50 + random() * 130];
    const strength = 0.03 + 0.07 * (y / high);
    repeat(() => {
      const soft = ctx.createRadialGradient(x, y, 0, x, y, r);
      soft.addColorStop(0, silk(strength));
      soft.addColorStop(1, silk(0));
      ctx.fillStyle = soft;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
  }
  // Long threads from arm to arm. Many run together near the free edge.
  for (let i = 0; i < 520; i++) {
    const y = high * (i < 130 ? 0.03 + 0.1 * random() ** 1.6 : 0.08 + 0.92 * random());
    const [x, long, tilt, sag] = [random() * wide, 200 + random() * 800, (random() - 0.5) * 110, (random() - 0.4) * 60];
    ctx.lineWidth = 0.5 + random() ** 3 * 1.3;
    ctx.strokeStyle = silk(0.08 + random() ** 2 * 0.38);
    repeat(() => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + long / 2, y + sag, x + long, y + tilt);
      ctx.stroke();
    });
  }
  // Short tangled threads in every direction.
  for (let i = 0; i < 420; i++) {
    const [x, y, turn, long] = [random() * wide, high * (0.06 + 0.94 * random()), random() * Math.PI, 20 + random() * 120];
    ctx.lineWidth = 0.5 + random() * 0.5;
    ctx.strokeStyle = silk(0.05 + random() * 0.2);
    repeat(() => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(turn + 0.5) * long * 0.6, y + Math.sin(turn + 0.5) * long * 0.6, x + Math.cos(turn) * long, y + Math.sin(turn) * long);
      ctx.stroke();
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function plasterTexture(shape) {
  return makeTexture('#f8f8f6', (ctx, random) => {
    const shade = (strength) => () => (random() < 0.5 ? `rgba(60,55,48,${random() * strength})` : `rgba(255,255,255,${random() * strength})`);
    drawSpots(ctx, random, shape === 'rough' ? 7000 : 2500, shape === 'rough' ? 7 : 3, shade(shape === 'rough' ? 0.13 : 0.07));
    if (shape !== 'swept') return;
    // Wide strokes of a trowel, moving in arcs.
    for (let i = 0; i < 260; i++) {
      ctx.strokeStyle = shade(0.16)();
      ctx.lineWidth = 1 + random() * 3;
      const [x, y, r, a] = [random() * SIZE, random() * SIZE, 30 + random() * 70, random() * Math.PI * 2];
      for (const sx of [-SIZE, 0, SIZE]) {
        for (const sy of [-SIZE, 0, SIZE]) {
          ctx.beginPath();
          ctx.arc(x + sx, y + sy, r, a, a + 1 + random() * 0.01);
          ctx.stroke();
        }
      }
    }
  });
}

function stoneTexture(pattern) {
  return makeTexture('#dcdcda', (ctx, random) => {
    const shade = (strength) => () => (random() < 0.55 ? `rgba(30,30,34,${random() * strength})` : `rgba(255,255,255,${random() * strength})`);
    drawSpots(ctx, random, 90, 60, shade(0.07));
    drawSpots(ctx, random, pattern === 'speckled' ? 9000 : 3000, 3.4, shade(pattern === 'speckled' ? 0.38 : 0.2));
    if (pattern === 'layered') drawLines(ctx, random, 150, 9, shade(0.3));
    if (pattern === 'veined') drawLines(ctx, random, 16, 46, () => `rgba(80,86,104,${0.12 + random() * 0.3})`);
  });
}

// Special finishes add small marks to the wall and leave most of it as it is. (Moss, snow and icicles
// are real shapes: see moss.js, vines.js and ice.js.) The marks run across all planks or stones at once.
// p is the place on the wall in metres, as if the wall were straight, along follows the wood grain, rgb is the colour to change,
// They are only kept on the outside. light is the brightness of the wall's own texture, and glow is light the wall gives off itself.
const HELPERS = `
  float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float noise3(vec3 p) {
    vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float cloud(vec3 p) { return noise3(p) * 0.55 + noise3(p * 2.3 + 7.0) * 0.29 + noise3(p * 5.1 + 3.0) * 0.16; }
  // Fine crumbs that keep the edge of a mark from looking like a blur.
  float crumbs(vec3 p) { return (noise3(p * 31.0) - 0.5) * 0.09 + (noise3(p * 83.0) - 0.5) * 0.07; }
  // Changes a share between 0 and 1 with the slider: nothing at 0, the usual at 1 and close to full at 2.
  float dose(float share) { return MUCH < 1.0 ? share * MUCH : mix(share, 1.0, (MUCH - 1.0) * 0.7); }
  // Thin wandering lines.
  float lines(vec3 p, float width) { return 1.0 - smoothstep(width * 0.4, width, abs(cloud(p) - 0.5)); }
`;

// Cracks with real depth. Each one is a thin split that lies in its own cell of the wood grain, so every
// board gets its own. The shader follows the line of sight down into a split until it meets the side,
// which is why a crack looks different when you walk past it. Lengths are in metres.
const CRACKS = `
  float crackSide = 0.0; float crackPixel = 0.0; float crackSize = 1.0;
  float crackLayer(vec2 q, vec2 size, float share, float wide) {
    vec2 g = q / size;
    float column = floor(g.x);
    g.y += hash3(vec3(column, 1.0, size.y * 40.0)) * 7.0;
    vec3 id = vec3(column, floor(g.y), size.x * 90.0);
    if (hash3(id + 3.0) > share * (0.35 + 0.65 * MUCH)) return 0.0;
    float a = hash3(id + 17.0); float b = hash3(id + 31.0);
    float t = (fract(g.y) - 0.5) / (0.26 + 0.22 * a);
    float room = 1.0 - t * t;
    if (room <= 0.0) return 0.0;
    float s = fract(g.y) * 6.28;
    float bend = (sin(s * 1.3 + a * 40.0) * 0.09 + sin(s * 3.7 + b * 40.0) * 0.045 + sin(s * 11.0 + a * 90.0) * 0.018) * WANDER;
    float side = (fract(g.x) - 0.35 - 0.3 * b - bend) * size.x;
    float width = wide * room * (0.45 + 0.55 * a) * crackSize;
    float seen = max(width, crackPixel * 0.8);
    float inside = max(0.0, 1.0 - abs(side) / seen) * width / seen;
    if (inside > 0.0) crackSide = side;
    return min(1.0, inside * 1.6) * (0.55 + 0.45 * room);
  }
  float crackField(vec2 q, float wider) { return max(crackLayer(q, CRACK_A, wider), crackLayer(q + 3.7, CRACK_B, wider)); }
`;
// Cell size (across and along the grain), share of cells with a crack, and half the width of a crack.
const CRACK_SIZES = {
  weathered: { wood: ['vec2(0.105, 0.95), 0.5, 0.0135', 'vec2(0.055, 0.42), 0.3, 0.006'], other: ['vec2(0.5, 0.62), 0.85, 0.014', 'vec2(0.27, 0.33), 0.4, 0.008'] },
  charred: { wood: ['vec2(0.07, 0.6), 0.5, 0.0078', 'vec2(0.036, 0.22), 0.4, 0.0038'], other: ['vec2(0.42, 0.5), 0.4, 0.006', 'vec2(0.22, 0.27), 0.25, 0.0035'] },
};
const FOLLOW_CRACK = `
    vec2 q = vec2(vGrain.x, vGrain.y * 2.0);
    crackPixel = fwidth(q.x) + 0.25 * fwidth(q.y);
    vec3 px = dFdx(vWorldPlace); vec3 py = dFdy(vWorldPlace);
    vec3 facing = normalize(cross(px, py));
    vec3 sight = normalize(vWorldPlace - cameraPosition);
    if (dot(facing, sight) > 0.0) facing = -facing;
    vec3 qa = cross(py, facing); vec3 qb = cross(facing, px);
    float det = dot(px, qa);
    det = abs(det) < 1e-12 ? 1e-12 : det;
    vec3 acrossGrain = (qa * dFdx(q.x) + qb * dFdy(q.x)) / det;
    vec3 alongGrain = (qa * dFdx(q.y) + qb * dFdy(q.y)) / det;
    vec2 slide = vec2(dot(sight, acrossGrain), dot(sight, alongGrain)) / max(0.3, -dot(sight, facing));
    // The cut ends of a board have no grain to follow.
    float rim = length(acrossGrain) > 0.3 && length(alongGrain) > 0.3 ? crackField(q, 2.6) : 0.0;
    float deep = 0.0;
    if (rim > 0.0) {
      for (int i = 0; i < 12; i++) {
        float d = float(i) / 12.0;
        if (crackField(q + slide * d * 0.03, 1.0) <= d) break;
        deep = d + 1.0 / 12.0;
      }
    }
    groove = smoothstep(0.0, 0.35, deep);
    grooveFacing = -sign(crackSide) * normalize(acrossGrain + 1e-6);
    rgb *= 1.0 + 0.22 * rim * (1.0 - groove);
    rgb *= mix(1.0, 0.1, smoothstep(0.0, 0.8, deep));`;

const MARKS = {
  // Deep splits in the wood or cracks in the stone, rain streaks under the ledge, and spots of lichen.
  weathered: `
    // Bleached by sun and rain, more in some places than in others.
    float bleached = 0.3 + 0.45 * smoothstep(0.36, 0.62, cloud(p * vec3(1.0, 0.7, 1.0) + 60.0) + crumbs(p) * 0.4);
    bleached = dose(bleached);
    float worn = dot(rgb, vec3(0.3, 0.5, 0.2));
    rgb = mix(rgb, vec3(1.03, 1.0, 0.94) * (worn * 0.95 + 0.045), bleached);
    crackSize = 0.45 + 0.8 * smoothstep(0.36, 0.58, cloud(p * 1.3 + 20.0));
    crackSize *= 0.45 + 0.55 * MUCH;
    ${FOLLOW_CRACK}
    float streak = smoothstep(0.55, 0.7, cloud(vec3(p.x * 11.0, p.y * 0.7, p.z * 11.0)) + crumbs(p) * 0.5) * smoothstep(1.3, 2.9, p.y);
    rgb = mix(rgb, vec3(0.30, 0.29, 0.26) * light, dose(0.32) * streak);
    vec2 g = p.xy * 4.6 + (p.z > 0.0 ? 0.0 : 40.0); vec2 cell = floor(g);
    float pick = hash3(vec3(cell, 3.0));
    vec2 middle = cell + 0.3 + 0.4 * vec2(hash3(vec3(cell, 5.0)), hash3(vec3(cell, 8.0)));
    float spot = length(g - middle) + crumbs(p) * 1.5 + (noise3(p * 13.0) - 0.5) * 0.28;
    float grown = step(0.66 - 0.28 * (MUCH - 1.0), pick) * smoothstep(0.47, 0.54, cloud(p * 1.1 + 50.0) + 0.14 * (MUCH - 1.0)) * (1.0 - smoothstep(0.24, 0.27, spot * (0.65 + 0.9 * fract(pick * 17.0))));
    rgb = mix(rgb, (fract(pick * 31.0) > 0.6 ? vec3(0.60, 0.42, 0.15) : vec3(0.50, 0.52, 0.38)) * light * (0.8 + 0.6 * noise3(p * 60.0)), grown * (0.5 + 0.4 * noise3(p * 34.0 + 2.0)));`,

  // Everything has dried out: paler than usual and full of deep cracks. Only the foot is black with soot,
  // where a few embers still glow inside the cracks.
  charred: `
    float heat = cloud(vec3(p.x * 1.9, p.y * 0.75, p.z * 3.0)) - 0.17 * p.y + crumbs(p * vec3(1.0, 0.5, 1.0)) + 0.17 * (MUCH - 1.0);
    vec3 fresh = rgb;
    float burnt = smoothstep(0.45, 0.54, heat);
    float singed = smoothstep(0.3, 0.48, heat);
    float grey = dot(rgb, vec3(0.3, 0.5, 0.2));
    vec3 dry = mix(rgb, vec3(1.06, 1.0, 0.9) * grey, WOOD ? 0.45 : 0.2);
    rgb = WOOD ? dry * 1.3 + vec3(0.05, 0.044, 0.036) : dry * 1.08;
    rgb = mix(fresh, rgb, min(1.0, MUCH * 1.15));
    rgb = mix(rgb, rgb * vec3(0.55, 0.42, 0.33), singed * 0.7);
    rgb = mix(rgb, vec3(0.03, 0.027, 0.025) * (0.4 + light), burnt * 0.85);
    rough = mix(1.0, 0.75, burnt);
    crackSize = 0.6 + 0.6 * smoothstep(0.35, 0.6, cloud(p * 1.7 + 4.0)) + 0.2 * burnt;
    crackSize *= 0.4 + 0.6 * MUCH;
    ${FOLLOW_CRACK}
    glow = vec3(1.0, 0.2, 0.02) * burnt * smoothstep(0.35, 0.8, deep) * smoothstep(0.58, 0.68, cloud(p * 5.0 + 9.0));`,

  // A thin green film around the moss, on the outside only.
  mossy: `
    float film = smoothstep(0.45, 0.7, cloud(p * vec3(1.6, 1.9, 1.6) + 70.0) + 0.12 * exp(-p.y * 1.4) + crumbs(p) * 0.5) * step(0.0, p.z);
    rgb = mix(rgb, rgb * vec3(0.62, 0.72, 0.38), film * dose(0.6));`,

  // Cold and damp: darker and a little shiny, wettest under the ledge and at the foot. Frost feathers out below the ledge
  // and up from the ground, in a few places only.
  icy: `
    float damp = 0.78 + 0.25 * smoothstep(1.7, 2.8, p.y) + 0.25 * exp(-p.y * 2.0) + 0.5 * (cloud(vec3(p.x * 3.0, p.y * 0.9, p.z * 3.0)) - 0.5);
    damp = clamp(damp, 0.0, 1.0) * min(1.0, 0.25 + 0.75 * MUCH);
    float even = dot(rgb, vec3(0.333));
    rgb = mix(vec3(even), rgb, 1.15) * mix(1.0, WOOD ? 0.34 : 0.45, damp) * vec3(0.95, 0.99, 1.05);
    rough = mix(rough, 0.42, damp);
    float cold = cloud(p * vec3(2.6, 3.4, 2.6) + 11.0) + 0.17 * smoothstep(2.2, 2.9, p.y) + 0.12 * exp(-p.y * 5.0) + crumbs(p) * 0.9 + 0.2 * (MUCH - 1.0);
    float frost = smoothstep(0.66, 0.78, cold) * mix(0.55 + 0.45 * lines(p * 17.0, 0.12), 0.72 + 0.4 * noise3(p * 9.0), 0.85 * clamp(MUCH - 1.0, 0.0, 1.0));
    rgb = mix(rgb, vec3(0.66, 0.83, 0.94) * (0.6 + 0.4 * light), frost * 0.75);
    rough = mix(rough, 0.35, frost);`,
};

// Where old plaster has come off, nothing is drawn and the bricks behind it show. Its broken edge is paler.
const FALLEN_PLASTER = `
    float loose = cloud(p * vec3(0.95, 1.25, 1.6) + 31.0) + 0.05 * exp(-p.y * 1.5) + crumbs(p) * 0.35;
    if (loose > 0.605) discard;
    rgb *= 1.0 + 0.25 * smoothstep(0.592, 0.602, loose) - 0.12 * smoothstep(0.55, 0.59, loose);`;

function addMarks(material, much, shift, { special, material: base, shape }) {
  const wood = base === 'wood';
  const exposed = shape === 'exposed';
  const cracks = CRACK_SIZES[special]?.[wood ? 'wood' : 'other'];
  // The two crack sizes become "size, share, width * wider" in the shader.
  const crackCode = cracks
    ? `#define WANDER ${wood ? '1.0' : '2.6'}\n${cracks.reduce((code, size, i) => code.replace(`${i ? 'CRACK_B' : 'CRACK_A'}, wider`, `${size} * wider`), CRACKS)}`
    : '';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.MUCH = much;
    shader.uniforms.SHIFT = shift;
    shader.vertexShader = `attribute vec3 place;\nvarying vec3 vPlace;\nvarying vec3 vWorldPlace;\nvarying vec2 vGrain;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = place;\nvWorldPlace = (modelMatrix * vec4(position, 1.0)).xyz;\nvGrain = uv;');
    shader.fragmentShader = `varying vec3 vPlace;\nvarying vec3 vWorldPlace;\nvarying vec2 vGrain;\n#define WOOD ${wood}\nuniform float MUCH;\nuniform float SHIFT;\n${HELPERS}\n${crackCode}\n${shader.fragmentShader}`
      .replace('#include <map_fragment>', `#include <map_fragment>
        float light = 0.35 + 0.65 * smoothstep(0.1, 0.85, dot(diffuseColor.rgb, vec3(0.333)));`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 glow = vec3(0.0); float rough = roughness; float groove = 0.0; vec3 grooveFacing = vec3(0.0);
        {
          vec3 p = vPlace + vec3(SHIFT, 0.0, 0.0); vec3 rgb = diffuseColor.rgb;
          ${exposed ? FALLEN_PLASTER : ''}
          vec3 clean = rgb;
          ${MARKS[special] ?? ''}
          // Special finishes are on the outside only. On the ends and the top of the wall they stop halfway.
          float outside = smoothstep(-0.02, 0.02, p.z + (noise3(p * 14.0) - 0.5) * 0.09 + crumbs(p) * 0.2);
          rough = mix(roughness, rough, outside); groove *= outside; glow *= outside;
          diffuseColor.rgb = mix(clean, rgb, outside);
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      // The sides of a crack catch the light differently from the face of the wall.
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (groove > 0.0) normal = normalize(mix(normal, (viewMatrix * vec4(grooveFacing, 0.0)).xyz, groove * 0.6));`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow;');
  };
  material.customProgramCacheKey = () => `${special}-${wood}-${exposed}`;
}

export function createMaterials() {
  const textures = new Map();
  const remember = (map, key, make) => {
    if (!map.has(key)) map.set(key, make());
    return map.get(key);
  };

  /** Makes the materials of one wall. Every wall has its own slider position and its own pattern of marks. */
  const wallMaterials = (id) => {
    const walls = new Map();
    // Where the slider of the special finish stands. All marks read it, so moving it needs no new materials.
    const much = { value: 1 };
    const shift = { value: ((id - 1) * 13.7) % 97 };

    /** The material for a wall finish, made the first time it is used. */
    return function forWall(finish) {
      if ('amount' in finish) much.value = strength(finish);
      const { type } = describe(finish);
      const isStone = finish.material === 'stone';
      const isPlaster = finish.material === 'plaster';
      const texture = remember(textures, isPlaster ? finish.shape : isStone ? type.pattern : `${type.grain}-${type.flecks}`,
        () => (isPlaster ? plasterTexture(finish.shape) : isStone ? stoneTexture(type.pattern) : woodTexture(type)));
      return remember(walls, [finish.material, type.id, finish.special, finish.shape].join(), () => {
        const material = new THREE.MeshStandardMaterial({
          map: texture, bumpMap: texture, bumpScale: isPlaster ? 2 : isStone ? 1.6 : 1.2, vertexColors: true,
          roughness: type.pattern === 'veined' ? 0.45 : isPlaster ? 0.96 : 0.88,
        });
        if (MARKS[finish.special] || finish.shape === 'exposed') addMarks(material, much, shift, finish);
        return material;
      });
    };
  };

  const grain = woodTexture({ grain: 1 });
  const perWall = new Map();
  const shared = {
    wood: new THREE.MeshStandardMaterial({ map: grain, bumpMap: grain, bumpScale: 1.2, vertexColors: true, roughness: 0.85 }),
    iron: new THREE.MeshStandardMaterial({ color: '#2f2d2c', roughness: 0.5, metalness: 0.6 }),
    glass: new THREE.MeshStandardMaterial({
      color: '#bfdcdc', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide,
    }),
    snow: new THREE.MeshStandardMaterial({ color: '#f3f9fd', roughness: 0.9 }),
    ice: new THREE.MeshStandardMaterial({ color: '#cfeaf7', roughness: 0.1, transparent: true, opacity: 0.78 }),
    // Webs catch the light from both sides. Threads thinner than a pixel melt into a haze from far away.
    web: new THREE.MeshLambertMaterial({ color: '#fbfaf5', alphaMap: silkTexture(), transparent: true, opacity: 1, side: THREE.DoubleSide, depthWrite: false }),
    thread: new THREE.LineBasicMaterial({ color: '#efece4', transparent: true, opacity: 0.3, depthWrite: false }),
    moss: new THREE.MeshStandardMaterial({ roughness: 1 }),
    leaf: new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }),
  };
  /** All materials, with those of the wall itself made for one wall. */
  return { of: (id) => remember(perWall, id, () => ({ ...shared, forWall: wallMaterials(id) })) };
}
