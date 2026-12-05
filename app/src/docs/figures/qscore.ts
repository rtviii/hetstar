import { qScore, QSCORE_SIGMA } from "@dynamic-pdb/hetkit/metrics";
import { radialProfile, shellPoints, states } from "../toy/bridge";
import { mapSampler } from "../toy/crystal";
import { lab, type ToyAtom } from "../toy/lab";
import { D, f2, f3, MONO_VIEW, observedMap, observedSigma, observedSurface, residueQ, residueRscc, SIDE_CHAIN_VIEW } from "./common";
import { variantsOf } from "./rscc";
import { COLORS, modelLayers, pointLayer, ramp, SCORE_RAMP, STATE_COLOR } from "./scene";
import type { FigureDef, Series } from "./types";

const Q_DOMAIN: [number, number] = [0.2, 1];

// --- what a Q-score samples ---

const anatomy: FigureDef = {
  title: "What a Q-score samples around an atom",
  build() {
    const L = lab("mono", D);
    const model = L.models.multiconformer;
    const frame = model.frames[0];
    const sample = observedSigma(L);
    const absolute = mapSampler(observedMap(L));
    const scores = qScore(states(model), sample).atoms[0];
    const pick = (name: string, alt: string) => frame.findIndex((a) => a.name === name && a.alt === alt);
    const targets = [
      { index: pick("OG", "A"), title: "hydroxyl, state A", color: STATE_COLOR.A },
      { index: pick("OG", "B"), title: "hydroxyl, state B", color: STATE_COLOR.B },
      { index: pick("CB", ""), title: "CB, bonded on three sides", color: COLORS.ink },
    ];
    const profiles: Series[] = targets.map((target) => {
      const byRadius = new Map<number, number[]>();
      for (const p of radialProfile(frame, frame[target.index], absolute)) {
        const key = Math.round(p.radius * 10) / 10;
        byRadius.set(key, [...(byRadius.get(key) ?? []), p.value]);
      }
      return {
        label: target.title,
        color: target.color,
        dots: true,
        points: [...byRadius.entries()].sort((x, y) => x[0] - y[0]).map(([radius, values]) => [radius, values.reduce((s, v) => s + v, 0) / values.length] as [number, number]),
      };
    });
    const peak = profiles[0].points[0][1];
    const reference: Series = {
      label: `reference Gaussian, sigma ${QSCORE_SIGMA} Å (scaled to A's peak)`,
      color: COLORS.accent,
      dashed: true,
      points: Array.from({ length: 21 }, (_, i) => [i * 0.1, peak * Math.exp(-0.5 * ((i * 0.1) / QSCORE_SIGMA) ** 2)] as [number, number]),
    };
    return {
      view: SIDE_CHAIN_VIEW,
      panes: targets.map((target) => {
        const points = shellPoints(frame, frame[target.index], 2);
        const kept = points.filter((p) => p.kept).length;
        return {
          title: target.title,
          scene: {
            layers: [
              ...modelLayers(model, { color: "state" }),
              pointLayer(points.filter((p) => p.kept), () => COLORS.accent, { radius: 0.07 }),
              pointLayer(points.filter((p) => !p.kept), () => COLORS.faint, { radius: 0.07, alpha: 0.6 }),
            ],
            surfaces: [observedSurface(L, 0.14)],
          },
          facts: [
            { label: "Q of this atom", value: f3(scores[target.index]), tone: "accent" as const },
            { label: "first-try points kept", value: `${kept} of ${points.length}` },
          ],
        };
      }),
      charts: [
        {
          kind: "lines",
          title: "The map against distance from the atom",
          xLabel: "distance from the atom, Å",
          yLabel: "map, e/Å³ (mean over kept points)",
          series: [...profiles, reference],
        },
      ],
      legend: [
        { color: COLORS.accent, label: "sampled: no other atom nearer than 0.9 of the shell radius" },
        { color: COLORS.faint, label: "shadowed by a neighbour (every second shell drawn)" },
      ],
    };
  },
};

// --- by model kind ---

const kinds: FigureDef = {
  title: "Q-score by model kind, atom by atom",
  build() {
    const L = lab("mono", D);
    const sample = observedSigma(L);
    const models = [L.models.single, L.models.multiconformer, L.models.qfit, L.models.ensemble];
    return {
      view: MONO_VIEW,
      panes: models.map((model) => {
        const result = qScore(states(model), sample);
        const residue = result.track.values[0];
        let lowest: { atom: ToyAtom; q: number } | null = null;
        model.frames.forEach((frame, f) =>
          frame.forEach((atom, i) => {
            const q = result.atoms[f][i];
            if (!Number.isNaN(q) && (!lowest || q < lowest.q)) lowest = { atom, q };
          }),
        );
        const low = lowest as { atom: ToyAtom; q: number } | null;
        const memberMeans = result.atoms.map((values) => values.reduce((s, v) => s + v, 0) / values.length);
        return {
          title: model.label,
          scene: {
            layers: modelLayers(model, {
              color: { by: (_atom, f, i) => ramp(result.atoms[f][i], Q_DOMAIN, SCORE_RAMP) },
              alpha: model.kind === "ensemble" ? 0.55 : 1,
            }),
            surfaces: [observedSurface(L, 0.14)],
          },
          facts: [
            { label: "Q of the residue", value: f3(residue), tone: "accent" as const },
            { label: "lowest atom", value: low ? `${low.atom.name}${low.atom.alt ? ` (${low.atom.alt})` : ""} ${f2(low.q)}` : "n/a", tone: low && low.q < 0.6 ? ("bad" as const) : undefined },
            ...(model.kind === "ensemble"
              ? [{ label: "members, lowest to highest", value: `${f2(Math.min(...memberMeans))} to ${f2(Math.max(...memberMeans))}` }]
              : []),
          ],
        };
      }),
      legend: [
        { color: SCORE_RAMP[0], label: `Q ${Q_DOMAIN[0]} or lower` },
        { color: SCORE_RAMP[1], label: "Q 0.6" },
        { color: SCORE_RAMP[2], label: "Q 1" },
      ],
    };
  },
};

