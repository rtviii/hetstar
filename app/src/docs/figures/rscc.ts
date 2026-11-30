import {
  conformerSupport,
  realSpaceCorrelation,
  realSpaceCorrelationJoint,
  realSpaceCorrelationOfSelection,
  RSCC_DEFAULT_BLUR_FACTOR,
  RSCC_DELTA_MASK,
} from "@dynamic-pdb/hetkit/metrics";
import { correlate, latticeOf, layerAt, maskPoints, pearson, realSpaceR, regress, simulatedDensity, states } from "../toy/bridge";
import { mapSampler } from "../toy/crystal";
import { lab, variant, type ToyAtom, type ToyModel } from "../toy/lab";
import { D, f2, f3, LEVEL, MONO_VIEW, observedMap, observedSigma, observedSurface, occupancies, residueQ, residueRscc, SIDE_CHAIN_VIEW } from "./common";
import { COLORS, DENSITY_RAMP, modelLayers, pointLayer, ramp, rasterize, STATE_COLOR } from "./scene";
import type { FigureDef } from "./types";

const all = () => true;
const sideChain = (atom: ToyAtom) => atom.name === "CB" || atom.name === "OG";
const SIDE_CHAIN_NAMES = new Set(["CB", "OG"]);

const MASK_SHARED = 0x663be4;
const MASK_OWN = 0xc4b5f5;

// --- what the number is made of ---

const anatomy: FigureDef = {
  title: "What RSCC compares",
  options: {
    label: "model",
    choices: [
      { id: "multiconformer", label: "split side chain" },
      { id: "single", label: "single conformer" },
    ],
  },
  build(choice) {
    const L = lab("mono", D);
    const model = choice === "single" ? L.models.single : L.models.multiconformer;
    const lattice = latticeOf([model], D);
    const points = maskPoints(model, lattice, all);
    const section = layerAt(points, lattice);
    const observed = mapSampler(observedMap(L));
    const calculated = simulatedDensity(model, D);
    const over = correlate(points, observed, calculated);
    const hetkit = realSpaceCorrelation(states(model), observedSigma(L), { resolution: D }).values[0];
    const domain: [number, number] = [0, 2.3];
    const faint = modelLayers(model, { color: { uniform: COLORS.ink }, ballRadius: 0.14, stickRadius: 0.06 });
    return {
      view: SIDE_CHAIN_VIEW,
      panes: [
        {
          title: "the map",
          subtitle: "2Fo-Fc, contoured",
          scene: { layers: modelLayers(model, { color: "state" }), surfaces: [observedSurface(L, 0.3)] },
          facts: [{ label: "phases", value: "the deposited (single) model" }],
        },
        {
          title: "the model's density",
          subtitle: "one Gaussian per atom",
          scene: {
            layers: modelLayers(model, { color: "state" }),
            surfaces: [{ map: rasterize(calculated, observedMap(L)), level: LEVEL, color: COLORS.calculated, alpha: 0.3 }],
          },
          facts: [{ label: "width", value: `B + ${RSCC_DEFAULT_BLUR_FACTOR} d² = B + ${(RSCC_DEFAULT_BLUR_FACTOR * D * D).toFixed(1)} Å²` }],
        },
        {
          title: "the mask, map values",
          subtitle: "one lattice layer",
          scene: {
            layers: [...faint, pointLayer(section, (i) => ramp(observed(section[i].x, section[i].y, section[i].z), domain, DENSITY_RAMP), { radius: 0.11 })],
            surfaces: [],
          },
          facts: [{ label: "points in the mask", value: `${points.length}` }],
        },
        {
          title: "the mask, model values",
          subtitle: "the same layer",
          scene: {
            layers: [...faint, pointLayer(section, (i) => ramp(calculated(section[i].x, section[i].y, section[i].z), domain, DENSITY_RAMP), { radius: 0.11 })],
            surfaces: [],
          },
          facts: [{ label: "RSCC", value: f3(hetkit), tone: "accent" }],
        },
      ],
      charts: [
        {
          kind: "scatter",
          title: `Every mask point: map against model (r = ${f3(over.value)})`,
          xLabel: "model density, e/Å³",
          yLabel: "map, e/Å³",
          series: [{ label: `${points.length} lattice points`, color: COLORS.accent, points: over.calculated.map((c, i) => [c, over.observed[i]] as [number, number]) }],
        },
      ],
      legend: [
        { color: COLORS.observed, label: "map at 0.6 e/Å³", kind: "surface" },
        { color: COLORS.calculated, label: "simulated density at 0.6 e/Å³", kind: "surface" },
        { color: DENSITY_RAMP[3], label: "lattice point, darker = more density" },
        { color: STATE_COLOR.A, label: "state A" },
        { color: STATE_COLOR.B, label: "state B" },
      ],
      readout: [
        `hetkit scores this residue ${f3(hetkit)}; the correlation recomputed from the ${points.length} drawn points is ${f3(over.value)}.`,
      ],
    };
  },
};

