import {
  agreement,
  amplitudes,
  assemble,
  gaussian,
  overallScale,
  patternSearch,
  prepare,
  reflections,
  seeded,
  structureFactors,
  synthesize,
  type Agreement,
  type Cell,
  type Complex,
  type GridMap,
  type Reflections,
  type ScatteringAtom,
} from "./crystal";
import { ARC, CHI_A, CHI_B, CHI_C, CORE_ATOMS, ELEMENT_OF, SERINES, type AtomName, type Vec } from "./serine";

// The toy experiment and the toy models of it. One "lab" is one crystal (one serine, or the
// pair of serines), its data (noisy amplitudes to a resolution limit, a held-out tenth) and
// the same molecule written down in each of the ways the viewer meets: a single conformer,
// a deposited model with a split side chain, a qFit-style multiconformer model, an ensemble,
// and a hetcif file. B-factors and occupancies of every model are fitted to the working-set
// amplitudes by least squares; coordinates are given, not refined.

/** what the toy crystal really holds: population of state A (state B has the rest) */
export const TRUE_POPULATION_A = 0.6;
const TRUE_B_CORE = 9;
const TRUE_B_HYDROXYL = 10;
/** each state is an arc of hydroxyl positions, not a point: weights at -ARC, 0, +ARC degrees */
const ARC_WEIGHTS = [0.25, 0.5, 0.25];

export const ENSEMBLE_MEMBERS = 12;
/** members with the pair in state A (the rest in B): 7 of 12, the nearest an ensemble of 12 gets to 0.6 */
const ENSEMBLE_IN_A = 7;
/** occupancy of the conformer the data do not ask for, in the qFit-style model */
export const SPURIOUS_OCCUPANCY = 0.1;

/** standard deviation of the error on an amplitude, as a fraction of the mean amplitude */
const NOISE = 0.08;
/** of the noise and of the held-out set. With coordinates given and two to four parameters
 * fitted, nothing here can be overfitted, so R-work and R-free differ by sampling only;
 * this seed is one where the held-out tenth does not come out easier than the rest. */
const SEED = 13;
const FREE_FRACTION = 0.1;

export const CELL: Cell = { a: 12, b: 18, c: 11, origin: [-6, -9, -6.5] };

export interface ToyAtom {
  seq: number;
  name: AtomName;
  element: "C" | "N" | "O";
  /** altloc label, "" when the atom is not split */
  alt: string;
  x: number;
  y: number;
  z: number;
  occ: number;
  b: number;
}

export type ModelKind = "truth" | "single" | "multiconformer" | "qfit" | "ensemble" | "hetcif";

export interface ToyModel {
  /** unique within a lab: the key of every cache */
  id: string;
  kind: ModelKind;
  label: string;
  /** one frame, or one per ensemble member */
  frames: ToyAtom[][];
  /** coordinates, B-factors and occupancies the description is free to set */
  parameters: number;
}

export type LabId = "mono" | "pair";

export type MapSpec =
  /** observed amplitudes with the true phases: the map no experiment has */
  | { kind: "ideal" }
  /** (2 Fo - Fc) or (Fo - Fc) with the phases of a model, or the model's own Fc */
  | { kind: "2fofc" | "fofc" | "fc"; model: ToyModel };

export interface Lab {
  id: LabId;
  residues: number[];
  dMin: number;
  cell: Cell;
  refl: Reflections;
  /** observed amplitudes: the truth's, with noise */
  observed: Float64Array;
  /** 1 for the held-out reflections */
  free: Uint8Array;
  truth: ToyModel;
  models: {
    single: ToyModel;
    multiconformer: ToyModel;
    qfit: ToyModel;
    ensemble: ToyModel;
    hetcif: ToyModel;
  };
  structureFactors(model: ToyModel): Complex;
  agreement(model: ToyModel): Agreement;
  map(spec: MapSpec): GridMap;
}

function atom(seq: number, name: AtomName, alt: string, at: Vec, occ: number, b: number): ToyAtom {
  return { seq, name, element: ELEMENT_OF[name], alt, x: at[0], y: at[1], z: at[2], occ, b };
}

