// A timber window that suits any width and height. It keeps its panes about the same size and adds
// more of them, then more casements, posts between them, and fixed lights on top as it grows.
// In a curved wall it is made of flat panes at slight angles, and the frame around them bends.
// Built around x = 0, with its lower edge at y = 0.
import * as THREE from 'three';
import { createBoxes } from './boxes.js';
import { addFromHinge, createLeaf, divide } from './leaf.js';

const FRAME = 0.08;
const POST = 0.07;
const SASH = 0.045;
/** How far the curve may lie away from the middle of a flat pane. */
const PANE_DIP = 0.03;
const BAR = 0.012;
const FRAME_TINT = '#5d3b22';
const SASH_TINT = '#7a5233';

/** A glazed panel with bars, measured from its hinge side. */
function buildPanel(side, width, height, materials) {
  const boxes = createBoxes();
  const add = (from, to, options) => addFromHinge(boxes, side, from, to, { tint: SASH_TINT, ...options });
  add([0, 0, -0.045], [SASH, height, 0], { offset: 1 });
  add([width - SASH, 0, -0.045], [width, height, 0], { offset: 2 });
  add([SASH, 0, -0.045], [width - SASH, SASH, 0], { grain: 0, offset: 3 });
  add([SASH, height - SASH, -0.045], [width - SASH, height, 0], { grain: 0, offset: 4 });

  const columns = divide(width - SASH * 2, 0.34);
  const rows = divide(height - SASH * 2, 0.42);
  for (let i = 1; i < columns.count; i++) {
    const x = SASH + i * columns.size;
    add([x - BAR, SASH, -0.036], [x + BAR, height - SASH, -0.009], { offset: 5 + i });
  }
  for (let i = 1; i < rows.count; i++) {
    const y = SASH + i * rows.size;
    add([SASH, y - BAR, -0.033], [width - SASH, y + BAR, -0.012], { grain: 0, offset: 9 + i });
  }

  const glass = new THREE.Mesh(new THREE.PlaneGeometry(width - SASH * 2, height - SASH * 2), materials.glass);
  glass.position.set((side * width) / 2, height / 2, -0.022);
  return [new THREE.Mesh(boxes.build(), materials.wood), glass];
}

/** radius is how tight the wall curves. The result has its flat parts marked with their place, as userData.pane = { x, width }. */
export function buildWindow({ width, height }, thickness, materials, radius = Infinity) {
  const w = width / 2;
  const d = thickness / 2 + 0.035;
  const boxes = createBoxes();
  const group = new THREE.Group();

  boxes.add([-w - 0.05, 0, -d], [-w + FRAME, height, d], { tint: FRAME_TINT, offset: 1 });
  boxes.add([w - FRAME, 0, -d], [w + 0.05, height, d], { tint: FRAME_TINT, offset: 2 });
  boxes.add([-w - 0.09, height - FRAME, -d - 0.015], [w + 0.09, height + 0.06, d + 0.015], { tint: FRAME_TINT, grain: 0, offset: 3 });
  boxes.add([-w - 0.11, -0.06, -d - 0.06], [w + 0.11, 0.05, d + 0.06], { tint: FRAME_TINT, grain: 0, offset: 4 });

  const x0 = -w + FRAME;
  const y0 = 0.05;
  const innerWidth = width - FRAME * 2;
  const innerHeight = height - FRAME - y0;

  // Tall windows get a row of fixed lights above the part that opens.
  const topLight = innerHeight > 1.55 ? Math.min(0.6, innerHeight * 0.28) : 0;
  const openHeight = innerHeight - (topLight ? topLight + POST : 0);
  if (topLight) {
    boxes.add([x0, y0 + openHeight, -0.08], [-x0, y0 + openHeight + POST, 0.08], { tint: FRAME_TINT, grain: 0, offset: 5 });
  }

  // Wide windows are split into bays with a post between them.
  const curved = Number.isFinite(radius);
  const bays = Math.ceil((innerWidth + POST) / (curved ? Math.min(0.8, Math.sqrt(8 * PANE_DIP * Math.abs(radius))) : 1.75));
  const bayWidth = (innerWidth - POST * (bays - 1)) / bays;
  for (let i = 0; i < bays; i++) {
    const left = x0 + i * (bayWidth + POST);
    if (i > 0) boxes.add([left - POST, y0, -0.08], [left, y0 + innerHeight, 0.08], { tint: FRAME_TINT, offset: 6 + i });

    const gap = 0.006;
    const pair = !curved && bayWidth > 0.72;
    const pane = { x: left + bayWidth / 2, width: bayWidth };
    const leafWidth = (pair ? bayWidth / 2 : bayWidth) - gap * 1.5;
    for (const side of pair ? [1, -1] : [1]) {
      const leaf = createLeaf(side > 0 ? left + gap : left + bayWidth - gap, y0 + gap, 0.03, side);
      leaf.add(...buildPanel(side, leafWidth, openHeight - gap * 2, materials));
      leaf.userData.pane = pane;
      group.add(leaf);
    }
    if (topLight) {
      const fixed = new THREE.Group();
      fixed.position.set(left, y0 + openHeight + POST, 0.03);
      fixed.add(...buildPanel(1, bayWidth, topLight, materials));
      fixed.userData.pane = pane;
      group.add(fixed);
    }
  }

  group.add(new THREE.Mesh(boxes.build(), materials.wood));
  return group;
}
