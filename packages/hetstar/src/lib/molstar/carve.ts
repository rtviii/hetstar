import { Mat4, Tensor, Vec3 } from "molstar/lib/mol-math/linear-algebra";
import type { Structure } from "molstar/lib/mol-model/structure";
import { Grid } from "molstar/lib/mol-model/volume/grid";
import type { PluginContext } from "molstar/lib/mol-plugin/context";
import { gridSampler, type MapGrid, type MapSampler } from "@dynamic-pdb/hetkit/metrics";
import type { CarveAtoms } from "../lab/carve-grid";
import type { ComputeWorker } from "../lab/compute-worker";
import type { DensityVolumes } from "./density";
import { plainGridOf } from "./raw-map";

// FFT maps computed from structure factors cover exactly one crystallographic unit cell,
// so they render as a box sitting wherever the cell sits -- generally NOT around the
// deposited model, which lives wherever refinement left it (and most of the cell's density
// belongs to symmetry mates anyway). Mol* wraps periodic grids only when SAMPLING values
// (Grid.makeGetTrilinearlyInterpolated, used by the external-volume theme); isosurface
// meshes are built over the literal grid. The fix is to resample the periodic map onto a
// plain orthogonal grid that hugs the model: for each target voxel near an atom, map its
// position into continuous grid coordinates and wrap by the grid dimensions (lattice
// translations leave the density invariant), then trilinearly interpolate.
// Ported from dynamic-pdb's expandMapAroundModel (website StructureViewer.tsx). The
// resampling itself is lib/lab/carve-grid.ts, which runs on the compute worker; this file
// is what stays with Mol*: reading the atoms off the structure and swapping the grid in.

const MAX_POINTS = 2_600_000; // coarsen spacing until the target grid fits this cap
export const CARVE_RADIUS = 2; // A; voxels farther than this from every atom stay at the map mean

/* eslint-disable @typescript-eslint/no-explicit-any */

function columnLength(m: Mat4, c: number): number {
  return Math.hypot(Mat4.getValue(m, 0, c), Mat4.getValue(m, 1, c), Mat4.getValue(m, 2, c));
}

/** every atom of the structure where it is drawn, and the box around them */
export function carveAtomsOf(structure: Structure): CarveAtoms {
  const count = structure.elementCount;
  const x = new Float32Array(count);
  const y = new Float32Array(count);
  const z = new Float32Array(count);
  const p = Vec3();
  let n = 0;
  for (const unit of structure.units) {
    const { elements, conformation } = unit;
    for (let i = 0; i < elements.length; i++) {
      conformation.position(elements[i], p);
      x[n] = p[0];
      y[n] = p[1];
      z[n] = p[2];
      n++;
    }
  }
  const box = structure.boundary.box;
  return { x, y, z, box: { min: [box.min[0], box.min[1], box.min[2]], max: [box.max[0], box.max[1], box.max[2]] } };
}

/**
 * Replace `volume.grid` (in place) with an orthogonal resampling that covers the
 * structure's bounding box. Voxels farther than `radius` from every atom keep the map
 * mean, so no isosurface appears there at any positive sigma. Source (cell-wide) stats
 * are kept so sigma-relative iso levels retain their crystallographic meaning.
 *
 * RE-RUNNABLE: always resamples from the pristine full-cell periodic grid, stashed at
 * `_hetstarSourceGrid` on the first carve — so the quality knob can re-carve at a
 * different budget (opts.maxPoints) without accumulating resampling error. Resolves to
 * false when no periodic full-cell source grid exists (e.g. a box from a density
 * server) -- those must not be index-wrapped.
 *
 * The resampling runs on `worker` (in place where there is none); the grid is swapped in
 * when it comes back.
 */
