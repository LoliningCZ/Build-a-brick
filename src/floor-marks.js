// What time does to a floor: cracks, dust in the quiet corners, and a green film under moss.
// Also the ground of earth floors, painted in greys that take on the colour of the earth.
import { FOLLOW_CRACK, HELPERS, cracksOf } from './marks.js';
import { SIZE, drawLines, drawSpots, makeTexture } from './textures.js';

const CRACK_SIZES = {
  wood: ['vec2(0.1, 0.9), 0.62, 0.0095', 'vec2(0.05, 0.4), 0.36, 0.0045'],
  stone: ['vec2(0.42, 0.5), 0.75, 0.0095', 'vec2(0.2, 0.26), 0.4, 0.005'],
  tile: ['vec2(0.3, 0.36), 0.7, 0.0065', 'vec2(0.15, 0.2), 0.35, 0.0035'],
};

// Dry mud: the ground breaks into plates that shrink away from each other, large ones first and small ones inside them.
const MUD = `
  vec2 plateSeed(vec2 cell) { return cell + 0.5 + 0.38 * (vec2(hash3(vec3(cell, 4.0)), hash3(vec3(cell, 9.0))) * 2.0 - 1.0); }
  float plateEdge(vec2 q) {
    vec2 cell = floor(q); vec2 nearest = vec2(0.0); float best = 9.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 s = plateSeed(cell + vec2(i, j)); float d = distance(q, s);
      if (d < best) { best = d; nearest = s; }
    }
    float edge = 9.0;
    for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
      vec2 s = plateSeed(floor(nearest) + vec2(i, j)); vec2 way = s - nearest;
      if (dot(way, way) > 0.0001) edge = min(edge, dot((nearest + s) * 0.5 - q, normalize(way)));
    }
    return edge;
  }`;

// p is the place on the land in metres, near goes from 0 at a wall to 1 in the open, and rgb is the colour to change.
const MARKS = {
  cracked: `
    float worn = dot(rgb, vec3(0.3, 0.5, 0.2));
    rgb = mix(rgb, vec3(1.04, 1.0, 0.93) * worn, 0.22 * min(1.0, MUCH));
    crackSize = (0.5 + 0.7 * smoothstep(0.36, 0.58, cloud(p * 1.3 + 20.0))) * (0.5 + 0.5 * MUCH);
    ${FOLLOW_CRACK}`,
  mud: `
    vec2 q = p.xz + (vec2(noise3(p * 5.0), noise3(p * 5.0 + 40.0)) - 0.5) * 0.12;
    float dry = smoothstep(0.62, 0.42, cloud(p * 0.8 + 8.0) + 0.3 * (1.0 - MUCH));
    float wide = plateEdge(q * 2.6) / 2.6; float fine = plateEdge(q * 6.5 + 30.0) / 6.5;
    float open = max((1.0 - smoothstep(0.0, 1.0, wide / (0.012 * dry * (0.4 + 0.6 * MUCH) + 0.0001))), 0.8 * (1.0 - smoothstep(0.0, 1.0, fine / (0.006 * dry * MUCH + 0.0001))));
    float curl = smoothstep(0.05, 0.0, wide) * dry;
    rgb *= (1.0 + 0.2 * dry * min(1.0, MUCH) + 0.16 * curl) * mix(1.0, 0.14, open);`,
  dusty: `
    float lie = cloud(p * vec3(1.15, 1.0, 1.15) + 5.0) + 0.3 * pow(1.0 - near, 1.6) + 0.27 * (MUCH - 1.0) + crumbs(p) * 1.9;
    float swept = noise3(vec3(p.x * 2.0 + p.z * 5.0, 3.0, p.z * 34.0 - p.x * 13.0)) - 0.5;
    float dust = smoothstep(0.4, 0.86, lie + swept * 0.08) * min(1.0, 0.45 + 0.55 * MUCH);
    vec3 grey = vec3(0.40, 0.335, 0.25) * (0.86 + 0.2 * noise3(p * 23.0) + 0.16 * noise3(p * 95.0));
    rgb = mix(rgb, grey, dust * 0.8);
    rough = mix(rough, 1.0, min(1.0, dust * 1.8));`,
  mossy: `
    float film = smoothstep(0.42, 0.7, cloud(p * 1.5 + 70.0) + 0.14 * (1.0 - near) + 0.1 * (MUCH - 1.0) + crumbs(p) * 0.5);
    rgb = mix(rgb, rgb * vec3(0.55, 0.68, 0.33), film * dose(0.6));`,
};

