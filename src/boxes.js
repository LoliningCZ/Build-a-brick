// Collects many small building parts into a single geometry, which keeps drawing fast.
import * as THREE from 'three';

const LEVEL = [1, 0];

/** A list of numbers that grows by itself. It is much faster than a plain array for this many numbers. */
class NumberList {
  constructor(Type) {
    this.data = new Type(4096);
    this.length = 0;
  }

  /** Makes room for more numbers and returns the place of the first one. */
  grow(count) {
    const start = this.length;
    this.length += count;
    if (this.length > this.data.length) {
      const larger = new this.data.constructor(this.length * 2);
      larger.set(this.data);
      this.data = larger;
    }
    return start;
  }

  push(a, b, c) {
    const i = this.grow(3);
    this.data[i] = a;
    this.data[i + 1] = b;
    this.data[i + 2] = c;
  }

  finish(size) {
    return new THREE.BufferAttribute(this.data.slice(0, this.length), size);
  }
}

export function createBoxes() {
  const position = new NumberList(Float32Array);
  const normal = new NumberList(Float32Array);
  const uv = new NumberList(Float32Array);
  const color = new NumberList(Float32Array);
  const index = new NumberList(Uint32Array);
  const c = new THREE.Color();
  const inner = new THREE.Color();
  /** tint is one colour, or two when the outside of the wall looks different from the inside. */
  const setTint = (tint = '#ffffff') => {
    c.set(tint.outside ?? tint);
    inner.set(tint.inside ?? tint);
  };
  const n = new THREE.Vector3();
  const point = new THREE.Vector3();

  /** Four corners in order around the face, with the direction it faces (one, or one per corner). light darkens each corner. */
  function quad(corners, facing, { grain = 1, offset = 0, transform = null, flat = false, light = null } = {}) {
    const first = position.length / 3;
    const perCorner = Array.isArray(facing[0]);
    const main = perCorner ? facing[0] : facing;
    // The texture lies flat on the side the face mostly points to.
    const [ax, ay, az] = main.map(Math.abs);
    const [u, v] = flat ? [0, 1] : ax > ay && ax > az ? [2, 1] : ay > az ? [0, 2] : [0, 1];
    const along = grain === u ? u : v;
    const across = along === u ? v : u;
    corners.forEach((p, i) => {
      point.set(p[0], p[1], p[2]);
      n.set(...(perCorner ? facing[i] : facing)).normalize();
      if (transform) {
        point.applyMatrix4(transform);
        n.transformDirection(transform);
      }
      vertex(point.x, point.y, point.z, n.x, n.y, n.z, p[across] + offset, p[along] * 0.5 + offset * 1.7, light ? light[i] : 1);
    });
    // Wind the triangles so the face can be seen from the side it points to.
    const [a, b, , d] = corners;
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const facesOut = (e[1] * f[2] - e[2] * f[1]) * main[0] + (e[2] * f[0] - e[0] * f[2]) * main[1] + (e[0] * f[1] - e[1] * f[0]) * main[2] > 0;
    if (facesOut) pushTriangles(first, first + 1, first + 2, first, first + 2, first + 3);
    else pushTriangles(first, first + 2, first + 1, first, first + 3, first + 2);
  }

  function vertex(x, y, z, nx, ny, nz, u, v, light = 1) {
    position.push(x, y, z);
    normal.push(nx, ny, nz);
    const { r, g, b } = z < 0 ? inner : c;
    color.push(r * light, g * light, b * light);
    const i = uv.grow(2);
    uv.data[i] = u;
    uv.data[i + 1] = v;
  }

  function pushTriangles(a, b, d, e, f, g) {
    index.push(a, b, d);
    index.push(e, f, g);
  }

  /** A corner of a shape on the wall, whose grain runs in the direction [dx, dy]. shift moves the texture across the grain. */
  function shapeVertex(x, y, z, nx, ny, nz, [dx, dy], offset, light = 1, shift = 0) {
    vertex(x, y, z, nx, ny, nz, x * dy - y * dx + shift + offset, (x * dx + y * dy) * 0.5 + offset * 1.7, light);
  }

  return {
    /**
     * A flat shape on one side of the wall (side is 1 or -1), such as a slanted board.
     * front(x, y) and back are distances from the middle of the wall. shade(x, y) darkens the colour.
     * sides can be left out when nobody sees them.
     */
    addPlate(shape, front, back, side, { tint = '#ffffff', along = [0, 1], offset = 0, normal: facing = [0, 0, 1], shade = null, sides = true } = {}) {
      setTint(tint);
      const first = position.length / 3;
      const clockwise = shape.reduce((sum, [x, y], i) => {
        const [u, v] = shape[(i + 1) % shape.length];
        return sum + x * v - u * y;
      }, 0) < 0;
      const outside = clockwise === side > 0 ? -1 : 1;
      for (const [x, y] of shape) shapeVertex(x, y, side * front(x, y), facing[0], facing[1], side * facing[2], along, offset, shade ? shade(x, y) : 1);
      for (let i = 1; i < shape.length - 1; i++) index.push(first, first + (outside > 0 ? i : i + 1), first + (outside > 0 ? i + 1 : i));
      if (!sides) return;
      shape.forEach((a, i) => {
        const b = shape[(i + 1) % shape.length];
        const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const turn = clockwise ? -1 : 1;
        const [nx, ny] = [(turn * (b[1] - a[1])) / long, (-turn * (b[0] - a[0])) / long];
        const start = position.length / 3;
        const [za, zb] = [front(a[0], a[1]), front(b[0], b[1])];
        shapeVertex(a[0], a[1], side * za, nx, ny, 0, along, offset, 1, za);
        shapeVertex(b[0], b[1], side * zb, nx, ny, 0, along, offset, 1, zb);
        shapeVertex(b[0], b[1], side * back, nx, ny, 0, along, offset, 1, back);
        shapeVertex(a[0], a[1], side * back, nx, ny, 0, along, offset, 1, back);
        if (outside > 0) pushTriangles(start, start + 2, start + 1, start, start + 3, start + 2);
        else pushTriangles(start, start + 1, start + 2, start, start + 2, start + 3);
      });
    },

    /**
     * A rounded stone on one side of the wall. rings go from the foot to the crown, each with its
     * size (1 is the full shape), its distance from the middle of the wall and how much it leans outwards.
     */
    addDome(shape, rings, side, { tint = '#ffffff', offset = 0 } = {}) {
      setTint(tint);
      const count = shape.length;
      const cx = shape.reduce((sum, p) => sum + p[0], 0) / count;
      const cy = shape.reduce((sum, p) => sum + p[1], 0) / count;
      const clockwise = shape.reduce((sum, [x, y], i) => sum + x * shape[(i + 1) % count][1] - shape[(i + 1) % count][0] * y, 0) < 0;
      const flip = clockwise === side > 0;
      const first = position.length / 3;
      for (const { size, z, lean } of rings) {
        const scale = 1 / Math.hypot(1, lean);
        for (const p of shape) {
          const [dx, dy] = [p[0] - cx, p[1] - cy];
          const long = Math.hypot(dx, dy) || 1;
          const [x, y] = [cx + dx * size, cy + dy * size];
          shapeVertex(x, y, side * z, (dx / long) * lean * scale, (dy / long) * lean * scale, side * scale, LEVEL, offset);
        }
      }
      const crown = rings.at(-1);
      shapeVertex(cx, cy, side * crown.z, 0, 0, side, LEVEL, offset);
      const tip = first + rings.length * count;
      const triangle = (i, j, k) => (flip ? index.push(i, k, j) : index.push(i, j, k));
      for (let i = 0; i < count; i++) {
        const next = (i + 1) % count;
        for (let ring = 0; ring < rings.length - 1; ring++) {
          const [a, b] = [first + ring * count + i, first + ring * count + next];
          triangle(a, b, b + count);
          triangle(a, b + count, a + count);
        }
        triangle(tip - count + i, tip - count + next, tip);
      }
    },

    setTint,
    quad,

    /** min and max are [x, y, z] corners. grain is the axis the wood runs along. transform can turn the box. */
    add([x0, y0, z0], [x1, y1, z1], options = {}) {
      setTint(options.tint);
      quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], options);
      quad([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], options);
      quad([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], options);
      quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], options);
      quad([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], options);
      quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], options);
    },

    /** A stone: a box whose edges are cut off at the front and the back. */
    addStone([x0, y0, z0], [x1, y1, z1], bevel, options = {}) {
      setTint(options.tint);
      const b = Math.min(bevel, (x1 - x0) / 3, (y1 - y0) / 3);
      const s = Math.SQRT1_2;
      for (const [z, inner, dir] of [[z1, z1 - b, 1], [z0, z0 + b, -1]]) {
        const near = [[x0 + b, y0 + b, z], [x1 - b, y0 + b, z], [x1 - b, y1 - b, z], [x0 + b, y1 - b, z]];
        const far = [[x0, y0, inner], [x1, y0, inner], [x1, y1, inner], [x0, y1, inner]];
        quad(near, [0, 0, dir], options);
        quad([far[0], far[1], near[1], near[0]], [0, -s, dir * s], options);
        quad([far[1], far[2], near[2], near[1]], [s, 0, dir * s], options);
        quad([far[2], far[3], near[3], near[2]], [0, s, dir * s], options);
        quad([far[3], far[0], near[0], near[3]], [-s, 0, dir * s], options);
      }
      const [a, d] = [z0 + b, z1 - b];
      quad([[x1, y0, a], [x1, y0, d], [x1, y1, d], [x1, y1, a]], [1, 0, 0], options);
      quad([[x0, y0, a], [x0, y0, d], [x0, y1, d], [x0, y1, a]], [-1, 0, 0], options);
      quad([[x0, y1, a], [x1, y1, a], [x1, y1, d], [x0, y1, d]], [0, 1, 0], options);
      quad([[x0, y0, a], [x1, y0, a], [x1, y0, d], [x0, y0, d]], [0, -1, 0], options);
    },

    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', position.finish(3));
      g.setAttribute('normal', normal.finish(3));
      g.setAttribute('uv', uv.finish(2));
      g.setAttribute('color', color.finish(3));
      g.setIndex(index.finish(1));
      return g;
    },
  };
}
