import type { PluginContext } from "molstar/lib/mol-plugin/context";
import { setSubtreeVisibility } from "molstar/lib/mol-plugin/behavior/static/state";
import { createStructureRepresentationParams } from "molstar/lib/mol-plugin-state/helpers/structure-representation-params";
import { Color } from "molstar/lib/mol-util/color";
import { LOCUS_MASK_TAG } from "./conformers";
import { removeNode, setReprsPickable } from "./density";
import { selectionExpression } from "./queries";
import { NO_HYDROGENS, type RepQuality } from "./repstyle";

// The 3D side of a locus: a component of its own over the selected atoms, tagged so the
// rep-style pass and the chemistry rebuild leave it alone. It holds sticks in the look of
// the model it lies on (the model's colour mode, or the metric painted on it), and takes
// the conformer layers like any other stick overlay, so a locus reads as that part of the
// model drawn out. Its mask, when asked for, is a faint shell in the locus's own colour on
// a second component that no layer reaches: a sphere of the mask radius around every heavy
// atom, whose union is the set of points the model's RSCC is taken over there.

export const LOCUS_TAG = "lab-locus";

export interface LocusComponent {
  id: string;
  selection: {
    ranges: readonly { chain: string; from: number; to: number }[];
    atoms: readonly { chain: string; seq: number; atom: string }[];
  };
  color: number;
  visible: boolean;
  maskShown: boolean;
}

interface LocusNode {
  component: string;
  sticks: string;
  maskComponent: string | null;
  mask: string | null;
  /** the selection and the look the nodes were built from */
  selectionKey: string;
  lookKey: string;
}

/** the state-tree nodes of each locus, by locus id; owned by the caller, updated here */
export type LocusNodes = Map<string, LocusNode>;

const MASK_ALPHA = 0.16;

/** Bring the structure's locus components in line with `loci`: gone loci are removed, new
 * ones built, a locus whose atoms changed is built again, sticks follow `look` in place,
 * and visibility follows each locus's flags. A locus whose nodes died with a rebuild of
 * the tree is built again. */
export async function syncLocusComponents(
  ctx: PluginContext,
  structureRef: string,
  nodes: LocusNodes,
  loci: readonly LocusComponent[],
  opts: {
    /** the sticks' representation (repstyle's overlaySpec) and what tells one such look from another */
    look: { spec: unknown; key: string };
    quality: RepQuality;
    maskRadius: number;
  },
): Promise<void> {
  const alive = (ref: string) => ctx.state.data.cells.has(ref);
  const selectionKeys = new Map(loci.map((locus) => [locus.id, JSON.stringify(locus.selection)]));
  for (const [id, node] of [...nodes]) {
    if (alive(node.component) && selectionKeys.get(id) === node.selectionKey) continue;
    for (const ref of [node.component, node.maskComponent]) {
      if (ref && alive(ref)) await removeNode(ctx, ref);
    }
    nodes.delete(id);
  }
  for (const locus of loci) {
    let node = nodes.get(locus.id);
    if (!node) {
      const expression = selectionExpression(locus.selection);
      if (!expression) continue;
      const component = await ctx.builders.structure.tryCreateComponentFromExpression(
        structureRef,
        expression,
        `lab-locus-${locus.id}`,
        { label: "locus", tags: [LOCUS_TAG] },
      );
      if (!component) continue;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const sticks = await ctx.builders.structure.representation.addRepresentation(component, opts.look.spec as any);
      node = {
        component: component.ref,
        sticks: sticks.ref,
        maskComponent: null,
        mask: null,
        selectionKey: selectionKeys.get(locus.id) as string,
        lookKey: opts.look.key,
      };
      nodes.set(locus.id, node);
    } else if (node.lookKey !== opts.look.key) {
      const structure = ctx.state.data.cells.get(node.component)?.obj?.data;
      if (structure) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const params = createStructureRepresentationParams(ctx, structure, opts.look.spec as any);
        await ctx.build().to(node.sticks).update(params).commit();
        node.lookKey = opts.look.key;
      }
    }
    if (locus.maskShown && !node.mask) {
      const expression = selectionExpression(locus.selection);
      const maskComponent = expression
        ? await ctx.builders.structure.tryCreateComponentFromExpression(structureRef, expression, `${LOCUS_MASK_TAG}-${locus.id}`, {
            label: "locus mask",
            tags: [LOCUS_MASK_TAG],
          })
        : undefined;
      if (maskComponent) {
        const mask = await ctx.builders.structure.representation.addRepresentation(maskComponent, {
          type: "spacefill",
          typeParams: { ignoreLight: true, ...NO_HYDROGENS, quality: opts.quality, sizeFactor: 1, alpha: MASK_ALPHA },
          color: "uniform",
          colorParams: { value: Color(locus.color) },
          size: "uniform",
          sizeParams: { value: opts.maskRadius },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);
        node.maskComponent = maskComponent.ref;
        node.mask = mask.ref;
        // the shell must not take the clicks meant for the atoms inside it
        setReprsPickable(ctx, [mask.ref], false);
      }
    }
    setSubtreeVisibility(ctx.state.data, node.sticks, !locus.visible);
    if (node.mask) setSubtreeVisibility(ctx.state.data, node.mask, !(locus.visible && locus.maskShown));
  }
}
