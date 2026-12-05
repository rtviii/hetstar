import { realSpaceCorrelationOfSelection } from "@dynamic-pdb/hetkit/metrics";
import { latticeOf, layerAt, maskPoints, pearson, states } from "../toy/bridge";
import { amplitudes, overallScale, type Complex } from "../toy/crystal";
import { coupledWorlds, independentWorlds, lab, worldModel, type Lab, type ToyAtom, type ToyModel, type World } from "../toy/lab";
import { distance, type Vec } from "../toy/serine";
import { atomCount, D, f2, f3, LEVEL, observedSigma, observedSurface, occupancies, PAIR_VIEW, residueQ, residueRscc, rFactors } from "./common";
import { COLORS, dash, modelLayers, pointLayer, STATE_COLOR, type Layer } from "./scene";
import type { FigureDef, PaneData } from "./types";

const position = (atom: ToyAtom): Vec => [atom.x, atom.y, atom.z];
const hydroxyl = (model: ToyModel, seq: number, alt?: string) =>
  model.frames[0].find((a) => a.name === "OG" && a.seq === seq && (alt === undefined || a.alt === alt))!;

/** dashes between the two hydroxyls of the pair, for each state both residues can be in together */
function couplingDashes(model: ToyModel): Layer[] {
  return ["A", "B"].map((state) => dash(position(hydroxyl(model, 1, state)), position(hydroxyl(model, 2, state)), STATE_COLOR[state]));
}

/** population of state A as the split model has it: the joints below are built on it, so
 * their marginals are the model's occupancies exactly */
const populationA = (L: Lab) => hydroxyl(L.models.multiconformer, 1, "A").occ;

// --- the five ways to write the pair down ---

const kinds: FigureDef = {
  title: "One crystal, written down five ways",
  columns: 3,
  build() {
    const L = lab("pair", D);
    const M = L.models;
    const surface = observedSurface(L, 0.16);
    const pA = populationA(L);
    const base = (model: ToyModel): PaneData["facts"] => [
      { label: "atoms written", value: `${atomCount(model)}` },
      { label: "free parameters", value: `${model.parameters}` },
      { label: "R-work / R-free", value: rFactors(L, model), tone: "accent" },
    ];
    return {
      view: PAIR_VIEW,
      panes: [
        {
          title: "what the crystal holds",
          subtitle: "two serines that switch together",
          scene: { layers: [...modelLayers(L.truth, { color: "state" }), ...couplingDashes(M.multiconformer)], surfaces: [surface] },
          facts: [
            { label: "both in A", value: "0.60" },
            { label: "both in B", value: "0.40" },
            { label: "one in A, one in B", value: "never (1.9 Å clash)" },
          ],
        },
        {
          title: "single conformer",
          subtitle: "one position per atom, B takes the rest",
          scene: { layers: modelLayers(M.single), surfaces: [surface] },
          facts: [...base(M.single)!, { label: "B of the hydroxyl", value: `${hydroxyl(M.single, 1).b.toFixed(0)} Å² (others ${M.single.frames[0][0].b.toFixed(0)})` }],
        },
        {
          title: "deposited, split side chain",
          subtitle: "altloc letters on the atoms that differ",
          scene: { layers: modelLayers(M.multiconformer, { color: "state" }), surfaces: [surface] },
          facts: [...base(M.multiconformer)!, { label: "occupancies", value: occupancies(M.multiconformer) }],
        },
        {
          title: "qFit multiconformer",
          subtitle: "the whole residue once per conformer",
          scene: { layers: modelLayers(M.qfit, { color: "state", fadeByOccupancy: true }), surfaces: [surface] },
          facts: [...base(M.qfit)!, { label: "occupancies", value: occupancies(M.qfit) }],
        },
        {
          title: M.ensemble.label,
          subtitle: "complete copies, each at occupancy 1",
          scene: { layers: modelLayers(M.ensemble, { alpha: 0.4 }), surfaces: [surface] },
          facts: [
            ...base(M.ensemble)!,
            { label: "members in A / in B", value: `${M.ensemble.frames.filter((frame) => frame.find((a) => a.name === "OG" && a.seq === 1)!.x < 0).length} / ${M.ensemble.frames.filter((frame) => frame.find((a) => a.name === "OG" && a.seq === 1)!.x >= 0).length}` },
          ],
        },
        {
          title: "hetcif",
          subtitle: "the split model's atoms, plus the joint",
          scene: { layers: [...modelLayers(M.hetcif, { color: "state" }), ...couplingDashes(M.hetcif)], surfaces: [surface] },
          facts: [
            { label: "atoms written", value: `${atomCount(M.hetcif)} (the same rows)` },
            { label: "variables", value: "2, in one component" },
            { label: "worlds", value: `AA ${pA.toFixed(2)}, BB ${(1 - pA).toFixed(2)}` },
            { label: "R-work / R-free", value: rFactors(L, M.hetcif), tone: "accent" },
          ],
        },
      ],
      legend: [
        { color: STATE_COLOR.A, label: "state A" },
        { color: STATE_COLOR.B, label: "state B" },
        { color: STATE_COLOR.C, label: "state C (qFit only)" },
        { color: COLORS.observed, label: "2Fo-Fc at 0.6 e/Å³", kind: "surface" },
        { color: STATE_COLOR.A, label: "hydroxyls 3.0 Å apart in the same state", kind: "dash" },
      ],
    };
  },
};

