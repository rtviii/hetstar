import {
  resolveMetric,
  samplerGrid,
  type MapGrid,
  type MapSampler,
  type MetricResolution,
  type MetricSources,
} from "@dynamic-pdb/hetkit/metrics";
import type { AtomTable } from "@dynamic-pdb/hetkit/model";
import type { RawMaps } from "../molstar/raw-map";
import { afterPaint } from "./after-paint";
import { carveGrid, type CarveAtoms, type CarvedGrid, type CarveOptions } from "./carve-grid";
import type { ComputeTask, FromWorker, Held, HeldSampler, ToWorker } from "./compute-jobs";
import { scoreSelection, type LocusModel, type LocusScore } from "./locus-score";
import type { LabSelection } from "./selection";

// The viewer's side of the compute worker (compute.worker.ts). A piece of work (a score, an
// entry's maps, a carve) is asked for with the same inputs it takes in place and comes back
// as a promise; the thread, what it has been sent, and what happens without one stay in here.
//
// The worker starts with the first score asked for. A table or a map grid is sent the first
// time a job needs it and named by number after that, so the map (tens of megabytes) is
// copied over once, not per score. One worker serves one entry: dispose() ends the thread
// and frees what it held.
//
// Where no worker can be had (the host's bundler does not build one, a content policy
// forbids it, the script fails to load), a score is computed in place after the next paint,
// as it was before there was a worker: slower to answer, same numbers. The same goes for a
// score over a sampler that was not built from a grid (gridSampler), which cannot cross.

export interface ComputeWorker {
  /** a registered metric of a model, as hetkit's resolveMetric answers it */
  metric(metricId: string, sources: MetricSources): Promise<MetricResolution>;
  /** the RSCC of a selection in several models over one shared mask (see scoreSelection) */
  locus(
    selection: LabSelection,
    models: readonly LocusModel[],
    sample: MapSampler,
    resolution: number,
  ): Promise<LocusScore>;
  /** an entry's maps from the text of its structure-factor CIF (see raw-map.ts). Null when
   * there is no worker to compute them on: the caller then goes through the plugin. */
  maps(text: string): Promise<RawMaps | null>;
  /** a periodic full-cell map resampled around a set of atoms (see carve-grid.ts) */
  carve(grid: MapGrid, atoms: CarveAtoms, options: CarveOptions): Promise<CarvedGrid>;
  /** end the thread and let go of what it held; a later call starts another */
  dispose(): void;
}

interface Waiting {
  resolve(result: unknown): void;
  reject(error: Error): void;
  /** the same score computed here */
  inPlace(): unknown;
}

