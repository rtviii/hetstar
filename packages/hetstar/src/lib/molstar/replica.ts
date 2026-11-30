import type { Camera } from "molstar/lib/mol-canvas3d/camera";
import { Vec3 } from "molstar/lib/mol-math/linear-algebra";
import { type Structure, StructureElement } from "molstar/lib/mol-model/structure";
import { setSubtreeVisibility } from "molstar/lib/mol-plugin/behavior/static/state";
import { PluginCommands } from "molstar/lib/mol-plugin/commands";
import { PluginContext } from "molstar/lib/mol-plugin/context";
import { createStructureRepresentationParams } from "molstar/lib/mol-plugin-state/helpers/structure-representation-params";
import type { ColorTheme } from "molstar/lib/mol-theme/color";
import { Color } from "molstar/lib/mol-util/color";
import type { LabSelection } from "../lab/selection";
import { EMPTY_SELECTION, rangesContain, selectionToRanges } from "../lab/selection";
import type { FitSphere } from "./camera-sync";
import { applyModelLook, applyModelVisibility, type ModelLook } from "./appearance";
import {
  applyLetterLayers,
  componentsForStructure,
  FOCUS_TAG,
  isFocusComponent,
  type ConformerPlan,
  type ResidueRange,
} from "./conformers";
import { removeNode } from "./density";
import { ensureLookingGlass, type LookingGlass, type LookingGlassRefs } from "./looking-glass";
import { executeQuery, residueLoci, selectionExpression } from "./queries";
import {
  BORN_HIDDEN,
  DEFAULT_REP_STYLE,
  ensureLabComponents,
  overlaySpec,
  repTypeOfKind,
  type CompSplit,
  type RepStyle,
} from "./repstyle";
import { syncSelRepOverlays, type SelRepOverlay } from "./selrep";
import { replicaSpec } from "./spec";
import { STYLIZED_POSTPROCESSING, WHITE_BACKGROUND } from "./style";
import { TRACK_THEME_NAME, TrackColorThemeProvider } from "./track-theme";
import { AS_MODELED, pickFromLoci, type ClickMeta, type PickInfo } from "./viewer";

// One switchboard box: a headless Mol* plugin showing a whole model as a small replica of
// what the main view holds, or, given a focus, one locus of that model alone and framed on
// it. The box owns nothing about WHAT to show: the switchboard hands it a desired state
// (model, focus, look, mirrored selection and overrides, looking glass) and one reconcile
// loop applies whatever changed, in a fixed order. The order matters the same
// way the main view's effect order does: a look change rewrites every representation's
// params, which drops the selection marks, so the selection is always the last stage.

export interface ReplicaModel {
  /** identity of the loaded text: a change reloads the box */
  key: string;
  text: string;
  split: CompSplit;
  color: number;
  /** which conformer each split residue collapses to */
  plan: ConformerPlan;
}

/** the part of the model a box draws instead of the whole of it (a locus) */
export interface ReplicaFocus {
  /** identity of the atoms: a change rebuilds the focus */
  key: string;
  selection: LabSelection;
}

export interface ReplicaGlass extends LookingGlass {
  /** a clip sphere always draws; a camera-derived one only while it is a fraction of the model */
  always: boolean;
}

/** the whole model translucent, so mirrored selections and overrides read through it */
const GHOST_TRANSPARENCY = 0.55;
/** a camera-derived looking glass is hidden once the main view frames most of the model */
const GLASS_MAX_FRACTION = 0.6;

/** what a focus is framed with: its own sphere, with room around it, and never tighter than this */
const FOCUS_MARGIN = 2;
const FOCUS_MIN_RADIUS = 6;

type Stage = "load" | "focus" | "look" | "selRep" | "glass" | "selection";

const DEFAULT_LOOK: ModelLook = { rep: "cartoon", het: true, ions: true, paint: { kind: "ghost" } };

export class ReplicaViewer {
  ctx: PluginContext | null = null;
  /** fired when what the box frames changed: a model finished loading, a focus was set or left */
  onLoaded: (() => void) | null = null;
  onError: ((message: string) => void) | null = null;
  /** fired after a focus was applied: whether the model has any of its atoms */
  onFocus: ((present: boolean) => void) | null = null;

  private initPromise: Promise<void> | null = null;
  private disposed = false;
  private structureRef: string | null = null;
  private sphere: FitSphere | null = null;
  private modelSphere: FitSphere | null = null;
  private focusRefs: { component: string; repr: string } | null = null;
  private selRepRefs = new Map<string, string>();
  private glassRefs: LookingGlassRefs | null = null;

