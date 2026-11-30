import type { Camera } from "molstar/lib/mol-canvas3d/camera";
import { addCylinder } from "molstar/lib/mol-geo/geometry/mesh/builder/cylinder";
import { addSphere } from "molstar/lib/mol-geo/geometry/mesh/builder/sphere";
import { Mesh } from "molstar/lib/mol-geo/geometry/mesh/mesh";
import { MeshBuilder } from "molstar/lib/mol-geo/geometry/mesh/mesh-builder";
import { Mat4, Tensor, Vec3 } from "molstar/lib/mol-math/linear-algebra";
import { CustomProperties } from "molstar/lib/mol-model/custom-property";
import { Shape } from "molstar/lib/mol-model/shape";
import { Volume } from "molstar/lib/mol-model/volume";
import { PluginStateObject as SO, PluginStateTransform } from "molstar/lib/mol-plugin-state/objects";
import { StateTransforms } from "molstar/lib/mol-plugin-state/transforms";
import { VolumeRepresentation3DHelpers } from "molstar/lib/mol-plugin-state/transforms/representation";
import { PluginCommands } from "molstar/lib/mol-plugin/commands";
import { PluginContext } from "molstar/lib/mol-plugin/context";
import { DefaultPluginSpec } from "molstar/lib/mol-plugin/spec";
import { Task } from "molstar/lib/mol-task";
import { Color } from "molstar/lib/mol-util/color";
import { ParamDefinition as PD } from "molstar/lib/mol-util/param-definition";
import type { GridMap } from "../toy/crystal";
import type { Layer, Scene, View } from "./scene";

// One figure box: a headless Mol* plugin that draws a Scene. Everything is drawn with two
// transformers of this file, in the way the viewer package draws its bond dashes (a Shape
// of spheres and cylinders) and its metric field (a Volume made in memory, contoured as an
// isosurface). The look follows the viewer's: white canvas, unlit material, black outline.

const EMPTY_LAYER: Layer = { alpha: 1, balls: [], sticks: [] };
/** pitch of a dashed stick, A */
const DASH_PITCH = 0.22;

function buildMesh(layer: Layer): Mesh {
  const state = MeshBuilder.createState(1024, 512);
  const center = Vec3();
  const a = Vec3();
  const b = Vec3();
  const p = Vec3();
  const q = Vec3();
  let group = 0;
  // small spheres are many (lattice points): fewer triangles each
  for (const ball of layer.balls) {
    state.currentGroup = group++;
    Vec3.set(center, ball.at[0], ball.at[1], ball.at[2]);
    addSphere(state, center, ball.radius, ball.radius < 0.15 ? 1 : 2);
  }
  for (const stick of layer.sticks) {
    state.currentGroup = group++;
    Vec3.set(a, stick.from[0], stick.from[1], stick.from[2]);
    Vec3.set(b, stick.to[0], stick.to[1], stick.to[2]);
    const props = { radiusTop: stick.radius, radiusBottom: stick.radius, radialSegments: 12 };
    if (!stick.dashed) {
      addCylinder(state, a, b, 1, props);
      continue;
    }
    const slots = Math.max(3, 2 * Math.round(Vec3.distance(a, b) / (2 * DASH_PITCH)) + 1);
    for (let k = 0; k < slots; k += 2) {
      Vec3.lerp(p, a, b, k / slots);
      Vec3.lerp(q, a, b, (k + 1) / slots);
      addCylinder(state, p, q, 1, props);
    }
  }
  return MeshBuilder.getMesh(state);
}

