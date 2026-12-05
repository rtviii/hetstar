import type { FC } from "react";
import { DefaultPluginUISpec, type PluginUISpec } from "molstar/lib/mol-plugin-ui/spec";
import { DefaultPluginSpec, PluginSpec } from "molstar/lib/mol-plugin/spec";
import { PluginConfig, type PluginConfigItem } from "molstar/lib/mol-plugin/config";
import { PluginBehaviors } from "molstar/lib/mol-plugin/behavior";

// The WebGL canvas of every plugin here, without two defaults that cost on each frame and
// show nothing in this viewer. Both views always draw through Mol*'s postprocessing (the
// outline is never off) and its SMAA pass, so the scene reaches the canvas as one
// full-screen quad: multisampling the canvas itself antialiases nothing, and is a resolve
// of the whole canvas per frame. And nothing reads the canvas back (Mol*'s own image
// export renders to a target of its own), so the browser need not keep a copy of each
// frame after showing it. At retina size on the main canvas, and once more per replica,
// both were paid on every frame drawn.
const LEAN_CANVAS: [PluginConfigItem, unknown][] = [
  [PluginConfig.General.DisableAntialiasing, true],
  [PluginConfig.General.DisablePreserveDrawingBuffer, true],
];

// A component that renders nothing, used to strip Mol*'s viewport button strip
// (reset / expand / settings / screenshot / illumination) off the canvas entirely.
const NoViewportControls: FC = () => null;

// The viewer's plugin spec: Mol*'s default spec with every panel and the viewport control
// strip hidden, and the default
// behavior list REPLACED so clicks belong to the app. Omitted on purpose:
//  - Representation.FocusLoci + StructureFocusRepresentation (click focus + the
//    ball-and-stick "neighborhood" overlay it draws),
//  - Camera.FocusLoci (the camera fly-to on every click),
//  - DefaultLociLabelProvider (the hover label toast; the lab renders its own readout),
//  - State.SnapshotControls, Camera.CameraControls (keyboard shortcuts) and the optional
//    CustomProps providers the lab never reads.
//  - Camera.CameraAxisHelper (the orientation gizmo; its axes are switched off on the
//    canvas in viewer.ts) and the "Select Animation" button of the viewport (config below).
// Kept: hover highlight marking, SelectLoci (inert outside selection mode; harmless and
// available for programmatic marking later), StructureInfo, and
// CustomProps.Interactions — it registers the InteractionsProvider custom property and
// the "interactions" representation the selection-bonds overlay uses (autoAttach off:
// the property computes on demand for the overlay component only, never for a whole
// ensemble frame; tooltip off: the lab renders its own hover readout).
export const labViewerSpec: PluginUISpec = {
  ...DefaultPluginUISpec(),
  layout: {
    initial: { isExpanded: false, showControls: false, controlsDisplay: "reactive" },
  },
  behaviors: [
    // mark: false — the behavior keeps feeding hover events, but the MARKING moves to
    // the app (HetstarViewer's hover subscription): the raw pick loci include the
    // transparency-hidden ghost conformers, which the outline postprocessing would
    // trace; the app marks visibility-filtered loci instead.
    PluginSpec.Behavior(PluginBehaviors.Representation.HighlightLoci, { mark: false }),
    PluginSpec.Behavior(PluginBehaviors.Representation.SelectLoci),
    PluginSpec.Behavior(PluginBehaviors.CustomProps.StructureInfo),
    PluginSpec.Behavior(PluginBehaviors.CustomProps.Interactions, { autoAttach: false, showTooltip: false }),
  ],
  config: [[PluginConfig.Viewport.ShowAnimation, false], ...LEAN_CANVAS],
  components: {
    controls: { top: "none", bottom: "none", left: "none", right: "none" },
    viewport: { controls: NoViewportControls },
    remoteState: "none",
  },
};

// The switchboard boxes: a headless plugin (no React chrome at all) per box. Hover marks
// itself here (the replica shows whole residues, never collapsed conformers, so the raw
// pick loci are fine to trace); SelectLoci carries the mirrored selection's marker across
// representation rebuilds. No camera behaviors: the pose group owns the box camera.
export const replicaSpec: PluginSpec = {
  ...DefaultPluginSpec(),
  config: [...LEAN_CANVAS],
  behaviors: [
    PluginSpec.Behavior(PluginBehaviors.Representation.HighlightLoci),
    PluginSpec.Behavior(PluginBehaviors.Representation.SelectLoci),
    PluginSpec.Behavior(PluginBehaviors.CustomProps.StructureInfo),
  ],
};
