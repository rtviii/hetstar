import {
  combineDerived,
  DERIVED_METRICS,
  metricNeeds,
  resolveMetric,
  STORED_METRICS,
  type MapSampler,
  type MetricSources,
  type StoredMetricId,
  type SymmetryOperator,
  type Track,
} from "@dynamic-pdb/hetkit/metrics";
import type { AtomTable } from "@dynamic-pdb/hetkit/model";
import { METRIC_UI, type MetricId } from "../../components/compare/metrics";
import type { ComputeWorker } from "./compute-worker";

// "Metric X of model M, optionally against reference R": the one place the lanes, the
// density paint and the switchboard boxes get their tracks from. A metric comes from one
// of four producers: the main view (what only it can compute), hetkit (computed from the
// model's atoms and the entry's maps), a comparison of one hetkit metric across models
// (against the reference, or across the compared models), or the catalogue's stored
// residue data. The costly metrics (METRIC_UI's onRequest) are never computed by a lookup:
// `compute` runs them when the user asks, and they are kept until erased or until the
// inputs they were computed from are replaced.

export type StoredTracks = Partial<Record<StoredMetricId, Track>>;

export interface ModelInputs {
  modelId: string;
  /** the model's atoms; the frame on screen for an ensemble in the main view */
  table: AtomTable;
  /** null for single-model files; `key` changes when the member tables would */
  ensemble: { count: number; key: unknown; tables(): readonly AtomTable[] } | null;
  /** the transforms onto the model's symmetry copies in the entry's crystal; null when no
   * file of the entry states the cell and space group. The list keeps its identity. */
  symmetry?: readonly SymmetryOperator[] | null;
  /** stored residue data as tracks: undefined while it is on its way, null when the model has none */
  stored: StoredTracks | null | undefined;
  /** metrics only the main view produces for this model: the track, or why it is not there yet */
  local?: Partial<Record<MetricId, Track | string>>;
  /** metrics not offered for this model, each with the reason shown in its place */
  withheld?: Partial<Record<MetricId, string>>;
}

export interface MapSamplers {
  twoFoFc: MapSampler | null;
  foFc: MapSampler | null;
}

/** what a metric of one model may be compared with */
export interface MetricContext {
  /** the model pair metrics compare against; null when there is none (or the model is it) */
  reference: ModelInputs | null;
  /** the loaded models being compared with one another, the model itself included or not */
  compared: readonly ModelInputs[];
  maps: MapSamplers;
  /** resolution limit of the entry's data in A; null when the entry does not state it */
  resolution: number | null;
}

/** a track, or the reason the metric is unavailable */
export type MetricOutcome = Track | string;

export interface MetricEngine {
  /** null when the metric can be produced; computes nothing. An on-request metric that has
   * not been computed is unavailable for the reason NOT_COMPUTED. */
  unavailable(id: MetricId, model: ModelInputs, context: MetricContext): string | null;
  resolve(id: MetricId, model: ModelInputs, context: MetricContext): MetricOutcome;
  /** why the metric cannot be computed for the model at all; null when it can */
  blocked(id: MetricId, model: ModelInputs, context: MetricContext): string | null;
  /** computes an on-request metric, replacing what was kept once it is there; with a
   * compute worker the thread that asks stays free meanwhile */
  compute(id: MetricId, model: ModelInputs, context: MetricContext): Promise<MetricOutcome>;
  erase(id: MetricId, modelId: string): void;
}

export const NOT_COMPUTED = "not computed yet (compute it in the density panel)";

const NO_REFERENCE = "needs a reference model";
const NOTHING_TO_COMPARE = "needs another model to compare with";

function samplerFor(id: MetricId, maps: MapSamplers): MapSampler | null {
  const map = metricNeeds(id)?.map;
  if (!map) return null;
  return map === "fofc" ? maps.foFc : maps.twoFoFc;
}

function othersCompared(model: ModelInputs, context: MetricContext): ModelInputs[] {
  return context.compared.filter((other) => other.modelId !== model.modelId);
}

function blocked(id: MetricId, model: ModelInputs, context: MetricContext): string | null {
  const withheld = model.withheld?.[id];
  if (withheld) return withheld;
  if (STORED_METRICS.has(id)) {
    if (model.stored === undefined) return "loading stored data";
    return model.stored?.[id as StoredMetricId] ? null : "no stored data for this model";
  }
  const derived = DERIVED_METRICS.get(id);
  if (derived) {
    const base = derived.of as MetricId;
    const own = blocked(base, model, context);
    if (own) return own;
    if (derived.combine === "delta") {
      if (!context.reference) return NO_REFERENCE;
      return blocked(base, context.reference, context);
    }
    return othersCompared(model, context).some((other) => !blocked(base, other, context)) ? null : NOTHING_TO_COMPARE;
  }
  const needs = metricNeeds(id);
  if (!needs) {
    const local = model.local?.[id];
    if (local === undefined) return "main view only";
    return typeof local === "string" ? local : null;
  }
  if (needs.reference && !context.reference) return NO_REFERENCE;
  const referenceWithheld = needs.reference ? context.reference?.withheld?.[id] : undefined;
  if (referenceWithheld) return `reference model: ${referenceWithheld}`;
  if (needs.ensemble && (model.ensemble?.count ?? 0) < 2) return "needs a multi-model ensemble";
  if (needs.map && !samplerFor(id, context.maps)) return "enables with the density";
  return null;
}

