import { isEmptyLoci, Loci } from "molstar/lib/mol-model/loci";
import { type Structure, StructureElement } from "molstar/lib/mol-model/structure";
import type { PluginContext } from "molstar/lib/mol-plugin/context";
import type { StructureComponentRef } from "molstar/lib/mol-plugin-state/manager/structure/hierarchy-state";
import { StateTransforms } from "molstar/lib/mol-plugin-state/transforms";
import { StateSelection } from "molstar/lib/mol-state";
import { Overpaint } from "molstar/lib/mol-theme/overpaint";
import { Transparency } from "molstar/lib/mol-theme/transparency";
import { Color } from "molstar/lib/mol-util/color";
import {
  residueKey,
  type AltlocResidue,
  type AltlocSummary,
} from "@dynamic-pdb/hetkit/model";
import { ALT_FALLBACK_COLOR, AltColors } from "./altloc-theme";
import { type AltGroupSelector, altSelectorsLoci, executeQuery } from "./queries";
import { conformerFadeLayers, lociWhereConformerCount } from "./ghost-theme";

// The collapse engine for the viewer. One ball-and-stick representation covers
// the whole structure (splitting conformers into components leaves cross-component bonds
// undrawn — side chains float), rendered OPAQUE; everything else is per-loci layers on top:
//   transparency  hidden 1 on the non-kept letters of collapsed altloc residues
//   overpaint     altloc letter colors on expanded residues
// Layers merge with later-shadows-earlier semantics; hidden letters stay hidden because
// transparency 1 wins regardless of any overpaint on the same atoms. Selection is NOT
// painted here — the panel drives Mol*'s selection marker (green tint) instead.
//
// Insertion codes are ignored by the residue expressions (7A1X/9JD2 carry none); revisit
// if an entry with them lands.

export interface ResidueId {
  chain: string;
  seq: number;
  ins?: string;
}

export function residueIdKey(r: ResidueId): string {
  return `${r.chain}|${r.seq}|${r.ins ?? ""}`;
}

export interface ConformerPlan {
  /** residueKey -> the altloc letter kept when the residue is collapsed (highest occupancy) */
  kept: Map<string, string>;
  /** residueKey -> the altloc summary row */
  byKey: Map<string, AltlocResidue>;
}

export function planConformers(summary: AltlocSummary | null): ConformerPlan {
  const kept = new Map<string, string>();
  const byKey = new Map<string, AltlocResidue>();
  if (!summary) return { kept, byKey };
  for (const res of summary.residues) {
    const key = residueKey(res.ref);
    byKey.set(key, res);
    // highest occupancy wins; NaN counts as 0; ties resolve to the first (alphabetical) letter
    let best = 0;
    for (let i = 1; i < res.altIds.length; i++) {
      const occ = Number.isNaN(res.occupancies[i]) ? 0 : res.occupancies[i];
      const bestOcc = Number.isNaN(res.occupancies[best]) ? 0 : res.occupancies[best];
      if (occ > bestOcc) best = i;
    }
    kept.set(key, res.altIds[best]);
  }
  return { kept, byKey };
}

export function componentsForStructure(ctx: PluginContext, structureRef: string): StructureComponentRef[] {
  const s = ctx.managers.structure.hierarchy.current.structures.find(
    (entry) => entry.cell.transform.ref === structureRef,
  );
  return s?.components ?? [];
}

export function representationRefsForStructure(ctx: PluginContext, structureRef: string): string[] {
  return componentsForStructure(ctx, structureRef).flatMap((c) =>
    c.representations.map((r) => r.cell.transform.ref),
  );
}

export interface ResidueRange {
  chain: string;
  from: number;
  to: number;
}