export function createComputeWorker(): ComputeWorker {
  let worker: Worker | null = null;
  let unavailable = false;
  // what the running worker holds, by the object it was sent from
  let heldIds = new WeakMap<object, Held>();
  let nextHeld = 1;
  let nextJob = 1;
  const waiting = new Map<number, Waiting>();

  const computeInPlace = (job: Waiting) => {
    // after a paint, so the mark that says "computing" is on screen before the thread is busy
    afterPaint(() => {
      try {
        job.resolve(job.inPlace());
      } catch (e) {
        job.reject(e instanceof Error ? e : new Error(String(e)));
      }
    });
  };

  const stop = () => {
    worker?.terminate();
    worker = null;
    heldIds = new WeakMap();
  };

  // the worker cannot be used: whatever waits on it, and everything after, is computed here
  const giveUp = (reason: unknown) => {
    if (unavailable) return;
    unavailable = true;
    console.warn("hetstar: no compute worker, scores are computed on the main thread.", reason);
    stop();
    const jobs = [...waiting.values()];
    waiting.clear();
    jobs.forEach(computeInPlace);
  };

  const start = (): Worker | null => {
    if (worker || unavailable) return worker;
    try {
      worker = new Worker(new URL("./compute.worker.ts", import.meta.url), { type: "module" });
    } catch (e) {
      giveUp(e);
      return null;
    }
    worker.onmessage = (event: MessageEvent<FromWorker>) => {
      const reply = event.data;
      const job = waiting.get(reply.job);
      if (!job) return;
      waiting.delete(reply.job);
      if (reply.ok) job.resolve(reply.result);
      else job.reject(new Error(reply.error));
    };
    // a script that did not load, or a message that could not be read: a job's own failure
    // comes back as a reply, not here
    worker.onerror = (event) => giveUp(event.message || "the worker script failed");
    worker.onmessageerror = () => giveUp("a message to or from the worker could not be read");
    return worker;
  };

  const post = (to: Worker, message: ToWorker) => to.postMessage(message);

  const hold = (to: Worker, value: object): Held => {
    let id = heldIds.get(value);
    if (id === undefined) {
      id = nextHeld++;
      post(to, { type: "hold", id, value: value as AtomTable });
      heldIds.set(value, id);
    }
    return id;
  };

  /** null: this sampler reads no grid that could be sent */
  const holdSampler = (to: Worker, sample: MapSampler): HeldSampler | null => {
    const source = samplerGrid(sample);
    return source ? { grid: hold(to, source.grid), relative: source.relative } : null;
  };

  const submit = <T>(describe: (to: Worker) => ComputeTask | null, inPlace: () => T): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const job: Waiting = { resolve: resolve as (result: unknown) => void, reject, inPlace };
      const to = start();
      if (!to) {
        computeInPlace(job);
        return;
      }
      let task: ComputeTask | null;
      try {
        task = describe(to);
        if (task) {
          const id = nextJob++;
          post(to, { type: "job", job: id, task });
          waiting.set(id, job);
          return;
        }
      } catch (e) {
        // an input that cannot be copied to the worker
        console.warn("hetstar: a score could not be handed to the compute worker.", e);
      }
      computeInPlace(job);
    });

  return {
    metric(metricId, sources) {
      return submit(
        (to) => {
          const twoFoFc = sources.maps?.twoFoFc ? holdSampler(to, sources.maps.twoFoFc) : null;
          const foFc = sources.maps?.foFc ? holdSampler(to, sources.maps.foFc) : null;
          if ((sources.maps?.twoFoFc && !twoFoFc) || (sources.maps?.foFc && !foFc)) return null;
          return {
            kind: "metric",
            metricId,
            table: hold(to, sources.table),
            reference: sources.reference ? hold(to, sources.reference) : null,
            members: sources.members ? sources.members.map((table) => hold(to, table)) : null,
            referenceMembers: sources.referenceMembers ? sources.referenceMembers.map((table) => hold(to, table)) : null,
            twoFoFc,
            foFc,
            resolution: sources.resolution ?? null,
            symmetryOperators: sources.symmetryOperators ?? null,
          };
        },
        () => resolveMetric(metricId, sources),
      );
    },
    locus(selection, models, sample, resolution) {
      return submit(
        (to) => {
          const held = holdSampler(to, sample);
          if (!held) return null;
          return {
            kind: "locus",
            selection,
            models: models.map((model) => ({
              modelId: model.modelId,
              name: model.name,
              states: model.states.map((table) => hold(to, table)),
            })),
            sample: held,
            resolution,
          };
        },
        () => scoreSelection(selection, models, sample, resolution),
      );
    },
    maps(text) {
      // in place there is nothing to run: the caller has the plugin's own way to the maps
      return submit<RawMaps | null>(
        () => ({ kind: "maps", text }),
        () => null,
      );
    },
    carve(grid, atoms, options) {
      return submit(
        (to) => ({ kind: "carve", grid: hold(to, grid), atoms, options }),
        () => carveGrid(grid, atoms, options),
      );
    },
    dispose() {
      stop();
      const jobs = [...waiting.values()];
      waiting.clear();
      for (const job of jobs) {
        // named as an abort: nobody waits for this answer any more, so it is not a failure to make up for
        const gone = new Error("the compute worker was let go before the answer came back");
        gone.name = "AbortError";
        job.reject(gone);
      }
    },
  };
}
