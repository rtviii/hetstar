import type { MapGrid } from "@dynamic-pdb/hetkit/metrics";
import { CIF } from "molstar/lib/mol-io/reader/cif";
import { Box3D, SpacegroupCell } from "molstar/lib/mol-math/geometry";
import { Mat4, Tensor, Vec3 } from "molstar/lib/mol-math/linear-algebra";
import { degToRad } from "molstar/lib/mol-math/misc";
import { volumeFromStructureFactors } from "molstar/lib/mol-model-formats/volume/structure-factors";
import { Grid } from "molstar/lib/mol-model/volume/grid";

// An entry's maps from its structure factors, with the work split in two: the reading of the
// reflections and the Fourier transform, which need nothing of the plugin and take seconds,
// and the making of a Mol* volume from the numbers, which is instant. The first half runs on
// the compute worker (mapsFromStructureFactors, loaded there only when a map is asked for);
// the second on the viewer's thread (gridOfRawMap). The transform is Mol*'s own function,
// the one its sfcif data format calls, so the map is the map Mol* would have made.

/** a map as the numbers a Mol* volume is made of */
export interface RawMap {
  /** the density over one unit cell, axis order 0, 1, 2 slow to fast */
  data: Float32Array;
  dimensions: [number, number, number];
  stats: { min: number; max: number; mean: number; sigma: number };
  cell: {
    /** International Tables number, or the Hermann-Mauguin name where the file gives no number */
    spacegroup: number | string;
    /** a, b, c in A */
    size: [number, number, number];
    /** alpha, beta, gamma in radians */
    angles: [number, number, number];
  };
}

export interface RawMaps {
  twoFoFc: RawMap | null;
  foFc: RawMap | null;
}

type MapType = "2fo-fc" | "fo-fc";
const COEFFICIENTS: Record<MapType, [string, string]> = {
  "2fo-fc": ["pdbx_FWT", "pdbx_PHWT"],
  "fo-fc": ["pdbx_DELFWT", "pdbx_DELPHWT"],
};

/** Both maps of a structure-factor CIF: each from the first block that carries its
 * coefficients (2mFo-DFc as pdbx_FWT / pdbx_PHWT, mFo-DFc as pdbx_DELFWT / pdbx_DELPHWT),
 * null where no block does. */
export async function mapsFromStructureFactors(text: string): Promise<RawMaps> {
  const parsed = await CIF.parse(text).run();
  if (parsed.isError) throw new Error(parsed.message);
  const maps: RawMaps = { twoFoFc: null, foFc: null };
  for (const mapType of ["2fo-fc", "fo-fc"] as const) {
    const block = parsed.result.blocks.find((candidate) => {
      const refln = candidate.categories["refln"];
      if (!refln || refln.rowCount === 0) return false;
      return COEFFICIENTS[mapType].every((name) => (refln.getField(name)?.rowCount ?? 0) > 0);
    });
    if (!block) continue;
    const source = CIF.schema.SF(block);
    const volume = await volumeFromStructureFactors(source, { mapType }).run();
    const { cell, symmetry } = source;
    const raw: RawMap = {
      data: volume.grid.cells.data as unknown as Float32Array,
      dimensions: volume.grid.cells.space.dimensions as [number, number, number],
      stats: volume.grid.stats,
      // read as Mol* reads them for the volume it just made
      cell: {
        spacegroup: symmetry.Int_Tables_number.value(0) || symmetry["space_group_name_H-M"].value(0) || "P 1",
        size: [cell.length_a.value(0), cell.length_b.value(0), cell.length_c.value(0)],
        angles: [degToRad(cell.angle_alpha.value(0)), degToRad(cell.angle_beta.value(0)), degToRad(cell.angle_gamma.value(0))],
      },
    };
    if (mapType === "2fo-fc") maps.twoFoFc = raw;
    else maps.foFc = raw;
  }
  return maps;
}

/** The Mol* grid of a raw map: the one volumeFromStructureFactors builds, from the same numbers. */
export function gridOfRawMap(raw: RawMap): Grid {
  const cell = SpacegroupCell.create(
    raw.cell.spacegroup,
    Vec3.create(raw.cell.size[0], raw.cell.size[1], raw.cell.size[2]),
    Vec3.create(raw.cell.angles[0], raw.cell.angles[1], raw.cell.angles[2]),
  );
  const space = Tensor.Space(raw.dimensions, [0, 1, 2], Float32Array);
  return {
    transform: { kind: "spacegroup", cell, fractionalBox: Box3D.create(Vec3.zero(), Vec3.create(1, 1, 1)) },
    cells: Tensor.create(space, Tensor.Data1(raw.data)),
    stats: raw.stats,
    periodicity: "xyz",
  };
}

/** A Mol* grid as hetkit's plain MapGrid: the same values and geometry without the Mol*
 * objects around them, which is what a sampler needs and what can cross to a worker. */
export function plainGridOf(grid: Grid): MapGrid {
  const space = grid.cells.space;
  const [nx, ny, nz] = space.dimensions as number[];
  return {
    data: grid.cells.data as unknown as ArrayLike<number>,
    dimensions: [nx, ny, nz],
    // the tensor's layout, read off its own accessor: any axis order comes out right
    strides: [space.dataOffset(1, 0, 0), space.dataOffset(0, 1, 0), space.dataOffset(0, 0, 1)],
    cartnToGrid: Array.from(Mat4.invert(Mat4.identity(), Grid.getGridToCartesianTransform(grid))),
    periodic: grid.periodicity === "xyz",
    mean: grid.stats.mean,
    sigma: grid.stats.sigma,
  };
}
