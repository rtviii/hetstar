import { OrderedSet } from "molstar/lib/mol-data/int";
import { type Structure, StructureElement, Unit } from "molstar/lib/mol-model/structure";

// Author-keyed loci without MolScript. A compiled atomGroups query walks every residue of
// the structure per group, and the lab asks for residues at pointer rate (hover) and for
// hundreds of altloc groups at once (the collapse). Here each structure is walked once, into
// a map from `chain|auth_seq` to where that residue's atoms sit in their unit; every lookup
// after that touches only the atoms it names. Insertion codes are not told apart, as in the
// expressions these replace: the copies of a number share its key.

interface Span {
  /** index into structure.units */
  unit: number;
  /** [start, end) in the unit's element list */
  start: number;
  end: number;
}

const indexes = new WeakMap<Structure, Map<string, Span[]>>();

function residueSpans(structure: Structure): Map<string, Span[]> {
  const cached = indexes.get(structure);
  if (cached) return cached;
  const index = new Map<string, Span[]>();
  for (let u = 0; u < structure.units.length; u += 1) {
    const unit = structure.units[u];
    if (!Unit.isAtomic(unit)) continue;
    const { chains, residues } = unit.model.atomicHierarchy;
    const { elements, residueIndex, chainIndex } = unit;
    let start = 0;
    for (let i = 1; i <= elements.length; i += 1) {
      if (i < elements.length && residueIndex[elements[i]] === residueIndex[elements[start]]) continue;
      const first = elements[start];
      const key = `${chains.auth_asym_id.value(chainIndex[first])}|${residues.auth_seq_id.value(residueIndex[first])}`;
      const spans = index.get(key);
      if (spans) spans.push({ unit: u, start, end: i });
      else index.set(key, [{ unit: u, start, end: i }]);
      start = i;
    }
  }
  indexes.set(structure, index);
  return index;
}

/** unit-element indices gathered per unit, turned into one loci */
class Collector {
  private byUnit = new Map<number, Set<number>>();
  constructor(private structure: Structure) {}

  add(unit: number, index: number): void {
    let set = this.byUnit.get(unit);
    if (!set) this.byUnit.set(unit, (set = new Set()));
    set.add(index);
  }

  addSpan(span: Span): void {
    for (let i = span.start; i < span.end; i += 1) this.add(span.unit, i);
  }

  loci(): StructureElement.Loci | null {
    const elements: StructureElement.Loci["elements"][0][] = [];
    // in unit order whatever order the atoms were named in: the same atoms always make the
    // same loci, which Mol* compares element by element to tell a change from none
    for (const u of [...this.byUnit.keys()].sort((a, b) => a - b)) {
      const set = this.byUnit.get(u) as Set<number>;
      const sorted = Int32Array.from(set).sort();
      elements.push({
        unit: this.structure.units[u],
        indices: OrderedSet.ofSortedArray(sorted as unknown as StructureElement.UnitIndex[]),
      });
    }
    return elements.length ? StructureElement.Loci(this.structure, elements) : null;
  }
}

/** every atom of the residues `from..to` of a chain (author numbering); null when none is there */
export function residueLoci(
  structure: Structure,
  chainId: string,
  from: number,
  to: number = from,
): StructureElement.Loci | null {
  const index = residueSpans(structure);
  const collector = new Collector(structure);
  for (let seq = from; seq <= to; seq += 1) {
    for (const span of index.get(`${chainId}|${seq}`) ?? []) collector.addSpan(span);
  }
  return collector.loci();
}

/** the atoms an altloc selector names: a chain, a residue range, an altloc letter and optionally one atom name */
export interface AltSelector {
  chain: string;
  seqStart: number;
  seqEnd: number;
  altId: string;
  atomId: string | null;
}

/** the union of the atoms the selectors name; null when there are none */
export function altSelectorsLoci(structure: Structure, selectors: readonly AltSelector[]): StructureElement.Loci | null {
  if (!selectors.length) return null;
  const index = residueSpans(structure);
  const collector = new Collector(structure);
  for (const selector of selectors) {
    for (let seq = selector.seqStart; seq <= selector.seqEnd; seq += 1) {
      for (const span of index.get(`${selector.chain}|${seq}`) ?? []) {
        const unit = structure.units[span.unit];
        const { label_alt_id, label_atom_id } = unit.model.atomicHierarchy.atoms;
        for (let i = span.start; i < span.end; i += 1) {
          const element = unit.elements[i];
          if (label_alt_id.value(element) !== selector.altId) continue;
          if (selector.atomId && label_atom_id.value(element) !== selector.atomId) continue;
          collector.add(span.unit, i);
        }
      }
    }
  }
  return collector.loci();
}

/** a selection (residue ranges refined by single atoms, every altloc copy of them) as one loci; null when empty */
export function selectionLoci(
  structure: Structure,
  selection: {
    ranges: readonly { chain: string; from: number; to: number }[];
    atoms: readonly { chain: string; seq: number; atom: string }[];
  },
): StructureElement.Loci | null {
  if (!selection.ranges.length && !selection.atoms.length) return null;
  const index = residueSpans(structure);
  const collector = new Collector(structure);
  for (const range of selection.ranges) {
    for (let seq = range.from; seq <= range.to; seq += 1) {
      for (const span of index.get(`${range.chain}|${seq}`) ?? []) collector.addSpan(span);
    }
  }
  for (const atom of selection.atoms) {
    for (const span of index.get(`${atom.chain}|${atom.seq}`) ?? []) {
      const unit = structure.units[span.unit];
      const names = unit.model.atomicHierarchy.atoms.label_atom_id;
      for (let i = span.start; i < span.end; i += 1) {
        if (names.value(unit.elements[i]) === atom.atom) collector.add(span.unit, i);
      }
    }
  }
  return collector.loci();
}
