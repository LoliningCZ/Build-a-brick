// Small pictures of windows for the settings, with the same outlines, glass and colours as the real ones.
// Shutters, patterns and extras are photographed: the real window is built and drawn here, without the graphics card.
import * as THREE from 'three';
import { drawGlass, UNITS } from './glass.js';
import { SHAPES, defaultLook, frameOf } from './window-looks.js';
import { hasSill, outlineOf, widen } from './window-shapes.js';
import { buildWindow } from './windows.js';

const SIZE = 168;
const made = new Map();

function trace(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function drawWall(ctx, stone) {
  ctx.fillStyle = stone ? '#8d8a84' : '#e9dfc8';
  ctx.fillRect(0, 0, SIZE, SIZE);
  if (stone) {
    // Rows of blocks behind it.
    ctx.strokeStyle = 'rgba(40, 36, 32, 0.35)';
    ctx.lineWidth = 2;
    for (let j = 0; j < 6; j++) {
      ctx.strokeRect(-4, j * 28, SIZE + 8, 28);
      for (let i = 0; i < 5; i++) ctx.strokeRect(i * 46 - (j % 2) * 23, j * 28, 46, 28);
    }
  }
}

function draw(ctx, look, [width, height]) {
  const stone = look.material === 'stone';
  const { tints } = frameOf(look);
  drawWall(ctx, stone);
  const scale = Math.min((SIZE * 0.8) / height, (SIZE * 0.8) / width);
  ctx.save();
  ctx.translate(SIZE / 2, (SIZE + height * scale) / 2);
  ctx.scale(scale, -scale);
  const outline = outlineOf(look.shape, width, height);
  const slit = look.shape === 'slit';
  const inner = slit ? outline : widen(outline, -0.05);
  trace(ctx, widen(outline, slit ? 0.075 : 0.05));
  ctx.shadowColor = 'rgba(40, 28, 18, 0.5)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = tints[0];
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 0.014;
  ctx.strokeStyle = 'rgba(40, 28, 18, 0.55)';
  ctx.stroke();
  if (hasSill(look.shape)) {
    const half = outline[0][0] + 0.12;
    ctx.fillRect(-half, -0.07, half * 2, 0.1);
    ctx.strokeRect(-half, -0.07, half * 2, 0.1);
  }
  ctx.save();
  trace(ctx, inner);
  ctx.clip();
  ctx.fillStyle = slit ? '#16130f' : '#a9c0bd';
  ctx.fillRect(-width, -0.2, width * 2, height + 0.4);
  if (!slit) {
    // The glass is drawn from its upper left corner down.
    ctx.translate(-width / 2, height);
    ctx.scale(1 / UNITS, -1 / UNITS);
    const glass = document.createElement('canvas');
    [glass.width, glass.height] = [width * UNITS, height * UNITS];
    drawGlass(glass.getContext('2d'), look.glass, width * UNITS, height * UNITS, 1, { tint: stone ? '#5d4632' : tints[1], shape: look.shape });
    ctx.drawImage(glass, 0, 0);
  }
  ctx.restore();
  trace(ctx, inner);
  ctx.stroke();
  ctx.restore();
}

export function picture(look, size, how = draw) {
  const key = Object.values(look).join();
  if (!made.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    how(canvas.getContext('2d'), look, size);
    made.set(key, canvas.toDataURL());
  }
  return made.get(key);
}

export const shapePicture = ({ material, frame }, shape) => picture({ material, frame, shape, glass: 'diamonds' }, SHAPES.find(({ id }) => id === shape).size);
export const glassPicture = ({ material, frame }, glass) => picture({ material, frame, shape: 'straight', glass }, [1.15, 1.35]);

const FINE = 2;
const LIGHT = new THREE.Vector3(-0.35, 0.55, 0.76).normalize();
const plain = (color, metal = false) => ({ color: new THREE.Color(color), metal });
export const MATERIALS = { forFrame: () => plain('#ffffff'), forMetal: ({ color }) => plain(color, true), wood: plain('#ffffff'), iron: plain('#34302e', true), glass: plain('#a9c0bd') };
const THICKNESS = 0.2;

function photographWindow(ctx, look, [width, height]) {
  const window = buildWindow({ width, height, look }, THICKNESS, MATERIALS, look.shape, Infinity, { kind: look.shutters, room: [9, 9] });
  // Shutters need room on both sides.
  const wide = look.shutters === 'none' ? width + 0.5 : look.shutters === 'sliding' ? width * 2.3 : width * 2 + 0.3;
  photograph(ctx, window, { stone: look.material === 'stone', wide, high: height + 0.35, middle: [look.shutters === 'sliding' ? width * 0.55 : 0, height / 2 + 0.02] });
}

/** The colours of a picture on glass, or null for glass without one. */
function readPicture({ map }) {
  if (!map?.image) return null;
  const [canvas, width] = [document.createElement('canvas'), 160];
  const height = Math.max(1, Math.round((width * map.image.height) / map.image.width));
  Object.assign(canvas, { width, height });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(map.image, 0, 0, width, height);
  return { data: ctx.getImageData(0, 0, width, height).data, width, height };
}

/**
 * Draws a real door or window as seen from the front and a little from above, with every point in front of what is behind it.
 * wide and high are how much of it to show, in metres, and middle is the place in the middle of the picture.
 */
export function photograph(ctx, built, { stone, wide, high, middle }) {
  drawWall(ctx, stone);
  built.updateMatrixWorld(true);
  const [size, count] = [SIZE * FINE, (SIZE * FINE) ** 2];
  const deep = new Float32Array(count).fill(-Infinity);
  const image = new ImageData(size, size);
  const scale = Math.min((size * 0.94) / wide, (size * 0.86) / high);
  const seen = (p) => [size / 2 + (p.x - middle[0] + (p.z - THICKNESS / 2) * 0.12) * scale, size / 2 - (p.y - middle[1] - (p.z - THICKNESS / 2) * 0.3) * scale, p.z];
  const corner = Array.from({ length: 3 }, () => new THREE.Vector3());
  const [edge, facing, tint] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Color()];
  const shade = (points, color, sample = null) => {
    const [a, b, c] = points;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-6) return;
    const [x0, x1] = [Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))), Math.min(size - 1, Math.floor(Math.max(a[0], b[0], c[0])))];
    const [y0, y1] = [Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))), Math.min(size - 1, Math.floor(Math.max(a[1], b[1], c[1])))];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area;
      const w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area;
      if (v < 0 || w < 0 || v + w > 1) continue;
      const z = a[2] + (b[2] - a[2]) * v + (c[2] - a[2]) * w;
      const i = y * size + x;
      if (z <= deep[i]) continue;
      deep[i] = z;
      image.data.set(sample ? sample(v, w) : color, i * 4);
    }
  };
  built.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const { position, color } = o.geometry.attributes;
    const index = o.geometry.index.array;
    const glass = !o.material.metal && !color;
    const drawn = glass && readPicture(o.material);
    const { uv } = o.geometry.attributes;
    for (let i = 0; i < index.length; i += 3) {
      corner.forEach((p, k) => p.fromBufferAttribute(position, index[i + k]).applyMatrix4(o.matrixWorld));
      facing.subVectors(corner[1], corner[0]).cross(edge.subVectors(corner[2], corner[0])).normalize();
      if (facing.z < -0.35 && !glass) continue;
      const light = glass ? 1 : 0.52 + 0.55 * Math.max(0, facing.dot(LIGHT));
      tint.set('#ffffff');
      if (color && !o.material.metal) tint.fromBufferAttribute(color, index[i]);
      else tint.copy(glass ? MATERIALS.glass.color : o.material.color);
      tint.convertLinearToSRGB();
      const painted = drawn && ((v, w) => {
        const [s, t] = ['getX', 'getY'].map((axis) => uv[axis](index[i]) * (1 - v - w) + uv[axis](index[i + 1]) * v + uv[axis](index[i + 2]) * w);
        const at = (Math.min(drawn.height - 1, Math.max(0, Math.floor((1 - t) * drawn.height))) * drawn.width + Math.min(drawn.width - 1, Math.max(0, Math.floor(s * drawn.width)))) * 4;
        const cover = drawn.data[at + 3] / 255;
        return [0, 1, 2].map((k) => drawn.data[at + k] * cover + [169, 192, 189][k] * (1 - cover)).concat(255);
      });
      shade(corner.map(seen), [tint.r * light * 255, tint.g * light * 255, tint.b * light * 255, 255], painted);
    }
    o.geometry.dispose();
  });
  // Whatever stands out throws a small shadow to the lower right.
  for (let i = size * 3 + 3; i < count; i++) {
    const high = deep[i - size * 3 - 3] - deep[i];
    if (!(high > 0.002) || deep[i] === -Infinity) continue;
    const dark = 1 - Math.min(0.4, 0.12 + high * 9);
    for (let k = 0; k < 3; k++) image.data[i * 4 + k] *= dark;
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  canvas.getContext('2d').putImageData(image, 0, 0);
  ctx.shadowColor = 'rgba(40, 28, 18, 0.5)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 4;
  ctx.drawImage(canvas, 0, 0, SIZE, SIZE);
}

/** Which shape shows a choice best, when the window's own shape would not. */
const BEST = { blocks: 'round-arch', hood: 'tudor', bars: 'round-arch', arched: 'round-arch', stripes: 'round-arch' };

/** The picture of a pattern, a kind of shutters or an extra. key says which of them. */
export function builtPicture({ material, frame, paint, shape }, key, id) {
  const own = key === 'pattern' ? shape : BEST[id] ?? 'straight';
  const look = { ...defaultLook(material), frame, shape: own, [key]: key === 'extras' ? (id === 'none' ? [] : [id]) : id, ...(key === 'shutters' && { paint }) };
  const [width, height] = SHAPES.find((s) => s.id === own).size;
  return picture(look, key === 'shutters' ? [width * 0.85, height * 1.1] : [width, height], photographWindow);
}
