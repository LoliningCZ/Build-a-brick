// Shader code for marks on walls and floors: noise, and cracks with real depth.

export const HELPERS = `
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

/** The crack code for two sizes of cracks. A size is "cell size (across and along the grain), share of cells with a crack, half the width". */
export const cracksOf = (sizes, wander) => `#define WANDER ${wander}\n${sizes.reduce((code, size, i) => code.replace(`${i ? 'CRACK_B' : 'CRACK_A'}, wider`, `${size} * wider`), CRACKS)}`;

export const FOLLOW_CRACK = `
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
