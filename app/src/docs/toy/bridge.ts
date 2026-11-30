import type { AtomTable, ResidueEntry } from "@dynamic-pdb/hetkit/model";
import {
  RSCC_DEFAULT_BLUR_FACTOR,
  RSCC_DEFAULT_MASK_RADIUS,
  spiralDirections,
  type MapSampler,
} from "@dynamic-pdb/hetkit/metrics";
import type { ToyAtom, ToyModel } from "./lab";

// Between the toy models and hetkit. The metrics of the figures are computed by hetkit's own
// functions on AtomTables made here. What hetkit does not hand out (the lattice points a
// residue was scored over, the simulated density at a point, the shell points of a Q-score)
// is rebuilt here by the same rules, for drawing. Checked on 2026-11-30: a correlation taken
// over the rebuilt points with the rebuilt density equals hetkit's own to six decimals, for
// all four toy models. If rscc.ts changes its lattice or its Gaussians, this has to follow.

const CHAIN = "A";

export function toTable(frame: readonly ToyAtom[]): AtomTable {
  const count = frame.length;
  const residues: ResidueEntry[] = [];
  const residueIndex = new Map<string, number>();
  frame.forEach((a, row) => {
    const key = `${CHAIN}|${a.seq}|`;
    let index = residueIndex.get(key);
    if (index === undefined) {
      index = residues.length;
      residueIndex.set(key, index);
      residues.push({ ref: { chain: CHAIN, seq: a.seq, ins: "" }, compId: "SER", rows: [] });
    }
    residues[index].rows.push(row);
  });
  return {
    count,
    chain: frame.map(() => CHAIN),
    seq: Int32Array.from(frame.map((a) => a.seq)),
    ins: frame.map(() => ""),
    compId: frame.map(() => "SER"),
    atomName: frame.map((a) => a.name),
    altId: frame.map((a) => a.alt),
    element: frame.map((a) => a.element),
    x: Float64Array.from(frame.map((a) => a.x)),
    y: Float64Array.from(frame.map((a) => a.y)),
    z: Float64Array.from(frame.map((a) => a.z)),
    occupancy: Float32Array.from(frame.map((a) => a.occ)),
    bIso: Float32Array.from(frame.map((a) => a.b)),
    modelNum: 1,
    residues,
    residueIndex,
  };
}

const tables = new WeakMap<ToyModel, AtomTable[]>();

/** A model as hetkit takes it: its coordinate frames, one table each. */
export function states(model: ToyModel): AtomTable[] {
  let made = tables.get(model);
  if (!made) {
    made = model.frames.map(toTable);
    tables.set(model, made);
  }
  return made;
}

// --- the lattice of rscc.ts, rebuilt ---

const ELECTRONS: Record<string, number> = { C: 6, N: 7, O: 8 };

export interface Lattice {
  origin: [number, number, number];
  spacing: number;
}

/** The lattice realSpaceCorrelationJoint lays over `models` (its "models" bounds): the box of
 * every atom, padded by the mask radius plus 1 A, at resolution / 4 kept within 0.35 to 0.7 A. */
export function latticeOf(models: readonly ToyModel[], resolution: number, maskRadius = RSCC_DEFAULT_MASK_RADIUS): Lattice {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  for (const model of models) {
    for (const frame of model.frames) {
      for (const a of frame) {
        if (!(a.occ > 0)) continue;
        if (a.x < minX) minX = a.x;
        if (a.y < minY) minY = a.y;
        if (a.z < minZ) minZ = a.z;
      }
    }
  }
  const pad = maskRadius + 1;
  return { origin: [minX - pad, minY - pad, minZ - pad], spacing: Math.min(0.7, Math.max(0.35, resolution / 4)) };
}

export interface MaskPoint {
  x: number;
  y: number;
  z: number;
  /** lattice indices, so that points of two masks can be matched */
  key: string;
}

