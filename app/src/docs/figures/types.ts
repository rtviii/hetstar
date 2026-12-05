import type { Scene, View } from "./scene";

// What a figure is made of, once computed: boxes (each a Mol* scene with a few facts under
// it), an optional chart and table, and sentences that quote the computed numbers.

export interface Fact {
  label: string;
  value: string;
  /** colours the value: where a number is the point of the box */
  tone?: "good" | "bad" | "accent";
}

export interface PaneData {
  title: string;
  subtitle?: string;
  scene: Scene;
  facts?: Fact[];
}

export interface LegendItem {
  color: number;
  label: string;
  kind?: "dot" | "surface" | "dash";
}

export interface Series {
  label: string;
  color: number;
  points: [number, number][];
  /** scatter: dots; line: a polyline, with dots when `dots` is set */
  dots?: boolean;
  dashed?: boolean;
}

export interface ChartData {
  kind: "scatter" | "lines";
  title: string;
  xLabel: string;
  yLabel: string;
  series: Series[];
  /** draw y = x */
  diagonal?: boolean;
  xDomain?: [number, number];
  yDomain?: [number, number];
}

export interface TableData {
  head: string[];
  rows: string[][];
}

export interface FigureData {
  panes: PaneData[];
  view: View;
  legend?: LegendItem[];
  charts?: ChartData[];
  table?: TableData;
  /** sentences with the computed numbers in them, shown under the boxes */
  readout?: string[];
}

export interface FigureDef {
  title: string;
  /** boxes per row; default: all in one row */
  columns?: number;
  /** one choice the reader can switch; the figure is rebuilt for each */
  options?: { label: string; choices: { id: string; label: string }[] };
  build: (choice: string) => FigureData;
}