function coreAtoms(seq: number, alt: string, occ: number, b: number, shift: Vec = [0, 0, 0]): ToyAtom[] {
  const serine = SERINES[seq - 1];
  return CORE_ATOMS.map((name) => {
    const p = serine.core[name];
    return atom(seq, name, alt, [p[0] + shift[0], p[1] + shift[1], p[2] + shift[2]], occ, b);
  });
}

const chiOf = (state: string) => (state === "A" ? CHI_A : state === "B" ? CHI_B : CHI_C);

export function scattering(model: ToyModel): ScatteringAtom[] {
  const share = 1 / model.frames.length;
  return model.frames.flatMap((frame) =>
    frame.map((a) => ({ element: a.element, x: a.x, y: a.y, z: a.z, weight: a.occ * share, b: a.b })),
  );
}

function truthModel(residues: number[]): ToyModel {
  const frame: ToyAtom[] = [];
  for (const seq of residues) {
    frame.push(...coreAtoms(seq, "", 1, TRUE_B_CORE));
    for (const state of ["A", "B"]) {
      const population = state === "A" ? TRUE_POPULATION_A : 1 - TRUE_POPULATION_A;
      ARC_WEIGHTS.forEach((weight, i) => {
        const chi = chiOf(state) + (i - 1) * ARC;
        frame.push(atom(seq, "OG", state, SERINES[seq - 1].og(chi), population * weight, TRUE_B_HYDROXYL));
      });
    }
  }
  return { id: "truth", kind: "truth", label: "what the crystal holds", frames: [frame], parameters: 0 };
}

// --- the five descriptions, each as a function of the parameters the toy refinement sets ---

interface Description {
  kind: Exclude<ModelKind, "truth" | "hetcif">;
  label: string;
  parameters: (residues: number) => number;
  start: number[];
  lower: number[];
  upper: number[];
  steps: number[];
  build: (residues: number[], p: number[]) => ToyAtom[][];
}

const B_RANGE = { lower: 2, upper: 80, step: 4 };

const DESCRIPTIONS: Description[] = [
  {
    kind: "single",
    label: "single conformer",
    // six atoms: x, y, z, B
    parameters: (n) => 24 * n,
    start: [12, 20],
    lower: [B_RANGE.lower, B_RANGE.lower],
    upper: [B_RANGE.upper, B_RANGE.upper],
    steps: [B_RANGE.step, B_RANGE.step],
    build: (residues, [bCore, bHydroxyl]) => [
      residues.flatMap((seq) => [
        ...coreAtoms(seq, "", 1, bCore),
        atom(seq, "OG", "", SERINES[seq - 1].og(CHI_A), 1, bHydroxyl),
      ]),
    ],
  },
  {
    kind: "multiconformer",
    label: "deposited, split side chain",
    // seven atom sites and one occupancy
    parameters: (n) => 29 * n,
    start: [12, 14, 14, 0.5],
    lower: [B_RANGE.lower, B_RANGE.lower, B_RANGE.lower, 0.02],
    upper: [B_RANGE.upper, B_RANGE.upper, B_RANGE.upper, 0.98],
    steps: [B_RANGE.step, B_RANGE.step, B_RANGE.step, 0.1],
    build: (residues, [bCore, bA, bB, occupancyA]) => [
      residues.flatMap((seq) => [
        ...coreAtoms(seq, "", 1, bCore),
        atom(seq, "OG", "A", SERINES[seq - 1].og(CHI_A), occupancyA, bA),
        atom(seq, "OG", "B", SERINES[seq - 1].og(CHI_B), 1 - occupancyA, bB),
      ]),
    ],
  },
  {
    kind: "qfit",
    label: "qFit multiconformer",
    // three whole copies of the residue and two occupancies
    parameters: (n) => 74 * n,
    start: [12, 14, 0.5],
    lower: [B_RANGE.lower, B_RANGE.lower, 0.02],
    upper: [B_RANGE.upper, B_RANGE.upper, 1 - SPURIOUS_OCCUPANCY - 0.02],
    steps: [B_RANGE.step, B_RANGE.step, 0.1],
    build: (residues, [bCore, bHydroxyl, occupancyA]) => {
      const occupancy: Record<string, number> = {
        A: occupancyA,
        B: 1 - SPURIOUS_OCCUPANCY - occupancyA,
        C: SPURIOUS_OCCUPANCY,
      };
      // qFit writes the whole residue once per conformer; the backbone copies differ a little
      const nudge: Record<string, Vec> = { A: [0, 0, 0], B: [0.07, -0.04, 0.05], C: [-0.05, 0.06, -0.06] };
      return [
        residues.flatMap((seq) =>
          ["A", "B", "C"].flatMap((state) => [
            ...coreAtoms(seq, state, occupancy[state], bCore, nudge[state]),
            atom(seq, "OG", state, SERINES[seq - 1].og(chiOf(state)), occupancy[state], bHydroxyl),
          ]),
        ),
      ];
    },
  },
  {
    kind: "ensemble",
    label: `ensemble, ${ENSEMBLE_MEMBERS} members`,
    // every member's coordinates, and one B for all
    parameters: (n) => ENSEMBLE_MEMBERS * 18 * n + 1,
    start: [8],
    lower: [1],
    upper: [B_RANGE.upper],
    steps: [B_RANGE.step],
    build: (residues, [b]) => {
      const random = seeded(7);
      const jitter = (): Vec => [0.16 * gaussian(random), 0.16 * gaussian(random), 0.16 * gaussian(random)];
      const members: ToyAtom[][] = [];
      for (let member = 0; member < ENSEMBLE_MEMBERS; member++) {
        // one state for the whole member: the pair moves together, as in the crystal
        const state = member < ENSEMBLE_IN_A ? "A" : "B";
        const frame: ToyAtom[] = [];
        for (const seq of residues) {
          const whole = jitter();
          for (const core of coreAtoms(seq, "", 1, b)) {
            const own = jitter();
            frame.push({ ...core, x: core.x + 0.5 * (whole[0] + own[0]), y: core.y + 0.5 * (whole[1] + own[1]), z: core.z + 0.5 * (whole[2] + own[2]) });
          }
          const chi = chiOf(state) + (2 * random() - 1) * 1.4 * ARC;
          const p = SERINES[seq - 1].og(chi);
          const own = jitter();
          frame.push(atom(seq, "OG", "", [p[0] + 0.5 * (whole[0] + own[0]), p[1] + 0.5 * (whole[1] + own[1]), p[2] + 0.5 * (whole[2] + own[2])], 1, b));
        }
        members.push(frame);
      }
      // members are written A first; deal them out so that neighbours in the file differ
      return members.map((_, i) => members[(i * 5) % ENSEMBLE_MEMBERS]);
    },
  },
];

