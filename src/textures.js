// Draws textures in code: a square picture that repeats, with lines and spots.
import * as THREE from 'three';
import { createFixedRandom } from './random.js';

export const SIZE = 512;

export function makeTexture(base, draw) {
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
export function drawLines(ctx, random, count, sway, style) {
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

export function drawSpots(ctx, random, count, size, style) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = style();
    const r = size * (0.3 + random());
    ctx.fillRect(random() * SIZE, random() * SIZE, r, r * (0.6 + random() * 0.8));
  }
}