// --- the mask grows with the model ---

const masks: FigureDef = {
  title: "Each model brings its own mask",
  build() {
    const L = lab("mono", D);
    const models = [L.models.single, L.models.multiconformer, L.models.qfit, L.models.ensemble];
    const lattice = latticeOf(models, D);
    const own = models.map((model) => maskPoints(model, lattice, all));
    const inAll = new Set(own[0].map((p) => p.key));
    for (const mask of own.slice(1)) {
      const keys = new Set(mask.map((p) => p.key));
      for (const key of inAll) if (!keys.has(key)) inAll.delete(key);
    }
    const byRule = {
      own: residueRscc(L, models, "own"),
      union: residueRscc(L, models, "union"),
      intersection: residueRscc(L, models, "intersection"),
    };
    return {
      view: MONO_VIEW,
      panes: models.map((model, m) => {
        const section = layerAt(own[m], lattice);
        return {
          title: model.label,
          scene: {
            layers: [
              ...modelLayers(model, { color: { uniform: COLORS.ink }, alpha: model.kind === "ensemble" ? 0.45 : 1, ballRadius: 0.16, stickRadius: 0.07 }),
              pointLayer(section, (i) => (inAll.has(section[i].key) ? MASK_SHARED : MASK_OWN), { radius: 0.1 }),
            ],
            surfaces: [],
          },
          facts: [
            { label: "points in its mask", value: `${own[m].length}`, tone: "accent" as const },
            { label: "RSCC, own mask", value: f3(byRule.own[m]) },
            { label: "RSCC, union of the four", value: f3(byRule.union[m]) },
            { label: "RSCC, intersection", value: f3(byRule.intersection[m]) },
          ],
        };
      }),
      legend: [
        { color: MASK_SHARED, label: `in every model's mask (${inAll.size} points)` },
        { color: MASK_OWN, label: "in this model's mask, not in all four" },
      ],
      readout: [
        `The same residue is scored over ${own.map((mask) => mask.length).join(", ")} points depending on the model. One lattice layer of each mask is drawn.`,
      ],
    };
  },
};

// --- rscc-delta and the locus: two unions ---