/** The lattice points within `maskRadius` of the chosen atoms of a model, over every frame. */
export function maskPoints(
  model: ToyModel,
  lattice: Lattice,
  select: (atom: ToyAtom) => boolean,
  maskRadius = RSCC_DEFAULT_MASK_RADIUS,
): MaskPoint[] {
  const { origin, spacing } = lattice;
  const seen = new Map<string, MaskPoint>();
  const limit = maskRadius * maskRadius;
  for (const frame of model.frames) {
    for (const a of frame) {
      if (!(a.occ > 0) || !select(a)) continue;
      const i0 = Math.ceil((a.x - maskRadius - origin[0]) / spacing);
      const i1 = Math.floor((a.x + maskRadius - origin[0]) / spacing);
      const j0 = Math.ceil((a.y - maskRadius - origin[1]) / spacing);
      const j1 = Math.floor((a.y + maskRadius - origin[1]) / spacing);
      const k0 = Math.ceil((a.z - maskRadius - origin[2]) / spacing);
      const k1 = Math.floor((a.z + maskRadius - origin[2]) / spacing);
      for (let k = k0; k <= k1; k++) {
        for (let j = j0; j <= j1; j++) {
          for (let i = i0; i <= i1; i++) {
            const x = origin[0] + i * spacing;
            const y = origin[1] + j * spacing;
            const z = origin[2] + k * spacing;
            if ((x - a.x) ** 2 + (y - a.y) ** 2 + (z - a.z) ** 2 > limit) continue;
            const key = `${i},${j},${k}`;
            if (!seen.has(key)) seen.set(key, { x, y, z, key });
          }
        }
      }
    }
  }
  return [...seen.values()];
}

/** The lattice layer nearest a height: one sheet of points, for a drawing that reads as a section. */
export function layerAt(points: readonly MaskPoint[], lattice: Lattice, z = 0): MaskPoint[] {
  const layer = Math.round((z - lattice.origin[2]) / lattice.spacing);
  const height = lattice.origin[2] + layer * lattice.spacing;
  return points.filter((p) => Math.abs(p.z - height) < 1e-6);
}

/** The density rscc.ts simulates for a model, at a point: one Gaussian per atom, occupancy
 * times electrons, width from B plus blurFactor * resolution^2, cut where it has decayed to
 * 0.1% (at most 3.5 A). Frames add as filed. */
export function simulatedDensity(model: ToyModel, resolution: number, blurFactor = RSCC_DEFAULT_BLUR_FACTOR): MapSampler {
  const blur = blurFactor * resolution * resolution;
  const atoms = model.frames.flat().filter((a) => a.occ > 0);
  const amplitude = atoms.map((a) => {
    const width = Math.max(1, a.b) + blur;
    return a.occ * (ELECTRONS[a.element] ?? 8) * Math.pow((4 * Math.PI) / width, 1.5);
  });
  const exponent = atoms.map((a) => (4 * Math.PI * Math.PI) / (Math.max(1, a.b) + blur));
  const reach = exponent.map((e) => Math.min(3.5, Math.sqrt(Math.log(1000) / e)) ** 2);
  return (x, y, z) => {
    let sum = 0;
    for (let j = 0; j < atoms.length; j++) {
      const a = atoms[j];
      const squared = (x - a.x) ** 2 + (y - a.y) ** 2 + (z - a.z) ** 2;
      if (squared <= reach[j]) sum += amplitude[j] * Math.exp(-exponent[j] * squared);
    }
    return sum;
  };
}

export interface PointCorrelation {
  value: number;
  points: number;
  observed: number[];
  calculated: number[];
}

/** Pearson correlation of two fields over a set of points, with the sampled values kept. */
export function correlate(points: readonly MaskPoint[], observed: MapSampler, calculated: MapSampler): PointCorrelation {
  const o = points.map((p) => observed(p.x, p.y, p.z));
  const c = points.map((p) => calculated(p.x, p.y, p.z));
  return { value: pearson(o, c), points: points.length, observed: o, calculated: c };
}

export function pearson(a: readonly number[], b: readonly number[]): number {
  const n = a.length;
  if (n < 2) return NaN;
  let sa = 0, sb = 0;
  for (let i = 0; i < n; i++) {
    sa += a[i];
    sb += b[i];
  }
  const ma = sa / n, mb = sb / n;
  let saa = 0, sbb = 0, sab = 0;
  for (let i = 0; i < n; i++) {
    saa += (a[i] - ma) ** 2;
    sbb += (b[i] - mb) ** 2;
    sab += (a[i] - ma) * (b[i] - mb);
  }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : NaN;
}