  private model: ReplicaModel | null = null;
  private focus: ReplicaFocus | null = null;
  private look: ModelLook = DEFAULT_LOOK;
  private selRep: readonly SelRepOverlay[] = [];
  private glass: ReplicaGlass | null = null;
  private selection: LabSelection = EMPTY_SELECTION;
  private dirty = new Set<Stage>();
  private running = false;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async init(container: HTMLElement, colorThemes: readonly ColorTheme.Provider<any, any>[] = []): Promise<void> {
    if (this.ctx) return;
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.doInit(container, colorThemes);
    return this.initPromise;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private async doInit(container: HTMLElement, extraThemes: readonly ColorTheme.Provider<any, any>[]): Promise<void> {
    const ctx = new PluginContext(replicaSpec);
    await ctx.init();
    if (this.disposed) {
      ctx.dispose();
      return;
    }
    if (!(await ctx.mountAsync(container))) {
      ctx.dispose();
      throw new Error("WebGL is unavailable for a switchboard box");
    }
    const registry = ctx.representation.structure.themes.colorThemeRegistry;
    for (const provider of [TrackColorThemeProvider, ...extraThemes]) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (!registry.has(provider as any)) registry.add(provider as any);
    }
    // The main view's look minus the ambient occlusion (the costly pass, invisible at this
    // size); the camera never refits by itself, the pose group places it.
    ctx.canvas3d?.setProps({
      postprocessing: {
        outline: STYLIZED_POSTPROCESSING.outline,
        occlusion: { name: "off", params: {} },
        shadow: { name: "off", params: {} },
      },
      renderer: {
        backgroundColor: WHITE_BACKGROUND,
        pickingAlphaThreshold: 0.1,
        highlightColor: Color(0x93b3d1),
        dimStrength: 0,
      },
      // no orientation gizmo: the box is turned like the main view, which has one
      camera: { manualReset: true, helper: { axes: { name: "off", params: {} } } },
      // Rotation only: the box always frames its whole model. Done through the speeds, which
      // are per plugin; the trackball BINDINGS object is one shared module-level default in
      // Mol* 5.11, so unbinding pan and zoom here would unbind them in the main view too.
      trackball: { zoomSpeed: 0, panSpeed: 0, gestureScaleFactor: 0 },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);
    ctx.managers.structure.component.setOptions({
      ...ctx.managers.structure.component.state.options,
      ignoreLight: true,
    });
    this.ctx = ctx;
    this.schedule();
  }

  get camera(): Camera | null {
    return this.ctx?.canvas3d?.camera ?? null;
  }

  /** the sphere the box frames: the focus when there is one, else the whole model; null
   * before the first load lands */
  get fitSphere(): FitSphere | null {
    return this.sphere;
  }

  handleResize(): void {
    this.ctx?.handleResize();
  }

  // --- desired state ---

  setModel(model: ReplicaModel | null): void {
    if (model?.key === this.model?.key) return;
    this.model = model;
    this.mark("load");
  }

  setFocus(focus: ReplicaFocus | null): void {
    if ((focus?.key ?? null) === (this.focus?.key ?? null)) return;
    this.focus = focus;
    this.mark("focus");
  }

  setLook(look: ModelLook): void {
    this.look = look;
    this.mark("look");
  }

  setSelRep(overlays: readonly SelRepOverlay[]): void {
    this.selRep = overlays;
    this.mark("selRep");
  }

  setGlass(glass: ReplicaGlass | null): void {
    this.glass = glass;
    this.mark("glass");
  }

  setSelection(selection: LabSelection): void {
    this.selection = selection;
    this.mark("selection");
  }

  /** mirror a hover from elsewhere: marks the residues, clears on null */
  highlight(ranges: readonly ResidueRange[] | null): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const highlights = ctx.managers.interactivity.lociHighlights;
    const structure = this.structure();
    if (!ranges || !structure) {
      highlights.clearHighlights();
      return;
    }
    let loci: StructureElement.Loci | null = null;
    for (const range of ranges) {
      const part = residueLoci(structure, range.chain, range.from, range.to);
      if (part) loci = loci ? StructureElement.Loci.union(loci, part) : part;
    }
    if (loci) highlights.highlightOnly({ loci }, false);
    else highlights.clearHighlights();
  }

  subscribeToHover(callback: (info: PickInfo | null) => void): () => void {
    if (!this.ctx) return () => {};
    const subscription = this.ctx.behaviors.interaction.hover.subscribe((e) => callback(pickFromLoci(e)));
    return () => subscription.unsubscribe();
  }

