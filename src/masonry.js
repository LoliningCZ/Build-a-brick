// Stone walls: cut blocks and bricks, natural stones, or panels, with strong corners and a row of cap stones.
import { fade, strength } from './finishes.js';
import { area, clipToRectangle, irregularCells, soften } from './polygons.js';
import { createRandom, currentSalt } from './random.js';

const JOINT = 0.012;
const SIZES = {
  large: { width: 0.66, height: 0.34, bevel: 0.022 },
  small: { width: 0.29, height: 0.115, bevel: 0.01 },
};

// Natural stones: usual size, share of extra large ones, gap, how rounded they are and how far they stick out.
const NATURAL = {
  fieldstone: { width: 0.25, height: 0.17, skip: 0.2, gap: 0.022, round: 2, bulge: 0.05, soft: 1 },
  rubble: { width: 0.27, height: 0.17, skip: 0.36, gap: 0.02, round: 1, bulge: 0.045, soft: 0.65, wander: 1.15 },
  drystone: { width: 0.44, height: 0.078, skip: 0.16, gap: 0.007, round: 1, bulge: 0.03, soft: 0.35, wander: 0.62 },
};
const cellCache = new Map();

/** The stones stay the same while you move doors around, so their outlines are worked out only once. */
function naturalCells(shape, region) {
  const key = [shape, currentSalt(), ...region].join();
  // Walls that change length would fill this up.
  if (cellCache.size > 60) cellCache.clear();
  if (!cellCache.has(key)) cellCache.set(key, irregularCells(region, NATURAL[shape], createRandom(17)));
  return cellCache.get(key);
}

