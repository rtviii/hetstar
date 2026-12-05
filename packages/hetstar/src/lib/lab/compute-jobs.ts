import {
  gridSampler,
  resolveMetric,
  type MapGrid,
  type MapSampler,
  type MetricResolution,
  type MetricSources,
  type SymmetryOperator,
} from "@dynamic-pdb/hetkit/metrics";
import type { AtomTable } from "@dynamic-pdb/hetkit/model";
import type { RawMaps } from "../molstar/raw-map";
import { carveGrid, type CarveAtoms, type CarvedGrid, type CarveOptions } from "./carve-grid";
import { scoreSelection, type LocusScore } from "./locus-score";
import type { LabSelection } from "./selection";

// What goes between the viewer and its compute worker, and the worker's side of it. The
// work that takes seconds is plain arithmetic over arrays: the scores (the RSCC and Q-score
// of a whole model, the RSCC of a locus), an entry's maps from its structure factors, and
// the carving of a map around a model. It runs the same on another thread, and the viewer
// only has to hand over the inputs as data. Two kinds of input are large and are used by
// job after job: an atom table and a map grid. Each is sent once, under a number, and jobs
// name them by it. Nothing here touches the browser. Mol* is loaded for one job only (the
// maps: its CIF reader and its Fourier transform), and only when that job first arrives,
// so the scores do not wait on it and do not depend on it loading.

/** a table or a grid the worker holds, by the number it was sent under */
export type Held = number;

/** a map sampler, as the grid it reads and whether it reads it in sigma units */
export interface HeldSampler {
  grid: Held;
  relative: boolean;
}

export interface MetricTask {
  kind: "metric";
  metricId: string;
  table: Held;
  reference: Held | null;
  members: Held[] | null;
  referenceMembers: Held[] | null;
  twoFoFc: HeldSampler | null;
  foFc: HeldSampler | null;
  resolution: number | null;
  symmetryOperators: readonly SymmetryOperator[] | null;
}

export interface LocusTask {
  kind: "locus";
  selection: LabSelection;
  models: { modelId: string; name: string; states: Held[] }[];
  sample: HeldSampler;
  resolution: number;
}

/** an entry's maps from the text of its structure-factor CIF */
export interface MapsTask {
  kind: "maps";
  text: string;
}

/** a periodic full-cell map resampled around a set of atoms (see carve-grid.ts) */
export interface CarveTask {
  kind: "carve";
  grid: Held;
  atoms: CarveAtoms;
  options: CarveOptions;
}

export type ComputeTask = MetricTask | LocusTask | MapsTask | CarveTask;

export type ToWorker =
  | { type: "hold"; id: Held; value: AtomTable | MapGrid }
  | { type: "job"; job: number; task: ComputeTask };

export type FromWorker = { job: number; ok: true; result: unknown } | { job: number; ok: false; error: string };

export interface JobOutcome {
  result: MetricResolution | LocusScore | RawMaps | CarvedGrid;
  /** the buffers of the result that are handed over instead of copied */
  transfer: ArrayBuffer[];
}

export interface JobRunner {
  hold(id: Held, value: AtomTable | MapGrid): void;
  run(task: ComputeTask): Promise<JobOutcome>;
}

export function createJobRunner(): JobRunner {
  const held = new Map<Held, AtomTable | MapGrid>();
  const samplers = new Map<string, MapSampler>();

  const table = (id: Held): AtomTable => {
    const value = held.get(id);
    if (!value) throw new Error(`compute job names a table that was never sent (${id})`);
    return value as AtomTable;
  };
  const tables = (ids: Held[] | null): AtomTable[] | undefined => (ids ? ids.map(table) : undefined);
  const grid = (id: Held): MapGrid => {
    const value = held.get(id);
    if (!value) throw new Error(`compute job names a map that was never sent (${id})`);
    return value as MapGrid;
  };
  const sampler = (ref: HeldSampler | null): MapSampler | null => {
    if (!ref) return null;
    const key = `${ref.grid}|${ref.relative}`;
    let sample = samplers.get(key);
    if (!sample) {
      sample = gridSampler(grid(ref.grid), { relative: ref.relative });
      samplers.set(key, sample);
    }
    return sample;
  };

  return {
    hold(id, value) {
      held.set(id, value);
    },
    async run(task) {
      switch (task.kind) {
        case "locus": {
          const sample = sampler(task.sample) as MapSampler;
          const models = task.models.map((model) => ({ ...model, states: model.states.map(table) }));
          return { result: scoreSelection(task.selection, models, sample, task.resolution), transfer: [] };
        }
        case "maps": {
          const { mapsFromStructureFactors } = await import("../molstar/raw-map");
          const maps = await mapsFromStructureFactors(task.text);
          const transfer: ArrayBuffer[] = [];
          for (const map of [maps.twoFoFc, maps.foFc]) if (map) transfer.push(map.data.buffer as ArrayBuffer);
          return { result: maps, transfer };
        }
        case "carve": {
          const carved = carveGrid(grid(task.grid), task.atoms, task.options);
          return { result: carved, transfer: [carved.data.buffer as ArrayBuffer] };
        }
        case "metric": {
          const sources: MetricSources = {
            table: table(task.table),
            reference: task.reference === null ? null : table(task.reference),
            members: tables(task.members),
            referenceMembers: tables(task.referenceMembers),
            maps: { twoFoFc: sampler(task.twoFoFc), foFc: sampler(task.foFc) },
            resolution: task.resolution,
            symmetryOperators: task.symmetryOperators,
          };
          return { result: resolveMetric(task.metricId, sources), transfer: [] };
        }
      }
    },
  };
}