const rules: FigureDef = {
  title: "The shared mask of RSCC vs reference, and the other union",
  build() {
    const L = lab("mono", D);
    const reference = L.models.single;
    const model = L.models.ensemble;
    const everyone = [L.models.single, L.models.multiconformer, L.models.qfit, L.models.ensemble];
    const lattice = latticeOf(everyone, D);
    const maskReference = maskPoints(reference, lattice, all);
    const maskModel = maskPoints(model, lattice, all);
    const keysReference = new Set(maskReference.map((p) => p.key));
    const keysModel = new Set(maskModel.map((p) => p.key));
    const union = [...maskModel, ...maskReference.filter((p) => !keysModel.has(p.key))];
    const unionOfAll = new Map(everyone.flatMap((m) => maskPoints(m, lattice, all)).map((p) => [p.key, p]));
    const sample = observedSigma(L);
    const [ownModel, ownReference] = realSpaceCorrelationJoint([states(model), states(reference)], sample, { resolution: D, mask: "own" }).map((t) => t.values[0]);
    const [pairModel, pairReference] = realSpaceCorrelationJoint([states(model), states(reference)], sample, { resolution: D, mask: RSCC_DELTA_MASK }).map((t) => t.values[0]);
    const locus = realSpaceCorrelationOfSelection(everyone.map(states), sample, { resolution: D, select: () => true, mask: "union" });
    const locusReference = locus.pooled[0].value;
    const locusModel = locus.pooled[3].value;
    const coverColor = (key: string) => (keysModel.has(key) && keysReference.has(key) ? MASK_SHARED : keysModel.has(key) ? STATE_COLOR.B : STATE_COLOR.A);
    const sectionReference = layerAt(maskReference, lattice);
    const sectionModel = layerAt(maskModel, lattice);
    const sectionUnion = layerAt(union, lattice);
    const sectionAll = layerAt([...unionOfAll.values()], lattice);
    const small = { ballRadius: 0.16, stickRadius: 0.07 };
    return {
      view: MONO_VIEW,
      panes: [
        {
          title: "reference: single conformer",
          subtitle: "its own mask",
          scene: { layers: [...modelLayers(reference, { color: { uniform: COLORS.ink }, ...small }), pointLayer(sectionReference, () => STATE_COLOR.A, { radius: 0.1 })], surfaces: [] },
          facts: [
            { label: "points", value: `${maskReference.length}` },
            { label: "RSCC, own mask", value: f3(ownReference) },
          ],
        },
        {
          title: "model: ensemble",
          subtitle: "its own mask",
          scene: { layers: [...modelLayers(model, { color: { uniform: COLORS.ink }, alpha: 0.45, ...small }), pointLayer(sectionModel, () => STATE_COLOR.B, { radius: 0.1 })], surfaces: [] },
          facts: [
            { label: "points", value: `${maskModel.length}` },
            { label: "RSCC, own mask", value: f3(ownModel) },
            { label: "difference to the reference", value: (ownModel - ownReference).toFixed(3) },
          ],
        },
        {
          title: "union of the two",
          subtitle: "RSCC vs reference",
          scene: {
            layers: [...modelLayers(model, { color: { uniform: COLORS.ink }, alpha: 0.3, ...small }), pointLayer(sectionUnion, (i) => coverColor(sectionUnion[i].key), { radius: 0.1 })],
            surfaces: [],
          },
          facts: [
            { label: "points", value: `${union.length}` },
            { label: "ensemble / single", value: `${f3(pairModel)} / ${f3(pairReference)}` },
            { label: "RSCC vs reference", value: (pairModel - pairReference).toFixed(3), tone: "accent" },
          ],
        },
        {
          title: "union of all four loaded",
          subtitle: "RSCC of a locus",
          scene: {
            layers: [...modelLayers(model, { color: { uniform: COLORS.ink }, alpha: 0.3, ...small }), pointLayer(sectionAll, (i) => coverColor(sectionAll[i].key) === MASK_SHARED ? MASK_SHARED : keysModel.has(sectionAll[i].key) || keysReference.has(sectionAll[i].key) ? coverColor(sectionAll[i].key) : COLORS.faint, { radius: 0.1 })],
            surfaces: [],
          },
          facts: [
            { label: "points", value: `${locus.pooled[0].points}` },
            { label: "ensemble / single", value: `${f3(locusModel)} / ${f3(locusReference)}` },
            { label: "difference", value: (locusModel - locusReference).toFixed(3), tone: "accent" },
          ],
        },
      ],
      legend: [
        { color: STATE_COLOR.A, label: "covered by the single conformer only" },
        { color: STATE_COLOR.B, label: "covered by the ensemble only" },
        { color: MASK_SHARED, label: "covered by both" },
        { color: COLORS.faint, label: "covered only by a third model" },
      ],
      readout: [
        `The ensemble against the single conformer on this residue: ${(ownModel - ownReference).toFixed(3)} on own masks, ${(pairModel - pairReference).toFixed(3)} on the union of the two, ${(locusModel - locusReference).toFixed(3)} on the union of everything loaded.`,
      ],
    };
  },
};

// --- the unit of scoring ---

const unit: FigureDef = {
  title: "The residue is a blunt unit",
  build() {
    const L = lab("mono", D);
    const sample = observedSigma(L);
    const panes = [L.models.single, L.models.multiconformer].flatMap((model) => {
      const lattice = latticeOf([model], D);
      const whole = maskPoints(model, lattice, all);
      const side = maskPoints(model, lattice, sideChain);
      const residue = realSpaceCorrelation(states(model), sample, { resolution: D }).values[0];
      const locus = realSpaceCorrelationOfSelection([states(model)], sample, { resolution: D, select: () => SIDE_CHAIN_NAMES, mask: "own" }).pooled[0];
      const draw = (points: typeof whole) => {
        const section = layerAt(points, lattice);
        return { layers: [...modelLayers(model, { color: "state" }), pointLayer(section, () => MASK_SHARED, { radius: 0.09 })], surfaces: [] };
      };
      return [
        { title: model.label, subtitle: "whole residue", scene: draw(whole), facts: [{ label: "points", value: `${whole.length}` }, { label: "RSCC", value: f3(residue), tone: "accent" as const }] },
        { title: model.label, subtitle: "side chain only (CB, OG)", scene: draw(side), facts: [{ label: "points", value: `${locus.points}` }, { label: "RSCC", value: f3(locus.value), tone: "accent" as const }] },
      ];
    });
    return { view: MONO_VIEW, panes, legend: [{ color: MASK_SHARED, label: "the points scored (one lattice layer)" }] };
  },
};