// --- what it reacts to (the variants of the RSCC page, read for Q) ---

const blind: FigureDef = {
  title: "Q-score and the parameters of a state",
  build() {
    const L = lab("mono", D);
    const sample = observedSigma(L);
    const rows = variantsOf(L.models.multiconformer).map(({ model, what }) => {
      const result = qScore(states(model), sample);
      const b = model.frames[0].findIndex((a) => a.alt === "B");
      return { model, what, result, residue: result.track.values[0], atomB: result.atoms[0][b], rscc: residueRscc(L, [model], "own", sample)[0] };
    });
    return {
      view: SIDE_CHAIN_VIEW,
      columns: 5,
      panes: rows.map((row, r) => ({
        title: r === 0 ? "split side chain" : row.model.label,
        subtitle: row.what,
        scene: {
          layers: modelLayers(row.model, { color: { by: (_atom, f, i) => ramp(row.result.atoms[f][i], Q_DOMAIN, SCORE_RAMP) } }),
          surfaces: [observedSurface(L, 0.18)],
        },
        facts: [
          { label: "Q of the residue", value: f3(row.residue), tone: Math.abs(row.residue - rows[0].residue) > 0.004 ? ("bad" as const) : undefined },
          { label: "Q of hydroxyl B", value: f3(row.atomB), tone: Math.abs(row.atomB - rows[0].atomB) > 0.004 ? ("bad" as const) : undefined },
          { label: "RSCC, for comparison", value: f3(row.rscc) },
        ],
      })),
      legend: [
        { color: SCORE_RAMP[0], label: `Q ${Q_DOMAIN[0]} or lower` },
        { color: SCORE_RAMP[2], label: "Q 1" },
        { color: COLORS.bad, label: "a value that moved from the fitted model's" },
      ],
    };
  },
};

// --- resolution ---

const SHOWN = [1.0, 1.5, 2.0, 3.0];
const CHARTED = [1.0, 1.25, 1.5, 2.0, 2.5, 3.0];

const resolution: FigureDef = {
  title: "The same residue at four resolutions",
  build() {
    const at = (d: number) => {
      const L = lab("mono", d);
      const sample = observedSigma(L);
      return {
        d,
        L,
        qSingle: residueQ(L, L.models.single, sample),
        qSplit: residueQ(L, L.models.multiconformer, sample),
        qEnsemble: residueQ(L, L.models.ensemble, sample),
        rsccSplit: residueRscc(L, [L.models.multiconformer], "own", sample)[0],
      };
    };
    const charted = CHARTED.map(at);
    const line = (label: string, color: number, value: (row: (typeof charted)[number]) => number, dashed = false): Series => ({
      label,
      color,
      dots: true,
      dashed,
      points: charted.map((row) => [row.d, value(row)] as [number, number]),
    });
    return {
      view: SIDE_CHAIN_VIEW,
      panes: SHOWN.map((d) => {
        const row = charted.find((entry) => entry.d === d)!;
        const map = observedMap(row.L);
        return {
          title: `${d.toFixed(1)} Å`,
          subtitle: `${row.L.refl.count} reflections`,
          scene: {
            layers: modelLayers(row.L.models.multiconformer, { color: "state" }),
            surfaces: [{ map, level: 0.28 * map.max, color: COLORS.observed, alpha: 0.3 }],
          },
          facts: [
            { label: "Q, split model", value: f3(row.qSplit), tone: "accent" as const },
            { label: "Q, single conformer", value: f3(row.qSingle) },
            { label: "RSCC, split model", value: f3(row.rsccSplit) },
          ],
        };
      }),
      charts: [
        {
          kind: "lines",
          title: "Scores of one residue against the resolution of the data",
          xLabel: "resolution limit, Å",
          yLabel: "score",
          series: [
            line("Q, split model", COLORS.accent, (row) => row.qSplit),
            line("Q, single conformer", STATE_COLOR.A, (row) => row.qSingle),
            line("Q, ensemble", STATE_COLOR.B, (row) => row.qEnsemble),
            line("RSCC, split model", COLORS.ink, (row) => row.rsccSplit, true),
          ],
        },
      ],
      legend: [{ color: COLORS.observed, label: "map, contoured at 0.28 of its peak", kind: "surface" }],
    };
  },
};

export const QSCORE_FIGURES = {
  "q-anatomy": anatomy,
  "q-kinds": kinds,
  "q-blind": blind,
  "q-resolution": resolution,
} satisfies Record<string, FigureDef>;