// --- R of each description ---

const ladder: FigureDef = {
  title: "R of each description of the pair",
  columns: 3,
  build() {
    const L = lab("pair", D);
    const M = L.models;
    const pA = populationA(L);
    const worlds = independentWorlds(pA);
    const best = worldModel(M.multiconformer, worlds[0], "ladder-AA");
    const clash = worldModel(M.multiconformer, worlds[1], "ladder-AB");
    const surface = observedSurface(L, 0.16);
    const pane = (title: string, subtitle: string, model: ToyModel, layers: Layer[]): PaneData => {
      const a = L.agreement(model);
      return {
        title,
        subtitle,
        scene: { layers, surfaces: [surface] },
        facts: [
          { label: "R-work", value: f3(a.rWork), tone: "accent" },
          { label: "R-free", value: f3(a.rFree) },
          { label: "CC-work / CC-free", value: `${f3(a.ccWork)} / ${f3(a.ccFree)}` },
        ],
      };
    };
    const scatter = (model: ToyModel) => {
      const calculated = amplitudes(L.structureFactors(model));
      const scale = overallScale(L.observed, calculated, L.free);
      const points: [number, number][] = [];
      for (let r = 0; r < L.refl.count; r++) if (!L.free[r]) points.push([scale * calculated[r], L.observed[r]]);
      return points;
    };
    return {
      view: PAIR_VIEW,
      panes: [
        pane("single conformer", "both residues in A", M.single, modelLayers(M.single)),
        pane("split side chain", "the mixture", M.multiconformer, modelLayers(M.multiconformer, { color: "state" })),
        pane("qFit multiconformer", "with the conformer nobody asked for", M.qfit, modelLayers(M.qfit, { color: "state", fadeByOccupancy: true })),
        pane(M.ensemble.label, "average over members", M.ensemble, modelLayers(M.ensemble, { alpha: 0.4 })),
        pane("most probable world", "split model collapsed to AA, occupancy 1", best, modelLayers(best, { color: "state" })),
        pane("a world that cannot exist", "collapsed to AB: the hydroxyls clash", clash, modelLayers(clash, { color: "state" })),
      ],
      charts: [
        {
          kind: "scatter",
          title: "Every working reflection: observed against calculated amplitude",
          xLabel: "k |Fc|",
          yLabel: "|Fo|",
          diagonal: true,
          series: [
            { label: "single conformer", color: COLORS.bad, points: scatter(M.single) },
            { label: "split side chain", color: COLORS.accent, points: scatter(M.multiconformer) },
          ],
        },
      ],
      legend: [
        { color: STATE_COLOR.A, label: "state A" },
        { color: STATE_COLOR.B, label: "state B" },
        { color: STATE_COLOR.C, label: "state C" },
      ],
      readout: [`${L.refl.count} reflections to ${D} Å, ${L.free.reduce((n, flag) => n + flag, 0)} of them held out.`],
    };
  },
};

// --- two joints with the same marginals ---

function averageOverWorlds(L: Lab, worlds: World[], factors: Map<string, Complex>): { mean: Complex; meanSquare: Float64Array } {
  const n = L.refl.count;
  const mean = { re: new Float64Array(n), im: new Float64Array(n) };
  const meanSquare = new Float64Array(n);
  for (const world of worlds) {
    const f = factors.get(world.states.join(""))!;
    for (let r = 0; r < n; r++) {
      mean.re[r] += world.probability * f.re[r];
      mean.im[r] += world.probability * f.im[r];
      meanSquare[r] += world.probability * (f.re[r] * f.re[r] + f.im[r] * f.im[r]);
    }
  }
  return { mean, meanSquare };
}

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
const entropy = (probabilities: number[]) => -probabilities.filter((p) => p > 0).reduce((sum, p) => sum + p * Math.log2(p), 0);

