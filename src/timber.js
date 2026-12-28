// Wooden walls: planks, logs, shingles or woven branches between posts and beams.
import { fade, strength } from './finishes.js';
import { clipToRectangle } from './polygons.js';
import { createRandom } from './random.js';

const GAP = 0.007;

export function buildTimber({ wall, type, boxes, each, eachShape }) {
  const { length, height, thickness, finish } = wall;
  const top = height - 0.05;
  const random = createRandom(3);
  const worn = finish.special === 'weathered' ? 1 + 1.2 * Math.min(1, strength(finish)) : 1;
  const nextTint = () => fade(type.tints[Math.floor(random() * type.tints.length)], finish, random());

  const addBoxes = (rect, depth, options) => {
    each(rect, (p) => boxes.add([p.x0, p.y0, -depth / 2], [p.x1, p.y1, depth / 2], options));
  };

  const core = { logs: 0.4, shingles: 0.55, scales: 0.4, clapboard: 0.45, wattle: 0.3, battens: 0.6 }[finish.shape] ?? 0.76;
  // A dark core shows through the narrow gaps between the boards.
  addBoxes({ x0: 0.05, x1: length - 0.05, y0: 0, y1: top }, thickness * core, { tint: finish.shape === 'wattle' ? type.beam : '#3a2616' });

  if (finish.shape === 'vertical') {
    const count = Math.round(length / 0.23);
    const width = length / count;
    for (let i = 0; i < count; i++) {
      addBoxes(
        { x0: i * width + (GAP * worn) / 2, x1: (i + 1) * width - (GAP * worn) / 2, y0: 0, y1: top },
        thickness - random() * 0.02 * worn,
        { tint: nextTint(), offset: random() * 10 },
      );
    }
  } else if (finish.shape === 'horizontal') {
    const count = Math.round(top / 0.24);
    const width = top / count;
    for (let i = 0; i < count; i++) {
      // Each row is made of a few long planks, joined at different places.
      let x = 0;
      while (x < length) {
        let end = x + 1.6 + random() * 2.2;
        if (length - end < 0.8) end = length;
        addBoxes(
          { x0: x + 0.002, x1: end - 0.002, y0: i * width + (GAP * worn) / 2, y1: (i + 1) * width - (GAP * worn) / 2 },
          thickness - random() * 0.02 * worn,
          { tint: nextTint(), grain: 0, offset: random() * 10 },
        );
        x = end;
      }
    }
  } else if (finish.shape === 'logs') {
    const count = Math.round(top / 0.25);
    const pitch = top / count;
    for (let i = 0; i < count; i++) {
      const radius = thickness / 2 - random() * 0.012 * worn;
      const middle = (i + 0.5) * pitch;
      const options = { grain: 0, offset: random() * 10 };
      const tint = nextTint();
      const profile = (y) => Math.sqrt(Math.max(0, radius ** 2 - (y - middle) ** 2));
      each({ x0: 0, x1: length, y0: i * pitch, y1: (i + 1) * pitch }, (p) => {
        boxes.setTint(tint);
        const steps = Math.max(2, Math.ceil(((p.y1 - p.y0) / pitch) * 8));
        for (let s = 0; s < steps; s++) {
          const ya = p.y0 + ((p.y1 - p.y0) * s) / steps;
          const yb = p.y0 + ((p.y1 - p.y0) * (s + 1)) / steps;
          for (const side of [1, -1]) {
            const [za, zb] = [side * profile(ya), side * profile(yb)];
            const na = [0, (ya - middle) / radius, za / radius];
            const nb = [0, (yb - middle) / radius, zb / radius];
            boxes.quad([[p.x0, ya, za], [p.x1, ya, za], [p.x1, yb, zb], [p.x0, yb, zb]], [na, na, nb, nb], options);
          }
        }
      });
    }
  } else if (finish.shape === 'diagonal' || finish.shape === 'chevron') {
    // Slanted boards all lean the same way, or change direction from one field to the next.
    const fields = finish.shape === 'chevron' ? Math.round(length / 1) : 1;
    const wide = length / fields;
    const step = 0.21 * Math.SQRT2;
    for (let f = 0; f < fields; f++) {
      const [left, right] = [f * wide, (f + 1) * wide];
      const lean = f % 2 ? -1 : 1;
      const from = lean > 0 ? -wide : 0;
      for (let y = from - step; y < top + (lean > 0 ? 0 : wide); y += step) {
        const edge = (GAP * worn) / Math.SQRT2;
        const shape = clipToRectangle([
          [left, y + edge], [right, y + lean * wide + edge], [right, y + lean * wide + step - edge], [left, y + step - edge],
        ], left + 0.003, 0, right - 0.003, top);
        const out = thickness / 2 - random() * 0.01 * worn;
        const options = { tint: nextTint(), offset: random() * 10, along: [Math.SQRT1_2, lean * Math.SQRT1_2] };
        if (shape.length < 3) continue;
        eachShape(shape, (part) => {
          for (const side of [1, -1]) boxes.addPlate(part, () => out, thickness * 0.3, side, options);
        });
      }
    }
  } else if (finish.shape === 'battens') {
    const count = Math.round(length / 0.4);
    const width = length / count;
    for (let i = 0; i < count; i++) {
      addBoxes({ x0: i * width + 0.003, x1: (i + 1) * width - 0.003, y0: 0, y1: top }, thickness - 0.05 - random() * 0.008 * worn, { tint: nextTint(), offset: random() * 10 });
      if (i) addBoxes({ x0: i * width - 0.032, x1: i * width + 0.032, y0: 0, y1: top }, thickness + 0.03, { tint: nextTint(), offset: random() * 10 });
    }
  } else if (finish.shape === 'clapboard' || finish.shape === 'scales') {
    // Boards or round shingles that lean outwards at the bottom and cover the top of the row below.
    const round = finish.shape === 'scales';
    const rows = Math.round(top / (round ? 0.14 : 0.17));
    const rowHeight = top / rows;
    const cover = round ? rowHeight * 0.9 : 0.015;
    for (let i = 0; i < rows; i++) {
      let x = round && i % 2 ? -0.09 : 0;
      while (x < length) {
        let end = x + (round ? 0.18 : 1.8 + random() * 2.2);
        if (!round && length - end < 0.8) end = length;
        const foot = i * rowHeight;
        const head = Math.min(top, foot + rowHeight + cover);
        const [l, r] = [x + 0.002, end - 0.002];
        const half = (r - l) / 2;
        const outline = round
          ? [...Array.from({ length: 7 }, (_, k) => {
            const a = Math.PI * (1 + k / 6);
            return [l + half + Math.cos(a) * half, foot + half * 0.85 * (1 + Math.sin(a))];
          }), [r, head], [l, head]]
          : [[l, foot], [r, foot], [r, head], [l, head]];
        const out = thickness / 2 - random() * 0.006 * worn;
        const front = (_, y) => out - 0.045 * ((y - foot) / (rowHeight + cover));
        // The row above throws a soft shadow on the top of each board.
        const shade = (_, y) => 1 - 0.6 * ((y - foot) / (head - foot)) ** 2;
        const options = { tint: nextTint(), offset: random() * 10, along: round ? [0, 1] : [1, 0], normal: [0, 0.18, 0.984], shade };
        const shape = clipToRectangle(outline, 0, 0, length, top);
        if (shape.length > 2) {
          eachShape(shape, (part) => {
            for (const side of [1, -1]) boxes.addPlate(part, front, thickness * 0.2, side, options);
          });
        }
        x = end;
      }
    }
  } else if (finish.shape === 'wattle') {
    // Upright stakes with branches woven in front of one and behind the next.
    const stakes = Math.round(length / 0.34);
    const apart = length / stakes;
    for (let i = 0; i <= stakes; i++) {
      addBoxes({ x0: i * apart - 0.026, x1: i * apart + 0.026, y0: 0, y1: top }, thickness * 0.66, { tint: type.beam, offset: i });
    }
    const rows = Math.round(top / 0.08);
    const pitch = top / rows;
    for (let row = 0; row < rows; row++) {
      const tint = nextTint();
      const options = { grain: 0, offset: random() * 10 };
      const middle = (row + 0.5) * pitch;
      const swing = row % 2 ? 1 : -1;
      const deep = (x) => thickness * 0.33 + swing * 0.024 * Math.cos((x / apart) * Math.PI);
      each({ x0: 0, x1: length, y0: row * pitch, y1: (row + 1) * pitch }, (p) => {
        boxes.setTint(tint);
        // Bends lie at fixed places on the wall, so the weave stays the same beside a door or window.
        const bend = apart / 4;
        const firstBend = Math.floor((p.x0 + length / 2) / bend + 1e-6);
        const lastBend = Math.ceil((p.x1 + length / 2) / bend - 1e-6);
        for (let s = firstBend; s < lastBend; s++) {
          const xa = Math.max(p.x0, s * bend - length / 2);
          const xb = Math.min(p.x1, (s + 1) * bend - length / 2);
          const crown = Math.min(p.y1, Math.max(p.y0, middle));
          for (const side of [1, -1]) {
            const [za, zb] = [deep(xa + length / 2) * side, deep(xb + length / 2) * side];
            const r = side * 0.036;
            const up = [0, 0.8, side * 0.6];
            const down = [0, -0.8, side * 0.6];
            const ahead = [0, 0, side];
            // The top and the underside reach back into the wall. Without them you would look past the branch from
            // above, into a dark hole that flickers from far away.
            const back = side * thickness * 0.15;
            const deeper = { ...options, flat: false, light: [0.82, 0.82, 0.5, 0.5] };
            boxes.quad([[xa, p.y1, za], [xb, p.y1, zb], [xb, p.y1, back], [xa, p.y1, back]], [0, 1, 0], deeper);
            boxes.quad([[xa, p.y0, za], [xb, p.y0, zb], [xb, p.y0, back], [xa, p.y0, back]], [0, -1, 0], deeper);
            if (crown > p.y0) boxes.quad([[xa, p.y0, za], [xb, p.y0, zb], [xb, crown, zb + r], [xa, crown, za + r]], [down, down, ahead, ahead], { ...options, flat: true });
            if (crown < p.y1) boxes.quad([[xa, crown, za + r], [xb, crown, zb + r], [xb, p.y1, zb], [xa, p.y1, za]], [ahead, ahead, up, up], { ...options, flat: true });
          }
        }
      });
    }
  } else {
    const rows = Math.round(top / 0.21);
    const rowHeight = top / rows;
    for (let i = 0; i < rows; i++) {
      let x = i % 2 ? -0.09 : 0;
      while (x < length) {
        const end = x + 0.13 + random() * 0.09;
        // Shingles lean outwards at the bottom, so every row overhangs the one below.
        const foot = i * rowHeight - random() * 0.012 * worn;
        const out = thickness / 2 - random() * 0.008 * worn;
        const depthAt = (y) => out - 0.036 * ((y - foot) / rowHeight);
        const tint = nextTint();
        const options = { offset: random() * 10 };
        each({ x0: Math.max(0, x) + 0.003, x1: Math.min(length, end) - 0.003, y0: Math.max(0, foot), y1: (i + 1) * rowHeight }, (p) => {
          boxes.setTint(tint);
          const [zb, zt] = [depthAt(p.y0), depthAt(p.y1)];
          const back = thickness * 0.3;
          for (const s of [1, -1]) {
            boxes.quad([[p.x0, p.y0, s * zb], [p.x1, p.y0, s * zb], [p.x1, p.y1, s * zt], [p.x0, p.y1, s * zt]], [0, 0.17, s * 0.985], options);
            boxes.quad([[p.x0, p.y0, s * back], [p.x1, p.y0, s * back], [p.x1, p.y0, s * zb], [p.x0, p.y0, s * zb]], [0, -1, 0], options);
            for (const [px, dir] of [[p.x0, -1], [p.x1, 1]]) {
              boxes.quad([[px, p.y0, s * back], [px, p.y0, s * zb], [px, p.y1, s * zt], [px, p.y1, s * back]], [dir, 0, 0], options);
            }
          }
        });
        x = end;
      }
    }
  }

  const beamDepth = thickness + 0.08;
  const beam = { tint: type.beam, grain: 0 };
  addBoxes({ x0: 0, x1: length, y0: 0, y1: 0.18 }, beamDepth, { ...beam, offset: 0.3 });
  addBoxes({ x0: -0.12, x1: length + 0.12, y0: height - 0.2, y1: height }, beamDepth + 0.04, { ...beam, offset: 0.6 });
  for (const x0 of [-0.03, length - 0.21]) {
    addBoxes({ x0, x1: x0 + 0.24, y0: 0, y1: height - 0.2 }, beamDepth + 0.02, { tint: type.beam, offset: x0 });
  }
}