export async function carveGridAroundStructure(
  volume: unknown,
  atoms: CarveAtoms,
  worker: ComputeWorker,
  radius = CARVE_RADIUS,
  opts: { maxPoints?: number } = {},
): Promise<boolean> {
  const vol = volume as any;
  // Samplers (the metric tracks) also read the stash: full-cell data at
  // native FFT resolution with correct index wrapping, which the carved (cropped,
  // possibly coarsened) grid cannot provide.
  const grid = vol?._hetstarSourceGrid ?? vol?.grid;
  if (!grid || grid.periodicity !== "xyz") return false;
  vol._hetstarSourceGrid = grid;

  // the map's own sampling: the length of one index step along its shortest axis
  const gridToCartn = Grid.getGridToCartesianTransform(grid);
  const spacing = Math.min(columnLength(gridToCartn, 0), columnLength(gridToCartn, 1), columnLength(gridToCartn, 2));

  const carved = await worker.carve(mapGridOf(grid), atoms, {
    radius,
    maxPoints: opts.maxPoints ?? MAX_POINTS,
    spacing,
  });

  const matrix = Mat4.identity();
  Mat4.setValue(matrix, 0, 0, carved.step[0]);
  Mat4.setValue(matrix, 1, 1, carved.step[1]);
  Mat4.setValue(matrix, 2, 2, carved.step[2]);
  Mat4.setValue(matrix, 0, 3, carved.origin[0]);
  Mat4.setValue(matrix, 1, 3, carved.origin[1]);
  Mat4.setValue(matrix, 2, 3, carved.origin[2]);

  vol.grid = {
    transform: { kind: "matrix", matrix },
    cells: Tensor.create(Tensor.Space(carved.dimensions, [0, 1, 2], Float32Array), Tensor.Data1(carved.data)),
    stats: grid.stats,
    periodicity: undefined,
  };
  return true;
}

/** The grid to SAMPLE from: the pristine full-cell grid stashed by the carve when the
 * volume has been carved, else the volume's own grid. */
export function getSourceGrid(volume: unknown): any | undefined {
  const vol = volume as any;
  return vol?._hetstarSourceGrid ?? vol?.grid;
}

/**
 * Cartesian-position sampler over a grid. Periodic full-cell grids are index-wrapped
 * (Mol*'s own trilinear sampler does NOT wrap: its periodic branch merely skips the
 * bounds check, so out-of-cell positions read wrong voxels — do not use it for atoms,
 * which routinely sit outside the cell box). Non-periodic grids (carved maps, metric
 * volumes) return NaN outside their box. `relative` converts to sigma units using the
 * grid's stats — for a carved grid those are deliberately the full-cell stats.
 */
export function makeGridSampler(grid: unknown, opts: { relative?: boolean } = {}): MapSampler {
  return gridSampler(mapGridOf(grid), opts);
}

const mapGrids = new WeakMap<object, MapGrid>();

/** A Mol* grid as hetkit's plain MapGrid (see plainGridOf), one per Mol* grid: the samplers
 * over a grid share it, and the compute worker is sent a grid once, by identity. */
export function mapGridOf(grid: unknown): MapGrid {
  const g = grid as Grid;
  let plain = mapGrids.get(g);
  if (!plain) {
    plain = plainGridOf(g);
    mapGrids.set(g, plain);
  }
  return plain;
}

/** Carve every volume in `vols` around the structure. Call between parse and isosurface
 * build — or again later (with a different budget) before REBUILDING the isosurfaces. */
export async function carveDensityToStructure(
  ctx: PluginContext,
  vols: DensityVolumes,
  structure: Structure,
  worker: ComputeWorker,
  radius = CARVE_RADIUS,
  opts: { maxPoints?: number } = {},
): Promise<number> {
  const atoms = carveAtomsOf(structure);
  let carved = 0;
  for (const ref of [vols.twoFoFc, vols.foFc]) {
    if (!ref) continue;
    const data = ctx.state.data.cells.get(ref)?.obj?.data;
    if (data && (await carveGridAroundStructure(data, atoms, worker, radius, opts))) carved++;
  }
  return carved;
}
