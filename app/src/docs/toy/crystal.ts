import type { MapSampler } from "@dynamic-pdb/hetkit/metrics";

// A toy crystal for the docs figures: an orthogonal P1 cell, structure factors by direct
// summation with Cromer-Mann form factors, maps by a separable Fourier sum, R-factors and
// amplitude correlations. No bulk solvent, no symmetry beyond the lattice, no anisotropy,
// and one overall scale between observed and calculated amplitudes. It is small on purpose:
// a figure computes everything it shows when it is first scrolled into view.

export interface Cell {
  a: number;
  b: number;
  c: number;
  /** Cartesian position of the cell corner that fractional (0, 0, 0) sits on */
  origin: [number, number, number];
}

/** One atom as the structure-factor sum sees it. `weight` is the occupancy times the weight
 * of the frame the atom belongs to (1 / members for an ensemble). */
export interface ScatteringAtom {
  element: string;
  x: number;
  y: number;
  z: number;
  weight: number;
  b: number;
}

/** The unique half of reciprocal space out to dMin (Friedel mates and 000 left out). */
export interface Reflections {
  count: number;
  h: Int16Array;
  k: Int16Array;
  l: Int16Array;
  /** 1 / d^2 */
  s2: Float64Array;
  dMin: number;
}

export interface Complex {
  re: Float64Array;
  im: Float64Array;
}

export function reflections(cell: Cell, dMin: number): Reflections {
  const limit = 1 / (dMin * dMin);
  const maxH = Math.floor(cell.a / dMin);
  const maxK = Math.floor(cell.b / dMin);
  const maxL = Math.floor(cell.c / dMin);
  const hs: number[] = [];
  const ks: number[] = [];
  const ls: number[] = [];
  const s2s: number[] = [];
  for (let l = 0; l <= maxL; l++) {
    for (let k = -maxK; k <= maxK; k++) {
      for (let h = -maxH; h <= maxH; h++) {
        if (!(l > 0 || k > 0 || (k === 0 && h > 0))) continue;
        const s2 = (h / cell.a) ** 2 + (k / cell.b) ** 2 + (l / cell.c) ** 2;
        if (s2 > limit) continue;
        hs.push(h);
        ks.push(k);
        ls.push(l);
        s2s.push(s2);
      }
    }
  }
  return {
    count: hs.length,
    h: Int16Array.from(hs),
    k: Int16Array.from(ks),
    l: Int16Array.from(ls),
    s2: Float64Array.from(s2s),
    dMin,
  };
}

// Cromer-Mann coefficients (International Tables C, table 6.1.1.4): a1 b1 a2 b2 a3 b3 a4 b4 c
const CROMER_MANN: Record<string, number[]> = {
  C: [2.31, 20.8439, 1.02, 10.2075, 1.5886, 0.5687, 0.865, 51.6512, 0.2156],
  N: [12.2126, 0.0057, 3.1322, 9.8933, 2.0125, 28.9975, 1.1663, 0.5826, -11.529],
  O: [3.0485, 13.2771, 2.2868, 5.7011, 1.5463, 0.3239, 0.867, 32.9089, 0.2508],
};

function formFactor(element: string, s2: number): number {
  const p = CROMER_MANN[element] ?? CROMER_MANN.C;
  const q = s2 / 4;
  return (
    p[0] * Math.exp(-p[1] * q) + p[2] * Math.exp(-p[3] * q) + p[4] * Math.exp(-p[5] * q) + p[6] * Math.exp(-p[7] * q) + p[8]
  );
}

/** The part of a structure-factor sum that depends on positions and elements only, so that
 * occupancies and B-factors can be changed (by the toy refinement) without redoing it. */
export interface Prepared {
  atoms: number;
  refl: Reflections;
  /** per atom, per reflection: form factor times cos and sin of the phase angle */
  cos: Float64Array;
  sin: Float64Array;
}

