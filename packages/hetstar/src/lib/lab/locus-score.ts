import {
  isHeavy,
  realSpaceCorrelationOfSelection,
  residueKey,
  type AtomSelector,
  type MapSampler,
  type Track,
} from "@dynamic-pdb/hetkit/metrics";
import type { AtomTable } from "@dynamic-pdb/hetkit/model";
import type { MetricPoint } from "../molstar/density";
import { rangesContain, type LabSelection } from "./selection";

// The score of a locus: the RSCC of its atoms in several models over one shared mask. Kept
// apart from loci.ts and free of Mol* and of the browser, because the compute worker runs it
// (compute.worker.ts): everything this file loads is loaded there too.

/** the selection as hetkit selects atoms: whole residues of its ranges, named atoms elsewhere */
export function locusSelector(selection: LabSelection): AtomSelector {
  const atomsOfResidue = new Map<string, Set<string>>();
  for (const atom of selection.atoms) {
    const key = `${atom.chain}|${atom.seq}`;
    const names = atomsOfResidue.get(key) ?? new Set<string>();
    names.add(atom.atom);
    atomsOfResidue.set(key, names);
  }
  return (residue) => {
    if (rangesContain(selection.ranges, residue.ref.chain, residue.ref.seq)) return true;
    return atomsOfResidue.get(`${residue.ref.chain}|${residue.ref.seq}`) ?? false;
  };
}

/** a model as the frames it is scored from: one table, or one per ensemble member */
export interface LocusModel {
  modelId: string;
  name: string;
  states: readonly AtomTable[];
}

export interface LocusScore {
  /** one row per model scored, the main view's model first */
  models: { modelId: string; name: string; value: number; points: number }[];
  /** the locus's residues in the main view's model, each over the shared mask of its selected atoms */
  residues: Track;
  /** the selected atoms of every scored model, each carrying its residue's value in the
   * main view's model: splatted at the mask radius they paint exactly the shared mask */
  paintPoints: MetricPoint[];
}

/** RSCC of a selection in several models, all over the union of their masks of it.
 * `models[0]` is the main view's model. */
export function scoreSelection(
  selection: LabSelection,
  models: readonly LocusModel[],
  sample: MapSampler,
  resolution: number,
): LocusScore {
  const select = locusSelector(selection);
  const result = realSpaceCorrelationOfSelection(
    models.map((model) => model.states),
    sample,
    { resolution, select, mask: "union" },
  );
  const residues = result.residues[0];
  const valueOf = new Map<string, number>();
  residues.keys.forEach((ref, i) => {
    if (!Number.isNaN(residues.values[i])) valueOf.set(residueKey(ref), residues.values[i]);
  });
  const paintPoints: MetricPoint[] = [];
  for (const model of models) {
    for (const table of model.states) {
      for (const residue of table.residues) {
        const value = valueOf.get(residueKey(residue.ref));
        if (value === undefined) continue;
        const selected = select(residue);
        if (selected === false) continue;
        for (const row of residue.rows) {
          if (!isHeavy(table, row) || !(table.occupancy[row] > 0)) continue;
          if (selected !== true && !selected.has(table.atomName[row])) continue;
          paintPoints.push({ x: table.x[row], y: table.y[row], z: table.z[row], value });
        }
      }
    }
  }
  return {
    models: models.map((model, m) => ({ modelId: model.modelId, name: model.name, ...result.pooled[m] })),
    residues,
    paintPoints,
  };
}
