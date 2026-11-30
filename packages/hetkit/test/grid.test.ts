import { describe, expect, it } from "vitest";
import { Mat4, Tensor, Vec3 } from "molstar/lib/mol-math/linear-algebra";

import { gridSampler, resolveMetric, samplerGrid, type MapGrid } from "../src/metrics";
import { loadTable } from "./load";

// A grid whose value at (i, j, k) is a plain function of the indices, laid out by a Mol*
// tensor space in a given axis order, as the viewer's maps are.
function tensorGrid(
  dimensions: [number, number, number],
  axisOrder: [number, number, number],
  valueAt: (i: number, j: number, k: number) => number,
  gridToCartn: Mat4,
  periodic: boolean,
): { grid: MapGrid; space: Tensor.Space; data: Float32Array } {
  const space = Tensor.Space(dimensions, axisOrder, Float32Array);
  const data = new Float32Array(dimensions[0] * dimensions[1] * dimensions[2]);
  for (let i = 0; i < dimensions[0]; i++) {
    for (let j = 0; j < dimensions[1]; j++) {
      for (let k = 0; k < dimensions[2]; k++) space.set(data as unknown as Tensor.Data, i, j, k, valueAt(i, j, k));
    }
  }
  const grid: MapGrid = {
    data,
    dimensions,
    strides: [space.dataOffset(1, 0, 0), space.dataOffset(0, 1, 0), space.dataOffset(0, 0, 1)],
    cartnToGrid: Array.from(Mat4.invert(Mat4.identity(), gridToCartn)),
    periodic,
    mean: 2,
    sigma: 4,
  };
  return { grid, space, data };
}

// a skewed cell with an origin off zero: 0.5 A steps, the second axis leaning on the first
function skewed(): Mat4 {
  const m = Mat4.identity();
  Mat4.setValue(m, 0, 0, 0.5);
  Mat4.setValue(m, 0, 1, 0.1);
  Mat4.setValue(m, 1, 1, 0.6);
  Mat4.setValue(m, 2, 2, 0.7);
  Mat4.setValue(m, 0, 3, -3);
  Mat4.setValue(m, 1, 3, 2);
  Mat4.setValue(m, 2, 3, 5);
  return m;
}

const linear = (i: number, j: number, k: number) => 3 * i - 2 * j + 0.5 * k + 1;

describe("gridSampler", () => {
  for (const axisOrder of [
    [0, 1, 2],
    [2, 1, 0],
    [1, 0, 2],
  ] as [number, number, number][]) {
    it(`reads a tensor laid out in axis order ${axisOrder.join("")}`, () => {
      const gridToCartn = skewed();
      const { grid } = tensorGrid([5, 6, 7], axisOrder, linear, gridToCartn, false);
      const sample = gridSampler(grid);
      // at a grid point, and between grid points (trilinear interpolation is exact for a linear function)
      for (const [gi, gj, gk] of [
        [1.000001, 2.000001, 3.000001],
        [0.5, 0.25, 0.125],
        [2.25, 3.5, 1.75],
        [3.9, 4.1, 5.999],
      ]) {
        const p = Vec3.transformMat4(Vec3(), Vec3.create(gi, gj, gk), gridToCartn);
        expect(sample(p[0], p[1], p[2])).toBeCloseTo(linear(gi, gj, gk), 4);
      }
    });
  }

  it("has no value outside a grid that is not periodic", () => {
    const gridToCartn = skewed();
    const { grid } = tensorGrid([5, 6, 7], [0, 1, 2], linear, gridToCartn, false);
    const sample = gridSampler(grid);
    for (const index of [
      [-0.5, 2, 2],
      [5.2, 2, 2],
      [2, 2, 7.5],
    ]) {
      const p = Vec3.transformMat4(Vec3(), Vec3.create(index[0], index[1], index[2]), gridToCartn);
      expect(sample(p[0], p[1], p[2])).toBeNaN();
    }
  });

  it("wraps a periodic grid by whole cells", () => {
    const gridToCartn = skewed();
    const bumpy = (i: number, j: number, k: number) => Math.sin(i) + Math.cos(2 * j) + ((k * 7) % 5);
    const { grid } = tensorGrid([5, 6, 7], [2, 1, 0], bumpy, gridToCartn, true);
    const sample = gridSampler(grid);
    const at = (gi: number, gj: number, gk: number) => {
      const p = Vec3.transformMat4(Vec3(), Vec3.create(gi, gj, gk), gridToCartn);
      return sample(p[0], p[1], p[2]);
    };
    expect(at(1.3, 2.6, 3.1)).toBeCloseTo(at(1.3 + 5, 2.6 - 6, 3.1 + 14), 4);
    // between the last point of an axis and the first of the next cell
    expect(at(4.5, 2, 3)).toBeCloseTo((bumpy(4, 2, 3) + bumpy(0, 2, 3)) / 2, 4);
    expect(at(-0.5, 2, 3)).toBeCloseTo((bumpy(4, 2, 3) + bumpy(0, 2, 3)) / 2, 4);
  });

  it("reads in sigma units when asked, and names its grid", () => {
    const gridToCartn = skewed();
    const { grid } = tensorGrid([5, 6, 7], [0, 1, 2], linear, gridToCartn, false);
    const absolute = gridSampler(grid);
    const relative = gridSampler(grid, { relative: true });
    const p = Vec3.transformMat4(Vec3(), Vec3.create(2, 3, 4), gridToCartn);
    expect(relative(p[0], p[1], p[2])).toBeCloseTo((absolute(p[0], p[1], p[2]) - 2) / 4, 5);
    expect(samplerGrid(relative)).toEqual({ grid, relative: true });
    expect(samplerGrid(absolute)?.relative).toBe(false);
    expect(samplerGrid(() => 0)).toBeNull();
  });
});