// module-level transformers; a second registration under Fast Refresh only warns
const DocsLayer = PluginStateTransform.BuiltIn({
  name: "hetstar-docs-layer",
  display: "Docs figure layer",
  from: SO.Root,
  to: SO.Shape.Provider,
  params: { layer: PD.Value<Layer>(EMPTY_LAYER, { isHidden: true }) },
})({
  canAutoUpdate: () => true,
  apply({ params }) {
    return Task.create("Docs figure layer", async () => {
      const colors = [...params.layer.balls.map((ball) => ball.color), ...params.layer.sticks.map((stick) => stick.color)];
      return new SO.Shape.Provider(
        {
          label: "Docs figure layer",
          data: params.layer,
          params: Mesh.Params,
          getShape: (_, data: Layer) =>
            Shape.create(
              "docs-layer",
              data,
              buildMesh(data),
              (group) => Color(colors[group] ?? 0x999999),
              () => 1,
              () => "",
            ),
          geometryUtils: Mesh.Utils,
        },
        { label: "Docs figure layer" },
      );
    });
  },
});

const DocsMap = PluginStateTransform.BuiltIn({
  name: "hetstar-docs-map",
  display: "Docs figure map",
  from: SO.Root,
  to: SO.Volume.Data,
  params: { map: PD.Value<GridMap | null>(null, { isHidden: true }) },
})({
  apply({ params }) {
    return Task.create("Docs figure map", async () => {
      const map = params.map;
      if (!map) throw new Error("no map");
      const { nx, ny, nz, cell } = map;
      const matrix = Mat4.identity();
      Mat4.setValue(matrix, 0, 0, cell.a / nx);
      Mat4.setValue(matrix, 1, 1, cell.b / ny);
      Mat4.setValue(matrix, 2, 2, cell.c / nz);
      Mat4.setValue(matrix, 0, 3, cell.origin[0]);
      Mat4.setValue(matrix, 1, 3, cell.origin[1]);
      Mat4.setValue(matrix, 2, 3, cell.origin[2]);
      const space = Tensor.Space([nx, ny, nz], [0, 1, 2], Float32Array);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const volume: any = {
        grid: {
          transform: { kind: "matrix" as const, matrix },
          cells: Tensor.create(space, Tensor.Data1(map.data)),
          stats: { min: map.min, max: map.max, mean: 0, sigma: map.sigma },
        },
        instances: [{ transform: Mat4.identity() }],
        sourceData: { kind: "hetstar-docs-map", name: "toy map", data: map },
        customProperties: new CustomProperties(),
        _propertyData: Object.create(null),
        _localPropertyData: Object.create(null),
      };
      return new SO.Volume.Data(volume, { label: "toy map" });
    });
  },
});

// --- cameras of one figure turn together ---

interface Pose {
  position: Vec3;
  target: Vec3;
  up: Vec3;
}

const samePose = (a: Pose, b: Pose) =>
  Vec3.squaredDistance(a.position, b.position) < 1e-12 &&
  Vec3.squaredDistance(a.target, b.target) < 1e-12 &&
  Vec3.squaredDistance(a.up, b.up) < 1e-12;

/** The boxes of a figure share one frame, so they share the whole camera pose. A pose written
 * to a follower comes back as that follower's own change event a frame later; it is told
 * apart from a rotation by value (it still equals what was written), as in the viewer's
 * camera-sync. */
export class CameraGroup {
  private members = new Map<Camera, Pose | null>();

  join(camera: Camera): () => void {
    this.members.set(camera, null);
    const subscription = camera.changed.subscribe(() => {
      const pose: Pose = {
        position: Vec3.clone(camera.position),
        target: Vec3.clone(camera.target),
        up: Vec3.clone(camera.up),
      };
      const known = this.members.get(camera);
      if (known && samePose(known, pose)) return;
      this.members.set(camera, pose);
      for (const other of this.members.keys()) {
        if (other === camera) continue;
        this.members.set(other, pose);
        other.setState({ position: Vec3.clone(pose.position), target: Vec3.clone(pose.target), up: Vec3.clone(pose.up) }, 0);
      }
    });
    return () => {
      subscription.unsubscribe();
      this.members.delete(camera);
    };
  }
}

export class PaneViewer {
  private ctx: PluginContext | null = null;
  private disposed = false;
  private leave: (() => void) | null = null;
  private view: View | null = null;

