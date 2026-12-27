// Small pictures of floors for the settings, drawn from the same patterns and colours as the real ones.
import { contrastTo, describeFloor, paletteOf } from './floor-finishes.js';
import { PATTERNS, tintOf } from './floor-patterns.js';
import { createFixedRandom } from './random.js';

const [WIDE, HIGH] = [176, 120];
const made = new Map();

function picture(key, draw) {
  if (!made.has(key)) {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [WIDE, HIGH];
    draw(canvas.getContext('2d'));
    made.set(key, canvas.toDataURL());
  }
  return made.get(key);
}

const shade = (tint, light) => `rgb(${[1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(tint.slice(i, i + 2), 16) * light))).join()})`;

function drawPattern(ctx, finish) {
  const { shape, type } = describeFloor(finish);
  const pattern = PATTERNS[shape.id];
  const palette = paletteOf(finish);
  const scale = WIDE / pattern.view;
  const [x, y] = [pattern.view / 2, (pattern.view * HIGH) / WIDE / 2];
  const turn = pattern.tilt ?? 0;
  const reach = turn ? Math.hypot(x, y) : 0;
  ctx.fillStyle = finish.material === 'tile' ? '#b9ab90' : type.mortar ?? '#2e1e12';
  ctx.fillRect(0, 0, WIDE, HIGH);
  ctx.setTransform(scale, 0, 0, -scale, WIDE / 2, HIGH / 2);
  ctx.rotate(turn);
  pattern.draw(reach ? [-reach, -reach, reach, reach] : [-x, -y, x, y], (piece) => {
    const { tint, light } = tintOf(piece, palette);
    ctx.fillStyle = shade(tint, light * (piece.shade ?? 1));
    ctx.beginPath();
    for (const p of piece.shape) ctx.lineTo(...p);
    ctx.closePath();
    ctx.fill();
    if (piece.gap === 0 || piece.thin) return;
    // Joints are drawn a little wider than they are, so they can be seen this small.
    ctx.strokeStyle = 'rgba(30, 20, 12, 0.45)';
    ctx.lineWidth = Math.max(piece.gap ?? 0.004, 1.1 / scale);
    ctx.stroke();
  }, { radius: 1.05 });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

const GROUND = {
  packed: { count: 60, colors: null, size: [1, 3] },
  sand: { count: 500, colors: null, size: [0.5, 1] },
  gravel: { count: 1500, colors: null, size: [1.5, 3.4] },
  straw: { count: 620, colors: ['#d9bb6a', '#c9a751', '#e6cf88', '#b8954a'], long: 26 },
  leaves: { count: 190, colors: ['#b5652b', '#c98a35', '#8a4a26', '#a33d25', '#d3a544'], size: [3, 5] },
  meadow: { count: 900, colors: ['#8fbf45', '#7aa938', '#9fcb55', '#6b9a30'], long: 13 },
};

function drawGround(ctx, { shape, type }) {
  const random = createFixedRandom(5);
  const { count, colors, size, long } = GROUND[shape.id];
  ctx.fillStyle = shape.grass ? '#6d9a34' : type.tints[0];
  ctx.fillRect(0, 0, WIDE, HIGH);
  const palette = colors ?? type.tints;
  for (let i = 0; i < count; i++) {
    const color = shade(palette[Math.floor(random() * palette.length)], 0.75 + random() * 0.5);
    const [x, y, turn] = [random() * WIDE, random() * HIGH, random() * 7];
    ctx.beginPath();
    if (long) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(turn) * long, y + Math.sin(turn) * long);
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = color;
    const r = size[0] + random() * (size[1] - size[0]);
    ctx.ellipse(x, y, r, r * 0.65, turn, 0, 7);
    ctx.fill();
  }
}

/** The address of a picture of a floor, seen from above. */
export function floorPicture(finish) {
  const look = describeFloor(finish);
  return picture(JSON.stringify([finish.material, finish.shape, finish.type, look.second?.id]), (ctx) => {
    if (PATTERNS[finish.shape]) drawPattern(ctx, finish);
    else drawGround(ctx, look);
  });
}

/** The address of a picture of the corner of a floor with its border. */
export function borderPicture(finish) {
  const look = describeFloor(finish);
  return picture(JSON.stringify([finish.material, finish.shape, finish.type, look.second?.id, finish.border, look.borderType.id]), (ctx) => {
    if (PATTERNS[finish.shape]) drawPattern(ctx, finish);
    else drawGround(ctx, look);
    if (finish.border === 'none') return;
    const wide = 46;
    const tint = look.borderType.tints[0];
    const frame = (from, to, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(from, from, WIDE, to - from);
      ctx.fillRect(from, from, to - from, HIGH);
    };
    frame(0, wide, tint);
    ctx.strokeStyle = 'rgba(30, 20, 12, 0.5)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(wide, wide);
    ctx.moveTo(WIDE, wide);
    ctx.lineTo(wide, wide);
    ctx.lineTo(wide, HIGH);
    ctx.stroke();
    if (finish.border === 'line') frame(wide * 0.66, wide * 0.79, contrastTo(tint));
    if (finish.border !== 'chequer') return;
    const size = wide * 0.28;
    for (let i = 0; i * size < WIDE; i++) {
      for (let row = 0; row < 2; row++) {
        ctx.fillStyle = (i + row) & 1 ? contrastTo(tint) : shade(tint, 0.75);
        ctx.fillRect(wide * 0.22 + i * size, wide * 0.22 + row * size, size, size);
        ctx.fillRect(wide * 0.22 + row * size, wide * 0.22 + i * size, size, size);
      }
    }
  });
}
