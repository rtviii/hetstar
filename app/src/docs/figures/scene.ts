import type { MapSampler } from "@dynamic-pdb/hetkit/metrics";
import type { GridMap } from "../toy/crystal";
import type { ToyAtom, ToyModel } from "../toy/lab";
import { BONDS, type Vec } from "../toy/serine";

// What a figure box draws, as plain data: spheres and sticks in layers of one opacity each,
// and isosurfaces of maps. pane.ts turns a Scene into Mol* shapes and volumes; nothing here
// knows about Mol*, so a scene can be built and inspected without a browser.

export interface Ball {
  at: Vec;
  radius: number;
  color: number;
}

export interface Stick {
  from: Vec;
  to: Vec;
  radius: number;
  color: number;
  dashed?: boolean;
}

export interface Layer {
  /** 1 opaque; below 1 the whole layer is translucent */
  alpha: number;
  balls: Ball[];
  sticks: Stick[];
}

export interface Surface {
  map: GridMap;
  /** contour level in the map's own units (e / A^3 for the toy maps) */
  level: number;
  color: number;
  alpha: number;
  wireframe?: boolean;
}

export interface Scene {
  layers: Layer[];
  surfaces: Surface[];
}

export interface View {
  center: Vec;
  radius: number;
  /** the camera looks along this; default straight down the z axis, onto the drawing plane */
  direction?: Vec;
  up?: Vec;
}

/** straight onto the plane of CB and the two hydroxyl positions */
export const FACE_ON: Pick<View, "direction" | "up"> = { direction: [0, 0, -1], up: [0, 1, 0] };
/** a little from the side and from above, so that what lies in front of the plane shows */
export const TILTED: Pick<View, "direction" | "up"> = { direction: [0.32, 0.42, -0.85], up: [0, 1, 0] };

// --- colours: the Prism palette of the docs, plus the viewer's map colours ---

export const COLORS = {
  carbon: 0x9aa0ad,
  nitrogen: 0x3d6fd6,
  oxygen: 0xd9453b,
  ink: 0x3d414f,
  faint: 0xc9ccd6,
  stateA: 0x2a78c8,
  stateB: 0xe58a1f,
  stateC: 0xc2409b,
  accent: 0x663be4,
  observed: 0x3362b2,
  calculated: 0x663be4,
  positive: 0x33bb33,
  negative: 0xbb3333,
  good: 0x2e9e6b,
  bad: 0xd7191c,
} as const;

const ELEMENT_COLOR: Record<string, number> = { C: COLORS.carbon, N: COLORS.nitrogen, O: COLORS.oxygen };
export const STATE_COLOR: Record<string, number> = { A: COLORS.stateA, B: COLORS.stateB, C: COLORS.stateC };

function mix(a: number, b: number, t: number): number {
  const channel = (shift: number) => {
    const from = (a >> shift) & 0xff;
    const to = (b >> shift) & 0xff;
    return Math.round(from + (to - from) * t) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}

/** A colour for a value on a ramp of evenly spaced stops; values outside the domain clamp. */
export function ramp(value: number, domain: [number, number], stops: readonly number[]): number {
  if (Number.isNaN(value)) return COLORS.faint;
  const t = Math.min(1, Math.max(0, (value - domain[0]) / (domain[1] - domain[0] || 1)));
  const scaled = t * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(scaled));
  return mix(stops[i], stops[i + 1], scaled - i);
}

/** pale to the docs' purple: density on a section */
export const DENSITY_RAMP = [0xf4f4f9, 0xcfc3f7, 0x8f6fea, 0x4a25b8];
/** the viewer's ramp for scores where low is the notable end */
export const SCORE_RAMP = [0xd7191c, 0xfdae61, 0xe8e8ee];

// --- models as balls and sticks ---

export type AtomColoring =
  | "element"
  /** split atoms by their altloc letter, unsplit atoms by element */
  | "state"
  | { uniform: number }
  | { by: (atom: ToyAtom, frame: number, index: number) => number };

export interface ModelLook {
  color?: AtomColoring;
  /** opacity of the whole model; default 1 */
  alpha?: number;
  /** draw each atom at an opacity that follows its occupancy (never below 0.25) */
  fadeByOccupancy?: boolean;
  /** leave atoms out */
  only?: (atom: ToyAtom) => boolean;
  ballRadius?: number;
  stickRadius?: number;
}

const BALL = 0.26;
const STICK = 0.1;