export interface ConformerStyleState {
  /** residueKeys whose conformers are expanded (all letters visible, colored per letter) */
  shown: ReadonlySet<string>;
  /** naive global state: force this altloc letter on EVERY collapsed split residue
   * (residues lacking the letter fall back to their top-occupancy conformer); null =
   * default collapse (top occupancy everywhere) */
  globalAlt: string | null;
  /** individually toggled-off conformers of EXPANDED residues, as `${residueKey}|${letter}`
   * entries: those letters hide even while the residue's conformers are shown. Collapsed
   * residues ignore it (the collapse already picks one letter). */
  muted?: ReadonlySet<string>;
  /** polymer drawn as a trace (cartoon): the collapse layers skip the polymer component —
   * cartoon marks transparency per RESIDUE, so the altloc transparency-1 layer would knock
   * whole residues out of the trace and shred it into fragments */
  polymerAsTrace?: boolean;
  /** the card look's per-count transparency on the polymer trace (single-conformer residues
   * ghosted); only read with polymerAsTrace, where the collapse layers leave the polymer alone */
  polymerFade?: boolean;
  /** a module's choice of conformers (module.ts): it decides the hidden conformers of every
   * residue it covers; residues with altlocs it does not cover fall back to the per-residue
   * collapse; globalAlt is ignored */
  override?: ConformerOverride;
  /** what the reader painted or hid by hand on residue sets (the selection menu): applied to
   * every component, the polymer trace included, under the letter colours */
  paint?: PaintLayers;
}

/** hand-made layers over residue sets, as MolScript expressions */
export interface PaintLayers {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  hidden: any | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  overpaints: readonly { color: number; expression: any }[];
}

export interface ConformerOverride {
  /** atoms hidden by the choice */
  hidden: AltGroupSelector[];
  /** residueKeys (chain|seq|ins) the choice decides */
  covered: ReadonlySet<string>;
  /** visible atoms to set apart, by altloc letter, for the accent overpaint (same role as the
   * globalAlt accent) */
  accent: Map<string, AltGroupSelector[]>;
}

// matches both the lab expression component ("lab-polymer") and Mol*'s static component
// ("structure-component-static-polymer") used before the lab components replace it
function isPolymerComponent(c: StructureComponentRef): boolean {
  return !!c.cell.transform.tags?.some((t) => t.endsWith("polymer"));
}

// the bond overlay's components (the partner residues as sticks, the partner waters): never
// a target for the rep-style pass, and their layers are their owner's (the bonds effect),
// not the collapse engine's
export function isBondsComponent(c: StructureComponentRef): boolean {
  return !!c.cell.transform.tags?.includes("lab-bonds");
}

// a per-selection representation override (spacefill/ball-and-stick over a residue set):
// exempt from the rep-style pass and the chemistry rebuild, but it DOES take the
// collapse/accent layers so hidden conformers stay hidden inside the override
export function isSelRepComponent(c: StructureComponentRef): boolean {
  return !!c.cell.transform.tags?.includes("lab-selrep");
}

// the module-sticks overlay: ball-and-stick over the polymer residues a module's conformer
// override covers (module.ts stickRanges), present only while the polymer is a trace
// (cartoon), where the collapse layers leave the polymer alone and the override would
// otherwise move nothing on screen. Exempt from the rep-style pass and the chemistry
// rebuild; takes the collapse/accent layers.
export const MODULE_STICKS_TAG = "lab-modulesticks";
export function isModuleSticksComponent(c: StructureComponentRef): boolean {
  return !!c.cell.transform.tags?.includes(MODULE_STICKS_TAG);
}

// the side-chain overlay of the "cartoon + side chains" representation: thin sticks over
// the polymer's side chains while the polymer itself is a trace. Exempt from the rep-style
// pass and the chemistry rebuild; takes the collapse/accent layers, which is the point of it
// (alternate conformers stay visible under a cartoon).
export const SIDE_CHAINS_TAG = "lab-sidechains";
export function isSideChainsComponent(c: StructureComponentRef): boolean {
  return !!c.cell.transform.tags?.includes(SIDE_CHAINS_TAG);
}

// a locus (lib/molstar/loci.ts): a selection set apart as a component of its own, drawn as
// sticks in the look of its model. Exempt from the rep-style pass and the chemistry rebuild;
// it takes the collapse/accent layers, so it shows the conformers its model shows.
export function isLocusComponent(c: StructureComponentRef): boolean {
  return !!c.cell.transform.tags?.includes("lab-locus");
}

