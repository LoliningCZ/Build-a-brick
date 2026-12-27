// Measures how far the real surface of a wall sticks out, stone by stone.

/**
 * One face of the wall as a grid of heights, measured from the middle of the wall. The grid starts at
 * x, y and has square cells. side is 1 for the outside and -1 for the inside.
 */
export function measureFace(object, { x: left, y: bottom, columns, rows, cell }, side = 1) {
  const heights = new Float32Array(columns * rows);
  object.traverse(({ geometry }) => {
    if (!geometry) return;
    const { array } = geometry.attributes.position;
    const index = geometry.index.array;
    const [x, y, z] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let i = 0; i < index.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        x[k] = (array[index[i + k] * 3] - left) / cell - 0.5;
        y[k] = (array[index[i + k] * 3 + 1] - bottom) / cell - 0.5;
        z[k] = array[index[i + k] * 3 + 2] * side;
      }
      const area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]);
      if (area * side < 1e-6 || Math.max(z[0], z[1], z[2]) <= 0) continue;
      const [c0, c1] = [Math.max(0, Math.ceil(Math.min(x[0], x[1], x[2]))), Math.min(columns - 1, Math.floor(Math.max(x[0], x[1], x[2])))];
      const [r0, r1] = [Math.max(0, Math.ceil(Math.min(y[0], y[1], y[2]))), Math.min(rows - 1, Math.floor(Math.max(y[0], y[1], y[2])))];
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const b = ((c - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (r - y[0])) / area;
          const d = ((x[1] - x[0]) * (r - y[0]) - (c - x[0]) * (y[1] - y[0])) / area;
          if (b < -1e-4 || d < -1e-4 || b + d > 1.0001) continue;
          const height = z[0] + (z[1] - z[0]) * b + (z[2] - z[0]) * d;
          if (height > heights[r * columns + c]) heights[r * columns + c] = height;
        }
      }
    }
  });
  return heights;
}