const labs = new Map<string, Lab>();

/** The toy experiment on one serine ("mono") or on the pair, to a resolution limit in A. */
export function lab(id: LabId, dMin = 1.5): Lab {
  const key = `${id}@${dMin}`;
  const cached = labs.get(key);
  if (cached) return cached;

  const residues = id === "mono" ? [1] : [1, 2];
  const cell = CELL;
  const refl = reflections(cell, dMin);
  const truth = truthModel(residues);
  const truthF = structureFactors(scattering(truth), cell, refl);
  const truthAmplitudes = amplitudes(truthF);
  const random = seeded(SEED);
  const mean = truthAmplitudes.reduce((sum, f) => sum + f, 0) / refl.count;
  const observed = truthAmplitudes.map((f) => Math.abs(f + NOISE * mean * gaussian(random)));
  const free = new Uint8Array(refl.count);
  for (let r = 0; r < refl.count; r++) free[r] = random() < FREE_FRACTION ? 1 : 0;

  const factors = new Map<string, Complex>([["truth", truthF]]);
  const structureFactorsOf = (model: ToyModel): Complex => {
    let f = factors.get(model.id);
    if (!f) {
      f = structureFactors(scattering(model), cell, refl);
      factors.set(model.id, f);
    }
    return f;
  };

  const refine = (description: Description): ToyModel => {
    const share = (frames: ToyAtom[][]) => 1 / frames.length;
    const startFrames = description.build(residues, description.start);
    const prepared = prepare(
      startFrames.flat().map((a) => ({ element: a.element, x: a.x, y: a.y, z: a.z, weight: 1, b: 0 })),
      cell,
      refl,
    );
    const cost = (p: number[]) => {
      const frames = description.build(residues, p);
      const atoms = frames.flat();
      const f = assemble(prepared, atoms.map((a) => a.occ * share(frames)), atoms.map((a) => a.b));
      const calculated = amplitudes(f);
      const scale = overallScale(observed, calculated, free);
      let sum = 0;
      for (let r = 0; r < refl.count; r++) {
        if (free[r]) continue;
        const d = observed[r] - scale * calculated[r];
        sum += d * d;
      }
      return sum;
    };
    const fitted = patternSearch(description.start, description.lower, description.upper, description.steps, cost);
    return {
      id: description.kind,
      kind: description.kind,
      label: description.label,
      frames: description.build(residues, fitted),
      parameters: description.parameters(residues.length),
    };
  };

  const [single, multiconformer, qfit, ensemble] = DESCRIPTIONS.map(refine);
  // a hetcif file keeps the atoms of the model it was made from and adds the joint
  const hetcif: ToyModel = { ...multiconformer, id: "hetcif", kind: "hetcif", label: "hetcif" };

  const maps = new Map<string, GridMap>();
  const made: Lab = {
    id,
    residues,
    dMin,
    cell,
    refl,
    observed,
    free,
    truth,
    models: { single, multiconformer, qfit, ensemble, hetcif },
    structureFactors: structureFactorsOf,
    agreement: (model) => agreement(observed, amplitudes(structureFactorsOf(model)), free),
    map(spec) {
      const mapKey = spec.kind === "ideal" ? "ideal" : `${spec.kind}:${spec.model.id}`;
      let map = maps.get(mapKey);
      if (map) return map;
      const phased = spec.kind === "ideal" ? truthF : structureFactorsOf(spec.model);
      const calculated = amplitudes(phased);
      const scale = spec.kind === "ideal" ? 1 : overallScale(observed, calculated, free);
      const re = new Float64Array(refl.count);
      const im = new Float64Array(refl.count);
      for (let r = 0; r < refl.count; r++) {
        const fc = calculated[r];
        const amplitude =
          spec.kind === "ideal"
            ? observed[r]
            : spec.kind === "fc"
              ? fc
              : spec.kind === "2fofc"
                ? 2 * observed[r] - scale * fc
                : observed[r] - scale * fc;
        // a negative coefficient is a phase flipped by pi: keep the sign on the amplitude
        const unitRe = fc > 0 ? phased.re[r] / fc : 1;
        const unitIm = fc > 0 ? phased.im[r] / fc : 0;
        re[r] = amplitude * unitRe;
        im[r] = amplitude * unitIm;
      }
      map = synthesize({ re, im }, refl, cell);
      maps.set(mapKey, map);
      return map;
    },
  };
  labs.set(key, made);
  return made;
}