/** Adds the marks of a special finish to the material of a floor. shared has the uniforms that all marks read. */
export function floorMarks(material, shared, kind, special) {
  const earth = kind === 'earth';
  const mark = special === 'cracked' && earth ? 'mud' : special;
  const extra = mark === 'cracked' ? cracksOf(CRACK_SIZES[kind], kind === 'wood' ? '1.0' : '2.2') : mark === 'mud' ? MUD : '';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = `varying vec2 vOnFloor;\nvarying vec3 vWorldPlace;\nvarying vec2 vGrain;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOnFloor = position.xy;\nvWorldPlace = (modelMatrix * vec4(position, 1.0)).xyz;\nvGrain = uv;');
    shader.fragmentShader = `varying vec2 vOnFloor;\nvarying vec3 vWorldPlace;\nvarying vec2 vGrain;\nuniform float MUCH;\nuniform sampler2D uEdges;\nuniform vec4 uArea;\n${HELPERS}\n${extra}\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        float rough = roughness; float groove = 0.0; vec3 grooveFacing = vec3(0.0);
        {
          vec3 p = vec3(vWorldPlace.x + 50.0, 0.5, vWorldPlace.z + 50.0); vec3 rgb = diffuseColor.rgb;
          float near = texture2D(uEdges, (vOnFloor - uArea.xy) * uArea.zw).r;
          ${MARKS[mark]}
          diffuseColor.rgb = rgb;
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (groove > 0.0) normal = normalize(mix(normal, (viewMatrix * vec4(grooveFacing, 0.0)).xyz, groove * 0.6));`);
  };
  material.customProgramCacheKey = () => `floor-${kind}-${special}`;
}

const shade = (random, strength, light = 0.45) => () => (random() < light ? `rgba(255,255,255,${random() * strength})` : `rgba(28,22,14,${random() * strength})`);

/** The ground under an earth floor. */
export function floorTexture(shape) {
  return makeTexture('#d2d2d0', (ctx, random) => {
    if (shape !== 'sand') drawSpots(ctx, random, 130, 70, shade(random, 0.06));
    if (shape === 'straw') {
      drawSpots(ctx, random, 3000, 4, shade(random, 0.2));
      return;
    }
    if (shape === 'sand') {
      drawSpots(ctx, random, 14000, 2, shade(random, 0.22, 0.6));
      drawLines(ctx, random, 26, 26, shade(random, 0.08));
      return;
    }
    if (shape === 'gravel') {
      for (let i = 0; i < 5200; i++) {
        const tone = 90 + random() * 150;
        const [x, y, r] = [random() * SIZE, random() * SIZE, 3 + random() * 5];
        for (const sx of [x, x < 10 ? x + SIZE : x - SIZE]) {
          ctx.fillStyle = 'rgba(30,26,22,0.5)';
          ctx.beginPath();
          ctx.ellipse(sx, y + 1.5, r, r * 0.55, 0, 0, 7);
          ctx.fill();
          ctx.fillStyle = `rgb(${tone},${tone},${tone})`;
          ctx.beginPath();
          ctx.ellipse(sx, y, r, r * 0.5, 0, 0, 7);
          ctx.fill();
        }
      }
      return;
    }
    drawSpots(ctx, random, 9000, 4, shade(random, 0.24));
    drawSpots(ctx, random, 500, 13, shade(random, 0.12));
  });
}
