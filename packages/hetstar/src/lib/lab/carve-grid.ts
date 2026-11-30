import { gridSampler, type MapGrid } from "@dynamic-pdb/hetkit/metrics";

// The carve itself, as plain arithmetic over plain arrays: a periodic full-cell map
// resampled onto an orthogonal grid that hugs a set of atoms (why, and what Mol* does with
// the result: lib/molstar/carve.ts). It is the one costly loop of bringing a map in after
// its Fourier transform, and it needs nothing of Mol*, so the compute worker runs it; where
// there is no worker the same function runs in place.

const BOX_MARGIN = 3; // A beyond the atoms' bounding box

export interface CarveAtoms {
  x: ArrayLike<number>;
  y: ArrayLike<number>;
  z: ArrayLike<number>;
  /** the box the target grid covers, before the margin */
  box: { min: [number, number, number]; max: [number, number, number] };
}

export interface CarveOptions {
  /** target voxels farther than this from every atom keep the map mean; A */
  radius: number;
  /** the target grid is coarsened until it has no more points than this */
  maxPoints: number;
  /** the spacing to start from, in A: the source map's own (the shortest of its grid steps) */
  spacing: number;
}

export interface CarvedGrid {
  /** values in axis order 0, 1, 2 slow to fast: point (i, j, k) at (i * ny + j) * nz + k */
  data: Float32Array;
  dimensions: [number, number, number];
  /** the position of point (0, 0, 0) and the step along each axis, in A */
  origin: [number, number, number];
  step: [number, number, number];
}

export function carveGrid(source: MapGrid, atoms: CarveAtoms, options: CarveOptions): CarvedGrid {
  const { radius, maxPoints } = options;
  const minX = atoms.box.min[0] - BOX_MARGIN;
  const minY = atoms.box.min[1] - BOX_MARGIN;
  const minZ = atoms.box.min[2] - BOX_MARGIN;
  const sizeX = atoms.box.max[0] - atoms.box.min[0] + 2 * BOX_MARGIN;
  const sizeY = atoms.box.max[1] - atoms.box.min[1] + 2 * BOX_MARGIN;
  const sizeZ = atoms.box.max[2] - atoms.box.min[2] + 2 * BOX_MARGIN;

  // start from the map's own sampling, coarsen under the cap
  let spacing = options.spacing;
  if (!Number.isFinite(spacing) || spacing <= 0) spacing = 0.5;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (let guard = 0; guard < 12; guard++) {
    nx = Math.max(2, Math.ceil(sizeX / spacing) + 1);
    ny = Math.max(2, Math.ceil(sizeY / spacing) + 1);
    nz = Math.max(2, Math.ceil(sizeZ / spacing) + 1);
    if (nx * ny * nz <= maxPoints) break;
    spacing *= 1.26;
  }
  const stepX = sizeX / (nx - 1);
  const stepY = sizeY / (ny - 1);
  const stepZ = sizeZ / (nz - 1);

  // which target points lie within the radius of an atom: marked from the atoms outwards
  // (each atom touches the few hundred points of its own neighbourhood), not by asking for
  // every one of the millions of points whether an atom is near
  const near = new Uint8Array(nx * ny * nz);
  const radiusSquared = radius * radius;
  const count = atoms.x.length;
  for (let atom = 0; atom < count; atom++) {
    const ax = atoms.x[atom];
    const ay = atoms.y[atom];
    const az = atoms.z[atom];
    const i0 = Math.max(0, Math.floor((ax - radius - minX) / stepX));
    const i1 = Math.min(nx - 1, Math.ceil((ax + radius - minX) / stepX));
    const j0 = Math.max(0, Math.floor((ay - radius - minY) / stepY));
    const j1 = Math.min(ny - 1, Math.ceil((ay + radius - minY) / stepY));
    const k0 = Math.max(0, Math.floor((az - radius - minZ) / stepZ));
    const k1 = Math.min(nz - 1, Math.ceil((az + radius - minZ) / stepZ));
    for (let i = i0; i <= i1; i++) {
      const dx = minX + i * stepX - ax;
      for (let j = j0; j <= j1; j++) {
        const dy = minY + j * stepY - ay;
        const dxy = dx * dx + dy * dy;
        if (dxy > radiusSquared) continue;
        const row = (i * ny + j) * nz;
        for (let k = k0; k <= k1; k++) {
          const dz = minZ + k * stepZ - az;
          if (dxy + dz * dz <= radiusSquared) near[row + k] = 1;
        }
      }
    }
  }

  // lattice translations leave the density as it is, so the periodic source is read wherever
  // the atoms sit, in its own units
  const sample = gridSampler(source);
  const data = new Float32Array(nx * ny * nz);
  data.fill(source.mean);
  for (let i = 0; i < nx; i++) {
    const px = minX + i * stepX;
    for (let j = 0; j < ny; j++) {
      const py = minY + j * stepY;
      const row = (i * ny + j) * nz;
      for (let k = 0; k < nz; k++) {
        if (near[row + k]) data[row + k] = sample(px, py, minZ + k * stepZ);
      }
    }
  }

  return { data, dimensions: [nx, ny, nz], origin: [minX, minY, minZ], step: [stepX, stepY, stepZ] };
}