function colorOf(look: ModelLook, atom: ToyAtom, frame: number, index: number): number {
  const coloring = look.color ?? "element";
  if (coloring === "element") return ELEMENT_COLOR[atom.element] ?? COLORS.carbon;
  if (coloring === "state") return atom.alt ? (STATE_COLOR[atom.alt] ?? COLORS.ink) : (ELEMENT_COLOR[atom.element] ?? COLORS.carbon);
  if ("uniform" in coloring) return coloring.uniform;
  return coloring.by(atom, frame, index);
}

/** The model's atoms and bonds, in one layer per opacity. Two atoms of a residue are bonded
 * when the serine has the bond and their altloc labels are compatible. */
export function modelLayers(model: ToyModel, look: ModelLook = {}): Layer[] {
  const byAlpha = new Map<number, Layer>();
  const layerFor = (alpha: number) => {
    const rounded = Math.round(alpha * 20) / 20;
    let layer = byAlpha.get(rounded);
    if (!layer) {
      layer = { alpha: rounded, balls: [], sticks: [] };
      byAlpha.set(rounded, layer);
    }
    return layer;
  };
  const base = look.alpha ?? 1;
  const alphaOf = (atom: ToyAtom) => (look.fadeByOccupancy ? base * Math.max(0.25, Math.min(1, atom.occ)) : base);
  model.frames.forEach((frame, f) => {
    const drawn = frame.map((atom, i) => ({ atom, i })).filter(({ atom }) => atom.occ > 0 && (!look.only || look.only(atom)));
    for (const { atom, i } of drawn) {
      layerFor(alphaOf(atom)).balls.push({
        at: [atom.x, atom.y, atom.z],
        radius: look.ballRadius ?? BALL,
        color: colorOf(look, atom, f, i),
      });
    }
    for (const [first, second] of BONDS) {
      for (const a of drawn) {
        if (a.atom.name !== first) continue;
        for (const b of drawn) {
          if (b.atom.name !== second || b.atom.seq !== a.atom.seq) continue;
          if (a.atom.alt && b.atom.alt && a.atom.alt !== b.atom.alt) continue;
          // a bond takes the look of its split end, or of the fainter end
          const lead = b.atom.alt ? b : a.atom.alt ? a : alphaOf(a.atom) <= alphaOf(b.atom) ? a : b;
          layerFor(alphaOf(lead.atom)).sticks.push({
            from: [a.atom.x, a.atom.y, a.atom.z],
            to: [b.atom.x, b.atom.y, b.atom.z],
            radius: look.stickRadius ?? STICK,
            color: colorOf(look, lead.atom, f, lead.i),
          });
        }
      }
    }
  });
  return [...byAlpha.values()];
}

/** Points as small spheres in one layer, each coloured by a rule. */
export function pointLayer(
  points: readonly { x: number; y: number; z: number }[],
  color: (index: number) => number,
  options: { radius?: number; alpha?: number } = {},
): Layer {
  return {
    alpha: options.alpha ?? 1,
    balls: points.map((p, i) => ({ at: [p.x, p.y, p.z] as Vec, radius: options.radius ?? 0.09, color: color(i) })),
    sticks: [],
  };
}

export function dash(from: Vec, to: Vec, color: number): Layer {
  return { alpha: 1, balls: [], sticks: [{ from, to, radius: 0.045, color, dashed: true }] };
}

/** A field given as a function, put on the grid of an existing map so that it can be contoured. */
export function rasterize(field: MapSampler, like: GridMap): GridMap {
  const { nx, ny, nz, cell } = like;
  const data = new Float32Array(nx * ny * nz);
  let min = Infinity, max = -Infinity, sum = 0, squares = 0;
  for (let i = 0; i < nx; i++) {
    const x = cell.origin[0] + (i / nx) * cell.a;
    for (let j = 0; j < ny; j++) {
      const y = cell.origin[1] + (j / ny) * cell.b;
      for (let k = 0; k < nz; k++) {
        const v = field(x, y, cell.origin[2] + (k / nz) * cell.c);
        data[(i * ny + j) * nz + k] = v;
        if (v < min) min = v;
        if (v > max) max = v;
        sum += v;
        squares += v * v;
      }
    }
  }
  const mean = sum / data.length;
  return { cell, nx, ny, nz, data, sigma: Math.sqrt(Math.max(0, squares / data.length - mean * mean)), min, max };
}