/** A variant of a model with a rule applied to every atom; `id` must be new within the lab. */
export function variant(model: ToyModel, id: string, label: string, change: (atom: ToyAtom) => ToyAtom | null): ToyModel {
  return {
    ...model,
    id,
    label,
    frames: model.frames.map((frame) => frame.map(change).filter((a): a is ToyAtom => a !== null)),
  };
}

// --- the joint over the pair: what a hetcif file adds to the atoms ---

export interface World {
  /** state of residue 1 and of residue 2 */
  states: [string, string];
  probability: number;
  /** the hydroxyls of the two residues are 1.9 A apart */
  clash: boolean;
}

/** The pair's states as the crystal has them: together in A or together in B. */
export function coupledWorlds(populationA: number): World[] {
  return [
    { states: ["A", "A"], probability: populationA, clash: false },
    { states: ["B", "B"], probability: 1 - populationA, clash: false },
  ];
}

/** The same marginals read with nothing said about the pair: every combination, independently. */
export function independentWorlds(populationA: number): World[] {
  const p = { A: populationA, B: 1 - populationA };
  return (["A", "B"] as const).flatMap((first) =>
    (["A", "B"] as const).map((second) => ({
      states: [first, second] as [string, string],
      probability: p[first] * p[second],
      clash: first !== second,
    })),
  );
}

/** One world of a split model as a full-occupancy model: of every split atom only the copy
 * whose label is the residue's state in this world, at occupancy 1. */
export function worldModel(model: ToyModel, world: World, id: string): ToyModel {
  return variant(model, id, `world ${world.states.join("")}`, (a) => {
    if (a.alt === "") return a;
    return a.alt === world.states[a.seq - 1] ? { ...a, occ: 1 } : null;
  });
}