export function prepare(atoms: readonly ScatteringAtom[], cell: Cell, refl: Reflections): Prepared {
  const n = refl.count;
  const cos = new Float64Array(atoms.length * n);
  const sin = new Float64Array(atoms.length * n);
  const tables = new Map<string, Float64Array>();
  atoms.forEach((atom, j) => {
    let table = tables.get(atom.element);
    if (!table) {
      table = new Float64Array(n);
      for (let r = 0; r < n; r++) table[r] = formFactor(atom.element, refl.s2[r]);
      tables.set(atom.element, table);
    }
    const fx = (atom.x - cell.origin[0]) / cell.a;
    const fy = (atom.y - cell.origin[1]) / cell.b;
    const fz = (atom.z - cell.origin[2]) / cell.c;
    const base = j * n;
    for (let r = 0; r < n; r++) {
      const angle = 2 * Math.PI * (refl.h[r] * fx + refl.k[r] * fy + refl.l[r] * fz);
      cos[base + r] = table[r] * Math.cos(angle);
      sin[base + r] = table[r] * Math.sin(angle);
    }
  });
  return { atoms: atoms.length, refl, cos, sin };
}

/** F(hkl) = sum over atoms of weight * f(s) * exp(-B s^2 / 4) * exp(2 pi i h.x) */
export function assemble(prepared: Prepared, weights: ArrayLike<number>, bs: ArrayLike<number>): Complex {
  const n = prepared.refl.count;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  const s2 = prepared.refl.s2;
  const damp = new Float64Array(n);
  let dampB = NaN;
  for (let j = 0; j < prepared.atoms; j++) {
    const weight = weights[j];
    if (weight === 0) continue;
    if (bs[j] !== dampB) {
      dampB = bs[j];
      for (let r = 0; r < n; r++) damp[r] = Math.exp((-dampB * s2[r]) / 4);
    }
    const base = j * n;
    for (let r = 0; r < n; r++) {
      const w = weight * damp[r];
      re[r] += w * prepared.cos[base + r];
      im[r] += w * prepared.sin[base + r];
    }
  }
  return { re, im };
}

export function structureFactors(atoms: readonly ScatteringAtom[], cell: Cell, refl: Reflections): Complex {
  return assemble(
    prepare(atoms, cell, refl),
    atoms.map((atom) => atom.weight),
    atoms.map((atom) => atom.b),
  );
}

export function amplitudes(f: Complex): Float64Array {
  const out = new Float64Array(f.re.length);
  for (let r = 0; r < out.length; r++) out[r] = Math.hypot(f.re[r], f.im[r]);
  return out;
}

// --- maps ---

export interface GridMap {
  cell: Cell;
  nx: number;
  ny: number;
  nz: number;
  /** density at fractional (i / nx, j / ny, k / nz), index (i * ny + j) * nz + k; the mean
   * over the cell is zero because F(000) is left out */
  data: Float32Array;
  sigma: number;
  min: number;
  max: number;
}

/** rho(x) = (2 / V) Re sum over the unique half of F(h) exp(-2 pi i h.x), on a grid no
 * coarser than dMin / 4, as three one-dimensional sums. */