/** what a hetkit metric of one model is computed from, and how */
interface Computation {
  cacheKey: string;
  /** the track is kept while these are the same objects */
  inputs: readonly unknown[];
  /** what hetkit computes it from (gathers an ensemble's member tables: not free) */
  sources(): MetricSources;
  run(): Track | null;
}

function computationOf(id: MetricId, model: ModelInputs, context: MetricContext): Computation | null {
  const needs = metricNeeds(id);
  if (!needs) return null;
  const overMembers = needs.ensemble || (needs.states && !!model.ensemble);
  const reference = needs.reference ? context.reference : null;
  const referenceOverMembers = needs.states && !!reference?.ensemble;
  const sampler = samplerFor(id, context.maps);
  const sources = (): MetricSources => ({
    table: model.table,
    reference: reference?.table ?? null,
    members: overMembers ? model.ensemble?.tables() : undefined,
    referenceMembers: referenceOverMembers ? reference?.ensemble?.tables() : undefined,
    // the one map the metric samples: a worker is sent every map it is handed
    maps: needs.map === "fofc" ? { foFc: sampler } : needs.map ? { twoFoFc: sampler } : undefined,
    resolution: context.resolution,
    symmetryOperators: model.symmetry ?? null,
  });
  return {
    cacheKey: `${model.modelId}|${id}|${reference?.modelId ?? ""}`,
    inputs: [
      overMembers ? model.ensemble?.key : model.table,
      reference ? (referenceOverMembers ? reference.ensemble?.key : reference.table) : null,
      sampler,
      model.symmetry ?? null,
    ],
    sources,
    run: () => {
      const resolved = resolveMetric(id, sources());
      return "track" in resolved ? resolved.track : null;
    },
  };
}

/** `worker`: where the metrics that are computed on request run. Without one they are
 * computed in place, on the thread that asks. */
export function createMetricEngine(worker?: ComputeWorker): MetricEngine {
  // computed tracks, kept while the inputs they were computed from are the same objects
  const cache = new Map<string, { inputs: readonly unknown[]; track: Track }>();
  const kept = (key: string, inputs: readonly unknown[]): Track | null => {
    const hit = cache.get(key);
    return hit && hit.inputs.length === inputs.length && hit.inputs.every((input, i) => input === inputs[i]) ? hit.track : null;
  };
  const cached = (key: string, inputs: readonly unknown[], compute: () => Track | null): MetricOutcome => {
    const hit = kept(key, inputs);
    if (hit) return hit;
    const track = compute();
    if (!track) return "unavailable";
    cache.set(key, { inputs, track });
    return track;
  };

  const unavailable = (id: MetricId, model: ModelInputs, context: MetricContext): string | null => {
    const reason = blocked(id, model, context);
    if (reason || !METRIC_UI[id].onRequest) return reason;
    const computation = computationOf(id, model, context);
    return computation && kept(computation.cacheKey, computation.inputs) ? null : NOT_COMPUTED;
  };

  const resolve = (id: MetricId, model: ModelInputs, context: MetricContext): MetricOutcome => {
    const reason = blocked(id, model, context);
    if (reason) return reason;
    if (STORED_METRICS.has(id)) return model.stored?.[id as StoredMetricId] ?? "no stored data for this model";

    const derived = DERIVED_METRICS.get(id);
    if (derived) {
      const base = derived.of as MetricId;
      const own = resolve(base, model, context);
      if (typeof own === "string") return own;
      const others: Track[] = [];
      const against = derived.combine === "delta" ? (context.reference ? [context.reference] : []) : othersCompared(model, context);
      for (const other of against) {
        const track = resolve(base, other, context);
        if (typeof track !== "string") others.push(track);
      }
      return cached(`${model.modelId}|${id}`, [own, ...others], () => combineDerived(derived, own, others));
    }

    const computation = computationOf(id, model, context);
    if (!computation) return model.local?.[id] ?? "main view only";
    if (METRIC_UI[id].onRequest) return kept(computation.cacheKey, computation.inputs) ?? NOT_COMPUTED;
    return cached(computation.cacheKey, computation.inputs, computation.run);
  };

  // the newest request per kept track: a score that comes back after it was erased, or
  // after it was asked for again, is dropped
  const requests = new Map<string, number>();
  let requestCount = 0;

  const compute = async (id: MetricId, model: ModelInputs, context: MetricContext): Promise<MetricOutcome> => {
    const reason = blocked(id, model, context);
    if (reason) return reason;
    const computation = computationOf(id, model, context);
    if (!computation) return "unavailable";
    const request = ++requestCount;
    requests.set(computation.cacheKey, request);
    let track: Track | null;
    if (worker) {
      const resolved = await worker.metric(id, computation.sources());
      track = "track" in resolved ? resolved.track : null;
    } else {
      track = computation.run();
    }
    if (requests.get(computation.cacheKey) !== request) return NOT_COMPUTED;
    requests.delete(computation.cacheKey);
    if (!track) return "unavailable";
    // kept under the inputs it was asked with: if the model or the map was replaced while
    // it was computed, a lookup with the new ones does not find it
    cache.set(computation.cacheKey, { inputs: computation.inputs, track });
    return track;
  };

  const erase = (id: MetricId, modelId: string) => {
    const prefix = `${modelId}|${id}|`;
    for (const key of [...cache.keys()]) if (key.startsWith(prefix)) cache.delete(key);
    for (const key of [...requests.keys()]) if (key.startsWith(prefix)) requests.delete(key);
  };

  return { unavailable, resolve, blocked, compute, erase };
}
