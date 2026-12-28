// Small pictures of windows for the settings, with the same outlines, glass and colours as the real ones.
import { drawGlass, UNITS } from './glass.js';
import { SHAPES, frameOf } from './window-looks.js';
import { hasSill, outlineOf, widen } from './window-shapes.js';

const SIZE = 168;
const made = new Map();

function trace(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function draw(ctx, look, [width, height]) {
  const stone = look.material === 'stone';
  const { tints } = frameOf(look);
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
    drawGlass(ctx, look.glass, width * UNITS, height * UNITS, 1, { tint: stone ? '#5d4632' : tints[1], shape: look.shape });
  }
  ctx.restore();
  trace(ctx, inner);
  ctx.stroke();
  ctx.restore();
}

function picture(look, size) {
  const key = Object.values(look).join();
  if (!made.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    draw(canvas.getContext('2d'), look, size);
    made.set(key, canvas.toDataURL());
  }
  return made.get(key);
}

export const shapePicture = ({ material, frame }, shape) => picture({ material, frame, shape, glass: 'diamonds' }, SHAPES.find(({ id }) => id === shape).size);
export const glassPicture = ({ material, frame }, glass) => picture({ material, frame, shape: 'straight', glass }, [1.15, 1.35]);