  subscribeToClick(callback: (info: PickInfo | null, meta: ClickMeta) => void): () => void {
    if (!this.ctx) return () => {};
    const subscription = this.ctx.behaviors.interaction.click.subscribe((e) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const button = (e as any).button;
      callback(pickFromLoci(e), { button: typeof button === "number" ? button : 1 });
    });
    return () => subscription.unsubscribe();
  }

  dispose(): void {
    this.disposed = true;
    this.ctx?.dispose();
    this.ctx = null;
    this.initPromise = null;
  }

  // --- reconcile ---

  private mark(stage: Stage): void {
    this.dirty.add(stage);
    this.schedule();
  }

  private take(stage: Stage): boolean {
    return this.dirty.delete(stage);
  }

  private schedule(): void {
    if (this.running || !this.ctx || this.disposed) return;
    this.running = true;
    void this.reconcile()
      .catch((e) => {
        console.error("switchboard box failed:", e);
        this.onError?.(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        this.running = false;
        if (this.dirty.size && !this.disposed) this.schedule();
      });
  }

  private async reconcile(): Promise<void> {
    while (this.dirty.size) {
      const ctx = this.ctx;
      if (!ctx || this.disposed) return;
      if (this.take("load")) {
        await this.load(ctx);
        for (const stage of ["focus", "look", "selRep", "glass", "selection"] as const) this.dirty.add(stage);
        continue;
      }
      if (this.take("focus")) {
        await this.applyFocus(ctx);
        for (const stage of ["look", "glass", "selection"] as const) this.dirty.add(stage);
        continue;
      }
      if (this.take("glass")) {
        await this.applyGlass(ctx);
        continue;
      }
      const structureRef = this.structureRef;
      const model = this.model;
      if (!structureRef || !model) {
        this.dirty.clear();
        return;
      }
      if (this.take("look")) {
        await this.applyLook(ctx, structureRef, model);
        this.dirty.add("selection");
        continue;
      }
      if (this.take("selRep")) {
        await syncSelRepOverlays(
          ctx,
          structureRef,
          this.selRepRefs,
          this.selRep,
          { ...this.style(), colorMode: "element" },
          { uniformColor: model.color },
        );
        // overrides are born shown; a box on a locus draws the locus alone
        if (this.focus) this.applyVisibility(ctx, structureRef);
        continue;
      }
      if (this.take("selection")) this.applySelection(ctx);
    }
  }

  private style(): RepStyle {
    const paint = this.look.paint;
    return {
      ...DEFAULT_REP_STYLE,
      type: repTypeOfKind(this.look.rep),
      colorMode: paint.kind === "color" ? paint.mode : "model",
    };
  }

  private structure(): Structure | undefined {
    if (!this.ctx || !this.structureRef) return undefined;
    return this.ctx.state.data.cells.get(this.structureRef)?.obj?.data as Structure | undefined;
  }

  private async load(ctx: PluginContext): Promise<void> {
    await PluginCommands.State.RemoveObject(ctx, {
      state: ctx.state.data,
      ref: ctx.state.data.tree.root.ref,
      removeParentGhosts: true,
    });
    this.structureRef = null;
    this.sphere = null;
    this.modelSphere = null;
    this.focusRefs = null;
    this.selRepRefs.clear();
    this.glassRefs = null;
    const model = this.model;
    if (!model) return;
    const raw = await ctx.builders.data.rawData({ data: model.text, label: model.key });
    const trajectory = await ctx.builders.structure.parseTrajectory(raw, "mmcif");
    const modelNode = await ctx.builders.structure.createModel(trajectory);
    const structure = await ctx.builders.structure.createStructure(modelNode, AS_MODELED);
    if (this.disposed) return;
    // born hidden: the look stage that follows styles the model and then shows it
    await ensureLabComponents(ctx, structure.ref, model.split, this.style(), { uniformColor: model.color, hidden: true });
    this.structureRef = structure.ref;
    const boundary = structure.data?.boundary.sphere;
    this.modelSphere = boundary ? { center: Vec3.clone(boundary.center), radius: boundary.radius } : null;
    this.sphere = this.modelSphere;
    this.onLoaded?.();
  }

  /** The focus component: the locus's atoms of this model, built hidden (the look stage that
   * follows styles and shows it). Without a focus, or where the model has none of the atoms,
   * the box frames the whole model again. */
  private async applyFocus(ctx: PluginContext): Promise<void> {
    const structureRef = this.structureRef;
    if (!structureRef) return;
    if (this.focusRefs) {
      try {
        await removeNode(ctx, this.focusRefs.component);
      } catch {
        // died with a rebuild of the tree
      }
      this.focusRefs = null;
    }
    let sphere = this.modelSphere;
    const focus = this.focus;
    if (focus) {
      const expression = selectionExpression(focus.selection);
      const component = expression
        ? await ctx.builders.structure.tryCreateComponentFromExpression(structureRef, expression, FOCUS_TAG, {
            label: "focus",
            tags: [FOCUS_TAG],
          })
        : undefined;
      if (component && this.model) {
        const repr = await ctx.builders.structure.representation.addRepresentation(
          component,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          this.focusSpec(this.model) as any,
          BORN_HIDDEN,
        );
        this.focusRefs = { component: component.ref, repr: repr.ref };
        const boundary = component.data?.boundary.sphere;
        if (boundary) {
          sphere = {
            center: Vec3.clone(boundary.center),
            radius: Math.max(FOCUS_MIN_RADIUS, boundary.radius + FOCUS_MARGIN),
          };
        }
      }
      this.onFocus?.(!!this.focusRefs);
    }
    this.sphere = sphere;
    this.onLoaded?.();
  }

  /** the focus as its model looks: sticks (small spheres when the model is drawn as atoms)
   * in the model's colour mode or its metric; a ghost's focus keeps its elements */
  private focusSpec(model: ReplicaModel) {
    const paint = this.look.paint;
    return overlaySpec(
      { ...DEFAULT_REP_STYLE, colorMode: paint.kind === "color" ? paint.mode : "element" },
      {
        uniformColor: model.color,
        type: this.look.rep === "spacefill" ? "spacefill" : "ball-and-stick",
        colorOverride: paint.kind === "track" ? { color: TRACK_THEME_NAME, colorParams: { paint: paint.paint } } : undefined,
      },
    );
  }

  private async applyFocusLook(ctx: PluginContext, structureRef: string, model: ReplicaModel): Promise<void> {
    const refs = this.focusRefs;
    const focus = this.focus;
    if (!refs || !focus) return;
    const structure = ctx.state.data.cells.get(refs.component)?.obj?.data;
    if (!structure) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const params = createStructureRepresentationParams(ctx, structure, this.focusSpec(model) as any);
    await ctx.build().to(refs.repr).update(params).commit();
    // every conformer of the locus shows; under the conformer look each letter in its colour
    const paint = this.look.paint;
    const letterKeys: string[] = [];
    if (paint.kind === "color" && paint.mode === "conformer") {
      const ranges = selectionToRanges(focus.selection);
      for (const [key, residue] of model.plan.byKey) {
        if (rangesContain(ranges, residue.ref.chain, residue.ref.seq)) letterKeys.push(key);
      }
    }
    await applyLetterLayers(ctx, componentsForStructure(ctx, structureRef).filter(isFocusComponent), model.plan, {
      hidden: [],
      letterKeys,
    });
  }

  /** the whole model with its parts, or on a locus the focus component alone */
  private applyVisibility(ctx: PluginContext, structureRef: string): void {
    if (!this.focus) {
      applyModelVisibility(ctx, structureRef, { visible: true, het: this.look.het, ions: this.look.ions });
      return;
    }
    for (const component of componentsForStructure(ctx, structureRef)) {
      setSubtreeVisibility(ctx.state.data, component.cell.transform.ref, !isFocusComponent(component));
    }
  }

  private async applyLook(ctx: PluginContext, structureRef: string, model: ReplicaModel): Promise<void> {
    // on a locus the rest of the model is not drawn: only the focus is styled, and the
    // whole model is styled again when the focus is left (which marks this stage)
    if (this.focus) {
      await this.applyFocusLook(ctx, structureRef, model);
      this.applyVisibility(ctx, structureRef);
      return;
    }
    const look = this.look;
    await applyModelLook(ctx, structureRef, look, {
      base: DEFAULT_REP_STYLE,
      uniformColor: model.color,
      polymerComps: model.split.polymer,
      plan: model.plan,
      ghostTransparency: GHOST_TRANSPARENCY,
      flatGhost: false,
      pickable: true,
    });
    this.applyVisibility(ctx, structureRef);
  }

  private async applyGlass(ctx: PluginContext): Promise<void> {
    const glass = this.glass;
    // a box on a locus is not a map of its model: nothing to mark the main view's region on
    const shown =
      !this.focus && glass && (glass.always || !this.sphere || glass.radius < GLASS_MAX_FRACTION * this.sphere.radius) ? glass : null;
    this.glassRefs = await ensureLookingGlass(ctx, this.glassRefs, shown);
  }

  private applySelection(ctx: PluginContext): void {
    const structure = this.structure();
    if (!structure) return;
    const selects = ctx.managers.interactivity.lociSelects;
    const expression = selectionExpression(this.selection);
    const loci = expression ? executeQuery(expression, structure) : null;
    if (loci) {
      selects.selectOnly({ loci }, false);
      return;
    }
    selects.deselectAll();
    ctx.managers.structure.selection.clear();
  }
}