// the mask shell of a locus: a component of its own, so that no layer ever reaches it (the
// mask is around every conformer, shown or not)
export const LOCUS_MASK_TAG = "lab-locusmask";
export function isLocusMaskComponent(c: StructureComponentRef): boolean {
  return !!c.cell.transform.tags?.includes(LOCUS_MASK_TAG);
}

// the one component a replica draws while it is on a locus instead of on its whole model
// (lib/molstar/replica.ts); styled and layered by the replica itself
export const FOCUS_TAG = "lab-focus";
export function isFocusComponent(c: StructureComponentRef): boolean {
  return !!c.cell.transform.tags?.includes(FOCUS_TAG);
}

/** any app-managed overlay component whose lifecycle its own effect owns */
export function isOverlayComponent(c: StructureComponentRef): boolean {
  return (
    isBondsComponent(c) ||
    isSelRepComponent(c) ||
    isModuleSticksComponent(c) ||
    isSideChainsComponent(c) ||
    isLocusComponent(c) ||
    isLocusMaskComponent(c) ||
    isFocusComponent(c)
  );
}

/**
 * The altloc atoms hidden by the current collapse state: every non-kept letter of every
 * collapsed split residue. Shared between the transparency layer (applyConformerStyling)
 * and the selection marker (which must not outline invisible ghost conformers).
 */
export function hiddenConformerSelectors(plan: ConformerPlan, state: ConformerStyleState): AltGroupSelector[] {
  const hidden: AltGroupSelector[] = [];
  if (state.override) {
    // the override's hidden atoms, except on expanded residues (which show every letter)
    for (const h of state.override.hidden) {
      if (state.shown.has(`${h.chain}|${h.seqStart}|`)) continue;
      hidden.push(h);
    }
  }
  for (const [key, res] of plan.byKey) {
    if (state.override?.covered.has(key) && !state.shown.has(key)) continue; // the override decided
    if (state.shown.has(key)) {
      // expanded residue: every letter visible EXCEPT the individually muted ones
      if (state.muted?.size) {
        for (const letter of res.altIds) {
          if (!state.muted.has(`${key}|${letter}`)) continue;
          hidden.push({
            chain: res.ref.chain,
            seqStart: res.ref.seq,
            seqEnd: res.ref.seq,
            altId: letter,
            atomId: null,
          });
        }
      }
      continue;
    }
    const kept =
      !state.override && state.globalAlt && res.altIds.includes(state.globalAlt) ? state.globalAlt : plan.kept.get(key);
    for (const letter of res.altIds) {
      if (letter === kept) continue;
      hidden.push({
        chain: res.ref.chain,
        seqStart: res.ref.seq,
        seqEnd: res.ref.seq,
        altId: letter,
        atomId: null,
      });
    }
  }
  return hidden;
}

// --- per-loci layers (transparency, overpaint) of a structure's representations ---
// Mol*'s helpers (structure-transparency / structure-overpaint) commit once per call and
// only ever add a layer, so a restyle through them was a clear of each kind followed by one
// commit per layer: five and more passes over the tree, every one of them redrawing, with
// the cleared state on screen in between. Here the layers a representation is to END UP
// with are worked out first and written in one commit: a layer node is updated in place,
// made where there was none, removed where nothing is left, and left alone (Mol* compares
// the loci) where nothing changed. The nodes carry Mol*'s own tags, so its helpers and its
// UI still see them as theirs.

const TRANSPARENCY_TAG = "transparency-controls";
const OVERPAINT_TAG = "overpaint-controls";

export interface StructureLayers {
  /** later layers shadow earlier ones on the atoms they share */
  transparency: { loci: StructureElement.Loci | null; value: number }[];
  overpaint: { loci: StructureElement.Loci | null; color: Color }[];
}

export const NO_LAYERS: StructureLayers = { transparency: [], overpaint: [] };

const present = <T extends { loci: StructureElement.Loci | null }>(
  layer: T,
): layer is T & { loci: StructureElement.Loci } => !!layer.loci && !isEmptyLoci(layer.loci) && !Loci.isEmpty(layer.loci);

/**
 * Bring the layers of every representation of `comps` in line with what `layersOf` asks for
 * (its loci are on the ROOT structure it is handed; NO_LAYERS clears a component). One commit.
 */
