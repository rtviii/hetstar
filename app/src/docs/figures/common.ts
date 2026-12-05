import { qScore, realSpaceCorrelationJoint, type MapSampler, type MaskRule } from "@dynamic-pdb/hetkit/metrics";
import { states } from "../toy/bridge";
import { mapSampler, type GridMap } from "../toy/crystal";
import type { Lab, ToyModel } from "../toy/lab";
import { COLORS, FACE_ON, type Surface, type View } from "./scene";

// Shared by the figure definitions: the toy's resolution and contour levels, the views, and
// the calls into hetkit that most figures make.

/** resolution limit of the toy data, A */
export const D = 1.5;
/** contour of a 2Fo-Fc style map, e / A^3. The toy cell is mostly empty, so its sigma is
 * small; 0.6 e / A^3 is where a 1.5 sigma contour sits in a protein crystal at this resolution. */
export const LEVEL = 0.6;
/** contour of a difference map, e / A^3, positive and negative */
export const DIFFERENCE_LEVEL = 0.12;

export const MONO_VIEW: View = { center: [-0.3, -2.1, -0.5], radius: 4.1, ...FACE_ON };
export const SIDE_CHAIN_VIEW: View = { center: [0, -1.7, 0], radius: 3.4, ...FACE_ON };
export const PAIR_VIEW: View = { center: [0, 0, -0.5], radius: 5.7, ...FACE_ON };

/** The map the viewer has for an entry: 2Fo-Fc with the phases of the deposited model, which
 * in the toy is the single-conformer one. */
export function observedMap(lab: Lab): GridMap {
  return lab.map({ kind: "2fofc", model: lab.models.single });
}

/** in sigma units, as the viewer hands maps to hetkit */
export function observedSigma(lab: Lab): MapSampler {
  return mapSampler(observedMap(lab), { relative: true });
}

export function observedSurface(lab: Lab, alpha = 0.22): Surface {
  return { map: observedMap(lab), level: LEVEL, color: COLORS.observed, alpha };
}

/** computed RSCC of residue 1 for each model, scored together under one mask rule */
export function residueRscc(lab: Lab, models: readonly ToyModel[], rule: MaskRule, sample = observedSigma(lab)): number[] {
  return realSpaceCorrelationJoint(models.map(states), sample, { resolution: lab.dMin, mask: rule }).map((track) => track.values[0]);
}

/** Q-score of residue 1 */
export function residueQ(lab: Lab, model: ToyModel, sample = observedSigma(lab)): number {
  return qScore(states(model), sample).track.values[0];
}

export const f2 = (value: number) => (Number.isNaN(value) ? "n/a" : value.toFixed(2));
export const f3 = (value: number) => (Number.isNaN(value) ? "n/a" : value.toFixed(3));

/** "A 0.59, B 0.41": the occupancies of residue 1's hydroxyl copies */
export function occupancies(model: ToyModel): string {
  return model.frames[0]
    .filter((a) => a.seq === 1 && a.name === "OG" && a.alt)
    .map((a) => `${a.alt} ${a.occ.toFixed(2)}`)
    .join(", ");
}

export const atomCount = (model: ToyModel) => model.frames.reduce((sum, frame) => sum + frame.length, 0);

export function rFactors(lab: Lab, model: ToyModel): string {
  const a = lab.agreement(model);
  return `${a.rWork.toFixed(3)} / ${a.rFree.toFixed(3)}`;
}