/** Real-space R over a set of points, with the calculated field put on the observed one's
 * scale by the ratio of their sums: sum |o - c| / sum |o + c|. */
export function realSpaceR(observed: readonly number[], calculated: readonly number[]): number {
  let so = 0, sc = 0;
  for (let i = 0; i < observed.length; i++) {
    so += observed[i];
    sc += calculated[i];
  }
  const scale = sc !== 0 ? so / sc : 1;
  let difference = 0, total = 0;
  for (let i = 0; i < observed.length; i++) {
    difference += Math.abs(observed[i] - scale * calculated[i]);
    total += Math.abs(observed[i] + scale * calculated[i]);
  }
  return total > 0 ? difference / total : NaN;
}

// --- the shells of qscore.ts, rebuilt ---

export interface ShellPoint {
  x: number;
  y: number;
  z: number;
  radius: number;
  /** false: another atom is nearer than 0.9 of the shell radius, so the point is not sampled */
  kept: boolean;
}

/** The candidate points of the first spiral (8 per shell) around an atom on every `stride`-th
 * shell, marked by the neighbour rule of qscore.ts. The score itself retries a shell with
 * larger spirals until 8 points pass; the drawing shows the first attempt, which is enough
 * to see which directions are shadowed. */
export function shellPoints(frame: readonly ToyAtom[], target: ToyAtom, stride = 2): ShellPoint[] {
  const directions = spiralDirections(8);
  const neighbours = frame.filter(
    (a) => a !== target && (target.alt === "" || a.alt === "" || a.alt === target.alt),
  );
  const out: ShellPoint[] = [];
  for (let shell = stride; shell <= 20; shell += stride) {
    const radius = 0.1 * shell;
    const limit = (0.9 * radius) ** 2;
    for (let k = 0; k < 8; k++) {
      const x = target.x + radius * directions[3 * k];
      const y = target.y + radius * directions[3 * k + 1];
      const z = target.z + radius * directions[3 * k + 2];
      const kept = neighbours.every((a) => (x - a.x) ** 2 + (y - a.y) ** 2 + (z - a.z) ** 2 >= limit);
      out.push({ x, y, z, radius, kept });
    }
  }
  return out;
}

/** Map values around an atom against the distance from it, on the points the neighbour rule
 * keeps: the profile a Q-score correlates with its reference Gaussian. */
export function radialProfile(frame: readonly ToyAtom[], target: ToyAtom, sample: MapSampler): { radius: number; value: number }[] {
  const profile = [{ radius: 0, value: sample(target.x, target.y, target.z) }];
  for (const p of shellPoints(frame, target, 1)) {
    if (p.kept) profile.push({ radius: p.radius, value: sample(p.x, p.y, p.z) });
  }
  return profile;
}

/** Least squares of a field on several others plus a constant, over a set of points:
 * observed ~ c + sum_k weight_k * component_k. Returns the weights (the constant is dropped). */
export function regress(points: readonly MaskPoint[], observed: MapSampler, components: readonly MapSampler[]): number[] {
  const n = components.length + 1;
  const normal = Array.from({ length: n }, () => new Float64Array(n + 1));
  const row = new Float64Array(n);
  for (const p of points) {
    row[0] = 1;
    components.forEach((component, k) => (row[k + 1] = component(p.x, p.y, p.z)));
    const o = observed(p.x, p.y, p.z);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) normal[i][j] += row[i] * row[j];
      normal[i][n] += row[i] * o;
    }
  }
  // Gauss-Jordan with partial pivoting on the normal equations
  for (let column = 0; column < n; column++) {
    let pivot = column;
    for (let i = column + 1; i < n; i++) if (Math.abs(normal[i][column]) > Math.abs(normal[pivot][column])) pivot = i;
    [normal[column], normal[pivot]] = [normal[pivot], normal[column]];
    const lead = normal[column][column];
    if (Math.abs(lead) < 1e-12) return components.map(() => NaN);
    for (let j = column; j <= n; j++) normal[column][j] /= lead;
    for (let i = 0; i < n; i++) {
      if (i === column) continue;
      const factor = normal[i][column];
      if (factor === 0) continue;
      for (let j = column; j <= n; j++) normal[i][j] -= factor * normal[column][j];
    }
  }
  return components.map((_, k) => normal[k + 1][n]);
}
