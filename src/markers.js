// Signs in the scene while you build: dots at the ends of a wall, a dashed line, and a wall's length.
import * as THREE from 'three';
import { isSmall, openSettings, upright } from './small-screen.js';

function picture(draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map: texture, depthTest: false, fog: false });
}

function ring(ctx, radius, line) {
  ctx.beginPath();
  ctx.arc(64, 64, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#fff8e8';
  ctx.fill();
  ctx.lineWidth = line;
  ctx.strokeStyle = '#55803a';
  ctx.stroke();
}

const PICTURES = {
  dot: [22, (ctx) => ring(ctx, 48, 20)],
  // A lit dot: here the wall holds on to another one.
  held: [58, (ctx) => {
    const glow = ctx.createRadialGradient(64, 64, 20, 64, 64, 63);
    glow.addColorStop(0, 'rgba(255,243,184,1)');
    glow.addColorStop(0.65, 'rgba(255,243,184,0.75)');
    glow.addColorStop(1, 'rgba(255,243,184,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 128, 128);
    ring(ctx, 24, 12);
  }],
  handle: [40, (ctx) => {
    ring(ctx, 54, 10);
    ctx.lineWidth = 7;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (let i = 0; i < 4; i++) {
      ctx.translate(64, 64);
      ctx.rotate(Math.PI / 2);
      ctx.translate(-64, -64);
      ctx.beginPath();
      ctx.moveTo(64, 64);
      ctx.lineTo(64, 28);
      ctx.moveTo(53, 39);
      ctx.lineTo(64, 28);
      ctx.lineTo(75, 39);
      ctx.stroke();
    }
  }],
  // For both sides of a cut: slides along the wall.
  slide: [40, (ctx) => {
    ring(ctx, 54, 10);
    ctx.lineWidth = 8;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(32, 64);
    ctx.lineTo(96, 64);
    for (const [tip, dir] of [[32, 1], [96, -1]]) {
      ctx.moveTo(tip + dir * 13, 50);
      ctx.lineTo(tip, 64);
      ctx.lineTo(tip + dir * 13, 78);
    }
    ctx.stroke();
  }],
  // For the middle of a wall: a curve with an arrow to both sides.
  bend: [40, (ctx) => {
    ring(ctx, 54, 10);
    ctx.lineWidth = 7;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(64, 92, 38, Math.PI * 1.2, Math.PI * 1.8);
    for (const [tip, dir] of [[26, 1], [98, -1]]) {
      ctx.moveTo(64, tip + dir * 18);
      ctx.lineTo(64, tip);
      ctx.moveTo(54, tip + dir * 10);
      ctx.lineTo(64, tip);
      ctx.lineTo(74, tip + dir * 10);
    }
    ctx.stroke();
  }],
};

export function createMarkers(scene, camera, canvas) {
  const materials = Object.fromEntries(Object.entries(PICTURES).map(([kind, [, draw]]) => [kind, picture(draw)]));
  const label = document.getElementById('length');
  const words = label.querySelector('output');
  const line = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({
    color: '#fff8e8', dashSize: 0.14, gapSize: 0.1, depthTest: false, transparent: true, fog: false,
  }));
  line.renderOrder = 9;
  line.frustumCulled = false;
  scene.add(line);
  const sprites = [];
  let shown = { dots: [], lines: [], label: null };

  /**
   * dots are { at, kind, name }, with a kind from PICTURES; lines are pairs of places; label is { at, text, note, tools },
   * where tools says which buttons it has: 'wall', 'cut' or none.
   * All places are [x, y, z].
   */
  function show(next) {
    shown = { dots: [], lines: [], label: null, ...next };
    while (sprites.length < shown.dots.length) {
      const sprite = new THREE.Sprite(materials.dot);
      sprite.renderOrder = 11;
      sprites.push(sprite);
      scene.add(sprite);
    }
    sprites.forEach((sprite, i) => {
      const dot = shown.dots[i];
      sprite.visible = Boolean(dot);
      if (!dot) return;
      sprite.material = materials[dot.kind];
      sprite.position.set(...dot.at);
    });
    line.visible = shown.lines.length > 0;
    line.geometry.dispose();
    line.geometry = new THREE.BufferGeometry().setFromPoints(shown.lines.flat().map((p) => new THREE.Vector3(...p)));
    if (line.visible) line.computeLineDistances();
    label.hidden = !shown.label;
    if (shown.label) {
      const note = document.createElement('small');
      note.textContent = shown.label.note ?? '';
      words.replaceChildren(shown.label.text, note);
      label.dataset.tools = shown.label.tools ?? '';
    }
    update();
  }

  const screen = new THREE.Vector3();
  function onScreen(place) {
    const box = canvas.getBoundingClientRect();
    screen.set(...place).project(camera);
    return { x: box.left + ((screen.x + 1) / 2) * box.width, y: box.top + ((1 - screen.y) / 2) * box.height, visible: screen.z < 1 };
  }

  /** Keeps everything the same size on screen. */
  function update() {
    const perPixel = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / canvas.clientHeight;
    shown.dots.forEach(({ kind }, i) => {
      sprites[i].scale.setScalar(sprites[i].position.distanceTo(camera.position) * perPixel * PICTURES[kind][0]);
    });
    if (!shown.label) return;
    const { x, y, visible } = onScreen(shown.label.at);
    label.style.visibility = visible ? '' : 'hidden';
    let left = x;
    let top = y - 24;
    if (shown.label.tools) {
      // Its buttons stay within reach, beside the panels.
      const half = label.offsetWidth / 2;
      const panel = openSettings();
      const below = upright.matches;
      const right = (!below && panel?.offsetLeft) || canvas.clientWidth;
      const bottom = below ? (panel?.offsetTop ?? canvas.clientHeight - 90) - 12 : canvas.clientHeight - 80;
      left = Math.max(half + (below ? 12 : 100), Math.min(right - half - 12, x));
      // On a phone the hint is at the top.
      top = Math.max(label.offsetHeight + (isSmall() ? 44 : 12), Math.min(bottom, top));
    }
    label.style.transform = `translate(-50%, -100%) translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
  }

  /** The name of the handle under the pointer, or null. */
  function at(event) {
    let nearest = null;
    let distance = event.pointerType === 'touch' ? 30 : 22;
    for (const dot of shown.dots) {
      if (!dot.name) continue;
      const p = onScreen(dot.at);
      const d = Math.hypot(event.clientX - p.x, event.clientY - p.y);
      if (p.visible && d < distance) [nearest, distance] = [dot.name, d];
    }
    return nearest;
  }

  return { at, show, update };
}