export function synthesize(coefficients: Complex, refl: Reflections, cell: Cell): GridMap {
  const step = Math.min(0.4, refl.dMin / 4);
  const nx = Math.ceil(cell.a / step);
  const ny = Math.ceil(cell.b / step);
  const nz = Math.ceil(cell.c / step);
  let maxH = 0, maxK = 0, maxL = 0;
  for (let r = 0; r < refl.count; r++) {
    maxH = Math.max(maxH, Math.abs(refl.h[r]));
    maxK = Math.max(maxK, Math.abs(refl.k[r]));
    maxL = Math.max(maxL, refl.l[r]);
  }
  const spanH = 2 * maxH + 1;
  const spanK = 2 * maxK + 1;
  const spanL = maxL + 1;
  const denseRe = new Float64Array(spanH * spanK * spanL);
  const denseIm = new Float64Array(spanH * spanK * spanL);
  for (let r = 0; r < refl.count; r++) {
    const at = ((refl.h[r] + maxH) * spanK + (refl.k[r] + maxK)) * spanL + refl.l[r];
    denseRe[at] = coefficients.re[r];
    denseIm[at] = coefficients.im[r];
  }
  const wave = (n: number) => {
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      re[i] = Math.cos((2 * Math.PI * i) / n);
      im[i] = -Math.sin((2 * Math.PI * i) / n);
    }
    return { re, im };
  };
  const mod = (value: number, n: number) => ((value % n) + n) % n;

  // over l: [h][k][z]
  const waveZ = wave(nz);
  const overLRe = new Float64Array(spanH * spanK * nz);
  const overLIm = new Float64Array(spanH * spanK * nz);
  for (let hk = 0; hk < spanH * spanK; hk++) {
    for (let l = 0; l < spanL; l++) {
      const fr = denseRe[hk * spanL + l];
      const fi = denseIm[hk * spanL + l];
      if (fr === 0 && fi === 0) continue;
      for (let z = 0; z < nz; z++) {
        const w = mod(l * z, nz);
        overLRe[hk * nz + z] += fr * waveZ.re[w] - fi * waveZ.im[w];
        overLIm[hk * nz + z] += fr * waveZ.im[w] + fi * waveZ.re[w];
      }
    }
  }
  // over k: [h][y][z]
  const waveY = wave(ny);
  const overKRe = new Float64Array(spanH * ny * nz);
  const overKIm = new Float64Array(spanH * ny * nz);
  for (let h = 0; h < spanH; h++) {
    for (let kIndex = 0; kIndex < spanK; kIndex++) {
      const k = kIndex - maxK;
      const from = (h * spanK + kIndex) * nz;
      for (let y = 0; y < ny; y++) {
        const w = mod(k * y, ny);
        const wr = waveY.re[w];
        const wi = waveY.im[w];
        const to = (h * ny + y) * nz;
        for (let z = 0; z < nz; z++) {
          const fr = overLRe[from + z];
          const fi = overLIm[from + z];
          overKRe[to + z] += fr * wr - fi * wi;
          overKIm[to + z] += fr * wi + fi * wr;
        }
      }
    }
  }
  // over h, real part only: [x][y][z]
  const waveX = wave(nx);
  const data = new Float32Array(nx * ny * nz);
  const volume = cell.a * cell.b * cell.c;
  for (let hIndex = 0; hIndex < spanH; hIndex++) {
    const h = hIndex - maxH;
    const from = hIndex * ny * nz;
    for (let x = 0; x < nx; x++) {
      const w = mod(h * x, nx);
      const wr = (2 / volume) * waveX.re[w];
      const wi = (2 / volume) * waveX.im[w];
      const to = x * ny * nz;
      for (let yz = 0; yz < ny * nz; yz++) data[to + yz] += overKRe[from + yz] * wr - overKIm[from + yz] * wi;
    }
  }
  let min = Infinity, max = -Infinity, squares = 0;
  for (let i = 0; i < data.length; i++) {
    const v = data[i];
    if (v < min) min = v;
    if (v > max) max = v;
    squares += v * v;
  }
  return { cell, nx, ny, nz, data, sigma: Math.sqrt(squares / data.length), min, max };
}

/** Trilinear interpolation with the lattice's periodicity. `relative`: in units of the
 * map's sigma over the cell (what the viewer hands the metrics); otherwise e / A^3. */