// --- what each metric can and cannot see ---

export interface Variant {
  model: ToyModel;
  what: string;
}

export function variantsOf(base: ToyModel): Variant[] {
  return [
    { model: base, what: "as fitted" },
    {
      model: variant(base, "v-swapped", "occupancies swapped", (a) => (a.alt === "A" ? { ...a, occ: 0.2 } : a.alt === "B" ? { ...a, occ: 0.8 } : a)),
      what: "A 0.20, B 0.80",
    },
    { model: variant(base, "v-halved", "every occupancy halved", (a) => ({ ...a, occ: a.occ / 2 })), what: "all occupancies x 0.5" },
    { model: variant(base, "v-hot", "every B tripled", (a) => ({ ...a, b: a.b * 3 })), what: "all B x 3" },
    {
      model: variant(base, "v-shifted", "state B off its peak", (a) => (a.alt === "B" ? { ...a, x: a.x + 0.7 } : a)),
      what: "hydroxyl B moved 0.7 Å",
    },
  ];
}

const sees: FigureDef = {
  title: "What each score reacts to",
  build() {
    const L = lab("mono", D);
    const sample = observedSigma(L);
    const absolute = mapSampler(observedMap(L));
    const rows = variantsOf(L.models.multiconformer).map(({ model, what }) => {
      const points = maskPoints(model, latticeOf([model], D), all);
      const density = simulatedDensity(model, D);
      const over = correlate(points, absolute, density);
      return {
        model,
        what,
        density,
        rscc: realSpaceCorrelation(states(model), sample, { resolution: D }).values[0],
        rsr: realSpaceR(over.observed, over.calculated),
        q: residueQ(L, model, sample),
        r: L.agreement(model).rWork,
      };
    });
    const base = rows[0];
    const moved = (value: number, reference: number) => (Math.abs(value - reference) > 0.004 ? ("bad" as const) : undefined);
    return {
      view: SIDE_CHAIN_VIEW,
      columns: 5,
      panes: rows.map((row) => ({
        title: row.model === base.model ? "split side chain" : row.model.label,
        subtitle: row.what,
        scene: {
          layers: modelLayers(row.model, { color: "state" }),
          surfaces: [
            observedSurface(L, 0.18),
            { map: rasterize(row.density, observedMap(L)), level: LEVEL, color: COLORS.calculated, alpha: 1, wireframe: true },
          ],
        },
        facts: [
          { label: "RSCC", value: f3(row.rscc), tone: moved(row.rscc, base.rscc) },
          { label: "RSR", value: f3(row.rsr), tone: moved(row.rsr, base.rsr) },
          { label: "Q-score", value: f3(row.q), tone: moved(row.q, base.q) },
          { label: "R-work", value: f3(row.r), tone: moved(row.r, base.r) },
        ],
      })),
      legend: [
        { color: COLORS.observed, label: "map", kind: "surface" },
        { color: COLORS.calculated, label: "the model's simulated density (wire)", kind: "surface" },
        { color: COLORS.bad, label: "a value that moved from the fitted model's" },
      ],
    };
  },
};

// --- the Gaussian stand-in for Fc ---

const BLURS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12];
const RESOLUTION_COLORS: [number, number][] = [
  [1.0, 0x2a78c8],
  [1.5, 0x663be4],
  [2.0, 0xe58a1f],
  [3.0, 0xd9453b],
];

