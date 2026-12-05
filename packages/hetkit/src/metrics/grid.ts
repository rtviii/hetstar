import type { MapSampler } from "./map";

// A map as plain data, and the sampler over it. The metrics take a map as a function of
// position (map.ts), which is all they need on the thread that holds the map. A function
// cannot be handed to a worker, though: what crosses is this description of the grid, and
// the worker builds the same sampler from it. The viewer builds its own samplers through
// here too, so a metric computed in a worker and one computed in place read identical values.

export interface MapGrid {
  /** one value per grid point */
  data: ArrayLike<number>;
  /** number of points along each grid axis */
  dimensions: [number, number, number];
  /** where point (i, j, k) sits in `data`: i * strides[0] + j * strides[1] + k * strides[2] */
  strides: [number, number, number];
  /** from a Cartesian position in A to continuous grid indices: a 4x4 affine transform in
   * column-major order (Mol*'s Mat4, gl-matrix; the translation at indices 12, 13, 14) */
  cartnToGrid: ArrayLike<number>;
  /** the grid is one whole unit cell: a position outside it reads the lattice copy inside.
   * Otherwise a position outside the grid has no value. */
  periodic: boolean;
  /** mean and standard deviation of the map the grid was cut from (of the whole cell, also
   * for a grid carved out of it) */
  mean: number;
  sigma: number;
}

export interface GridSamplerOptions {
  /** values in sigma units, (value - mean) / sigma; default: the grid's own units */
  relative?: boolean;
}

const gridOfSampler = new WeakMap<MapSampler, { grid: MapGrid; relative: boolean }>();

/** The grid a sampler made by gridSampler reads, and how; null for any other sampler. */
export function samplerGrid(sample: MapSampler): { grid: MapGrid; relative: boolean } | null {
  return gridOfSampler.get(sample) ?? null;
}

/** Trilinear interpolation over the grid at a Cartesian position. NaN where a grid that is
 * not periodic has no data. */
export function gridSampler(grid: MapGrid, options: GridSamplerOptions = {}): MapSampler {
  const { data, periodic, mean, sigma } = grid;
  const [nx, ny, nz] = grid.dimensions;
  const [sx, sy, sz] = grid.strides;
  const m = grid.cartnToGrid;
  const m0 = m[0], m1 = m[1], m2 = m[2];
  const m4 = m[4], m5 = m[5], m6 = m[6];
  const m8 = m[8], m9 = m[9], m10 = m[10];
  const m12 = m[12], m13 = m[13], m14 = m[14];
  const m3 = m[3], m7 = m[7], m11 = m[11], m15 = m[15];
  const relative = !!options.relative;

  const sample: MapSampler = (x, y, z) => {
    // the divide is 1 for an affine matrix up to rounding of its inversion; kept so that
    // the values are those of Mol*'s own Vec3.transformMat4, which the viewer sampled with
    const w = 1 / (m3 * x + m7 * y + m11 * z + m15 || 1);
    const gx = (m0 * x + m4 * y + m8 * z + m12) * w;
    const gy = (m1 * x + m5 * y + m9 * z + m13) * w;
    const gz = (m2 * x + m6 * y + m10 * z + m14) * w;
    const i0 = Math.floor(gx);
    const j0 = Math.floor(gy);
    const k0 = Math.floor(gz);
    const du = gx - i0;
    const dv = gy - j0;
    const dw = gz - k0;
    let ia: number, ja: number, ka: number, ib: number, jb: number, kb: number;
    if (periodic) {
      ia = ((i0 % nx) + nx) % nx;
      ja = ((j0 % ny) + ny) % ny;
      ka = ((k0 % nz) + nz) % nz;
      ib = (ia + 1) % nx;
      jb = (ja + 1) % ny;
      kb = (ka + 1) % nz;
    } else {
      if (i0 < 0 || i0 >= nx || j0 < 0 || j0 >= ny || k0 < 0 || k0 >= nz) return NaN;
      ia = i0;
      ja = j0;
      ka = k0;
      ib = Math.min(i0 + 1, nx - 1);
      jb = Math.min(j0 + 1, ny - 1);
      kb = Math.min(k0 + 1, nz - 1);
    }
    const xa = ia * sx, xb = ib * sx;
    const ya = ja * sy, yb = jb * sy;
    const za = ka * sz, zb = kb * sz;
    const c00 = data[xa + ya + za] * (1 - du) + data[xb + ya + za] * du;
    const c10 = data[xa + yb + za] * (1 - du) + data[xb + yb + za] * du;
    const c01 = data[xa + ya + zb] * (1 - du) + data[xb + ya + zb] * du;
    const c11 = data[xa + yb + zb] * (1 - du) + data[xb + yb + zb] * du;
    const value = (c00 * (1 - dv) + c10 * dv) * (1 - dw) + (c01 * (1 - dv) + c11 * dv) * dw;
    return relative ? (value - mean) / sigma : value;
  };
  gridOfSampler.set(sample, { grid, relative });
  return sample;
}