const joint: FigureDef = {
  title: "Two joints, one set of occupancies",
  build() {
    const L = lab("pair", D);
    const split = L.models.multiconformer;
    const pA = populationA(L);
    const coupled = coupledWorlds(pA);
    const independent = independentWorlds(pA);
    const models = new Map(independent.map((world) => [world.states.join(""), worldModel(split, world, `joint-${world.states.join("")}`)]));
    const factors = new Map([...models].map(([key, model]) => [key, L.structureFactors(model)]));
    const filed = L.structureFactors(split);
    const filedAmplitudes = amplitudes(filed);
    const meanAmplitude = filedAmplitudes.reduce((s, f) => s + f, 0) / filedAmplitudes.length;
    const summarize = (worlds: World[]) => {
      const { mean, meanSquare } = averageOverWorlds(L, worlds, factors);
      let largest = 0, bragg = 0;
      const variance = new Float64Array(L.refl.count);
      for (let r = 0; r < L.refl.count; r++) {
        largest = Math.max(largest, Math.hypot(mean.re[r] - filed.re[r], mean.im[r] - filed.im[r]));
        const b = mean.re[r] * mean.re[r] + mean.im[r] * mean.im[r];
        bragg += b;
        variance[r] = Math.max(0, meanSquare[r] - b);
      }
      const marginal = [pA, 1 - pA];
      const probabilities = worlds.map((world) => world.probability);
      return {
        largest: largest / meanAmplitude,
        // in units of the mean Bragg intensity, so that the two joints share a scale
        variance: Array.from(variance, (v) => v / (bragg / L.refl.count)),
        clash: worlds.filter((world) => world.clash).reduce((s, world) => s + world.probability, 0),
        entropy: entropy(probabilities),
        information: 2 * entropy(marginal) - entropy(probabilities),
      };
    };
    const c = summarize(coupled);
    const i = summarize(independent);
    const probabilityIn = (worlds: World[], key: string) => worlds.find((world) => world.states.join("") === key)?.probability ?? 0;
    return {
      view: PAIR_VIEW,
      panes: independent.map((world) => {
        const key = world.states.join("");
        const model = models.get(key)!;
        const first = position(hydroxyl(model, 1));
        const second = position(hydroxyl(model, 2));
        return {
          title: `world ${key}`,
          subtitle: world.clash ? "hydroxyls clash" : "hydroxyls hydrogen-bonded",
          scene: {
            layers: [...modelLayers(model, { color: "state" }), dash(first, second, world.clash ? COLORS.bad : COLORS.good)],
            surfaces: [observedSurface(L, 0.14)],
          },
          facts: [
            { label: "O to O", value: `${f2(distance(first, second))} Å`, tone: world.clash ? ("bad" as const) : ("good" as const) },
            { label: "p, coupled joint", value: f2(probabilityIn(coupled, key)) },
            { label: "p, independent reading", value: f2(probabilityIn(independent, key)) },
            { label: "R-work of this world alone", value: f3(L.agreement(model).rWork) },
          ],
        };
      }),
      table: {
        head: ["", "coupled joint (AA, BB)", "independent reading"],
        rows: [
          ["occupancy of A, each residue", pA.toFixed(2), pA.toFixed(2)],
          ["largest |F(average over worlds) - F(split model)| / mean |F|", c.largest.toExponential(1), i.largest.toExponential(1)],
          ["R-work, RSCC, Q-score of the average", "the split model's", "the split model's"],
          ["probability on clashing worlds", c.clash.toFixed(2), i.clash.toFixed(2)],
          ["entropy of the joint, bits", c.entropy.toFixed(2), i.entropy.toFixed(2)],
          ["mutual information between the residues, bits", c.information.toFixed(2), i.information.toFixed(2)],
          ["variance of F across worlds, mean over reflections (mean Bragg intensity = 1)", mean(c.variance).toFixed(3), mean(i.variance).toFixed(3)],
          ["the same, largest single reflection", Math.max(...c.variance).toFixed(2), Math.max(...i.variance).toFixed(2)],
        ],
      },
      charts: [
        {
          kind: "scatter",
          title: `Variance of F across worlds, reflection by reflection (r = ${pearson(i.variance, c.variance).toFixed(2)})`,
          xLabel: "independent reading",
          yLabel: "coupled joint",
          diagonal: true,
          series: [{ label: `${L.refl.count} reflections; on the diagonal the two joints would scatter alike`, color: COLORS.accent, points: i.variance.map((v, r) => [v, c.variance[r]] as [number, number]) }],
        },
      ],
      legend: [
        { color: COLORS.good, label: "3.0 Å: a hydrogen bond", kind: "dash" },
        { color: COLORS.bad, label: "1.9 Å: a clash", kind: "dash" },
      ],
    };
  },
};

// --- the map is the average ---