const gaussian: FigureDef = {
  title: "The simulated density against a real Fc map",
  build() {
    const L = lab("mono", D);
    const model = L.models.multiconformer;
    const points = maskPoints(model, latticeOf([model], D), all);
    const observed = mapSampler(observedMap(L));
    const simulated = simulatedDensity(model, D);
    const fcMap = L.map({ kind: "fc", model });
    const withSimulated = correlate(points, observed, simulated);
    const withFc = correlate(points, observed, mapSampler(fcMap));
    const series = RESOLUTION_COLORS.flatMap(([d, color]) => {
      const Ld = lab("mono", d);
      const md = Ld.models.multiconformer;
      const pts = maskPoints(md, latticeOf([md], d), all);
      const obs = mapSampler(observedMap(Ld));
      const fc = correlate(pts, obs, mapSampler(Ld.map({ kind: "fc", model: md }))).value;
      return [
        { label: `${d.toFixed(1)} Å`, color, points: BLURS.map((blur) => [blur, correlate(pts, obs, simulatedDensity(md, d, blur)).value] as [number, number]) },
        { label: `${d.toFixed(1)} Å, Fc map`, color, dashed: true, points: [[BLURS[0], fc], [BLURS[BLURS.length - 1], fc]] as [number, number][] },
      ];
    });
    const layers = modelLayers(model, { color: "state" });
    return {
      view: SIDE_CHAIN_VIEW,
      panes: [
        { title: "the map", subtitle: "data to 1.5 Å", scene: { layers, surfaces: [observedSurface(L, 0.3)] } },
        {
          title: "simulated density",
          subtitle: "Gaussians, blur 6 d²",
          scene: { layers, surfaces: [{ map: rasterize(simulated, observedMap(L)), level: LEVEL, color: COLORS.calculated, alpha: 0.3 }] },
          facts: [{ label: "RSCC with it", value: f3(withSimulated.value), tone: "accent" }],
        },
        {
          title: "Fc map",
          subtitle: "form factors, cut at 1.5 Å",
          scene: { layers, surfaces: [{ map: fcMap, level: LEVEL, color: COLORS.good, alpha: 0.3 }] },
          facts: [
            { label: "RSCC with it", value: f3(withFc.value), tone: "accent" },
            { label: "the two model densities", value: `r = ${f3(pearson(withSimulated.calculated, withFc.calculated))}` },
          ],
        },
      ],
      charts: [
        {
          kind: "lines",
          title: "RSCC of the split model against the blur factor",
          xLabel: "blur factor (blur = factor × d²)",
          yLabel: "RSCC",
          yDomain: [0.8, 1],
          series,
        },
      ],
      legend: [
        { color: COLORS.observed, label: "map", kind: "surface" },
        { color: COLORS.calculated, label: "what rscc.ts simulates", kind: "surface" },
        { color: COLORS.good, label: "Fc from the same atoms", kind: "surface" },
      ],
      readout: [
        `At 1.5 Å the Gaussian stand-in scores the split model ${f3(withSimulated.value)} where a band-limited Fc map scores it ${f3(withFc.value)}. Dashed lines in the chart are the Fc-map values; the solid curves peak near a blur factor of 6 to 7 at every resolution tried.`,
      ],
    };
  },
};

// --- which map ---

const phases: FigureDef = {
  title: "The same models against three maps",
  build() {
    const L = lab("mono", D);
    const single = L.models.single;
    const split = L.models.multiconformer;
    const a = split.frames[0].find((atom) => atom.alt === "A")!;
    const b = split.frames[0].find((atom) => atom.alt === "B")!;
    const maps = [
      { title: "true phases", subtitle: "no experiment has this map", map: L.map({ kind: "ideal" }) },
      { title: "phased by the single model", subtitle: "what the viewer loads", map: observedMap(L) },
      { title: "phased by the split model", subtitle: "a map per model", map: L.map({ kind: "2fofc", model: split }) },
    ];
    const rows = maps.map((entry) => {
      const absolute = mapSampler(entry.map);
      const [rsccSingle, rsccSplit] = residueRscc(L, [single, split], "own", mapSampler(entry.map, { relative: true }));
      return { ...entry, ratio: absolute(b.x, b.y, b.z) / absolute(a.x, a.y, a.z), rsccSingle, rsccSplit };
    });
    return {
      view: SIDE_CHAIN_VIEW,
      panes: rows.map((row) => ({
        title: row.title,
        subtitle: row.subtitle,
        scene: { layers: modelLayers(split, { color: "state" }), surfaces: [{ map: row.map, level: LEVEL, color: COLORS.observed, alpha: 0.3 }] },
        facts: [
          { label: "map at B over map at A", value: f2(row.ratio) },
          { label: "RSCC, single", value: f3(row.rsccSingle) },
          { label: "RSCC, split", value: f3(row.rsccSplit) },
          { label: "split minus single", value: (row.rsccSplit - row.rsccSingle).toFixed(3), tone: "accent" as const },
        ],
      })),
      legend: [{ color: COLORS.observed, label: "each box's own map at 0.6 e/Å³", kind: "surface" }],
    };
  },
};

// --- support of one state ---