export async function setStructureLayers(
  ctx: PluginContext,
  comps: readonly StructureComponentRef[],
  layersOf: (component: StructureComponentRef, root: Structure) => StructureLayers,
): Promise<void> {
  const state = ctx.state.data;
  const update = state.build();
  let dirty = false;
  for (const component of comps) {
    for (const representation of component.representations) {
      const cell = representation.cell;
      const structure = cell.obj?.data.sourceData as Structure | undefined;
      if (!structure) continue;
      const wanted = layersOf(component, structure.root);

      const transparencyCell = state.select(
        StateSelection.Generators.ofTransformer(
          StateTransforms.Representation.TransparencyStructureRepresentation3DFromBundle,
          cell.transform.ref,
        ).withTag(TRANSPARENCY_TAG),
      )[0];
      const transparencyLayers = wanted.transparency.filter(present);
      const transparency = transparencyLayers.length
        ? Transparency.filter(Transparency.merge({ kind: "element-loci", layers: transparencyLayers }), structure)
        : null;
      if (transparency && transparency.layers.length) {
        const params = Transparency.toBundle(transparency as Transparency<StructureElement.Loci>);
        if (transparencyCell) update.to(transparencyCell.transform.ref).update(params);
        else {
          update
            .to(cell.transform.ref)
            .apply(StateTransforms.Representation.TransparencyStructureRepresentation3DFromBundle, params, {
              tags: TRANSPARENCY_TAG,
            });
        }
        dirty = true;
      } else if (transparencyCell) {
        update.delete(transparencyCell.transform.ref);
        dirty = true;
      }

      const overpaintCell = state.select(
        StateSelection.Generators.ofTransformer(
          StateTransforms.Representation.OverpaintStructureRepresentation3DFromBundle,
          cell.transform.ref,
        ).withTag(OVERPAINT_TAG),
      )[0];
      const overpaintLayers = wanted.overpaint.filter(present).map((layer) => ({ ...layer, clear: false }));
      const overpaint = overpaintLayers.length
        ? Overpaint.filter(Overpaint.merge({ kind: "element-loci", layers: overpaintLayers }), structure)
        : null;
      if (overpaint && overpaint.layers.length) {
        const params = Overpaint.toBundle(overpaint as Overpaint<StructureElement.Loci>);
        if (overpaintCell) update.to(overpaintCell.transform.ref).update(params);
        else {
          update
            .to(cell.transform.ref)
            .apply(StateTransforms.Representation.OverpaintStructureRepresentation3DFromBundle, params, {
              tags: OVERPAINT_TAG,
            });
        }
        dirty = true;
      } else if (overpaintCell) {
        update.delete(overpaintCell.transform.ref);
        dirty = true;
      }
    }
  }
  if (dirty) await update.commit({ doNotUpdateCurrent: true });
}

