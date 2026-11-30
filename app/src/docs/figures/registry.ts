import { DIFFERENCE_FIGURES } from "./difference";
import { QSCORE_FIGURES } from "./qscore";
import { RECIPROCAL_FIGURES } from "./reciprocal";
import { RSCC_FIGURES } from "./rscc";
import type { FigureDef } from "./types";

// Every figure of the docs by id. A figure is computed in the browser when it is first
// scrolled into view: the toy crystal, the toy models and hetkit's own metric functions.

export const FIGURES = {
  ...RECIPROCAL_FIGURES,
  ...RSCC_FIGURES,
  ...QSCORE_FIGURES,
  ...DIFFERENCE_FIGURES,
} satisfies Record<string, FigureDef>;

export type FigureId = keyof typeof FIGURES;