// What a compute worker is sent is a structured clone of an atom table and of a map grid.
// The scores computed from the clones must be the scores computed from the originals.
describe("metric inputs across a thread boundary", () => {
  it("gives the same RSCC and Q-score from cloned tables and a cloned grid", async () => {
    const table = await loadTable("7a1x_qFit_010.cif");
    // a map over the model's box: a smooth function of position, so every residue has data
    let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let row = 0; row < table.count; row++) {
      minX = Math.min(minX, table.x[row]);
      minY = Math.min(minY, table.y[row]);
      minZ = Math.min(minZ, table.z[row]);
      maxX = Math.max(maxX, table.x[row]);
      maxY = Math.max(maxY, table.y[row]);
      maxZ = Math.max(maxZ, table.z[row]);
    }
    const step = 1;
    const pad = 6;
    const dimensions: [number, number, number] = [
      Math.ceil((maxX - minX + 2 * pad) / step) + 1,
      Math.ceil((maxY - minY + 2 * pad) / step) + 1,
      Math.ceil((maxZ - minZ + 2 * pad) / step) + 1,
    ];
    const gridToCartn = Mat4.identity();
    Mat4.setValue(gridToCartn, 0, 0, step);
    Mat4.setValue(gridToCartn, 1, 1, step);
    Mat4.setValue(gridToCartn, 2, 2, step);
    Mat4.setValue(gridToCartn, 0, 3, minX - pad);
    Mat4.setValue(gridToCartn, 1, 3, minY - pad);
    Mat4.setValue(gridToCartn, 2, 3, minZ - pad);
    const { grid } = tensorGrid(
      dimensions,
      [2, 1, 0],
      (i, j, k) => Math.sin(0.7 * i) * Math.cos(0.5 * j) + Math.sin(0.3 * k + 0.2 * i),
      gridToCartn,
      false,
    );

    const here = gridSampler(grid, { relative: true });
    const there = gridSampler(structuredClone(grid), { relative: true });
    const clonedTable = structuredClone(table);
    expect(clonedTable.residueIndex.size).toBe(table.residueIndex.size);

    for (const metricId of ["rscc-computed", "qscore"]) {
      const direct = resolveMetric(metricId, { table, maps: { twoFoFc: here }, resolution: 1.8 });
      const cloned = resolveMetric(metricId, { table: clonedTable, maps: { twoFoFc: there }, resolution: 1.8 });
      if (!("track" in direct) || !("track" in cloned)) throw new Error(`${metricId} did not resolve`);
      expect(cloned.track.keys).toEqual(direct.track.keys);
      expect(Array.from(cloned.track.values)).toEqual(Array.from(direct.track.values));
      expect(cloned.track.values.some((value) => !Number.isNaN(value))).toBe(true);
    }
  });
});