const average: FigureDef = {
  title: "The map is the average over worlds",
  build() {
    const L = lab("pair", D);
    const split = L.models.multiconformer;
    const pA = populationA(L);
    const [aa, bb] = coupledWorlds(pA).map((world) => worldModel(split, world, `average-${world.states.join("")}`));
    const density = (model: ToyModel, color: number) => ({ map: L.map({ kind: "fc", model }), level: LEVEL, color, alpha: 0.3 });
    return {
      view: PAIR_VIEW,
      panes: [
        {
          title: "world AA",
          subtitle: `in ${pA.toFixed(2)} of the unit cells`,
          scene: { layers: modelLayers(aa, { color: "state" }), surfaces: [density(aa, STATE_COLOR.A)] },
          facts: [{ label: "its own density", value: "Fc of this world" }],
        },
        {
          title: "world BB",
          subtitle: `in ${(1 - pA).toFixed(2)} of the unit cells`,
          scene: { layers: modelLayers(bb, { color: "state" }), surfaces: [density(bb, STATE_COLOR.B)] },
          facts: [{ label: "its own density", value: "Fc of this world" }],
        },
        {
          title: "the weighted sum",
          subtitle: `${pA.toFixed(2)} AA + ${(1 - pA).toFixed(2)} BB`,
          scene: { layers: modelLayers(split, { color: "state" }), surfaces: [density(split, COLORS.calculated)] },
          facts: [{ label: "equals", value: "Fc of the split model" }],
        },
        {
          title: "the map",
          subtitle: "what the experiment returns",
          scene: { layers: modelLayers(split, { color: "state" }), surfaces: [observedSurface(L, 0.3)] },
          facts: [{ label: "RSCC of the split model", value: residueRscc(L, [split], "own").map(f3).join(" / ") }],
        },
      ],
      legend: [
        { color: STATE_COLOR.A, label: "density of world AA", kind: "surface" },
        { color: STATE_COLOR.B, label: "density of world BB", kind: "surface" },
        { color: COLORS.calculated, label: "their weighted sum", kind: "surface" },
        { color: COLORS.observed, label: "2Fo-Fc", kind: "surface" },
      ],
    };
  },
};

// --- scoring a variable, and its worlds ---

const variable: FigureDef = {
  title: "Scoring the variable instead of the residue",
  build() {
    const L = lab("pair", D);
    const split = L.models.hetcif;
    const sample = observedSigma(L);
    const pA = populationA(L);
    const worlds = independentWorlds(pA);
    const coupled = coupledWorlds(pA);
    const worldModels = worlds.map((world) => worldModel(split, world, `variable-${world.states.join("")}`));
    const scored = realSpaceCorrelationOfSelection([split, ...worldModels].map(states), sample, { resolution: D, select: () => true, mask: { of: 0 } });
    const lattice = latticeOf([split, ...worldModels], D);
    const maskOf = (seq: number | null) => layerAt(maskPoints(split, lattice, (a) => seq === null || a.seq === seq), lattice);
    const draw = (seq: number | null) => ({
      layers: [...modelLayers(split, { color: "state" }), pointLayer(maskOf(seq), () => COLORS.accent, { radius: 0.09 })],
      surfaces: [],
    });
    const perResidue = scored.residues[0].values;
    return {
      view: PAIR_VIEW,
      panes: [
        { title: "residue 1", subtitle: "scored alone", scene: draw(1), facts: [{ label: "RSCC", value: f3(perResidue[0]), tone: "accent" }, { label: "Q-score", value: f3(residueQ(L, split, sample)) }] },
        { title: "residue 2", subtitle: "scored alone", scene: draw(2), facts: [{ label: "RSCC", value: f3(perResidue[1]), tone: "accent" }] },
        {
          title: "the component",
          subtitle: "both variables, one region",
          scene: draw(null),
          facts: [
            { label: "RSCC", value: f3(scored.pooled[0].value), tone: "accent" },
            { label: "points", value: `${scored.pooled[0].points}` },
          ],
        },
      ],
      table: {
        head: ["world, drawn alone at occupancy 1", "p in the joint", "CC over the component's region", "CC by residue", "hydroxyls"],
        rows: worlds.map((world, w) => [
          world.states.join(""),
          (coupled.find((entry) => entry.states.join("") === world.states.join(""))?.probability ?? 0).toFixed(2),
          f3(scored.pooled[w + 1].value),
          `${f3(scored.residues[w + 1].values[0])} / ${f3(scored.residues[w + 1].values[1])}`,
          world.clash ? "1.9 Å, clash" : "3.0 Å",
        ]),
      },
      legend: [{ color: COLORS.accent, label: "the points scored (one lattice layer)" }],
      readout: [
        `The mixture scores ${f3(scored.pooled[0].value)} over the component's region. Collapsed to one world it scores ${worlds.map((world, w) => `${world.states.join("")} ${f3(scored.pooled[w + 1].value)}`).join(", ")}.`,
      ],
    };
  },
};

export const RECIPROCAL_FIGURES = {
  kinds,
  "r-ladder": ladder,
  joint,
  average,
  variable,
} satisfies Record<string, FigureDef>;