/** The collapse/accent layers of the primary structure, brought to `state` in one commit. Idempotent. */
export async function applyConformerStyling(
  ctx: PluginContext,
  structureRef: string,
  plan: ConformerPlan,
  state: ConformerStyleState,
): Promise<void> {
  const comps = componentsForStructure(ctx, structureRef);
  if (!comps.length) return;

  // every comp this engine layers; the bond overlay, a locus mask and a replica's focus keep
  // layers of their own and are not touched here
  const baseComps = comps.filter((c) => !isBondsComponent(c) && !isLocusMaskComponent(c) && !isFocusComponent(c));
  if (!baseComps.length) return;

  // non-kept letters of every collapsed altloc residue; a global state overrides the
  // per-residue top-occupancy choice wherever the residue actually has that letter
  const hiddenSelectors = hiddenConformerSelectors(plan, state);

  // letter colors on expanded residues, one overpaint layer per letter
  const byLetter = new Map<string, AltGroupSelector[]>();
  for (const key of state.shown) {
    const res = plan.byKey.get(key);
    if (!res) continue;
    for (const letter of res.altIds) {
      const list = byLetter.get(letter) ?? [];
      list.push({ chain: res.ref.chain, seqStart: res.ref.seq, seqEnd: res.ref.seq, altId: letter, atomId: null });
      byLetter.set(letter, list);
    }
  }

  // active global state: the residues the state actually switched (they carry the letter)
  // get their visible letter atoms painted in the letter color — the rest of the model
  // (unsplit residues, fallback residues) stays base, so the state reads at a glance
  if (state.override) {
    for (const [letter, selectors] of state.override.accent) {
      const list = byLetter.get(letter) ?? [];
      list.push(...selectors);
      byLetter.set(letter, list);
    }
  } else if (state.globalAlt) {
    const letter = state.globalAlt;
    const list = byLetter.get(letter) ?? [];
    for (const [key, res] of plan.byKey) {
      if (state.shown.has(key)) continue; // expanded residues are already fully letter-colored
      if (!res.altIds.includes(letter)) continue;
      list.push({ chain: res.ref.chain, seqStart: res.ref.seq, seqEnd: res.ref.seq, altId: letter, atomId: null });
    }
    byLetter.set(letter, list);
  }

  // the loci are the same for every component of a structure: worked out once per root
  const perRoot = new Map<Structure, { collapse: StructureLayers; trace: StructureLayers }>();
  const layersOn = (root: Structure) => {
    let layers = perRoot.get(root);
    if (!layers) {
      // the reader's own paint and hiding (the selection menu): on every component, the trace
      // included, under the letter colours. MolScript scans, but only while a paint exists.
      const paintHidden = state.paint?.hidden ? [{ loci: executeQuery(state.paint.hidden, root), value: 1 }] : [];
      const paintOver = (state.paint?.overpaints ?? []).map((layer) => ({
        loci: executeQuery(layer.expression, root),
        color: Color(layer.color),
      }));
      layers = {
        collapse: {
          transparency: [...paintHidden, { loci: altSelectorsLoci(root, hiddenSelectors), value: 1 }],
          overpaint: [
            ...paintOver,
            ...[...byLetter].map(([letter, selectors]) => ({
              loci: altSelectorsLoci(root, selectors),
              color: Color(AltColors[letter] ?? ALT_FALLBACK_COLOR),
            })),
          ],
        },
        // a trace takes the per-count fade of the card look and the paint, never the collapse
        // (see polymerAsTrace)
        trace: {
          transparency: [
            ...(state.polymerFade
              ? conformerFadeLayers().map(({ test, value }) => ({ loci: lociWhereConformerCount(root, test), value }))
              : []),
            ...paintHidden,
          ],
          overpaint: paintOver,
        },
      };
      perRoot.set(root, layers);
    }
    return layers;
  };

  await setStructureLayers(ctx, baseComps, (component, root) =>
    state.polymerAsTrace && isPolymerComponent(component) ? layersOn(root).trace : layersOn(root).collapse,
  );
}

/**
 * The layers of a component that shows conformers by letter whatever its model does (the
 * bond overlay's partner sticks, a replica on a locus): `hidden` taken out and every letter
 * of the residues in `letterKeys` painted in its colour, in one commit.
 */
export async function applyLetterLayers(
  ctx: PluginContext,
  comps: StructureComponentRef[],
  plan: ConformerPlan,
  opts: { hidden: AltGroupSelector[]; letterKeys: Iterable<string> },
): Promise<void> {
  if (!comps.length) return;
  const byLetter = new Map<string, AltGroupSelector[]>();
  for (const key of opts.letterKeys) {
    const res = plan.byKey.get(key);
    if (!res) continue;
    for (const letter of res.altIds) {
      const list = byLetter.get(letter) ?? [];
      list.push({ chain: res.ref.chain, seqStart: res.ref.seq, seqEnd: res.ref.seq, altId: letter, atomId: null });
      byLetter.set(letter, list);
    }
  }
  const perRoot = new Map<Structure, StructureLayers>();
  await setStructureLayers(ctx, comps, (_component, root) => {
    let layers = perRoot.get(root);
    if (!layers) {
      layers = {
        transparency: [{ loci: altSelectorsLoci(root, opts.hidden), value: 1 }],
        overpaint: [...byLetter].map(([letter, selectors]) => ({
          loci: altSelectorsLoci(root, selectors),
          color: Color(AltColors[letter] ?? ALT_FALLBACK_COLOR),
        })),
      };
      perRoot.set(root, layers);
    }
    return layers;
  });
}