export function buildMasonry({ wall, type, boxes, each, eachShape }) {
  const { length, height, thickness, finish } = wall;
  const top = height - 0.16;
  const random = createRandom(9);
  const worn = finish.special === 'weathered' ? 1 + 0.35 * Math.min(1, strength(finish)) : 1;
  const nextTint = () => fade(type.tints[Math.floor(random() * type.tints.length)], finish, random());

  const addStone = (rect, depth, bevel) => {
    const options = { tint: nextTint(), grain: 0, offset: random() * 10 };
    const joint = JOINT / 2;
    each({ x0: rect.x0 + joint, x1: rect.x1 - joint, y0: rect.y0 + joint, y1: rect.y1 - joint }, (p) => {
      boxes.addStone([p.x0, p.y0, -depth / 2], [p.x1, p.y1, depth / 2], bevel * worn, options);
    });
  };

  each({ x0: 0, x1: length, y0: 0, y1: height - 0.02 }, (p) => {
    boxes.add([p.x0, p.y0, -thickness * 0.44], [p.x1, p.y1, thickness * 0.44], { tint: type.mortar });
  });

  // Corner stones take turns being long and short. The rows in between start behind them.
  const cornerRows = Math.round(top / 0.36);
  const cornerHeight = top / cornerRows;
  for (let i = 0; i < cornerRows; i++) {
    const long = i % 2 ? 0.24 : 0.36;
    const y = { y0: i * cornerHeight, y1: (i + 1) * cornerHeight };
    addStone({ x0: -0.04, x1: long, ...y }, thickness + 0.06, 0.025);
    addStone({ x0: length - long, x1: length + 0.04, ...y }, thickness + 0.06, 0.025);
  }

  const region = [0.2, 0, length - 0.2, top];
  if (NATURAL[finish.shape]) addNaturalStones();
  else if (finish.shape === 'rustic') addRusticBlocks();
  else if (finish.shape === 'herringbone') addHerringbone();
  else if (finish.shape === 'panels') addPanels();
  else addRows();

  function addNaturalStones() {
    const { round, bulge, soft } = NATURAL[finish.shape];
    const foot = thickness * 0.42;
    for (const cell of naturalCells(finish.shape, region)) {
      const options = { tint: nextTint(), offset: random() * 10 };
      const out = thickness / 2 + bulge * (0.05 + random() * 0.5) * worn;
      eachShape(cell, (part) => {
        const outline = area(part) > 0.004 ? soften(part, round, round > 1 ? 0.24 : 0.16) : part;
        const rings = [
          { size: 1, z: foot, lean: 3 },
          { size: 1 - 0.05 * soft, z: foot + (out - foot) * 0.6, lean: 1.6 },
          { size: 1 - 0.2 * soft, z: foot + (out - foot) * 0.9, lean: 0.55 * soft + 0.1 },
          { size: 1 - 0.55 * soft, z: out, lean: 0.12 },
        ];
        boxes.addDome(outline, rings, 1, options);
        boxes.addDome(outline, rings, -1, options);
      });
    }
  }

  /** Large blocks with a rough, broken face, as at the foot of a palace. */
  function addRusticBlocks() {
    const rows = Math.round(top / 0.36);
    const high = top / rows;
    for (let row = 0; row < rows; row++) {
      let x = region[0];
      while (x < region[2]) {
        let to = x + (x === region[0] && row % 2 ? 0.34 : 0.56 + random() * 0.26);
        if (region[2] - to < 0.3) to = region[2];
        const options = { tint: nextTint(), grain: 0, offset: random() * 10 };
        const phase = random() * 20;
        const [turnX, turnY] = [Math.cos(phase * 5), Math.sin(phase * 5)];
        const swell = 0.035 + random() * 0.035;
        const rect = { x0: x + 0.008, x1: to - 0.008, y0: row * high + 0.008, y1: (row + 1) * high - 0.008 };
        each(rect, (p) => {
          boxes.setTint(options.tint);
          const [nx, ny] = [Math.max(2, Math.round((p.x1 - p.x0) / 0.08)), Math.max(2, Math.round((p.y1 - p.y0) / 0.08))];
          const [w, h] = [p.x1 - p.x0, p.y1 - p.y0];
          const heightAt = (u, v) => {
            const edge = Math.min(1, Math.min(u * w, (1 - u) * w, v * h, (1 - v) * h) / 0.055);
            const [a, b] = [u * w * turnX + v * h * turnY, v * h * turnX - u * w * turnY];
            const bumps = 0.55 + 0.3 * Math.sin(a * 17 + phase) * Math.cos(b * 21 + phase * 2) + 0.25 * Math.sin(a * 39 + phase * 3) * Math.sin(b * 33 + phase);
            return thickness * 0.45 + (thickness * 0.05 + swell * bumps) * edge;
          };
          const corner = (i, j, side) => {
            const [u, v] = [i / nx, j / ny];
            const e = 0.02;
            const slopeX = (heightAt(Math.min(1, u + e), v) - heightAt(Math.max(0, u - e), v)) / (2 * e * w);
            const slopeY = (heightAt(u, Math.min(1, v + e)) - heightAt(u, Math.max(0, v - e))) / (2 * e * h);
            const long = Math.hypot(slopeX, slopeY, 1);
            return { at: [p.x0 + u * w, p.y0 + v * h, side * heightAt(u, v)], facing: [-slopeX / long, -slopeY / long, side / long] };
          };
          const grid = [1, -1].map((side) => Array.from({ length: nx + 1 }, (_, i) => Array.from({ length: ny + 1 }, (__, j) => corner(i, j, side))));
          for (const points of grid) {
            for (let i = 0; i < nx; i++) {
              for (let j = 0; j < ny; j++) {
                const four = [points[i][j], points[i + 1][j], points[i + 1][j + 1], points[i][j + 1]];
                boxes.quad(four.map((q) => q.at), four.map((q) => q.facing), { ...options, flat: true });
              }
            }
          }
        });
        x = to;
      }
    }
  }

  function addHerringbone() {
    const [long, wide] = [0.32, 0.107];
    const s = Math.SQRT1_2;
    const turn = ([x, y]) => [(x - y) * s + length / 2, (x + y) * s];
    const reach = Math.ceil((length + height) / wide);
    const addBrick = (x, y, w, h, along) => {
      const joint = 0.006;
      const shape = clipToRectangle([[x + joint, y + joint], [x + w - joint, y + joint], [x + w - joint, y + h - joint], [x + joint, y + h - joint]].map(turn), ...region);
      if (shape.length < 3 || area(shape) < 0.0006) return;
      const options = { tint: nextTint(), offset: random() * 10, along };
      const out = thickness / 2 - random() * 0.012 * worn;
      eachShape(shape, (part) => {
        for (const side of [1, -1]) boxes.addPlate(part, () => out, thickness * 0.42, side, options);
      });
    };
    for (let i = -reach; i < reach; i++) {
      for (let j = -Math.ceil(reach / 6) - 1; j < reach / 6 + 1; j++) {
        // Each step moves one brick width along and one up; three long bricks repeat.
        const [x, y] = [i * wide + j * long * 2, i * wide];
        const [mx, my] = turn([x, y]);
        if (mx < -0.6 || mx > length + 0.6 || my < -0.6 || my > top + 0.6) continue;
        addBrick(x, y, long, wide, [s, s]);
        addBrick(x + long, y + wide - long, wide, long, [-s, s]);
      }
    }
  }

  /** Polished slabs framed in a second colour, as on a cathedral. */
  function addPanels() {
    const accent = type.accent ?? type.mortar;
    const columns = Math.round((region[2] - region[0]) / 0.76);
    const wide = (region[2] - region[0]) / columns;
    const rows = 3;
    const high = top / rows;
    const layer = (x0, y0, x1, y1, out, tint) => {
      const options = { tint, grain: 0, offset: random() * 10 };
      each({ x0, x1, y0, y1 }, (p) => boxes.addStone([p.x0, p.y0, -thickness / 2 - out], [p.x1, p.y1, thickness / 2 + out], 0.006, options));
    };
    for (let i = 0; i < columns; i++) {
      for (let row = 0; row < rows; row++) {
        const [x0, y0] = [region[0] + i * wide, row * high];
        const [x1, y1] = [x0 + wide, y0 + high];
        layer(x0 + 0.002, y0 + 0.002, x1 - 0.002, y1 - 0.002, -0.008, nextTint());
        const bands = [[0.07, 0.115, 0.004, accent], [0.115, 0.16, -0.004, type.tints[1]], [0.16, 0.18, 0.004, accent]];
        for (const [a, b, out, tint] of bands) {
          layer(x0 + a, y0 + a, x1 - a, y0 + b, out, tint);
          layer(x0 + a, y1 - b, x1 - a, y1 - a, out, tint);
          layer(x0 + a, y0 + b, x0 + b, y1 - b, out, tint);
          layer(x1 - b, y0 + b, x1 - a, y1 - b, out, tint);
        }
        // Every other panel carries a small diamond.
        if ((i + row) % 2) continue;
        const [cx, cy, size] = [(x0 + x1) / 2, (y0 + y1) / 2, 0.13];
        eachShape([[cx - size, cy], [cx, cy - size * 1.5], [cx + size, cy], [cx, cy + size * 1.5]], (part) => {
          for (const side of [1, -1]) boxes.addPlate(part, () => thickness / 2 + 0.003, thickness * 0.42, side, { tint: accent, along: [1, 0] });
        });
      }
    }
  }

  function addRows() {
    const { width, height: rowHeight, bevel } = SIZES[finish.shape] ?? { width: 0, height: 0, bevel: 0.026 };
    const [start, end] = [0.2, length - 0.2];
    let y = 0;
    for (let row = 0; y < top - 0.001; row++) {
      let next;
      if (finish.shape === 'mixed') {
        next = y + 0.15 + random() * 0.2;
        if (top - next < 0.15) next = top;
      } else {
        next = y + top / Math.round(top / rowHeight);
      }
      let x = start;
      while (x < end) {
        let to;
        if (finish.shape === 'mixed') to = x + 0.2 + random() * 0.42;
        else to = x + (x === start && row % 2 ? width / 2 : width);
        if (end - to < (finish.shape === 'mixed' ? 0.2 : width * 0.3)) to = end;
        addStone({ x0: x, x1: to, y0: y, y1: Math.min(next, top) }, thickness - random() * 0.022 * worn, bevel);
        x = to;
      }
      y = next;
    }
  }

  const caps = Math.round((length + 0.2) / 0.62);
  const capWidth = (length + 0.2) / caps;
  for (let i = 0; i < caps; i++) {
    addStone({ x0: -0.1 + i * capWidth, x1: -0.1 + (i + 1) * capWidth, y0: top, y1: height }, thickness + 0.14, 0.025);
  }
}