  /** `host` must be an element of this viewer alone: the plugin adds its canvas to it. */
  async init(host: HTMLElement, cameras: CameraGroup | null): Promise<boolean> {
    const ctx = new PluginContext({ ...DefaultPluginSpec(), behaviors: [] });
    await ctx.init();
    if (this.disposed) {
      ctx.dispose();
      return false;
    }
    if (!(await ctx.mountAsync(host)) || this.disposed) {
      ctx.dispose();
      if (!this.disposed) throw new Error("WebGL is unavailable for this figure");
      return false;
    }
    ctx.canvas3d?.setProps({
      postprocessing: {
        outline: { name: "on", params: { scale: 0.5, color: Color(0x000000), threshold: 0.33, includeTransparent: true } },
        occlusion: { name: "off", params: {} },
        shadow: { name: "off", params: {} },
      },
      renderer: { backgroundColor: Color(0xffffff) },
      cameraFog: { name: "off", params: {} },
      camera: { mode: "orthographic", manualReset: true, helper: { axes: { name: "off", params: {} } } },
      // rotation only, and the wheel is left to the page (see noScroll below)
      trackball: { zoomSpeed: 0, panSpeed: 0, gestureScaleFactor: 0 },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);
    if (ctx.canvas3d) {
      // a figure sits in a scrolling page: the canvas must not swallow the wheel
      ctx.canvas3d.input.noScroll = false;
      if (cameras) this.leave = cameras.join(ctx.canvas3d.camera);
    }
    this.ctx = ctx;
    return true;
  }

  async draw(scene: Scene, view: View): Promise<void> {
    const ctx = this.ctx;
    if (!ctx || this.disposed) return;
    await PluginCommands.State.RemoveObject(ctx, {
      state: ctx.state.data,
      ref: ctx.state.data.tree.root.ref,
      removeParentGhosts: true,
    });
    if (this.disposed) return;
    const tree = ctx.build();
    for (const layer of scene.layers) {
      if (!layer.balls.length && !layer.sticks.length) continue;
      tree
        .toRoot()
        .apply(DocsLayer, { layer }, { state: { isGhost: true } })
        .apply(StateTransforms.Representation.ShapeRepresentation3D, { alpha: layer.alpha, ignoreLight: true });
    }
    for (const surface of scene.surfaces) {
      tree
        .toRoot()
        .apply(DocsMap, { map: surface.map }, { state: { isGhost: true } })
        .apply(
          StateTransforms.Representation.VolumeRepresentation3D,
          VolumeRepresentation3DHelpers.getDefaultParamsStatic(
            ctx,
            "isosurface",
            {
              isoValue: Volume.IsoValue.absolute(surface.level),
              alpha: surface.alpha,
              visuals: surface.wireframe ? ["wireframe"] : ["solid"],
              ignoreLight: true,
              // the toy grids are a few tens of thousands of cells: marching cubes on the CPU
              // is instant and exact, where the GPU path quantises the values to bytes
              tryUseGpu: false,
            },
            "uniform",
            { value: Color(surface.color) },
          ),
        );
    }
    await tree.commit();
    this.view = view;
    this.place();
  }

  /** frame the view: at the start along the view's direction, afterwards along the camera's own */
  private place(keepPose = false): void {
    const camera = this.ctx?.canvas3d?.camera;
    const view = this.view;
    if (!camera || !view) return;
    const direction = Vec3.create(...(view.direction ?? [0, 0, -1]));
    const up = Vec3.create(...(view.up ?? [0, 1, 0]));
    if (keepPose) {
      Vec3.sub(direction, camera.target, camera.position);
      Vec3.copy(up, camera.up);
    }
    Vec3.normalize(direction, direction);
    camera.setState(camera.getFocus(Vec3.create(...view.center), view.radius, up, direction), 0);
  }

  handleResize(): void {
    if (!this.ctx || this.disposed) return;
    this.ctx.handleResize();
    this.place(true);
  }

  dispose(): void {
    this.disposed = true;
    this.leave?.();
    this.leave = null;
    this.ctx?.dispose();
    this.ctx = null;
  }
}
