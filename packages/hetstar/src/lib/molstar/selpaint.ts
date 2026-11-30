import { ElementSymbolColors } from "molstar/lib/mol-theme/color/element-symbol";
import type { PaintLayers, ResidueRange } from "./conformers";
import { buildRangesElementQuery, buildResidueQuery, mergeExpressions } from "./queries";

// What the reader painted by hand from the selection menu: a colour, the elements, or a
// metric over a residue set, and residue sets hidden outright. Like the other per-selection
// overlays each paint is kept under the ranges it was made on and outlives the selection.
// Here they become the layers the conformer engine applies (conformers.ts PaintLayers), so
// one pass owns every transparency and overpaint layer of the main view's model.

export interface SelPaintOverlay {
  /** the serialized ranges it was made on */
  key: string;
  ranges: ResidueRange[];
  kind: "color" | "element" | "metric";
  /** what it is, for the menu */
  label: string;
  /** resolved when it was made: one colour over the ranges, or a metric's colour bins;
   * empty for "element", whose layers are per element */
  layers: { color: number; ranges: ResidueRange[] }[];
}

/** the heteroatoms "by element" paints; carbons keep whatever colours the model */
const PAINTED_ELEMENTS: { symbol: string; color: number }[] = [
  { symbol: "N", color: ElementSymbolColors.N },
  { symbol: "O", color: ElementSymbolColors.O },
  { symbol: "S", color: ElementSymbolColors.S },
  { symbol: "P", color: ElementSymbolColors.P },
];

const rangesExpression = (ranges: readonly ResidueRange[]) =>
  mergeExpressions(ranges.map((range) => buildResidueQuery(range.chain, range.from, range.to === range.from ? undefined : range.to)));

export function paintLayersOf(paints: readonly SelPaintOverlay[], hidden: readonly ResidueRange[]): PaintLayers | undefined {
  if (!paints.length && !hidden.length) return undefined;
  const overpaints: { color: number; expression: unknown }[] = [];
  for (const paint of paints) {
    if (paint.kind === "element") {
      for (const { symbol, color } of PAINTED_ELEMENTS) {
        overpaints.push({ color, expression: buildRangesElementQuery(paint.ranges, symbol) });
      }
      continue;
    }
    for (const layer of paint.layers) {
      if (layer.ranges.length) overpaints.push({ color: layer.color, expression: rangesExpression(layer.ranges) });
    }
  }
  return { hidden: hidden.length ? rangesExpression(hidden) : null, overpaints };
}