const support: FigureDef = {
  title: "One state at a time",
  build() {
    const L = lab("mono", D);
    const base = L.models.qfit;
    const sample = observedSigma(L);
    const absolute = mapSampler(observedMap(L));
    const letters = ["A", "B", "C"];
    const alone = letters.map((letter) =>
      variant(base, `qfit-only-${letter}`, `state ${letter} alone`, (a) => (a.alt === letter ? { ...a, occ: 1 } : null)),
    );
    const region = realSpaceCorrelationJoint([base, ...alone].map(states), sample, { resolution: D, mask: { of: 0 } }).map((t) => t.values[0]);
    const exclusive = alone.map(
      (model) => realSpaceCorrelationOfSelection([states(model)], sample, { resolution: D, select: () => new Set(["OG"]), mask: "own" }).pooled[0].value,
    );
    const atAtoms = conformerSupport(states(base)[0], states(base)[0].residues[0].rows, sample);
    const lattice = latticeOf([base], D);
    const regionPoints = maskPoints(base, lattice, all);
    const section = layerAt(regionPoints, lattice);
    const regionLayer = pointLayer(section, () => COLORS.faint, { radius: 0.06 });
    // the map as a weighted sum of the states' densities, by least squares over the region
    const weights = regress(regionPoints, absolute, alone.map((model) => simulatedDensity(model, D)));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const loading = weights.map((weight) => weight / total);
    return {
      view: MONO_VIEW,
      panes: [
        {
          title: "as filed",
          subtitle: `the mixture: ${occupancies(base)}`,
          scene: { layers: [...modelLayers(base, { color: "state", fadeByOccupancy: true }), regionLayer], surfaces: [observedSurface(L)] },
          facts: [{ label: "CC over the region", value: f3(region[0]), tone: "accent" }],
        },
        ...alone.map((model, i) => {
          const hydroxyl = model.frames[0].find((a) => a.name === "OG")!;
          const filed = base.frames[0].find((a) => a.name === "OG" && a.alt === letters[i])!;
          return {
            title: `state ${letters[i]} alone`,
            subtitle: `filed at ${filed.occ.toFixed(2)}, drawn at 1`,
            scene: { layers: [...modelLayers(model, { color: "state" }), regionLayer], surfaces: [observedSurface(L)] },
            facts: [
              { label: "CC over the region", value: f3(region[i + 1]), tone: "accent" as const },
              { label: "CC at its hydroxyl", value: f3(exclusive[i]), tone: exclusive[i] < 0.6 ? ("bad" as const) : undefined },
              { label: "map at its hydroxyl", value: `${f2(absolute(hydroxyl.x, hydroxyl.y, hydroxyl.z))} e/Å³` },
              { label: "mean map at its atoms", value: `${f2(atAtoms.find((row) => row.alt === letters[i])?.mean ?? NaN)} sigma` },
              { label: "population by least squares", value: f2(loading[i]), tone: Math.abs(loading[i] - filed.occ) > 0.05 ? ("bad" as const) : ("good" as const) },
            ],
          };
        }),
      ],
      legend: [
        { color: COLORS.faint, label: "the region: the mask of the model as filed (one layer)" },
        { color: STATE_COLOR.A, label: "A" },
        { color: STATE_COLOR.B, label: "B" },
        { color: STATE_COLOR.C, label: "C, the conformer the crystal does not hold" },
      ],
      readout: [
        `As filed the residue scores ${f3(region[0])}. Each state drawn alone at full occupancy over the same region: A ${f3(region[1])}, B ${f3(region[2])}, C ${f3(region[3])}. The mean map value at each conformer's atoms, which is what the viewer's per-conformer readout reports, is ${atAtoms.filter((row) => row.alt).map((row) => `${row.alt} ${f2(row.mean)}`).join(", ")} sigma: the shared backbone positions swamp the difference.`,
        `Fitting the map over the region as a weighted sum of the three states' densities gives populations ${letters.map((letter, i) => `${letter} ${f2(loading[i])}`).join(", ")}, against ${occupancies(base)} in the file and 0.60, 0.40, 0 in the crystal.`,
      ],
    };
  },
};

export const RSCC_FIGURES = {
  "rscc-anatomy": anatomy,
  "rscc-masks": masks,
  "rscc-rules": rules,
  "rscc-unit": unit,
  sees,
  "rscc-gaussian": gaussian,
  "rscc-phases": phases,
  "rscc-support": support,
} satisfies Record<string, FigureDef>;
