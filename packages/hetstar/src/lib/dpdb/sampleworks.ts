import type { MetricId } from "../../components/compare/metrics";
import type { ManifestModel } from "./types";

/** A Sampleworks model, as the Dynamic PDB CLI uploads one. Nothing but its title says so
 * ("Sampleworks <run label>"): its model_type is "Single Conformer" and its purpose
 * "Refinement", like any other refined model. */
export function isSampleworksModel(model: Pick<ManifestModel, "title">): boolean {
  return /^sampleworks\b/i.test(model.title.trim());
}

const NO_WHOLE_MODEL_RSCC = "not shown for Sampleworks models: a whole-model RSCC is left out for them";

/** The whole-model RSCC tracks, which the viewer does not offer for a Sampleworks model
 * (Encoding GM, 2026-11-20). The RSCC of a locus is still computed for one. */
const WHOLE_MODEL_RSCC: readonly MetricId[] = ["rscc-computed", "rscc-delta"];

/** The metrics not offered for each model of an entry, each with the reason shown in its place;
 * models with none are left out. */
export function withheldMetrics(models: readonly ManifestModel[]): Map<string, Partial<Record<MetricId, string>>> {
  const withheld = new Map<string, Partial<Record<MetricId, string>>>();
  for (const model of models) {
    if (!isSampleworksModel(model)) continue;
    withheld.set(model.id, Object.fromEntries(WHOLE_MODEL_RSCC.map((id) => [id, NO_WHOLE_MODEL_RSCC])));
  }
  return withheld;
}