export function mapSampler(map: GridMap, options: { relative?: boolean } = {}): MapSampler {
  const { nx, ny, nz, data, cell } = map;
  const unit = options.relative ? 1 / (map.sigma || 1) : 1;
  const wrap = (value: number, n: number) => ((value % n) + n) % n;
  return (x, y, z) => {
    const gx = ((x - cell.origin[0]) / cell.a) * nx;
    const gy = ((y - cell.origin[1]) / cell.b) * ny;
    const gz = ((z - cell.origin[2]) / cell.c) * nz;
    const i0 = Math.floor(gx), j0 = Math.floor(gy), k0 = Math.floor(gz);
    const tx = gx - i0, ty = gy - j0, tz = gz - k0;
    const ia = wrap(i0, nx), ib = wrap(i0 + 1, nx);
    const ja = wrap(j0, ny), jb = wrap(j0 + 1, ny);
    const ka = wrap(k0, nz), kb = wrap(k0 + 1, nz);
    const at = (i: number, j: number, k: number) => data[(i * ny + j) * nz + k];
    const c00 = at(ia, ja, ka) * (1 - tx) + at(ib, ja, ka) * tx;
    const c10 = at(ia, jb, ka) * (1 - tx) + at(ib, jb, ka) * tx;
    const c01 = at(ia, ja, kb) * (1 - tx) + at(ib, ja, kb) * tx;
    const c11 = at(ia, jb, kb) * (1 - tx) + at(ib, jb, kb) * tx;
    return unit * ((c00 * (1 - ty) + c10 * ty) * (1 - tz) + (c01 * (1 - ty) + c11 * ty) * tz);
  };
}

// --- agreement in reciprocal space ---

export interface Agreement {
  /** the one scale on the calculated amplitudes, least squares over the working set */
  scale: number;
  rWork: number;
  rFree: number;
  /** Pearson correlation of observed and calculated amplitudes */
  ccWork: number;
  ccFree: number;
  nWork: number;
  nFree: number;
}

export function overallScale(observed: Float64Array, calculated: Float64Array, free: Uint8Array): number {
  let cross = 0, square = 0;
  for (let r = 0; r < observed.length; r++) {
    if (free[r]) continue;
    cross += observed[r] * calculated[r];
    square += calculated[r] * calculated[r];
  }
  return square > 0 ? cross / square : 1;
}

export function agreement(observed: Float64Array, calculated: Float64Array, free: Uint8Array): Agreement {
  const scale = overallScale(observed, calculated, free);
  const part = (wantFree: number) => {
    let n = 0, difference = 0, total = 0;
    let so = 0, sc = 0, soo = 0, scc = 0, soc = 0;
    for (let r = 0; r < observed.length; r++) {
      if (free[r] !== wantFree) continue;
      const o = observed[r];
      const c = calculated[r];
      n++;
      difference += Math.abs(o - scale * c);
      total += o;
      so += o;
      sc += c;
      soo += o * o;
      scc += c * c;
      soc += o * c;
    }
    const spread = (n * soo - so * so) * (n * scc - sc * sc);
    return { n, r: total > 0 ? difference / total : NaN, cc: spread > 0 ? (n * soc - so * sc) / Math.sqrt(spread) : NaN };
  };
  const work = part(0);
  const held = part(1);
  return { scale, rWork: work.r, rFree: held.r, ccWork: work.cc, ccFree: held.cc, nWork: work.n, nFree: held.n };
}

// --- a seeded source of noise, so that every reader sees the same toy data ---

export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gaussian(random: () => number): number {
  const u = Math.max(random(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
}

// --- a small bounded pattern search, for the toy refinement of B-factors and occupancies ---

export function patternSearch(
  start: readonly number[],
  lower: readonly number[],
  upper: readonly number[],
  steps: readonly number[],
  cost: (parameters: number[]) => number,
  sweeps = 60,
): number[] {
  const best = [...start];
  const step = [...steps];
  let bestCost = cost(best);
  for (let sweep = 0; sweep < sweeps; sweep++) {
    let improved = false;
    for (let p = 0; p < best.length; p++) {
      for (const direction of [1, -1]) {
        const trial = [...best];
        trial[p] = Math.min(upper[p], Math.max(lower[p], best[p] + direction * step[p]));
        if (trial[p] === best[p]) continue;
        const trialCost = cost(trial);
        if (trialCost < bestCost) {
          best[p] = trial[p];
          bestCost = trialCost;
          improved = true;
          break;
        }
      }
    }
    if (!improved) {
      for (let p = 0; p < step.length; p++) step[p] /= 2;
      if (step.every((s, p) => s < steps[p] / 256)) break;
    }
  }
  return best;
}
