// Draws the glass of windows: pieces of clear or coloured glass in strips of lead, whole pictures, and what
// people used when glass cost too much. Patterns keep their size when a window grows; pictures grow along.
// Everything is drawn around x = 0 with y going up from the sill. 150 units are a metre.
import * as THREE from 'three';

export const UNITS = 150;
const LEAD = '#2b2a2c';
const CLEAR = ['#a9c6c4', '#b7d0ca', '#9dbdbf', '#c4d8cd', '#aecbd0', '#93b5b8'];
const WARM = ['#e2c06a', '#ebcf86', '#d9b052'];
const JEWELS = ['#b3202f', '#1f4fa3', '#e0a21b', '#1e7d4f'];
/** How solid clear glass is, coloured glass, and everything people used when glass cost too much. */
const [SHEER, STAINED, DENSE] = [0.42, 0.6, 0.95];
const TURN = Math.PI * 2;

/** A number from 0 to 1 that belongs to a place in the pattern, so nothing changes colour when a window is scaled. */
function chance(i, j = 0, k = 0) {
  let h = Math.imul(i + 1009, 374761393) ^ Math.imul(j + 2003, 668265263) ^ Math.imul(k + 31, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const pick = (list, i, j, k) => list[Math.floor(chance(i, j, k) * list.length)];
const mix = (a, b, t) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')}`;

function createPen(ctx, solid) {
  const finish = (fill, line, color = LEAD) => {
    if (fill) {
      if (!solid && fill.startsWith('#')) {
        // A piece of glass takes the place of what is behind it, instead of lying on top.
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = solid ? DENSE : CLEAR.includes(fill) ? SHEER : STAINED;
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (!line) return;
    ctx.lineWidth = line;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  return {
    ctx,
    shape(points, fill, line = 2.8) {
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      finish(fill, line);
    },
    circle(x, y, r, fill, line = 2.8, color = LEAD) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TURN);
      finish(fill, line, color);
    },
    /** Draws what draw(ctx) describes with moveTo, lineTo and curves. */
    path(draw, fill, line = 2.8, color = LEAD) {
      ctx.beginPath();
      draw(ctx);
      finish(fill, line, color);
    },
    fill(w, h, color, alpha = solid ? DENSE : STAINED) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fillRect(-w / 2, 0, w, h);
      ctx.globalAlpha = 1;
    },
  };
}

const around = (x, y, r, count, turn = 0) => Array.from({ length: count }, (_, i) => [x + r * Math.sin(((i + turn) * TURN) / count), y + r * Math.cos(((i + turn) * TURN) / count)]);
/** Calls draw(x, y, i, j) for every place of a grid that covers the window. Every other row can be moved sideways. */
function grid(w, h, dx, dy, shift, draw) {
  const [columns, rows] = [Math.ceil(w / 2 / dx) + 1, Math.ceil(h / dy) + 1];
  for (let j = rows; j >= -1; j--) for (let i = -columns; i <= columns; i++) draw((i + (j & 1 ? shift : 0)) * dx, j * dy, i, j);
}

function diamonds(pen, w, h, colors = CLEAR, dx = 13, dy = 18) {
  grid(w, h, dx * 2, dy, 0.5, (x, y, i, j) => pen.shape([[x, y - dy], [x + dx, y], [x, y + dy], [x - dx, y]], pick(colors, i, j)));
}
/** Straight rows and columns that fit the window exactly. */
function rectangles(pen, w, h, colors = CLEAR, wide = 28, high = 36, line) {
  const [n, m] = [Math.max(1, Math.round(w / wide)), Math.max(1, Math.round(h / high))];
  const [dx, dy] = [w / n, h / m];
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const [x, y] = [-w / 2 + i * dx, j * dy];
    pen.shape([[x, y], [x + dx, y], [x + dx, y + dy], [x, y + dy]], pick(colors, i, j), line);
  }
}
function scales(pen, w, h, colors = CLEAR) {
  const r = 16;
  const [columns, rows] = [Math.ceil(w / 2 / (r * 2)) + 1, Math.ceil(h / r) + 2];
  for (let j = rows; j >= 0; j--) for (let i = -columns; i <= columns; i++) {
    const [x, y] = [(i * 2 + (j & 1)) * r, j * r];
    // Every scale lies over the ones above it.
    pen.ctx.save();
    pen.ctx.globalCompositeOperation = 'destination-out';
    pen.circle(x, y, r, '#000000', 0);
    pen.ctx.restore();
    pen.circle(x, y, r, pick(colors, i, j));
  }
}
function stars(pen, w, h, ground, petals) {
  const [step, half] = [52, 26];
  pen.fill(w, h, ground[0], CLEAR.includes(ground[0]) ? SHEER : DENSE);
  grid(w, h, step, step, 0, (x, y, i, j) => {
    pen.shape(around(x, y, 1, 16).map(([u, v], k) => [x + (u - x) * (k % 2 ? half * 0.765 : half), y + (v - y) * (k % 2 ? half * 0.765 : half)]), pick(petals, i, j));
    pen.shape(around(x, y, half * 0.42, 8, 0.5), pick(WARM, i, j, 1));
    around(x, y, half * 0.42, 8, 0.5).forEach(([u, v]) => pen.path((c) => {
      c.moveTo(u, v);
      c.lineTo(x + ((u - x) * 0.765) / 0.42, y + ((v - y) * 0.765) / 0.42);
    }, null, 2.2));
    const [p, q] = [x + half, y + half];
    pen.shape(around(p, q, 1, 8).map(([u, v], k) => [p + (u - p) * (k % 2 ? half * 0.41 : half), q + (v - q) * (k % 2 ? half * 0.41 : half)]), pick(ground, i, j, 2));
  });
}
/** Uneven pieces. color(x, y, i, j) gives their colour, with x and y from 0 to 1 and y going down. */
function mosaic(pen, w, h, color, size = 28) {
  const [n, m] = [Math.max(3, Math.round(w / size)), Math.max(3, Math.round(h / size))];
  const corner = (i, j) => [-w / 2 + ((i + (chance(i, j, 5) - 0.5) * 0.64) * w) / n, ((j + (chance(i, j, 6) - 0.5) * 0.64) * h) / m];
  for (let j = -1; j <= m; j++) for (let i = -1; i <= n; i++) {
    const [a, b, c, d] = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
    const tone = (k) => color((i + 0.5) / n, 1 - (j + 0.5) / m, i * 2 + k, j);
    if (chance(i, j, 7) < 0.45) {
      pen.shape([a, b, c], tone(0), 2.4);
      pen.shape([a, c, d], tone(1), 2.4);
    } else pen.shape([a, b, c, d], tone(0), 2.4);
  }
}
const shines = (x, y, r) => around(x, y, 1, 16).map(([u, v], k) => {
  const long = k % 2 ? r * 0.42 : k % 4 ? r * 0.7 : r;
  return [x + (u - x) * long, y + (v - y) * long];
});

const SKY = ['#5aa0cf', '#7fb9da', '#4a8cc2', '#9accdf', '#6fb0d6'];
function landscape(pen, w, h) {
  const [cx, cy, far] = [w * 0.16, h * 0.66, w + h];
  const rays = 18;
  for (let i = 0; i < rays; i++) {
    const [a, b] = [(i * TURN) / rays, ((i + 1) * TURN) / rays];
    const at = (t, r) => [cx + r * Math.sin(t), cy + r * Math.cos(t)];
    pen.shape([[cx, cy], at(a, 70), at(b, 70)], i % 2 ? '#f0c65a' : pick(SKY, i, 1), 2.4);
    pen.shape([at(a, 70), at(a, far), at(b, far), at(b, 70)], i % 4 === 1 ? '#f0c65a' : pick(SKY, i, 2), 2.4);
  }
  pen.circle(cx, cy, 24, '#f5a623');
  const hill = (from, bend, to, color) => pen.path((c) => {
    c.moveTo(-w / 2, h * from);
    c.quadraticCurveTo(0, h * bend, w / 2, h * to);
    c.lineTo(w / 2, 0);
    c.lineTo(-w / 2, 0);
    c.closePath();
  }, color);
  hill(0.38, 0.54, 0.42, '#4f9a86');
  hill(0.26, 0.42, 0.24, '#3f8a45');
  hill(0.13, 0.27, 0.1, '#8bb33c');
  pen.shape([[-w * 0.27, h * 0.16], [-w * 0.25, h * 0.42], [-w * 0.21, h * 0.42], [-w * 0.19, h * 0.18]], '#7b4a26');
  [[-0.36, 0.47], [-0.1, 0.47], [-0.23, 0.42], [-0.31, 0.57], [-0.14, 0.57], [-0.23, 0.52]].forEach(([x, y], i) => pen.circle(w * x, h * y, 19.5, ['#c8472b', '#db6a2b', '#b53528', '#e08a2e'][i % 4]));
}

function lily(pen, w, h) {
  rectangles(pen, w, h, ['#cfe3d6', '#c2dcd2', '#d9e8d4'], 57, 75);
  const y = (h - 225) / 2;
  const leaf = (from, one, two, to, back, end) => (c) => {
    c.moveTo(from[0], from[1] - y);
    c.quadraticCurveTo(...one, ...two);
    c.quadraticCurveTo(...to, ...back);
    c.lineTo(end ?? from[0], -y);
    c.closePath();
  };
  pen.ctx.save();
  pen.ctx.translate(0, y);
  pen.path((c) => {
    c.moveTo(-6, -y);
    c.quadraticCurveTo(-14, 70, -2, 130);
    c.lineTo(4, 130);
    c.quadraticCurveTo(-4, 70, 6, -y);
    c.closePath();
  }, '#2f7d46');
  pen.path(leaf([-4, 0], [-70, 30], [-66, 112], [-34, 70], [-6, 30]), '#3f9a55');
  pen.path(leaf([4, 0], [70, 40], [60, 128], [30, 80], [5, 34]), '#58ad55');
  for (const [angle, color] of [[-62, '#e58fb0'], [62, '#e58fb0'], [-32, '#f0a9c2'], [32, '#f0a9c2'], [0, '#f7c6d6']]) {
    pen.ctx.save();
    pen.ctx.translate(1, 128);
    pen.ctx.rotate((angle * Math.PI) / 180);
    pen.path((c) => {
      c.moveTo(0, 0);
      c.quadraticCurveTo(-22, 34, 0, 78);
      c.quadraticCurveTo(22, 34, 0, 0);
    }, color);
    pen.ctx.restore();
  }
  pen.circle(1, 128, 9, '#e8b53a');
  pen.ctx.restore();
}

function rose(pen, w, h) {
  rectangles(pen, w, h, ['#1e5a8f', '#2468a3', '#1b4f80'], 34, 37);
  const [cy, r, petals] = [h / 2, 78, 12];
  const colors = ['#b3202f', '#d9642a', '#1e7d4f', '#2f9a6a'];
  const at = (t, q) => [q * Math.sin(t), cy + q * Math.cos(t)];
  for (let i = 0; i < petals; i++) {
    const [a, b] = [(i * TURN) / petals, ((i + 1) * TURN) / petals];
    const tip = at((a + b) / 2, r * 0.86);
    pen.path((c) => {
      c.moveTo(...at(a, r * 0.66));
      for (const t of [0, 0.25, 0.5, 0.75, 1]) c.lineTo(...at(a + (b - a) * t, r));
      c.lineTo(...at(b, r * 0.66));
      c.closePath();
    }, colors[2 + (i % 2)], 2.4);
    pen.path((c) => {
      c.moveTo(...at(a, r * 0.26));
      c.lineTo(...at(a, r * 0.66));
      c.quadraticCurveTo(...at(a, r * 0.84), ...tip);
      c.quadraticCurveTo(...at(b, r * 0.84), ...at(b, r * 0.66));
      c.lineTo(...at(b, r * 0.26));
      c.closePath();
    }, colors[i % 2], 2.4);
  }
  pen.circle(0, cy, r * 0.26, '#f0c65a');
  pen.circle(0, cy, r * 0.12, '#b3202f', 2.2);
}

function moon(pen, w, h) {
  mosaic(pen, w, h, (x, y, i, j) => pick(['#182a63', '#1f3a80', '#243f94', '#2c2466', '#14224f'], i, j), 34);
  const y = h / 2;
  pen.path((c) => {
    c.arc(-6, y + 10, 48, 0.95, TURN - 0.55);
    c.arc(14, y + 14, 38, TURN - 0.93, 0.95, true);
    c.closePath();
  }, '#f3dd8a');
  for (const [dx, dy, r] of [[-58, 80, 14], [34, 24, 17], [-52, -62, 14], [20, -72, 19], [62, -52, 10], [56, 88, 11]]) pen.shape(shines(dx, y + dy, r), '#f6cf57', 2.2);
}

function medallion(pen, w, h) {
  diamonds(pen, w, h);
  const y = h / 2;
  pen.ctx.save();
  pen.ctx.globalCompositeOperation = 'destination-out';
  pen.circle(0, y, 56, '#000000', 0);
  pen.ctx.restore();
  pen.circle(0, y, 56, '#e7c35a', 3);
  pen.circle(0, y, 46, '#1f4fa3');
  pen.path((c) => {
    c.moveTo(-26, y + 30);
    c.lineTo(26, y + 30);
    c.lineTo(26, y - 4);
    c.quadraticCurveTo(26, y - 28, 0, y - 40);
    c.quadraticCurveTo(-26, y - 28, -26, y - 4);
    c.closePath();
  }, '#b3202f');
  for (const [line, color, end] of [[11, LEAD, 0], [7, '#f0d27a', 1]]) {
    pen.path((c) => {
      c.moveTo(0, y + 30 - end);
      c.lineTo(0, y - 38 + end);
      c.moveTo(-26 + end, y);
      c.lineTo(26 - end, y);
    }, null, line, color);
  }
}

function bullseye(pen, w, h) {
  pen.fill(w, h, '#6f9a86', 0.85);
  const count = Math.max(1, Math.round(w / 42));
  const size = w / count;
  for (let j = 0; j * size < h; j++) for (let i = 0; i < count; i++) {
    const [x, y] = [-w / 2 + size * (i + 0.5), size * (j + 0.5)];
    pen.circle(x, y, size / 2 - 1, pick(['#a8c9a8', '#b9d3ac', '#9bc0a6', '#c2d6b0'], i, j));
    for (const r of [0.36, 0.25, 0.15]) pen.circle(x, y, size * r, null, 1.6, 'rgba(238,246,223,0.6)');
    pen.circle(x, y, size * 0.09, '#5f8a72', 0);
    pen.circle(x - 1.5, y + 1.5, 1.8, '#ffffff', 0);
  }
}

const SUNSET = ['#3a2f86', '#7a3390', '#c23a6b', '#e8663c', '#f2a93b', '#f6d66b'];

/** draw(pen, w, h, tint) covers the window. pictures are drawn for a window of 170 by 225 and grow with it. */
const KINDS = {
  bars: {
    draw(pen, w, h, tint, shape) {
      pen.fill(w, h, CLEAR[1], 0.36);
      if (shape === 'round') {
        // A round window has spokes, like a wheel.
        const [cx, cy] = [w / 2, h / 2];
        for (let i = 0; i < 4; i++) pen.path((c) => {
          const [x, y] = [cx * Math.cos((i * Math.PI) / 4), cy * Math.sin((i * Math.PI) / 4)];
          c.moveTo(-x, cy - y);
          c.lineTo(x, cy + y);
        }, null, 5, tint);
        pen.path((c) => c.ellipse(0, cy, cx * 0.28, cy * 0.28, 0, 0, TURN), null, 5, tint);
        return;
      }
      const [n, m] = [Math.max(1, Math.round(w / 51)), Math.max(1, Math.round(h / 60))];
      pen.path((c) => {
        for (let i = 1; i < n; i++) c.rect(-w / 2 + (i * w) / n, 0, 0, h);
        for (let j = 1; j < m; j++) c.rect(-w / 2, (j * h) / m, w, 0);
      }, null, 4, tint);
    },
  },
  diamonds: { draw: (pen, w, h) => diamonds(pen, w, h) },
  rectangles: { draw: (pen, w, h) => rectangles(pen, w, h) },
  bricks: { draw: (pen, w, h) => grid(w, h, 32, 16, 0.5, (x, y, i, j) => pen.shape([[x, y], [x + 32, y], [x + 32, y + 16], [x, y + 16]], pick(CLEAR, i, j))) },
  honeycomb: { draw: (pen, w, h) => grid(w, h, 17 * Math.sqrt(3), 17 * 1.5, 0.5, (x, y, i, j) => pen.shape(around(x, y, 17, 6), pick(CLEAR, i, j))) },
  scales: { draw: (pen, w, h) => scales(pen, w, h) },
  octagons: {
    draw: (pen, w, h) => grid(w, h, 36, 36, 0, (x, y, i, j) => {
      pen.shape([[-7, -18], [7, -18], [18, -7], [18, 7], [7, 18], [-7, 18], [-18, 7], [-18, -7]].map(([u, v]) => [x + u, y + v]), pick(CLEAR, i, j));
      pen.shape(around(x + 18, y + 18, 11, 4), pick(WARM, i, j));
    }),
  },
  stars: { draw: (pen, w, h) => stars(pen, w, h, [CLEAR[3], CLEAR[1]], ['#2b66ad', '#3a7cc0']) },
  bullseye: { draw: bullseye },
  border: {
    draw(pen, w, h) {
      diamonds(pen, w, h);
      const colors = ['#b3202f', '#e0a21b', '#1f4fa3', '#e0a21b'];
      const wide = 16;
      const [n, m] = [Math.max(2, Math.round(h / 24)), Math.max(2, Math.round(w / 24))];
      const piece = (x, y, u, v, color) => {
        pen.ctx.clearRect(x, y, u, v);
        pen.shape([[x, y], [x + u, y], [x + u, y + v], [x, y + v]], color, 2.4);
      };
      for (let i = 0; i < n; i++) for (const x of [-w / 2, w / 2 - wide]) piece(x, (i * h) / n, wide, h / n, colors[i % 4]);
      for (let i = 0; i < m; i++) for (const y of [0, h - wide]) piece(-w / 2 + (i * w) / m, y, w / m, wide, colors[i % 4]);
    },
  },
  coloured: { draw: (pen, w, h) => diamonds(pen, w, h, [...CLEAR.slice(0, 4), ...JEWELS]) },
  medallion: { draw: medallion, picture: true },
  grisaille: {
    draw(pen, w, h) {
      diamonds(pen, w, h, ['#dfe0d0', '#d3d7c8', '#e8e6d6'], 21, 30);
      grid(w, h, 42, 30, 0.5, (x, y) => {
        pen.path((c) => {
          c.moveTo(x, y - 14);
          c.lineTo(x, y + 5);
          for (const side of [-1, 1]) {
            c.moveTo(x, y - 6);
            c.quadraticCurveTo(x + side * 9, y - 4, x + side * 9, y + 5);
            c.quadraticCurveTo(x + side, y + 4, x, y - 6);
          }
        }, '#a9ab9d', 1.3, '#5d5f55');
        pen.circle(x, y + 9, 4.5, '#e2b23a', 1.2, '#6a5418');
      });
    },
  },
  rose: { draw: rose, picture: true },
  'star-pattern': { draw: (pen, w, h) => stars(pen, w, h, ['#1e7d4f', '#2f9a6a'], ['#b3202f', '#c23a3a', '#1f4fa3']) },
  sunset: {
    draw: (pen, w, h) => mosaic(pen, w, h, (x, y, i, j) => {
      const t = Math.min(4.99, Math.max(0, y * 5 + (chance(i, j) - 0.5) * 1.2));
      return mix(SUNSET[Math.floor(t)], SUNSET[Math.floor(t) + 1], t % 1);
    }),
  },
  sea: {
    draw: (pen, w, h) => mosaic(pen, w, h, (x, y, i, j) => pick(y < 0.35 ? ['#7fd0c8', '#4fb3c4', '#a6e0d0'] : y < 0.7 ? ['#2a8fb5', '#1f6fa3', '#3aa6a0', '#e5c15a'] : ['#17407f', '#1f4fa3', '#1e6f7d', '#25337a'], i, j)),
  },
  landscape: { draw: landscape, picture: true },
  lily: { draw: lily, picture: true },
  moon: { draw: moon, picture: true },
  dragon: { draw: (pen, w, h) => scales(pen, w, h, ['#1e7d4f', '#2f9a6a', '#17604a', '#3fae6a', '#c8a02e', '#246f7a']) },
  horn: {
    solid: true,
    draw(pen, w, h) {
      rectangles(pen, w, h, ['#d9a95a', '#cf9a48', '#e2b76c', '#c98f3f'], 42, 56, 5);
      grid(w, h, 22, 34, 0.5, (x, y, i, j) => pen.path((c) => c.ellipse(x + chance(i, j) * 16, y, 4 + chance(i, j, 1) * 9, 10 + chance(i, j, 2) * 22, 0, 0, TURN), 'rgba(124,76,24,0.13)', 0));
    },
  },
  cloth: {
    solid: true,
    draw(pen, w, h) {
      pen.fill(w, h, '#e0cd9c');
      pen.path((c) => {
        for (let x = -w / 2; x < w / 2; x += 3.1) c.rect(x, 0, 0, h);
        for (let y = 0; y < h; y += 3.6) c.rect(-w / 2, y, w, 0);
      }, null, 0.8, 'rgba(168,143,85,0.4)');
      pen.path((c) => {
        c.moveTo(-w / 2, 0);
        c.lineTo(w / 2, h);
        c.moveTo(w / 2, 0);
        c.lineTo(-w / 2, h);
      }, null, 14, 'rgba(255,255,255,0.28)');
      const count = Math.max(2, Math.round(w / 19));
      for (let i = 0; i < count; i++) for (const y of [7, h - 7]) pen.circle(-w / 2 + ((i + 0.5) * w) / count, y, 2.6, '#4a3a20', 0);
    },
  },
  paper: { solid: true, draw: (pen, w, h, tint) => {
    pen.fill(w, h, '#f4eeda');
    const [n, m] = [Math.max(1, Math.round(w / 40)), Math.max(1, Math.round(h / 38))];
    pen.path((c) => {
      for (let i = 1; i < n; i++) c.rect(-w / 2 + (i * w) / n, 0, 0, h);
      for (let j = 1; j < m; j++) c.rect(-w / 2, (j * h) / m, w, 0);
    }, null, 5, tint);
  } },
  lattice: {
    solid: true,
    draw(pen, w, h, tint) {
      const [n, m] = [Math.max(2, Math.round(w / 17)), Math.max(2, Math.round(h / 17))];
      const [dark, light] = [mix(tint, '#000000', 0.45), mix(tint, '#ffffff', 0.3)];
      for (const [line, color] of [[6.5, dark], [4, tint]]) {
        pen.path((c) => {
          for (let i = 0; i <= n; i++) c.rect(-w / 2 + (i * w) / n, 0, 0, h);
          for (let j = 0; j <= m; j++) c.rect(-w / 2, (j * h) / m, w, 0);
        }, null, line, color);
      }
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
        const [x, y] = [-w / 2 + (i * w) / n, (j * h) / m];
        pen.circle(x, y, 5.4, tint, 1.4, dark);
        pen.circle(x - 1.5, y + 1.5, 1.8, light, 0);
      }
    },
  },
};

