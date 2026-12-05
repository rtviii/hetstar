import { mapSupportDelta, mapValueTracks } from "@dynamic-pdb/hetkit/metrics";
import { latticeOf, maskPoints, states } from "../toy/bridge";
import { mapSampler } from "../toy/crystal";
import { lab, type ToyModel } from "../toy/lab";
import { D, DIFFERENCE_LEVEL, f2, MONO_VIEW, observedSigma, observedSurface } from "./common";
import { COLORS, modelLayers } from "./scene";
import type { FigureDef } from "./types";

// --- Fo-Fc: sampled at the atoms, and where the density actually is ---

const fofc: FigureDef = {
  title: "Difference density, and where we sample it",
  build() {
    const L = lab("mono", D);
    const models = [L.models.single, L.models.multiconformer, L.models.qfit];
    const support = mapSupportDelta(states(L.models.multiconformer)[0], states(L.models.single)[0], observedSigma(L)).values[0];
    return {
      view: MONO_VIEW,
      panes: models.map((model: ToyModel) => {
        const map = L.map({ kind: "fofc", model });
        const sigma = mapSampler(map, { relative: true });
        const absolute = mapSampler(map);
        const atAtoms = mapValueTracks(states(model)[0], sigma, { idPrefix: "fofc" });
        // the extreme of the difference map over the residue's mask, and how far it is from an atom
        let extreme = { value: 0, distance: 0 };
        const atoms = model.frames[0];
        for (const p of maskPoints(model, latticeOf([model], D), () => true, 2.5)) {
          const value = absolute(p.x, p.y, p.z);
          if (Math.abs(value) <= Math.abs(extreme.value)) continue;
          extreme = { value, distance: Math.min(...atoms.map((a) => Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z))) };
        }
        return {
          title: model.label,
          scene: {
            layers: modelLayers(model, { color: "state", fadeByOccupancy: model.kind === "qfit" }),
            surfaces: [
              observedSurface(L, 0.1),
              { map, level: DIFFERENCE_LEVEL, color: COLORS.positive, alpha: 0.75 },
              { map, level: -DIFFERENCE_LEVEL, color: COLORS.negative, alpha: 0.75 },
            ],
          },
          facts: [
            { label: "Fo-Fc mean, at the atoms", value: `${f2(atAtoms.mean.values[0])} sigma` },
            { label: "Fo-Fc peak, at the atoms", value: `${f2(atAtoms.peak.values[0])} sigma` },
            {
              label: "largest within 2.5 Å of the residue",
              value: `${extreme.value > 0 ? "+" : ""}${f2(extreme.value)} e/Å³ (${f2(extreme.value / map.sigma)} sigma)`,
              tone: Math.abs(extreme.value) > DIFFERENCE_LEVEL ? ("bad" as const) : undefined,
            },
            { label: "that far from the nearest atom", value: `${f2(extreme.distance)} Å` },
            ...(model.kind === "multiconformer" ? [{ label: "density support vs the single model", value: `${support > 0 ? "+" : ""}${f2(support)} sigma` }] : []),
          ],
        };
      }),
      legend: [
        { color: COLORS.positive, label: `Fo-Fc at +${DIFFERENCE_LEVEL} e/Å³: density the model lacks`, kind: "surface" },
        { color: COLORS.negative, label: `Fo-Fc at -${DIFFERENCE_LEVEL} e/Å³: density the model has too much of`, kind: "surface" },
        { color: COLORS.observed, label: "2Fo-Fc, faint", kind: "surface" },
      ],
    };
  },
};

export const DIFFERENCE_FIGURES = { fofc } satisfies Record<string, FigureDef>;
