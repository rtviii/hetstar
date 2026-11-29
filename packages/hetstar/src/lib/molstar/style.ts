import type { ColorTheme } from "molstar/lib/mol-theme/color";
import { Color } from "molstar/lib/mol-util/color";

// Illustrative look: a black outline + ambient occlusion, no shadows. Paired with a white canvas and a flat
// (ignoreLight) material on every representation, this gives the stylized, unlit look the
// cartoon/ball-and-stick reads with instead of Mol*'s default shiny lit material.
export const STYLIZED_POSTPROCESSING = {
  outline: {
    name: "on" as const,
    params: { scale: 0.5, color: Color(0x000000), threshold: 0.33, includeTransparent: true },
  },
  // The occlusion is paid on every frame of the main view (a hover redraws it too), per
  // pixel and per sample, and it is a soft, wide shade (radius 2^5 A) that is blurred after
  // it is sampled. So it is sampled at three quarters of the size Mol* would take and with
  // half of Mol*'s 32 samples per pixel, which is under a third of the work; the blur kernel
  // is narrowed to match, so that it spreads over the same width on screen as before. For
  // Mol*'s own numbers: resolutionScale 1, samples 32, blurKernelSize 15. Not measured on
  // screen yet: if the shade looks coarser, raise samples first.
  occlusion: {
    name: "on" as const,
    params: {
      multiScale: { name: "off" as const, params: {} },
      radius: 5,
      bias: 0.8,
      blurKernelSize: 11,
      blurDepthBias: 0.5,
      samples: 16,
      resolutionScale: 0.75,
      color: Color(0x000000),
    },
  },
  shadow: { name: "off" as const, params: {} },
};

export const WHITE_BACKGROUND = Color(0xffffff);

// Compare-lab palette. Model A (qFit) is the CONCRETE structure: opaque warm camel — the
// crystallography-standard warm model tone under a blue map. This SAME color is the base
// color of the 1D conformer strip, so plot and scene read as one object. Model B
// (deposited) is a cool blue-gray ghost, hidden by default. Saturated accents (the
// alt-loc letter colors) sit on top as overpaint; selection uses Mol*'s default green
// select marker, not an overpaint.
export const MODEL_A_COLOR = 0xcc9966; // warm camel, shared by 3D model and 1D strip
export const GHOST_B_COLOR = 0xb8c4d0; // cool blue-gray
/** the comparison model renders as a ghost behind the solid primary */
export const SECONDARY_TRANSPARENCY = 0.75;

// Components to render as ball-and-stick by default (everything except water/coarse, so the
// view isn't dominated by scattered solvent oxygens).
export const BALL_AND_STICK_COMPONENTS = ["polymer", "ligand", "ion", "branched", "lipid"] as const;

// Polymer-only component list for trace-based representations (cartoon / putty) that have no
// meaning on isolated ligands or ions.
export const POLYMER_COMPONENTS = ["polymer"] as const;

// How to render a loaded structure: which representation + colour theme. The default reproduces
// the app's flat ball-and-stick look; the examples drawer overrides it per structure to showcase
// a particular heterogeneity feature (B-factor colouring, ANISOU ellipsoids, etc.).
export type ExampleRepresentation = "ball-and-stick" | "ellipsoid" | "putty" | "cartoon" | "spacefill";

export interface StructureView {
  representation: ExampleRepresentation;
  colorTheme: ColorTheme.BuiltIn | "alt-loc"; // "alt-loc" is our custom theme registered at viewer init
  /** only read when colorTheme is "uniform" */
  uniformColor?: number;
}

export const DEFAULT_VIEW: StructureView = { representation: "ball-and-stick", colorTheme: "element-symbol" };

// Representations that only render on the polymer trace; for these we skip ligand/ion/etc.
export const POLYMER_ONLY_REPRESENTATIONS: ReadonlyArray<ExampleRepresentation> = ["cartoon", "putty"];