/** Draws glass on a canvas so that it covers a window of w by h units. scale is how many pixels one unit gets. */
export function drawGlass(ctx, id, w, h, scale, { tint = '#6b472c', shape = 'straight' } = {}) {
  const { draw, picture, solid } = KINDS[id];
  const grow = picture ? Math.min(w / 170, h / 225) : 1;
  ctx.save();
  ctx.scale(scale, -scale);
  ctx.translate(w / 2, -h);
  ctx.scale(grow, grow);
  ctx.beginPath();
  ctx.rect(-w / grow / 2, 0, w / grow, h / grow);
  ctx.clip();
  ctx.lineJoin = 'round';
  draw(createPen(ctx, solid), w / grow, h / grow, tint, shape);
  ctx.restore();
}

/** Whole pictures look best without a post in the middle. */
export const isPicture = (id) => Boolean(KINDS[id].picture);

const PIXELS = { perUnit: 2.4, most: 1024 };
const KEPT = 28;
const made = new Map();

/** The material for the glass of a whole window, in metres. Its parts use their own piece of the picture. */
export function glassMaterial(id, width, height, options) {
  const [w, h] = [width, height].map((v) => Math.max(4, Math.round(v * UNITS)));
  const key = [id, w, h, options.tint, options.shape === 'round'].join();
  let material = made.get(key);
  if (material) {
    // The ones used last are kept longest.
    made.delete(key);
    made.set(key, material);
    return material;
  }
  const scale = Math.min(PIXELS.perUnit, PIXELS.most / Math.max(w, h));
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [Math.round(w * scale), Math.round(h * scale)];
  drawGlass(canvas.getContext('2d'), id, w, h, scale, options);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  material = new THREE.MeshStandardMaterial({
    map, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.2, metalness: 0.05, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.16,
  });
  made.set(key, material);
  if (made.size > KEPT) {
    const [oldest, old] = made.entries().next().value;
    made.delete(oldest);
    // When it is still in use somewhere, three.js simply loads it again.
    old.map.dispose();
    old.dispose();
  }
  return material;
}
