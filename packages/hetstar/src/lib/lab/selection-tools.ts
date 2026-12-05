import type { Track } from "@dynamic-pdb/hetkit/metrics";
import { isHeavy, residueKey, type AtomTable, type SecondarySpan, type SequenceModel } from "@dynamic-pdb/hetkit/model";
import type { ResidueRange } from "../molstar/conformers";
import { rampColor } from "./color";
import { WATER_COMPS } from "./entries";
import { normalizeRanges, normalizeSelection, rangesContain, removeRange, type LabSelection } from "./selection";

// What the selection menu does to a selection besides acting on it: grow it (neighbours in
// space, the whole chain, the secondary-structure element), turn a metric into the colours
// its residues are painted with, and add it to or take it out of a locus. All of it is plain
// arithmetic on the atom table and the selection model; nothing here touches Mol*.

/** the selection plus every non-water residue with a heavy atom within `radius` of one of its heavy atoms */
export function withNeighbours(table: AtomTable, selection: LabSelection, radius: number): LabSelection {
  const atomNames = new Map<string, Set<string>>();
  for (const atom of selection.atoms) {
    const key = `${atom.chain}|${atom.seq}`;
    atomNames.set(key, (atomNames.get(key) ?? new Set()).add(atom.atom));
  }
  const xs: number[] = [];
  const ys: number[] = [];
  const zs: number[] = [];
  for (const residue of table.residues) {
    const whole = rangesContain(selection.ranges, residue.ref.chain, residue.ref.seq);
    const names = whole ? null : atomNames.get(`${residue.ref.chain}|${residue.ref.seq}`);
    if (!whole && !names) continue;
    for (const row of residue.rows) {
      if (!isHeavy(table, row) || (names && !names.has(table.atomName[row]))) continue;
      xs.push(table.x[row]);
      ys.push(table.y[row]);
      zs.push(table.z[row]);
    }
  }
  if (!xs.length) return selection;
  const limit = radius * radius;
  const added: ResidueRange[] = [];
  for (const residue of table.residues) {
    if (WATER_COMPS.has(residue.compId) || rangesContain(selection.ranges, residue.ref.chain, residue.ref.seq)) continue;
    let near = false;
    for (const row of residue.rows) {
      if (!isHeavy(table, row)) continue;
      const x = table.x[row], y = table.y[row], z = table.z[row];
      for (let i = 0; i < xs.length; i += 1) {
        const dx = x - xs[i], dy = y - ys[i], dz = z - zs[i];
        if (dx * dx + dy * dy + dz * dz <= limit) {
          near = true;
          break;
        }
      }
      if (near) break;
    }
    if (near) added.push({ chain: residue.ref.chain, from: residue.ref.seq, to: residue.ref.seq });
  }
  return normalizeSelection({ ranges: [...selection.ranges, ...added], atoms: selection.atoms });
}

/** every chain the ranges touch, from its first modelled residue to its last (waters left out) */
export function wholeChains(table: AtomTable, ranges: readonly ResidueRange[]): ResidueRange[] {
  const chains = new Set(ranges.map((range) => range.chain));
  const spans = new Map<string, ResidueRange>();
  for (const residue of table.residues) {
    const { chain, seq } = residue.ref;
    if (!chains.has(chain) || WATER_COMPS.has(residue.compId)) continue;
    const span = spans.get(chain);
    if (!span) spans.set(chain, { chain, from: seq, to: seq });
    else {
      span.from = Math.min(span.from, seq);
      span.to = Math.max(span.to, seq);
    }
  }
  return normalizeRanges([...spans.values()]);
}

/** the helices and strands the ranges touch, whole; null when they touch none */
export function wholeSecondaryElements(
  table: AtomTable,
  model: SequenceModel,
  secondaryByChain: ReadonlyMap<string, SecondarySpan[]>,
  ranges: readonly ResidueRange[],
): ResidueRange[] | null {
  const out: ResidueRange[] = [];
  const taken = new Set<string>();
  for (const residue of table.residues) {
    const { chain, seq } = residue.ref;
    if (!rangesContain(ranges, chain, seq)) continue;
    const sequence = model.byChain.get(chain);
    const position = sequence?.posByKey.get(residueKey(residue.ref));
    if (!sequence || position === undefined) continue;
    const span = secondaryByChain.get(chain)?.find((candidate) => position >= candidate.start && position <= candidate.end);
    if (!span || taken.has(`${chain}|${span.start}`)) continue;
    taken.add(`${chain}|${span.start}`);
    // the span is in sequence positions; its ends as author numbers, over whatever lies between
    const seqs = sequence.positions
      .slice(span.start - 1, span.end)
      .map((entry) => entry.ref?.seq)
      .filter((value): value is number => value !== undefined);
    if (seqs.length) out.push({ chain, from: Math.min(...seqs), to: Math.max(...seqs) });
  }
  return out.length ? normalizeRanges([...ranges, ...out]) : null;
}

const METRIC_PAINT_BINS = 12;

/** a metric's values over the ranges as a few colour layers: residues binned along the
 * metric's own ramp, one layer per bin that has any */
export function metricPaintLayers(
  track: Track,
  domain: [number, number],
  stops: number[],
  ranges: readonly ResidueRange[],
): { color: number; ranges: ResidueRange[] }[] {
  const span = domain[1] - domain[0];
  const bins = new Map<number, ResidueRange[]>();
  for (let i = 0; i < track.keys.length; i += 1) {
    const { chain, seq } = track.keys[i];
    const value = track.values[i];
    if (Number.isNaN(value) || !rangesContain(ranges, chain, seq)) continue;
    const t = span > 0 ? Math.min(1, Math.max(0, (value - domain[0]) / span)) : 0;
    const bin = Math.min(METRIC_PAINT_BINS - 1, Math.floor(t * METRIC_PAINT_BINS));
    bins.set(bin, [...(bins.get(bin) ?? []), { chain, from: seq, to: seq }]);
  }
  return [...bins].map(([bin, members]) => {
    const [r, g, b] = rampColor(stops, (bin + 0.5) / METRIC_PAINT_BINS);
    return { color: (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b), ranges: normalizeRanges(members) };
  });
}

export function unionSelection(a: LabSelection, b: LabSelection): LabSelection {
  return normalizeSelection({ ranges: [...a.ranges, ...b.ranges], atoms: [...a.atoms, ...b.atoms] });
}

/** `a` without what `b` selects: whole residues of b's ranges, single atoms of b's atoms */
export function subtractSelection(a: LabSelection, b: LabSelection): LabSelection {
  let ranges = a.ranges;
  for (const range of b.ranges) ranges = removeRange(ranges, range);
  const atoms = a.atoms.filter(
    (atom) =>
      !rangesContain(b.ranges, atom.chain, atom.seq) &&
      !b.atoms.some((other) => other.chain === atom.chain && other.seq === atom.seq && other.atom === atom.atom),
  );
  return normalizeSelection({ ranges, atoms });
}

/** some residue of `b` is in `a` */
export function selectionsOverlap(a: LabSelection, b: LabSelection): boolean {
  const inA = (chain: string, seq: number) =>
    rangesContain(a.ranges, chain, seq) || a.atoms.some((atom) => atom.chain === chain && atom.seq === seq);
  return (
    b.atoms.some((atom) => inA(atom.chain, atom.seq)) ||
    b.ranges.some(
      (range) =>
        a.ranges.some((other) => other.chain === range.chain && other.from <= range.to && other.to >= range.from) ||
        a.atoms.some((atom) => atom.chain === range.chain && atom.seq >= range.from && atom.seq <= range.to),
    )
  );
}
