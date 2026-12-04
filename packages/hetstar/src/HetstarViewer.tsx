"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import MolstarViewer from "./components/MolstarViewer";
import type { MolstarViewer as ViewerInstance, PickInfo } from "./lib/molstar/viewer";
import { MODEL_A_COLOR } from "./lib/molstar/style";
import {
  buildIsosurfaces,
  clipSphereObject,
  DENSITY_QUALITY,
  loadMapCoefficientsMtz,
  loadStructureFactors,
  pdbeMapCoefficientsUrl,
  removeNode,
  setClipObjects,
  setDensityAlpha,
  setReprsPickable,
  TWO_FOFC_COLOR,
  updateIsoSigma,
  type ClipObjectSpec,
  type DensityQuality,
  type DensityReprs,
  type DensityVolumes,
} from "./lib/molstar/density";
import { CARVE_RADIUS, carveDensityToStructure } from "./lib/molstar/carve";
import {
  applyRepStyle,
  BORN_HIDDEN,
  compSplitFromTable,
  ensureLabComponents,
  BOND_STICKS_SIZE,
  NO_HYDROGENS,
  overlaySpec,
  reprSpecForRole,
  REP_SCALE_RANGE,
  repTypeOfKind,
  sanitizeRepStyle,
  SELREP_BALLSTICK_SIZE,
  type CompSplit,
  type RepKind,
  type RepStyle,
  type RepType,
} from "./lib/molstar/repstyle";
import { applyModelVisibility, syncSideChains, type ModelPaint } from "./lib/molstar/appearance";
import {
  applyConformerStyling,
  applyLetterLayers,
  componentsForStructure,
  hiddenConformerSelectors,
  planConformers,
  representationRefsForStructure,
  residueIdKey,
  MODULE_STICKS_TAG,
  type ResidueRange,
} from "./lib/molstar/conformers";
import { MetricProjector, samplerForVolume, trackToPoints } from "./lib/molstar/project";
import {
  altSelectorsLoci,
  buildAtomQuery,
  buildResidueQuery,
  buildWatersQuery,
  executeQuery,
  mergeExpressions,
  residueLoci,
  selectionLoci,
} from "./lib/molstar/queries";
import { addDistanceMeasurement, clearMeasurements, measurementCount } from "./lib/molstar/measurements";
import { bondKey, computeBonds, isWaterEnd, type BondAtomRef, type BondEndInfo, type BondPair } from "./lib/molstar/interactions";
import { ensureBondDashes, setBondDashesClip, type BondDash, type BondDashRefs } from "./lib/molstar/bond-dashes";
import { ALT_FALLBACK_COLOR, AltColors } from "./lib/molstar/altloc-theme";
import { paintLayersOf, type SelPaintOverlay } from "./lib/molstar/selpaint";
import {
  metricPaintLayers,
  selectionsOverlap,
  subtractSelection,
  unionSelection,
  wholeChains,
  wholeSecondaryElements,
  withNeighbours,
} from "./lib/lab/selection-tools";
import {
  addRange,
  EMPTY_SELECTION,
  formatRanges,
  normalizeRanges,
  normalizeSelection,
  rangesContain,
  selectionIsEmpty,
  selectionToRanges,
  toggleAtoms,
  toggleResidue,
  type AtomSel,
  type LabSelection,
} from "./lib/lab/selection";
import {
  loadLoci,
  locusLabel,
  LOCUS_RSCC_DOMAIN,
  newLocus,
  saveLoci,
  type Locus,
  type LocusModel,
  type LocusScore,
} from "./lib/lab/loci";
import { syncLocusComponents, type LocusNodes } from "./lib/molstar/loci";
import { modelColumnName, modelDetailRows, modelDisplayName } from "./lib/dpdb/names";
import StyleBoard from "./components/board/StyleBoard";
import {
  appearanceShows,
  appearanceWith,
  colorSourceGroups,
  colorSourceLabel,
  isShapeRow,
  lookOfSource,
  lookSource,
  lookTip,
  locusOfSource,
  locusSource,
  metricCell,
  metricOfSource,
  metricSource,
  modelTarget,
  repOfRow,
  SCOPE_ALL,
  shapeGroups,
  shapeTip,
  SOURCE_GHOST,
  SOURCE_NONE,
  TARGET_MAP,
  TARGET_SEQUENCE,
  type BoardCell,
  type BoardRowId,
  type BoardScope,
  type BoardTab,
  type BoardTarget,
  type ColorSourceId,
} from "./components/board/board";
import DensityFlyout from "./components/compare/DensityFlyout";
import EntryCard from "./components/compare/EntryCard";
import EntryChip from "./components/compare/EntryChip";
import SelectionActionsPopup, {
  type ActionTarget,
  type ClipMode,
  type GrowActions,
  type MenuLocus,
  type PaintActions,
  type PickMode,
} from "./components/compare/SelectionActionsPopup";
import SelectionFlyout, { type SelectionSummary } from "./components/compare/SelectionFlyout";
import HoldMenu, { type HoldGroup, type HoldItem, type HoldRow } from "./components/compare/HoldMenu";
import type { BondRow } from "./components/compare/BondList";
import StyleTray from "./components/compare/StyleTray";
import { dynamicpdbPreset } from "./presets/dynamicpdb";
import type { HetstarPreset } from "./presets/types";
import { useNoModule } from "./module";
import LociTray from "./components/compare/LociTray";
import { CARD_SHELL, CardBoundsContext, Spinner, useStoredFlag, type TipContent } from "./components/compare/ui";
import ModelsSwitchboard from "./components/switchboard/ModelsSwitchboard";
import {
  initialModelCards,
  isLoadable,
  isSmallFile,
  modelIdentityColors,
  withCard,
  withMainMoved,
  type ModelCards,
  type SwitchboardOptions,
} from "./components/switchboard/cards";
import { TRACK_THEME_NAME, TrackColorThemeProvider, trackPaint, type TrackPaint } from "./lib/molstar/track-theme";
import type { HoverTarget } from "./components/switchboard/SwitchboardBox";
import { useModelBundles } from "./hooks/useModelBundles";
import { useSceneModels, type SceneModelSpec } from "./hooks/useSceneModels";
import { useModelMetrics, type PrimaryModel } from "./hooks/useModelMetrics";
import { NOT_COMPUTED } from "./lib/lab/metric-engine";
import { useStoredResidueData } from "./hooks/useStoredResidueData";
import { afterPaint } from "./lib/lab/after-paint";
import { createComputeWorker } from "./lib/lab/compute-worker";
import { createEmitter } from "./lib/lab/emitter";
import { createStore, useStoreValue, type ReadableStore } from "./lib/lab/store";
import { timing } from "./lib/lab/timing";
import { bundleFromText, conformerPlanOf, fetchModelText, memberTablesOfFile } from "./lib/lab/model-bundle";
import { bondVariabilityTrack, type MemberBondRecord } from "./lib/lab/bond-variability";
import { syncSelRepOverlays, type SelRepOverlay } from "./lib/molstar/selrep";
import SequenceLanes from "./components/lanes/SequenceLanes";
import { makeMetricLane } from "./components/lanes/PlotLanes";
import type { LaneMetric, LaneMetricSource } from "./components/lanes/types";
import { fetchPdbeAnnotations, mapAnnotations, type AnnotationsBySource, type PdbeRaw } from "./lib/annotations/pdbe";
import {
  displayDomain,
  METRIC_ORDER,
  METRIC_UI,
  metricDescription,
  metricLabel,
  metricTooltip,
  metricUnit,
  type MetricId,
} from "./components/compare/metrics";
import { WATER_COMPS, type ProvenanceRecord, type StageId, type StageState } from "./lib/lab/entries";
import {
  defaultMainModel,
  defaultReferenceId,
  depositedModel,
  pickMainModel,
  ROLE_LABELS,
  type EntryManifest,
  type LoadableModel,
  type ManifestModel,
} from "./lib/dpdb/types";
import { resolveEntry } from "./lib/dpdb/resolve";
import { withheldMetrics } from "./lib/dpdb/sampleworks";
import { configureDpdb, toFetchableUrl, type DpdbConfig } from "./lib/dpdb/client";
import {
  buildSequenceModel,
  describeEntry,
  isHeavy,
  readSecondaryStructure,
  residueKey,
  summarizeAltlocs,
  summarizeEnsemble,
  type AtomTable,
  type MolCifFile,
  type ResidueRef,
} from "@dynamic-pdb/hetkit/model";
import type { AltGroupSelector } from "./lib/molstar/queries";
import { FALLBACK_RESOLUTION, RSCC_DEFAULT_MASK_RADIUS, type Track } from "@dynamic-pdb/hetkit/metrics";
import { Structure, StructureElement } from "molstar/lib/mol-model/structure";
import { ElementSymbolColors } from "molstar/lib/mol-theme/color/element-symbol";
import { setSubtreeVisibility } from "molstar/lib/mol-plugin/behavior/static/state";

// HetstarViewer: the models of one entry against their shared map. One of them is the MAIN
// view's model (qFit by default, any other on request from its card in the Models
// Switchboard): picks, the lanes and the conformer tools act on it, and it is drawn
// COLLAPSED to its highest-occupancy conformer — expand per residue via the Selection Actions
// Panel on right click, or force one letter everywhere with the Conformer state buttons. The
// other models stand behind it as translucent ghosts, each shown or hidden on its own (the
// deposited one is shown on load). Density and metric projection ride on top; what every
// one of them is drawn as and coloured by is the style board's (components/board).

// Bonds touching any of the ranges. Only non-water ends count: a water's auth seq must not
// accidentally match a polymer range.
function bondsForRanges(bonds: readonly BondPair[], ranges: readonly ResidueRange[]): BondPair[] {
  const touches = (e: BondEndInfo) => !isWaterEnd(e) && rangesContain(ranges, e.chain, e.seq);
  return bonds.filter((p) => touches(p.a) || touches(p.b));
}

// The dashes of every bond overlay with what they join: the partner residues (drawn as
// sticks) and the partner waters (drawn as small spheres), all from exactly the segments the
// bond list was computed from. A segment is dropped when either end's conformer letter is
// hidden on its residue (hiddenAltKeys: `chain|seq|letter`); shared "" segments always draw.
// Each half of a dash takes the colour its end is drawn in (`endColor`).
function dashesForOverlays(
  bonds: readonly BondPair[],
  overlays: readonly { key: string; ranges: ResidueRange[] }[],
  hiddenAltKeys: ReadonlySet<string>,
  endColor: (end: BondEndInfo, alt: string, atom: BondAtomRef) => number,
): {
  dashes: BondDash[];
  waters: { chain: string; seq: number; alts: string[] }[];
  partners: { chain: string; seq: number }[];
} {
  const pairs = new Map<string, BondPair>(); // overlapping overlays share pairs
  for (const ov of overlays) for (const p of bondsForRanges(bonds, ov.ranges)) pairs.set(bondKey(p), p);
  const dashes: BondDash[] = [];
  // both ends come from SURVIVING segments only, waters with the letters those segments use,
  // so a partner (or a water altloc copy) whose every dash is hidden is not drawn either
  const waters = new Map<string, { chain: string; seq: number; alts: Set<string> }>();
  const partners = new Map<string, { chain: string; seq: number }>();
  const addEnd = (e: BondEndInfo, alt: string) => {
    const k = `${e.chain}|${e.seq}`;
    if (!isWaterEnd(e)) {
      partners.set(k, { chain: e.chain, seq: e.seq });
      return;
    }
    let w = waters.get(k);
    if (!w) waters.set(k, (w = { chain: e.chain, seq: e.seq, alts: new Set() }));
    w.alts.add(alt);
  };
  for (const p of pairs.values()) {
    for (const s of p.segments) {
      if (s.altA && hiddenAltKeys.has(`${p.a.chain}|${p.a.seq}|${s.altA}`)) continue;
      if (s.altB && hiddenAltKeys.has(`${p.b.chain}|${p.b.seq}|${s.altB}`)) continue;
      addEnd(p.a, s.altA);
      addEnd(p.b, s.altB);
      const letter = s.altA || s.altB;
      dashes.push({
        start: s.a,
        end: s.b,
        colorStart: endColor(p.a, s.altA, s.atomA),
        colorEnd: endColor(p.b, s.altB, s.atomB),
        label: `${p.a.comp}${p.a.seq} — ${p.type} — ${p.b.comp}${p.b.seq}${letter ? ` (conformer ${letter})` : ""}`,
      });
    }
  }
  return {
    dashes,
    waters: [...waters.values()].map((w) => ({ ...w, alts: [...w.alts] })),
    partners: [...partners.values()],
  };
}


/** every metric paint in the 3D views; one range per metric, so a colour means one value everywhere */
interface Paints {
  /** on the main view's model */
  main: TrackPaint | null;
  /** on every model that is drawn somewhere and shows a metric, by model id (the main one included) */
  models: ReadonlyMap<string, TrackPaint>;
  domains: ReadonlyMap<MetricId, [number, number]>;
}
const NO_PAINTS: Paints = { main: null, models: new Map(), domains: new Map() };
const NO_PLAN = planConformers(null);

type LaneAnswer = LaneMetric | string | undefined;
/** one LaneMetricSource and what it has handed out (see laneMetrics in the viewer) */
interface LaneMetricsState {
  source: LaneMetricSource;
  /** every answer the source gave: what the next pass checks to decide whether it still holds */
  given: Map<string, LaneAnswer>;
  /** resolves a metric now; handed the last answer for it, which it returns again when the track is the same */
  resolve: (id: string, last: LaneAnswer) => LaneAnswer;
}
/** `last`: the newest answer per metric over every source of one viewer, so that an entry
 * keeps its identity from one source to the next while its track is the same */
function laneMetricsState(resolve: LaneMetricsState["resolve"], last: Map<string, LaneAnswer>): LaneMetricsState {
  const state: LaneMetricsState = {
    given: new Map(),
    resolve,
    source: {
      get(id) {
        if (state.given.has(id)) return state.given.get(id);
        const value = state.resolve(id, last.get(id));
        last.set(id, value);
        state.given.set(id, value);
        return value;
      },
    },
  };
  return state;
}
/** one empty list for every model that is not an ensemble, so memoized children see no change */
const NO_MEMBERS: number[] = [];

/** what a model is painted with: its metric when that resolved, else its look, else the ghost */
function paintOf(color: ColorSourceId, track: TrackPaint | undefined): ModelPaint {
  if (track) return { kind: "track", paint: track };
  const mode = lookOfSource(color);
  return mode ? { kind: "color", mode } : { kind: "ghost" };
}

/** the list handed in, or the one from the render before when it holds the same items in the same order */
function useSameList<T>(list: T[]): T[] {
  const kept = useRef(list);
  const previous = kept.current;
  if (previous !== list && (previous.length !== list.length || previous.some((item, i) => item !== list[i]))) {
    kept.current = list;
  }
  return kept.current;
}

function sameScope(a: BoardScope, b: BoardScope): boolean {
  return a.kind === b.kind && (a.kind !== "model" || (b.kind === "model" && a.modelId === b.modelId));
}

function formatBound(value: number): string {
  return Math.abs(value) >= 100 ? value.toFixed(0) : value.toFixed(2);
}
const DEFAULT_CLIP_RADIUS = 5;
// the hold menu opens once the right button has been down this long without the pointer
// leaving the spot (a right drag pans the camera and must stay one)
const HOLD_MS = 160;
const HOLD_SLOP = 4;
/** what the main view frames after a click on a replica at a spot the main model lacks, in angstrom */
const NAVIGATE_RADIUS = 8;
// how long the member slider rests before the interaction pass runs on the frame it stopped on
const BONDS_SETTLE_MS = 120;
// structure-factor downloads above this ask before fetching (PanDDA deposits run to hundreds of MB)
const SF_CONFIRM_MB = 50;

/** stable identity of a residue-range set — the key persistent overlays live under */
function rangesKey(ranges: ResidueRange[]): string {
  return ranges
    .map((r) => `${r.chain}:${r.from}-${r.to}`)
    .sort()
    .join(",");
}

function initialStages(): Record<StageId, StageState> {
  return {
    catalogue: "pending",
    models: "pending",
    tables: "pending",
    "sf-fetch": "pending",
    fft: "pending",
    carve: "pending",
    iso: "pending",
  };
}

function residueCentroid(table: AtomTable, picked: PickInfo): [number, number, number] | null {
  let n = 0, x = 0, y = 0, z = 0;
  table.residues.forEach((res) => {
    if (res.ref.chain !== picked.chainId || res.ref.seq !== picked.authSeqId) return;
    for (const r of res.rows) {
      const e = table.element[r];
      if (e === "H" || e === "D") continue;
      n++; x += table.x[r]; y += table.y[r]; z += table.z[r];
    }
  });
  return n > 0 ? [x / n, y / n, z / n] : null;
}

// Heavy-atom centroid of the whole selection plus the radius that encloses it — the
// popup's clip sphere starts at fitRadius instead of the single-residue default.
function selectionStats(
  table: AtomTable,
  ranges: readonly ResidueRange[],
): { centroid: [number, number, number]; fitRadius: number } | null {
  const rows: number[] = [];
  let x = 0, y = 0, z = 0;
  table.residues.forEach((res) => {
    if (!rangesContain(ranges, res.ref.chain, res.ref.seq)) return;
    for (const r of res.rows) {
      const e = table.element[r];
      if (e === "H" || e === "D") continue;
      rows.push(r);
      x += table.x[r]; y += table.y[r]; z += table.z[r];
    }
  });
  if (!rows.length) return null;
  const c: [number, number, number] = [x / rows.length, y / rows.length, z / rows.length];
  let maxD2 = 0;
  for (const r of rows) {
    const dx = table.x[r] - c[0], dy = table.y[r] - c[1], dz = table.z[r] - c[2];
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > maxD2) maxD2 = d2;
  }
  return { centroid: c, fitRadius: Math.sqrt(maxD2) + 2.5 };
}

/** the mean of a per-residue track over the residues of the ranges (over all of them with no
 * ranges); null when none of them carries a value */
function trackMeanOver(track: Track, ranges: readonly ResidueRange[] | null): number | null {
  let sum = 0;
  let n = 0;
  track.keys.forEach((ref, i) => {
    const value = track.values[i];
    if (Number.isNaN(value) || (ranges && !rangesContain(ranges, ref.chain, ref.seq))) return;
    sum += value;
    n++;
  });
  return n ? sum / n : null;
}

/** a metric of the hold menu's target, one value per loaded model: what the readout card shows */
interface MetricReadout {
  target: string;
  metric: string;
  unit: string;
  digits: number;
  computing?: boolean;
  error?: string;
  rows: { name: string; value: number | null; note?: string }[];
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.text();
}

async function fetchBytes(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.arrayBuffer();
}

// provenance prose for a model: the RCSB example rows bring their own; catalogue models get what
// the artifact record says about them
function describeModel(m: ManifestModel): string {
  if (m.note) return m.note;
  const bits = [ROLE_LABELS[m.role], m.format === "pdb" ? "pdb, converted to mmCIF on load" : (m.format ?? "unknown format")];
  if (m.sizeBytes != null) bits.push(`${(m.sizeBytes / 1e6).toFixed(2)} MB`);
  if (m.sha256) bits.push(`sha256 ${m.sha256.slice(0, 12)}`);
  if (m.software) bits.push(m.software);
  return `${m.title} from the Dynamic PDB catalogue (${bits.join(", ")})`;
}

/** what the pointer is over in 3D, at the canvas's bottom left; the only thing that renders on a hover */
function HoverReadout({ store, atoms }: { store: ReadableStore<PickInfo | null>; atoms: boolean }) {
  const info = useStoreValue(store);
  if (!info) return null;
  return (
    <div className={`hs-value px-1.5 py-0.5 ${CARD_SHELL}`}>
      {info.compId} {info.chainId}/{info.authSeqId}
      {atoms && info.atomId ? ` ${info.atomId}` : ""}
      {info.altId ? ` alt ${info.altId}` : ""}
    </div>
  );
}

export interface HetstarViewerProps {
  /** dpdb_xxxxxxxx id (or a PDB id from the alias map / RCSB examples). Reloads when it changes. */
  entryId: string;
  /** the entry's model the main view opens on; omitted, the viewer picks. A change within the
   * same entry switches the main view in place. */
  modelId?: string | null;
  /**
   * Where catalogue calls and non-CORS artifact downloads go. Defaults target the dev proxy
   * routes of the hetstar app (/api/dpdb, /api/dpdb-file); on dynamicpdb.com pass
   * { apiBase: "/api/v1" } and an empty fileProxy once the files host sends CORS.
   */
  dpdb?: DpdbConfig;
  /** classes for the outer wrapper; the viewer fills whatever box it is given */
  className?: string;
  /** the lanes strip's height whenever it changes, so a host whose box is fixed can grow it;
   * the strip starts at DEFAULT_LANES_HEIGHT */
  onLanesHeight?: (px: number) => void;
  /** the consumer's look and example list (presets/); default the dynamicpdb card look. Read
   * at mount: the rep style and colour themes do not follow later changes. */
  preset?: HetstarPreset;
  /** the Models Switchboard dock (replicas of the entry's models, bottom right); false removes it */
  switchboard?: boolean | SwitchboardOptions;
  /** the entry rail (left) at first visit: a host that already describes the entry beside the
   * viewer passes "hidden". The reader's own show/hide is remembered and wins afterwards. */
  rail?: "open" | "hidden";
}

/** the lanes strip's height before any lane is toggled or the divider dragged, px */
export const DEFAULT_LANES_HEIGHT = 260;
const LANES_PAD = 0; // the strip has no padding of its own: the lanes panel runs edge to edge
const LANES_MIN = 96;

function clampLanes(h: number): number {
  const max = typeof window === "undefined" ? 600 : window.innerHeight * 0.6;
  return Math.round(Math.min(max, Math.max(LANES_MIN, h)));
}

export default function HetstarViewer({
  entryId,
  modelId = null,
  dpdb,
  className,
  onLanesHeight,
  preset = dynamicpdbPreset,
  switchboard = true,
  rail = "open",
}: HetstarViewerProps) {
  configureDpdb(dpdb);
  const [railOpen, setRailOpen] = useStoredFlag("hetstar.rail.open", rail !== "hidden");
  // the preset's themes plus the one a metric is painted on the model with (read at mount)
  const mainColorThemes = useMemo(() => [...preset.colorThemes, TrackColorThemeProvider], [preset.colorThemes]);
  const [viewer, setViewer] = useState<ViewerInstance | null>(null);
  // the parsed model files of the entry, shared with the switchboard boxes
  const bundles = useModelBundles();
  const { reset: resetBundles, seed: seedBundle, request: requestBundle } = bundles;
  const storedResidueData = useStoredResidueData();
  // the user's pick of the model the others are compared against; null follows the default
  const [referenceChoice, setReferenceChoice] = useState<string | null>(null);
  // one card per model of the entry: its replica, its place in the main view, its two looks
  const [cards, setCards] = useState<ModelCards>({});
  // the models whose replica is on while the dock is open
  const [boxedModelIds, setBoxedModelIds] = useState<readonly string[]>([]);
  const switchboardOptions = typeof switchboard === "object" ? switchboard : undefined;
  const [switchboardOpen, setSwitchboardOpen] = useState(switchboardOptions?.defaultOpen ?? true);
  const switchboardOptionsRef = useRef(switchboardOptions);
  switchboardOptionsRef.current = switchboardOptions;
  // hover from any source (3D, lanes, bond list), mirrored onto the switchboard boxes
  const hoverBus = useMemo(() => createEmitter<HoverTarget>(), []);

  // --- loader / entry state ---
  const [entryInput, setEntryInput] = useState(entryId);
  const [entry, setEntry] = useState<EntryManifest | null>(null);
  // The thread the work that takes seconds runs on: an entry's maps (the Fourier transform
  // of its structure factors, the carve around the model) and the costly scores (a model's
  // RSCC and Q-score, a locus's RSCC). One per entry: letting it go with the entry frees
  // the tables and the maps it was sent.
  const computeEntryId = entry?.id ?? null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const computeWorker = useMemo(() => createComputeWorker(), [computeEntryId]);
  useEffect(() => () => computeWorker.dispose(), [computeWorker]);
  // the model the main view holds: set with the entry, changed in place by switchMain
  const [mainModelId, setMainModelId] = useState<string | null>(null);
  // a model asked to become the main view while its file is still on its way
  const [pendingMainId, setPendingMainId] = useState<string | null>(null);
  // bumps with every entry load: a scene of its own, cleared before it is built
  const [sceneSerial, setSceneSerial] = useState(0);
  const [loading, setLoading] = useState(false);
  const [stages, setStages] = useState<Record<StageId, StageState>>(initialStages());
  const [provenance, setProvenance] = useState<ProvenanceRecord[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  // the main view's model: its text (what Mol* loads), its first frame and its parsed file
  const [aText, setAText] = useState<string | null>(null);
  const [aTable, setATable] = useState<AtomTable | null>(null);
  const [aFile, setAFile] = useState<MolCifFile | null>(null);
  const [primaryLoaded, setPrimaryLoaded] = useState(false);
  // The main view's model is loaded with nothing drawn and put together hidden: whatever
  // makes a representation on it while mainHiddenRef is set makes it born hidden, and the
  // visibility pass, the last of the passes that build it, shows it whole. No build in
  // another look is ever on screen.
  const [mainRevealed, setMainRevealed] = useState(false);
  const mainHiddenRef = useRef(true);
  // a fresh scene has no camera placement yet: the model is framed as it is shown
  const frameOnRevealRef = useRef(false);
  // which MODEL frame of a multi-model (ensemble) main model is on screen
  const [memberIndex, setMemberIndex] = useState(0);
  // the member asked for: what the sliders show. It moves with every input event, while
  // memberIndex and everything computed from the frame follow once Mol* has that frame up.
  const [memberTarget, setMemberTarget] = useState(0);
  // bumps with memberIndex, once a member scrub's Mol* commit has landed
  const [frameVersion, setFrameVersion] = useState(0);

  // --- density state ---
  const [densityState, setDensityState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  // maps compute in the background but stay hidden until the tray's density icon turns
  // them on; show2fofc stays true so that one click reveals the 2Fo-Fc
  const [showDensity, setShowDensity] = useState(false); // master switch over both maps
  const [show2fofc, setShow2fofc] = useState(true);
  const [showFofc, setShowFofc] = useState(false);
  const [sigma, setSigma] = useState(1.5);

  // --- selection / conformers / clip ---
  // the selection is normalized author-keyed ranges refined by individual atoms; a plain
  // click replaces it, shift-click (3D and lanes) toggles the clicked element in/out.
  // Residue-level consumers read the derived residueRanges below.
  const [sel, setSel] = useState<LabSelection>(EMPTY_SELECTION);
  // picking granularity: residue-wise (default), atom/bond-wise, or measure (two atom
  // clicks add a distance). Session preference; never cleared on entry switch.
  const [pickMode, setPickMode] = useState<PickMode>("residue");
  // what the pointer is over in 3D. A store, not state: it changes at pointer rate, and as
  // state it re-rendered this whole component and everything under it on every residue
  // crossed; only the readout and the lanes' hover column read it.
  const hoverStore = useMemo(() => createStore<PickInfo | null>(null), []);
  const [shownConformers, setShownConformers] = useState<ReadonlySet<string>>(new Set());
  const [globalAlt, setGlobalAlt] = useState<string | null>(null);
  // the preset's module (module.ts), fixed at mount like the rest of the preset, and its
  // state for the model on screen, which is the module's to read: undefined = untouched
  const [useModule] = useState(() => preset.module?.useModule ?? useNoModule);
  const [moduleState, setModuleState] = useState<unknown>(undefined);
  // individually toggled-off conformers of expanded residues (`${residueKey}|${letter}`);
  // the structure layers, the selection marker and the bonds overlay all subtract them
  const [mutedAlts, setMutedAlts] = useState<ReadonlySet<string>>(new Set());
  const [clip, setClip] = useState<{
    center: [number, number, number];
    radius: number;
    includeModel: boolean;
  } | null>(null);
  // the Selection Actions Panel's anchor; it always targets the whole selection
  const [popup, setPopup] = useState<{ x: number; y: number } | null>(null);
  // the hold menu (right button held on the canvas): where it opened and what the press landed on
  const [hold, setHold] = useState<{ x: number; y: number; pick: PickInfo | null } | null>(null);
  // true from the moment a hold opens the menu until the next press: the release that ends the
  // hold reaches Mol* as a right click, which must not open the Selection Actions Panel too
  const holdOpenedRef = useRef(false);
  // the last metric asked for from the hold menu; the serial drops an answer that was overtaken
  const [metricReadout, setMetricReadout] = useState<MetricReadout | null>(null);
  const readoutSerialRef = useRef(0);
  const viewBoxRef = useRef<HTMLDivElement>(null);

  // --- persistent per-selection overlays ---
  // Both kinds are keyed by the serialized residue ranges they were created from and
  // OUTLIVE the selection: they stay until toggled off on the same ranges, or reset.
  // bondOverlays: app-drawn bond dashes (one shared node) + a lab-bonds waters component.
  // selRepOverlays: a representation override (atoms/sticks) on a lab-selrep component.
  const [bondOverlays, setBondOverlays] = useState<{ key: string; ranges: ResidueRange[] }[]>([]);
  const bondWatersRef = useRef<string | null>(null);
  const bondWatersReprRef = useRef<string | null>(null);
  const bondSticksRef = useRef<string | null>(null);
  const bondDashRef = useRef<BondDashRefs | null>(null);
  // bumps when the bond overlay's partner sticks were rebuilt: the selection marker goes
  // onto the fresh representation
  const [bondSticksVersion, setBondSticksVersion] = useState(0);
  // model clip objects in force (the isolate sphere), kept by the clip task so
  // the bond overlay's freshly rebuilt nodes start out cut the same way
  const modelClipRef = useRef<ClipObjectSpec[]>([]);
  // the sphere last written to the density surfaces, and the surfaces it was written to
  const densityClipRef = useRef<{ reprs: DensityReprs; sphereKey: string } | null>(null);
  const [selRepOverlays, setSelRepOverlays] = useState<SelRepOverlay[]>([]);
  const selRepRefs = useRef(new Map<string, string>());
  // selPaints: a colour, the elements or a metric painted on a residue set from the
  // selection menu; hiddenRanges: residues hidden from it. Layers of the conformer pass.
  const [selPaints, setSelPaints] = useState<SelPaintOverlay[]>([]);
  const [hiddenRanges, setHiddenRanges] = useState<ResidueRange[]>([]);
  // the module-sticks overlay component (lab-modulesticks), see the module section
  const moduleSticksRef = useRef<string | null>(null);

  // --- distance measurements ---
  // the armed first atom of a two-click measure; version bumps refresh the count readout
  const [measureArm, setMeasureArm] = useState<{ chain: string; seq: number; atom: string; alt: string; comp: string } | null>(null);
  const measureArmRef = useRef<typeof measureArm>(null);
  useEffect(() => {
    measureArmRef.current = measureArm;
  }, [measureArm]);
  const [measureVersion, setMeasureVersion] = useState(0);
  // unique serializer keys so queued measurement writes never displace each other
  const measureSeqRef = useRef(0);

  // the residue-level view of the selection (atom parents included, adjacent parents
  // merged) — what every residue-keyed consumer reads; sel stays the source of truth
  const residueRanges = useMemo(() => selectionToRanges(sel), [sel]);

  // --- loci: selections set apart, each with a component, a row in the stack and metrics
  // (persisted per entry; the scores and the paint are session-only) ---
  const [loci, setLoci] = useState<Locus[]>([]);
  const [lociOpen, setLociOpen] = useState(false);
  const locusNodesRef = useRef<LocusNodes>(new Map());
  const [locusScores, setLocusScores] = useState<ReadonlyMap<string, LocusScore>>(() => new Map());
  const [locusComputing, setLocusComputing] = useState<ReadonlySet<string>>(() => new Set());
  const [paintLocusId, setPaintLocusId] = useState<string | null>(null);
  // what the Models Switchboard is on: every whole model (null), or one locus across them
  const [perspectiveId, setPerspectiveId] = useState<string | null>(null);
  const lociKey = useMemo(() => loci.map((locus) => `${locus.id}:${JSON.stringify(locus.selection)}`).join(";"), [loci]);

  // --- PDBe annotations (lanes) ---
  const [pdbeRaw, setPdbeRaw] = useState<PdbeRaw | "loading" | null>(null);

  // --- colour: one choice per target, all made on the style board ---
  // the 2Fo-Fc surface (a metric, or a locus through paintLocusId above)
  const [metricId, setMetricId] = useState<MetricId | "none">("none");
  // every metric paint of the 3D views: set by an effect below the metrics; held as state
  // because the styling effects that read it are declared above them (declaration order is
  // the serializer's order)
  const [paints, setPaints] = useState<Paints>(NO_PAINTS);
  const structurePaint = paints.main;
  // the residues of the sequence lane
  const [sequenceColorId, setSequenceColorId] = useState<MetricId | "none">("none");
  // the style board: closed, or open on everything, on one model, or on the sequence lane
  const [colorBoard, setColorBoard] = useState<{ open: boolean; scope: BoardScope; focus: string | null }>({
    open: false,
    scope: SCOPE_ALL,
    focus: null,
  });
  const [projected, setProjected] = useState<{ id: MetricId; domain: [number, number] } | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  // --- layout: height of the lanes strip ---
  // sized to the enabled lanes (SequenceLanes reports its natural height) unless the divider
  // was dragged; a change of content drops the override, so enabling a lane always grows it
  const [lanesNatural, setLanesNatural] = useState(DEFAULT_LANES_HEIGHT - LANES_PAD);
  const [lanesOverride, setLanesOverride] = useState<number | null>(null);
  const lanesHeight = lanesOverride ?? clampLanes(lanesNatural + LANES_PAD);
  const onNaturalHeight = useCallback((px: number) => {
    setLanesNatural(px);
    setLanesOverride(null);
  }, []);
  // the strip folds away to a chip at the canvas's bottom left; a host sizing its box by the
  // strip is told it takes no room then
  const [lanesOpen, setLanesOpen] = useStoredFlag("hetstar.lanes.open", true);
  useEffect(() => {
    onLanesHeight?.(lanesOpen ? lanesHeight : 0);
  }, [lanesHeight, lanesOpen, onLanesHeight]);

  // --- style (tray) ---
  // the knobs every model shares (mesh quality, the size of each representation) and
  // the look last chosen for the main view's model; what each model is drawn as and coloured
  // by is on its card
  const [baseStyle, setBaseStyle] = useState<RepStyle>(preset.repStyle);
  const mainCard = mainModelId ? cards[mainModelId] : undefined;
  const mainRep: RepKind = mainCard?.look.rep ?? preset.repStyle.type;
  const mainSideChains = mainRep === "cartoon-sticks";
  const mainLook = mainCard ? lookOfSource(mainCard.look.color) : null;
  const repStyle = useMemo<RepStyle>(
    () => ({ ...baseStyle, type: repTypeOfKind(mainRep), colorMode: mainLook ?? baseStyle.colorMode }),
    [baseStyle, mainRep, mainLook],
  );
  // the colour each model is known by: it stays with the model when another becomes the main view
  const identityColors = useMemo(
    () => modelIdentityColors(entry?.models ?? [], entry ? (defaultMainModel(entry.models)?.id ?? null) : null),
    [entry],
  );
  const mainColor = (mainModelId ? identityColors.get(mainModelId) : undefined) ?? MODEL_A_COLOR;
  const [densityOpacity, setDensityOpacity] = useState(1);
  const [densityQuality, setDensityQuality] = useState<DensityQuality>("auto");
  const [densityBusy, setDensityBusy] = useState(false);
  // bumps whenever the density reprs are torn down and rebuilt (quality change): clip,
  // visibility, opacity and metric projection re-apply to the NEW repr refs
  const [densityVersion, setDensityVersion] = useState(0);

  const volsRef = useRef<DensityVolumes | null>(null);
  const reprsRef = useRef<DensityReprs | null>(null);
  const projectorRef = useRef(new MetricProjector());
  const densityRunRef = useRef<string | null>(null);
  const hoverKeyRef = useRef<string | null>(null);
  const selectionRef = useRef<LabSelection>(EMPTY_SELECTION); // click handler reads the live selection
  const autoLoadRef = useRef<string | null>(null);
  // the popovers and flyouts place themselves inside this box (CardBoundsContext)
  const rootRef = useRef<HTMLDivElement>(null);
  // the components effect reads the style through a ref so style changes never rebuild
  // components (applyRepStyle restyles them in place)
  const repStyleRef = useRef(repStyle);
  useEffect(() => {
    repStyleRef.current = repStyle;
  }, [repStyle]);
  const mainColorRef = useRef(mainColor);
  useEffect(() => {
    mainColorRef.current = mainColor;
  }, [mainColor]);
  // what a model was showing when the main view left it (the member on screen, the expanded
  // and muted conformers, the state choices), given back when the main view returns to it
  const keptModelStateRef = useRef(
    new Map<
      string,
      {
        memberIndex: number;
        shownConformers: ReadonlySet<string>;
        globalAlt: string | null;
        moduleState: unknown;
        mutedAlts: ReadonlySet<string>;
      }
    >(),
  );
  const liveModelStateRef = useRef({ memberIndex, shownConformers, globalAlt, moduleState, mutedAlts });
  liveModelStateRef.current = { memberIndex, shownConformers, globalAlt, moduleState, mutedAlts };
  // the member to step back to once the returning model is loaded
  const restoreMemberRef = useRef(0);
  // set once the hooks they belong to exist, further down
  const resetSceneModelsRef = useRef<() => void>(() => undefined);
  const switchMainRef = useRef<(modelId: string) => void>(() => undefined);
  const entryRef = useRef(entry);
  useEffect(() => {
    entryRef.current = entry;
  }, [entry]);
  // the density load flow builds surfaces born hidden/visible from the CURRENT toggles
  // without gaining them as deps
  const visRef = useRef({ showDensity, show2fofc, showFofc });
  useEffect(() => {
    visRef.current = { showDensity, show2fofc, showFofc };
  }, [showDensity, show2fofc, showFofc]);

  // Serialize async Mol* pipelines: nothing runs concurrently, and while busy the
  // latest request wins PER KEY — rapid updates of one concern (say, conformer styling
  // on every pick) collapse to the newest, without dropping a different concern (say,
  // the ghost transparency or a representation switch) that queued in between.
  const makeSerializer = (onIdle?: () => void) => {
    const busy = { current: false };
    const pending = new Map<string, () => Promise<void>>();
    const run = (key: string, fn: () => Promise<void>, onError: (e: unknown) => void) => {
      if (busy.current) {
        // delete-then-set: a re-enqueued key moves to the tail, so pending order
        // always matches the latest enqueue order (declaration order of the effects)
        pending.delete(key);
        pending.set(key, fn);
        return;
      }
      busy.current = true;
      void fn()
        .catch(onError)
        .finally(() => {
          busy.current = false;
          const next = pending.entries().next();
          if (!next.done) {
            const [k, p] = next.value;
            pending.delete(k);
            run(k, p, onError);
          } else {
            onIdle?.();
          }
        });
    };
    return Object.assign(run, { busy: () => busy.current || pending.size > 0 });
  };
  const runProjectionRef = useRef(makeSerializer());
  // the timing probe (lib/lab/timing.ts) ends a switch of the main view at the first painted
  // frame after the new model is in and the styling queue has run dry
  const timingLoadedRef = useRef(false);
  const settleTimingRef = useRef<() => void>(() => undefined);
  const runStylingRef = useRef(makeSerializer(() => settleTimingRef.current()));
  settleTimingRef.current = () => {
    if (!timing.running() || !timingLoadedRef.current) return;
    afterPaint(() => {
      if (runStylingRef.current.busy() || !timing.running() || !timingLoadedRef.current) return;
      timingLoadedRef.current = false;
      timing.end("styling passes, to the painted frame");
    });
  };
  const runProjection = useCallback((fn: () => Promise<void>) => {
    runProjectionRef.current("projection", fn, (e) =>
      setStatus(`projection failed: ${e instanceof Error ? e.message : String(e)}`),
    );
  }, []);
  const runStyling = useCallback((key: string, fn: () => Promise<void>) => {
    runStylingRef.current(key, fn, (e) => {
      console.error(`styling failed (${key}):`, e);
      setStatus(`styling failed (${key}): ${e instanceof Error ? e.message : String(e)}`);
    });
  }, []);

  const setStage = useCallback((id: StageId, s: StageState) => {
    setStages((prev) => ({ ...prev, [id]: s }));
  }, []);
  const closePopup = useCallback(() => setPopup(null), []);

  // --- load flow: entry -> model files -> tables (density chains in its own effect) ---

  const startLoad = useCallback(
    (id: string, pickedModelId: string | null = null) => {
      setLoadError(null);
      setEntry(null);
      setMainModelId(null);
      setPendingMainId(null);
      setLoading(true);
      const bundleToken = resetBundles();
      setReferenceChoice(null);
      setCards({});
      keptModelStateRef.current.clear();
      restoreMemberRef.current = 0;
      setBoxedModelIds([]);
      resetSceneModelsRef.current();
      setSceneSerial((serial) => serial + 1);

      // reset everything scene-derived; setting new texts clears the Mol* state tree
      setPrimaryLoaded(false);
      mainHiddenRef.current = true;
      setMainRevealed(false);
      setMemberIndex(0);
      setMemberTarget(0);
      setAText(null);
      setATable(null);
      setAFile(null);
      setDensityState("idle");
      setDensityQuality("auto"); // a fresh entry builds its maps at the default budget
      setDensityBusy(false);
      volsRef.current = null;
      reprsRef.current = null;
      densityRunRef.current = null;
      projectorRef.current = new MetricProjector();
      setProjected(null);
      setSel(EMPTY_SELECTION);
      hoverStore.set(null);
      setShownConformers(new Set());
      setGlobalAlt(null);
      setModuleState(undefined);
      setMutedAlts(new Set());
      setClip(null);
      setPopup(null);
      // the Mol* tree is about to be cleared: the overlays and every measurement die
      // with it, so the local handles must not outlive them
      setBondOverlays([]);
      bondWatersRef.current = null;
      bondWatersReprRef.current = null;
      bondSticksRef.current = null;
      bondDashRef.current = null;
      setSelRepOverlays([]);
      selRepRefs.current.clear();
      setSelPaints([]);
      setHiddenRanges([]);
      locusNodesRef.current.clear();
      moduleSticksRef.current = null;
      setMeasureArm(null);
      setMeasureVersion((v) => v + 1);
      setStatus(null);
      setProvenance([]);
      setStages({ ...initialStages(), catalogue: "active" });

      void (async () => {
        try {
          const manifest = await resolveEntry(id, preset.entries);
          const a = pickMainModel(manifest, pickedModelId);
          // the deposited model is fetched with it: it is the ghost an entry opens with, and
          // its file frames the sequence lanes
          const deposited = depositedModel(manifest);
          const b = deposited && deposited.id !== a.id ? deposited : null;
          setMainModelId(a.id);
          setCards(
            initialModelCards(
              manifest.models,
              a.id,
              { rep: preset.repStyle.type, color: lookSource(preset.repStyle.colorMode) },
              switchboardOptionsRef.current,
            ),
          );
          setEntry(manifest);
          setEntryInput(manifest.pdbId);
          setStage("catalogue", "done");
          setStage("models", "active");
          const [aT, bT] = await Promise.all([fetchModelText(a), b ? fetchModelText(b) : Promise.resolve(null)]);
          setStage("models", "done");
          setProvenance([
            { role: "main model", desc: describeModel(a), url: a.url },
            ...(b ? [{ role: "deposited model" as const, desc: describeModel(b), url: b.url }] : []),
          ]);
          setAText(aT);
          setStage("tables", "active");
          const bundleA = await bundleFromText(a, aT);
          const bundleB = b && bT ? await bundleFromText(b, bT) : null;
          setAFile(bundleA.file);
          setATable(bundleA.table);
          seedBundle(bundleA, bundleToken);
          if (bundleB) seedBundle(bundleB, bundleToken);
          setStage("tables", "done");
        } catch (e) {
          setStages((prev) => {
            const next = { ...prev };
            if (next.catalogue === "active") next.catalogue = "error";
            if (next.models === "active") next.models = "error";
            if (next.tables === "active") next.tables = "error";
            return next;
          });
          setLoadError(`load failed: ${e instanceof Error ? e.message : String(e)}`);
        } finally {
          setLoading(false);
        }
      })();
    },
    [setStage, preset.entries, preset.repStyle, resetBundles, seedBundle, hoverStore],
  );

  // load the host's entry and model on mount and whenever either changes (StrictMode's double
  // effect run must not start two loads of the same pair)
  useEffect(() => {
    const key = `${entryId}|${modelId ?? ""}`;
    const previous = autoLoadRef.current;
    if (previous === key) return;
    autoLoadRef.current = key;
    // another model of the entry already on screen: the main view switches in place
    if (modelId && previous?.split("|")[0] === entryId && entryRef.current) {
      switchMainRef.current(modelId);
      return;
    }
    setEntryInput(entryId);
    startLoad(entryId, modelId);
  }, [entryId, modelId, startLoad]);

  // --- chemistry components of the main model (lab-polymer / lab-het / lab-ion) ---
  // Declared FIRST among the styling effects: a component rebuild wipes the conformer
  // layers, rep params and selection marks, and declaration order = serializer enqueue
  // order, so everything downstream re-asserts onto the fresh components.

  // referentially stable across tables with the same comp split (ensemble member
  // scrubs), so a frame change never rebuilds the components — they survive the scrub
  const aSplitRef = useRef<CompSplit | null>(null);
  const aSplit = useMemo(() => {
    const next = aTable ? compSplitFromTable(aTable) : null;
    const prev = aSplitRef.current;
    if (
      next &&
      prev &&
      prev.polymer.join() === next.polymer.join() &&
      prev.het.join() === next.het.join() &&
      prev.ions.join() === next.ions.join()
    ) {
      return prev;
    }
    aSplitRef.current = next;
    return next;
  }, [aTable]);

  useEffect(() => {
    const ctx = viewer?.ctx;
    if (!ctx || !viewer || !primaryLoaded || !aSplit) return;
    const structureRef = viewer.getPrimaryStructureRef();
    if (!structureRef) return;
    runStyling("components-a", async () => {
      // the task may run well after enqueue; if the tree was cleared/reloaded since,
      // bail — the fresh effect run handles the new tree
      if (viewer.getPrimaryStructureRef() !== structureRef) return;
      await ensureLabComponents(ctx, structureRef, aSplit, repStyleRef.current, {
        uniformColor: mainColorRef.current,
        hidden: mainHiddenRef.current,
      });
      timing.mark("component rebuild");
    });
  }, [viewer, primaryLoaded, aSplit, runStyling]);

  // --- per-selection representation overrides (lab-selrep) ---
  // Declared BEFORE the conformer-layer effect (which depends on selRepOverlays), so a
  // fresh override component exists when the collapse/accent layers are (re)applied to
  // it — hidden conformers stay hidden and expanded letters stay colored inside the
  // override. The rep-style pass and the chemistry rebuild skip lab-selrep components.

  useEffect(() => {
    const ctx = viewer?.ctx;
    if (!ctx || !viewer || !primaryLoaded) return;
    const structureRef = viewer.getPrimaryStructureRef();
    if (!structureRef) return;
    runStyling("selrep", async () => {
      if (viewer.getPrimaryStructureRef() !== structureRef) return;
      await syncSelRepOverlays(ctx, structureRef, selRepRefs.current, selRepOverlays, repStyleRef.current, {
        uniformColor: mainColorRef.current,
        hidden: mainHiddenRef.current,
      });
    });
  }, [viewer, primaryLoaded, selRepOverlays, runStyling]);

  // --- loci: a component per locus over the structure, as sticks in the look of the main
  // view's model (its colour mode, or the metric painted on it). Declared before the
  // conformer layers, which collapse and accent a locus like any other stick overlay. ---

  useEffect(() => {
    const ctx = viewer?.ctx;
    if (!ctx || !viewer || !primaryLoaded) return;
    const structureRef = viewer.getPrimaryStructureRef();
    if (!structureRef) return;
    runStyling("loci", async () => {
      if (viewer.getPrimaryStructureRef() !== structureRef) return;
      const style = repStyleRef.current;
      await syncLocusComponents(ctx, structureRef, locusNodesRef.current, loci, {
        look: {
          spec: overlaySpec(style, {
            uniformColor: mainColorRef.current,
            colorOverride: structurePaint ? { color: TRACK_THEME_NAME, colorParams: { paint: structurePaint } } : undefined,
            clip: modelClipRef.current,
          }),
          key: `${style.colorMode}|${style.quality}|${mainColorRef.current}|${structurePaint?.serial ?? ""}`,
        },
        quality: style.quality,
        maskRadius: RSCC_DEFAULT_MASK_RADIUS,
      });
    });
    // the sticks are outside the rep-style pass, so whatever colours the model restyles them here
  }, [viewer, primaryLoaded, loci, repStyle.colorMode, repStyle.quality, structurePaint, mainColor, runStyling]);

  // --- single-conformer collapse (per-residue expansion + naive global letter state) ---

  const altSummary = useMemo(() => (aTable ? summarizeAltlocs(aTable) : null), [aTable]);
  const confPlan = useMemo(() => planConformers(altSummary), [altSummary]);

  // --- the preset's module (module.ts) ---
  // A module may decide which conformers show on the residues it covers (the collapse engine
  // takes its override; the per-residue collapse keeps handling the rest) and may put its own
  // states section in the selection flyout. Without a module all of this is null.
  const moduleOut = useModule({ file: aFile, table: aTable, state: moduleState, setState: setModuleState });
  const conformerOverride = moduleOut?.conformers;

  // --- module sticks: the override's polymer residues as ball-and-stick under a cartoon ---
  // Cartoon marks transparency per residue, so the collapse layers skip the polymer trace
  // (polymerAsTrace) and an override on a protein residue would move nothing on screen.
  // This overlay draws the polymer residues the module names as sticks on top of the
  // trace; the collapse/accent layers apply to it like to any non-polymer component, so
  // the chosen atoms show and the others vanish. Null when the polymer is not a trace (the
  // polymer component is sticks itself) or no module names any residue.
  const moduleStickRanges = moduleOut?.stickRanges;
  // A global conformer state names residues the same way: the polymer residues that carry
  // its letter. Without them the state buttons move nothing under a cartoon. A module's
  // choice of conformers silences the global state (conformers.ts), so it draws none then.
  const stateStickRanges = useMemo<ResidueRange[] | null>(() => {
    if (!globalAlt || conformerOverride || !aSplit) return null;
    const polymerComps = new Set(aSplit.polymer);
    const carriers: ResidueRange[] = [];
    for (const residue of confPlan.byKey.values()) {
      if (!residue.altIds.includes(globalAlt) || !polymerComps.has(residue.compId)) continue;
      carriers.push({ chain: residue.ref.chain, from: residue.ref.seq, to: residue.ref.seq });
    }
    return normalizeRanges(carriers);
  }, [globalAlt, conformerOverride, aSplit, confPlan]);
  const moduleSticks = useMemo<ResidueRange[] | null>(() => {
    // with the side chains drawn over the trace, every covered residue is sticks already
    if (repStyle.type !== "cartoon" || mainSideChains) return null;
    if (moduleStickRanges?.length) return moduleStickRanges;
    return stateStickRanges?.length ? stateStickRanges : null;
  }, [moduleStickRanges, stateStickRanges, repStyle.type, mainSideChains]);

  useEffect(() => {
    const ctx = viewer?.ctx;
    if (!ctx || !viewer || !primaryLoaded) return;
    const structureRef = viewer.getPrimaryStructureRef();
    if (!structureRef) return;
    runStyling("modulesticks", async () => {
      if (viewer.getPrimaryStructureRef() !== structureRef) return;
      if (moduleSticksRef.current) {
        try {
          await removeNode(ctx, moduleSticksRef.current);
        } catch {
          // died with a tree rebuild
        }
        moduleSticksRef.current = null;
      }
      if (!moduleSticks) return;
      const exprs = moduleSticks.map((r) => buildResidueQuery(r.chain, r.from, r.to === r.from ? undefined : r.to));
      const comp = await ctx.builders.structure.tryCreateComponentFromExpression(
        structureRef,
        mergeExpressions(exprs),
        MODULE_STICKS_TAG,
        { label: "module sticks", tags: [MODULE_STICKS_TAG] },
      );
      if (!comp) return;
      moduleSticksRef.current = comp.ref;
      // thin sticks in the active colour mode (the card look paints them ghost-conformer,
      // so covered residues read purple like their trace); the accent overpaint adds the
      // letter colour on the atoms the override sets apart
      const style: RepStyle = { ...repStyleRef.current, type: "ball-and-stick", ballStick: { sizeFactor: SELREP_BALLSTICK_SIZE } };
      const spec = reprSpecForRole("polymer", style, { uniformColor: mainColorRef.current });
      await ctx.builders.structure.representation.addRepresentation(
        comp,
        {
          ...spec,
          typeParams: { ...spec.typeParams, clip: { variant: "pixel", objects: modelClipRef.current } },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any,
        mainHiddenRef.current ? BORN_HIDDEN : undefined,
      );
    });
    // colorMode: the sticks follow the model's colour mode, so a mode change rebuilds them
  }, [viewer, primaryLoaded, moduleSticks, repStyle.colorMode, runStyling]);

  // --- side chains over the trace ("cartoon + side chains"): an overlay like the module
  // sticks, over every side chain of the polymer. Declared before the conformer layers, which
  // collapse and accent it like any non-trace component.

  useEffect(() => {
    const ctx = viewer?.ctx;
    if (!ctx || !viewer || !primaryLoaded) return;
    const structureRef = viewer.getPrimaryStructureRef();
    if (!structureRef) return;
    runStyling("sidechains", async () => {
      if (viewer.getPrimaryStructureRef() !== structureRef) return;
      await syncSideChains(ctx, structureRef, mainSideChains && aSplit ? aSplit.polymer : null, repStyleRef.current, {
        uniformColor: mainColorRef.current,
        colorOverride: structurePaint ? { color: TRACK_THEME_NAME, colorParams: { paint: structurePaint } } : undefined,
        clip: modelClipRef.current,
        hidden: mainHiddenRef.current,
      });
    });
    // the overlay is outside the rep-style pass, so whatever colours the polymer restyles it here
  }, [viewer, primaryLoaded, mainSideChains, aSplit, repStyle.colorMode, repStyle.quality, structurePaint, mainColor, runStyling]);

  // what the reader painted or hid by hand from the selection menu, as layers of this pass
  const paintLayers = useMemo(() => paintLayersOf(selPaints, hiddenRanges), [selPaints, hiddenRanges]);

  useEffect(() => {
    const ctx = viewer?.ctx;
    if (!ctx || !primaryLoaded) return;
    const structureRef = viewer.getPrimaryStructureRef();
    if (!structureRef) return;
    runStyling("conformers", async () => {
      if (viewer.getPrimaryStructureRef() !== structureRef) return;
      await applyConformerStyling(ctx, structureRef, confPlan, {
        shown: shownConformers,
        globalAlt,
        muted: mutedAlts,
        polymerAsTrace: repStyle.type === "cartoon",
        // a metric painted on the model is read at full strength: no per-count fade under it
        polymerFade: repStyle.colorMode === "conformer" && !structurePaint,
        override: conformerOverride,
        paint: paintLayers,
      });
    });
    // memberIndex: a frame scrub rebuilds the structure in place, dropping the layers;
    // aSplit: a component rebuild drops them too; repStyle.type: cartoon excludes the
    // polymer from the collapse layers, so a type switch re-applies them;
    // selRepOverlays / moduleSticks / mainSideChains / lociKey: a fresh overlay component needs the layers applied to it;
    // colorMode/structurePaint: the card look's per-count transparency is one of these layers
  }, [viewer, primaryLoaded, confPlan, shownConformers, globalAlt, mutedAlts, conformerOverride, paintLayers, memberIndex, aSplit, repStyle.type, repStyle.colorMode, structurePaint, selRepOverlays, moduleSticks, mainSideChains, lociKey, runStyling]);

  // --- representation style: in-place state-tree updates on the main view's model ---

  useEffect(() => {
    const ctx = viewer?.ctx;
    if (!ctx || !viewer || !primaryLoaded) return;
    const structureRef = viewer.getPrimaryStructureRef();
    if (!structureRef) return;
    runStyling("rep-a", async () => {
      if (viewer.getPrimaryStructureRef() !== structureRef) return;
      await applyRepStyle(ctx, structureRef, repStyle, {
        uniformColor: mainColor,
        colorOverride: structurePaint ? { color: TRACK_THEME_NAME, colorParams: { paint: structurePaint } } : undefined,
      });
    });
    // aSplit: rebuilt components are born in the style's own colours, so a paint is put back on them
  }, [viewer, primaryLoaded, repStyle, structurePaint, aSplit, mainColor, runStyling]);

  // the main view's model shown or hidden, and its ligands and ions within it. Declared after
  // everything that makes components on it, since those are born visible. On a model that was
  // just loaded this is the pass that shows it (see mainHiddenRef), once its components exist.
  const mainVisible = mainCard?.sceneVisible ?? true;
  const mainHet = mainCard?.look.het ?? true;
  const mainIons = mainCard?.look.ions ?? true;
  useEffect(() => {
    const ctx = viewer?.ctx;
    if (!ctx || !viewer || !primaryLoaded) return;
    const structureRef = viewer.getPrimaryStructureRef();
    if (!structureRef) return;
    runStyling("vis-a", async () => {
      if (viewer.getPrimaryStructureRef() !== structureRef) return;
      // the file can be in before its table is: nothing is built yet, so nothing is shown yet
      if (mainHiddenRef.current && !aSplit) return;
      applyModelVisibility(ctx, structureRef, { visible: mainVisible, het: mainHet, ions: mainIons });
      if (!mainHiddenRef.current) return;
      mainHiddenRef.current = false;
      if (frameOnRevealRef.current) {
        frameOnRevealRef.current = false;
        viewer.resetCamera(0);
      }
      setMainRevealed(true);
    });
  }, [viewer, primaryLoaded, mainVisible, mainHet, mainIons, aSplit, selRepOverlays, moduleSticks, mainSideChains, memberIndex, runStyling]);

  // --- the other models in the main scene: each a ghost unless its card gives it a look,
  // each shown or hidden on its own. Built on first showing, kept until the entry changes.
  // A model is not built while the maps are: a load must not overlap those writes.

  const sceneBase = useMemo<RepStyle>(
    () => ({ ...baseStyle, colorMode: "model" }),
    // only what a non-main model reads of the shared knobs
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [baseStyle.quality, baseStyle.ballStick.sizeFactor, baseStyle.spacefill.sizeFactor, baseStyle.cartoon.sizeFactor],
  );
  const sceneSpecs = useMemo<SceneModelSpec[]>(() => {
    if (!entry || !mainModelId) return [];
    const specs: SceneModelSpec[] = [];
    for (const model of entry.models) {
      const card = cards[model.id];
      if (!card) continue;
      const state = bundles.states.get(model.id);
      const bundle = state?.status === "ready" ? state.bundle : null;
      const isMain = model.id === mainModelId;
      specs.push({
        id: model.id,
        shown: card.sceneVisible && !isMain,
        bundle,
        label: `${entry.pdbId} ${model.title}`,
        color: identityColors.get(model.id) ?? MODEL_A_COLOR,
        look: {
          rep: card.look.rep,
          het: card.look.het,
          ions: card.look.ions,
          // the copy of the main view's own model stays a ghost while it is hidden
          paint: isMain ? { kind: "ghost" } : paintOf(card.look.color, paints.models.get(model.id)),
        },
        plan: bundle ? conformerPlanOf(bundle) : NO_PLAN,
      });
    }
    return specs;
  }, [entry, mainModelId, cards, bundles.states, identityColors, paints.models]);
  const sceneModels = useSceneModels({
    viewer,
    // the other models go in once the main one is on screen
    ready: mainRevealed,
    canLoad: densityState !== "loading",
    specs: sceneSpecs,
    base: sceneBase,
    clipRef: modelClipRef,
    runStyling,
    onError: setLoadError,
  });
  useEffect(() => {
    resetSceneModelsRef.current = sceneModels.reset;
  }, [sceneModels.reset]);

  // --- clip composition: residue sphere on the density (and, when isolating, on the
  // models too). Serialized between the rep effects
  // and the selection re-assert: setClipObjects snapshots the tree at build time, so
  // running it concurrently with a style commit reverted the style wholesale (the old
  // dead-rep-buttons race).

  useEffect(() => {
    const ctx = viewer?.ctx;
    if (!ctx || !viewer) return;
    runStyling("clip", async () => {
      const sphereObj = clip ? clipSphereObject(clip.center, clip.radius) : null;
      const r = reprsRef.current;
      if (r && densityState === "ready") {
        // every other write to the surfaces (contour, opacity, paint) changes its own param
        // and keeps the clip, so the sphere is written only when it or the surfaces are new
        const sphereKey = clip ? `${clip.center.join(",")}|${clip.radius}` : "";
        const applied = densityClipRef.current;
        if (!applied || applied.reprs !== r || applied.sphereKey !== sphereKey) {
          const densityObjs = sphereObj ? [sphereObj] : [];
          const densityRefs = [r.twoFoFc, r.foFcPos, r.foFcNeg];
          // re-assert after the update: a recreated isosurface visual comes back pickable
          await setClipObjects(ctx, densityRefs, densityObjs);
          setReprsPickable(ctx, densityRefs, false);
          densityClipRef.current = { reprs: r, sphereKey };
        }
      }
      const primaryStructureRef = viewer.getPrimaryStructureRef();
      const structReprs = [
        ...(primaryStructureRef ? representationRefsForStructure(ctx, primaryStructureRef) : []),
        ...[...sceneModels.refs.values()].flatMap((ref) => representationRefsForStructure(ctx, ref)),
      ];
      const structObjs = clip?.includeModel && sphereObj ? [sphereObj] : [];
      // No sphere on the models now and none before: a restyle left every representation
      // with no clip objects, which is what is wanted, so there is nothing to write. (This
      // pass follows every style change; without a clip it used to be one more commit
      // over every representation of every model.)
      const modelClipChanges = structObjs.length > 0 || modelClipRef.current.length > 0;
      modelClipRef.current = structObjs;
      if (!modelClipChanges) return;
      if (structReprs.length) await setClipObjects(ctx, structReprs, structObjs);
      // the bond overlay: its root-level dash shape is outside the structure hierarchy, and
      // its waters repr (inside it, clipped above) must stay non-pickable after the update
      await setBondDashesClip(ctx, bondDashRef.current, structObjs);
      setReprsPickable(ctx, [bondWatersReprRef.current], false);
    });
    // repStyle/structurePaint: a full-params representation update wipes type.params.clip,
    // so clip re-applies after every style change; densityVersion: same, for rebuilt
    // surfaces; aSplit: rebuilt components carry fresh reprs; the other models' restyles
    // (sceneModels.styled) and the side-chain overlay wipe it the same way; a locus built or
    // restyled carries a fresh representation too.
  }, [viewer, clip, densityState, sceneModels.refs, sceneModels.styled, primaryLoaded, repStyle, structurePaint, aSplit, mainSideChains, lociKey, mainColor, densityVersion, runStyling]);

  // --- visibility-filtered loci: the collapse hides non-kept conformer letters with
  // transparency 1, but the outline postprocessing traces transparent geometry too —
  // so every MARKING path (selection, hover, lane hover, bond hover) subtracts the
  // hidden altloc atoms. The hidden loci are cached per structure + collapse state:
  // hover asks at pointer rate.

  const hiddenSelectors = useMemo(
    () => hiddenConformerSelectors(confPlan, { shown: shownConformers, globalAlt, muted: mutedAlts, override: conformerOverride }),
    [confPlan, shownConformers, globalAlt, mutedAlts, conformerOverride],
  );
  const hiddenLociCacheRef = useRef<{
    structure: Structure;
    selectors: typeof hiddenSelectors;
    loci: StructureElement.Loci | null;
  } | null>(null);
  const visibleLoci = useCallback(
    (structure: Structure, loci: StructureElement.Loci | null): StructureElement.Loci | null => {
      if (!loci) return null;
      if (!hiddenSelectors.length) return loci;
      const c = hiddenLociCacheRef.current;
      let hidden: StructureElement.Loci | null;
      if (c && c.structure === structure && c.selectors === hiddenSelectors) {
        hidden = c.loci;
      } else {
        hidden = altSelectorsLoci(structure, hiddenSelectors);
        hiddenLociCacheRef.current = { structure, selectors: hiddenSelectors, loci: hidden };
      }
      if (!hidden) return loci;
      const sub = StructureElement.Loci.subtract(loci, hidden);
      return StructureElement.Loci.isEmpty(sub) ? null : sub;
    },
    [hiddenSelectors],
  );

  // --- selection marking: the selected ranges become a Mol* selection (the default
  // green select tint). Declared AFTER the rep-style and clip effects and keyed
  // separately in the serializer, so on a representation rebuild (which drops marker
  // state) the re-assert runs last; conformer restyles are deps for the same reason.

  useEffect(() => {
    if (!viewer || !primaryLoaded) return;
    runStyling("selection", async () => {
      const structure = viewer.getCurrentStructure();
      if (!structure) return;
      // The marker shows only what is on screen: the altloc atoms the collapse hides
      // (transparency 1, but still outlined by the includeTransparent postprocessing)
      // are subtracted, so the green outline never traces an invisible ghost conformer.
      // The selection MODEL stays altloc-agnostic — every action still generalizes to
      // all conformer copies.
      const loci = visibleLoci(structure, selectionLoci(structure, sel));
      if (loci) viewer.setSelection(loci);
      else viewer.clearSelection();
    });
    // memberIndex: the selection marker must re-assert on the rebuilt frame; lociKey /
    // bondSticksVersion: so must it on a locus or on bond partners that were just built
  }, [viewer, primaryLoaded, sel, repStyle, structurePaint, visibleLoci, memberIndex, aSplit, mainSideChains, lociKey, mainColor, bondSticksVersion, runStyling]);

  // --- typed non-covalent bonds (Mol* interaction engine), computed once per loaded
  // frame; the selection flyout filters them to the current selection. Pure compute —
  // no state-tree writes, so it does not ride the styling serializer.

  const [bonds, setBonds] = useState<BondPair[] | null>(null);
  const bondsFrameRef = useRef(frameVersion);
  useEffect(() => {
    const ctx = viewer?.ctx;
    const structure = ctx && viewer && primaryLoaded ? viewer.getCurrentStructure() : undefined;
    // no model: no bonds. On a frame scrub of the same model the previous frame's bonds
    // stay until this frame's land: dropping them first flipped the bond-variability metric
    // to "computing" and back, which re-resolved the metrics and re-rendered the lanes
    // twice more per step of the member slider.
    if (!ctx || !structure) {
      setBonds(null);
      return;
    }
    let stale = false;
    const compute = () => {
      // the structure as it is when the pass starts: the frame may have moved on
      const current = viewer?.getCurrentStructure();
      if (stale || !current) return;
      computeBonds(ctx, current)
        .then((b) => {
          if (!stale) setBonds(b);
        })
        .catch((e) => console.error("interaction computation failed:", e));
    };
    // A model's first frame is computed at once. A frame reached by scrubbing waits until the
    // slider rests: the interaction pass covers the whole structure, and run for every frame
    // that lands during a drag it was most of the work of the drag.
    const scrubbed = bondsFrameRef.current !== frameVersion;
    bondsFrameRef.current = frameVersion;
    const timer = scrubbed ? setTimeout(compute, BONDS_SETTLE_MS) : null;
    if (!scrubbed) compute();
    return () => {
      stale = true;
      if (timer) clearTimeout(timer);
    };
    // frameVersion, not memberIndex: a scrub swaps the structure under the same refs, and
    // reading it before the commit lands would bake the previous frame's coordinates into
    // the bond dashes
  }, [viewer, primaryLoaded, frameVersion]);

  const selectionBonds = useMemo(() => {
    if (!bonds || !residueRanges.length) return [];
    return bondsForRanges(bonds, residueRanges);
  }, [bonds, residueRanges]);

  // chain|seq -> altloc letters of that residue when split (insertion codes collapsed;
  // bond ends carry no ins)
  const lettersByResidue = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const alt of confPlan.byKey.values()) {
      if (alt.altIds.length > 1) m.set(`${alt.ref.chain}|${alt.ref.seq}`, alt.altIds);
    }
    return m;
  }, [confPlan]);

  // a bond exists under some but not all conformers of its end residues
  const confDependent = useCallback(
    (pair: BondPair) => {
      if (!pair.alts.length) return false;
      const expected = new Set<string>([
        ...(lettersByResidue.get(`${pair.a.chain}|${pair.a.seq}`) ?? []),
        ...(lettersByResidue.get(`${pair.b.chain}|${pair.b.seq}`) ?? []),
      ]);
      return [...expected].some((l) => !pair.alts.includes(l));
    },
    [lettersByResidue],
  );

  const bondPairLoci = useCallback(
    (pair: BondPair) => {
      const structure = viewer?.getCurrentStructure();
      if (!structure) return null;
      const la = residueLoci(structure, pair.a.chain, pair.a.seq);
      const lb = residueLoci(structure, pair.b.chain, pair.b.seq);
      if (la && lb) return StructureElement.Loci.union(la, lb);
      return la ?? lb ?? null;
    },
    [viewer],
  );
  const onBondHover = useCallback(
    (pair: BondPair | null) => {
      if (!viewer) return;
      if (!pair) {
        viewer.highlightLoci(null);
        hoverBus.emit(null);
        return;
      }
      hoverBus.emit([
        { chain: pair.a.chain, from: pair.a.seq, to: pair.a.seq },
        { chain: pair.b.chain, from: pair.b.seq, to: pair.b.seq },
      ]);
      const structure = viewer.getCurrentStructure();
      const loci = bondPairLoci(pair);
      viewer.highlightLoci(structure && loci ? visibleLoci(structure, loci) : loci);
    },
    [viewer, bondPairLoci, visibleLoci, hoverBus],
  );
  const onBondFocus = useCallback(
    (pair: BondPair) => {
      const loci = bondPairLoci(pair);
      if (loci && viewer) viewer.focusLoci(loci);
    },
    [viewer, bondPairLoci],
  );

  // --- 3D painting of bonds: PERSISTENT overlays (each holds the residue ranges it was
  // activated on) outlive the selection until toggled off on the same ranges or reset.
  // The dashes are our own shape built from the same `bonds` the list shows (Mol*'s
  // interactions repr drew contacts to unrendered waters and dropped most intra-chain
  // ones), so scene and list agree by construction; `bonds` recomputes per frame scrub,
  // so dashes follow the frame. Both partners of every dash are drawn with it: residues as
  // sticks in the model's look, with every conformer letter that shows in its letter colour,
  // waters as small spheres. Each half of a dash takes the colour of the end it starts from
  // (the letter, the oxygen of a water, or what the model's look gives that atom), so a dash
  // never ends in the air and never disagrees with what it joins. The components carry the
  // "lab-bonds" tag: exempt from the style pass, the chemistry rebuild and the conformer
  // pass; this effect owns their lifecycle and their layers.

  // `chain|seq|letter` of every conformer the collapse/mute state hides (entries are
  // single-residue); a dash under a hidden letter disappears with its atoms
  const hiddenAltKeys = useMemo(() => {
    const out = new Set<string>();
    for (const h of hiddenSelectors) out.add(`${h.chain}|${h.seqStart}|${h.altId}`);
    return out;
  }, [hiddenSelectors]);

  useEffect(() => {
    const ctx = viewer?.ctx;
    if (!ctx || !viewer || !primaryLoaded) return;
    const structureRef = viewer.getPrimaryStructureRef();
    if (!structureRef) return;
    // mid-recompute (frame scrub): keep the previous overlay until this frame's bonds land
    if (!bonds) return;
    runStyling("bonds3d", async () => {
      if (viewer.getPrimaryStructureRef() !== structureRef) return;
      const hadSticks = bondSticksRef.current !== null;
      for (const ref of [bondWatersRef, bondSticksRef]) {
        if (!ref.current) continue;
        try {
          await removeNode(ctx, ref.current);
        } catch {
          // the component died with a tree rebuild; nothing to remove
        }
        ref.current = null;
      }
      bondWatersReprRef.current = null;
      const clipObjects = modelClipRef.current;
      const structure = viewer.getCurrentStructure();
      // the partner sticks' look, and the colour it gives an atom: what a dash half takes
      // where its end has no letter
      const spec = overlaySpec(repStyle, {
        uniformColor: mainColor,
        sizeFactor: BOND_STICKS_SIZE,
        colorOverride: structurePaint ? { color: TRACK_THEME_NAME, colorParams: { paint: structurePaint } } : undefined,
        clip: clipObjects,
      });
      const theme = structure
        ? ctx.representation.structure.themes.colorThemeRegistry.create(
            spec.color,
            { structure },
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (spec as any).colorParams ?? {},
          )
        : null;
      const location = structure ? StructureElement.Location.create(structure) : null;
      const endColor = (end: BondEndInfo, alt: string, atom: BondAtomRef): number => {
        if (isWaterEnd(end)) return ElementSymbolColors.O;
        if (alt) return AltColors[alt] ?? ALT_FALLBACK_COLOR;
        const unit = structure?.unitMap.get(atom.unitId);
        if (!unit || !location || !theme || !("color" in theme)) return mainColor;
        location.unit = unit;
        location.element = atom.element as typeof location.element;
        return theme.color(location, false) as number;
      };
      const { dashes, waters, partners } = dashesForOverlays(bonds, bondOverlays, hiddenAltKeys, endColor);
      bondDashRef.current = await ensureBondDashes(ctx, bondDashRef.current, dashes, clipObjects);
      if (partners.length) {
        const sticks = await ctx.builders.structure.tryCreateComponentFromExpression(
          structureRef,
          mergeExpressions(partners.map((residue) => buildResidueQuery(residue.chain, residue.seq))),
          "lab-bonds-sticks",
          { label: "bond partners", tags: ["lab-bonds"] },
        );
        if (sticks) {
          bondSticksRef.current = sticks.ref;
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          await ctx.builders.structure.representation.addRepresentation(sticks, spec as any);
          await applyLetterLayers(
            ctx,
            componentsForStructure(ctx, structureRef).filter((component) => component.cell.transform.ref === sticks.ref),
            confPlan,
            {
              hidden: hiddenSelectors,
              letterKeys: partners.map((residue) => residueIdKey({ chain: residue.chain, seq: residue.seq })),
            },
          );
        }
      }
      if (hadSticks || bondSticksRef.current) setBondSticksVersion((version) => version + 1);
      if (!waters.length) return;
      const comp = await ctx.builders.structure.tryCreateComponentFromExpression(
        structureRef,
        buildWatersQuery(waters, [...WATER_COMPS]),
        "lab-bonds-waters",
        { label: "bond waters", tags: ["lab-bonds"] },
      );
      if (!comp) return;
      bondWatersRef.current = comp.ref;
      const repr = await ctx.builders.structure.representation.addRepresentation(comp, {
        type: "spacefill",
        typeParams: { sizeFactor: 0.25, ignoreLight: true, ...NO_HYDROGENS, clip: { variant: "pixel", objects: clipObjects } },
        color: "element-symbol",
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any);
      // picking a water would select a residue the rest of the panel treats as empty
      bondWatersReprRef.current = repr?.ref ?? null;
      setReprsPickable(ctx, [bondWatersReprRef.current], false);
    });
    // repStyle / structurePaint / mainColor: the partner sticks and the dash halves follow the model's look
  }, [viewer, primaryLoaded, bonds, bondOverlays, hiddenAltKeys, hiddenSelectors, confPlan, aSplit, repStyle, structurePaint, mainColor, runStyling]);

  // --- interaction: left click selects (shift toggles the clicked residue or atom in
  // and out, file-browser style); right click always opens the Selection Actions Panel —
  // on the whole selection when one exists, seeding the element under the cursor
  // otherwise. Both ride Mol*'s click event, which fires for any
  // button with a FRESH synchronous pick at the release point (hover is async/throttled
  // and used to go stale here) and already rejects camera drags (no click when the
  // pointer moved between down and up). contextmenu is only suppressed (it fires on
  // mousedown on macOS).

  useEffect(() => {
    selectionRef.current = sel;
  }, [sel]);

  // The click that dismisses the Selection Actions Panel must not ALSO act as a
  // selection click (it used to clear or replace the selection — most visibly right
  // after switching pick modes in the panel). useDismiss closes the card on mousedown,
  // so by the time Mol*'s click lands at mouseup the popup state is already null; the
  // "this press began outside an open popup" fact is captured here at mousedown time
  // and the handlers below swallow that one click. Every mousedown overwrites the flag,
  // so a dismissal that turns into a camera drag (no click event) cannot go stale.
  const popupOpenRef = useRef(false);
  useEffect(() => {
    popupOpenRef.current = popup !== null;
  }, [popup]);
  const dismissClickRef = useRef(false);
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      dismissClickRef.current =
        popupOpenRef.current && !(e.target as Element | null)?.closest?.("[data-selection-popup]");
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  }, []);

  // hover-highlight granularity follows the pick mode; clicks arrive atom-precise
  // either way (granularity only shapes what the mark managers light up)
  useEffect(() => {
    if (!viewer) return;
    viewer.setGranularity(pickMode === "residue" ? "residue" : "element");
  }, [viewer, pickMode, primaryLoaded]);

  // leaving measure mode drops a half-finished measurement
  useEffect(() => {
    if (pickMode !== "measure") setMeasureArm(null);
  }, [pickMode]);

  // distinct atom names per residue (altloc copies deduped, hydrogens dropped — they are
  // never drawn, so never clickable): the enumeration toggleAtoms needs to explode a
  // range-covered residue into its remaining atoms
  const residueAtomNamesMap = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!aTable) return map;
    for (const res of aTable.residues) {
      const names = new Set<string>();
      for (const r of res.rows) if (isHeavy(aTable, r)) names.add(aTable.atomName[r]);
      map.set(`${res.ref.chain}|${res.ref.seq}`, [...names]);
    }
    return map;
  }, [aTable]);
  const residueAtomNames = useCallback(
    (chain: string, seq: number) => residueAtomNamesMap.get(`${chain}|${seq}`) ?? [],
    [residueAtomNamesMap],
  );

  useEffect(() => {
    if (!viewer) return;
    return viewer.subscribeToClick((info, meta) => {
      const dismissedPopup = dismissClickRef.current;
      dismissClickRef.current = false;
      // middle click: reset the camera (and nothing else — without this it fell through
      // to the left-click branch and cleared the selection)
      if (meta.button === 4) {
        void viewer.resetCamera();
        return;
      }
      // an atom-mode pick takes the atom, and both end atoms when it landed on a bond
      const pickedAtoms = (p: PickInfo): AtomSel[] => {
        const end: AtomSel = { chain: p.chainId, seq: p.authSeqId, atom: p.atomId };
        return p.bondPartner
          ? [end, { chain: p.bondPartner.chainId, seq: p.bondPartner.authSeqId, atom: p.bondPartner.atomId }]
          : [end];
      };
      if (meta.button === 2) {
        if (holdOpenedRef.current) return;
        const anchor = meta.clientX != null && meta.clientY != null ? { x: meta.clientX, y: meta.clientY } : null;
        if (!anchor) return;
        // the popup opens regardless — with neither selection nor pick it still offers
        // the pick-mode toggles; a pick under the cursor seeds the selection first
        if (selectionIsEmpty(selectionRef.current) && info) {
          setSel(
            pickMode === "atom"
              ? normalizeSelection({ ranges: [], atoms: pickedAtoms(info) })
              : { ranges: [{ chain: info.chainId, from: info.authSeqId, to: info.authSeqId }], atoms: [] },
          );
        }
        setPopup(anchor);
        return;
      }
      // a left click whose press dismissed the popup is consumed, OS-menu style — it
      // neither clears nor replaces the selection (right click above re-anchors instead)
      if (dismissedPopup) return;
      // measure mode: two atom clicks add a distance; a miss (or re-clicking the armed
      // atom) disarms. The selection is untouched.
      if (pickMode === "measure") {
        if (!info || !info.atomId) {
          setMeasureArm(null);
          return;
        }
        const cur = { chain: info.chainId, seq: info.authSeqId, atom: info.atomId, alt: info.altId, comp: info.compId };
        const prev = measureArmRef.current;
        if (!prev) {
          setMeasureArm(cur);
          return;
        }
        setMeasureArm(null);
        if (prev.chain === cur.chain && prev.seq === cur.seq && prev.atom === cur.atom && prev.alt === cur.alt) return;
        const ctx = viewer.ctx;
        if (!ctx) return;
        runStyling(`measure-${++measureSeqRef.current}`, async () => {
          const structure = viewer.getCurrentStructure();
          if (!structure) return;
          const la = executeQuery(buildAtomQuery(prev.chain, prev.seq, prev.atom, prev.alt || undefined), structure);
          const lb = executeQuery(buildAtomQuery(cur.chain, cur.seq, cur.atom, cur.alt || undefined), structure);
          if (la && lb) await addDistanceMeasurement(ctx, la, lb);
          setMeasureVersion((v) => v + 1);
        });
        return;
      }
      const shift = !!meta.modifiers?.shift;
      if (info) {
        if (pickMode === "atom") {
          const picked = pickedAtoms(info);
          setSel((prev) =>
            shift ? toggleAtoms(prev, picked, residueAtomNames) : normalizeSelection({ ranges: [], atoms: picked }),
          );
        } else {
          setSel((prev) =>
            shift
              ? toggleResidue(prev, info.chainId, info.authSeqId)
              : { ranges: [{ chain: info.chainId, from: info.authSeqId, to: info.authSeqId }], atoms: [] },
          );
        }
        if (!shift) setPopup(null);
      } else if (!shift) {
        setSel(EMPTY_SELECTION);
        setPopup(null);
      }
    });
  }, [viewer, pickMode, residueAtomNames, runStyling]);

  // The HighlightLoci behavior runs with mark: false (spec.ts): the raw pick loci
  // include transparency-hidden ghost conformers, which the outline postprocessing
  // would trace. The canvas hover mark is drawn here instead, visibility-filtered.
  useEffect(() => {
    if (!viewer) return;
    return viewer.subscribeToHover((info) => {
      const key = info
        ? pickMode === "residue"
          ? `${info.chainId}|${info.authSeqId}|${info.insCode}`
          : `${info.chainId}|${info.authSeqId}|${info.insCode}|${info.atomId}|${info.altId}`
        : null;
      if (key === hoverKeyRef.current) return;
      hoverKeyRef.current = key;
      hoverStore.set(info);
      hoverBus.emit(info ? [{ chain: info.chainId, from: info.authSeqId, to: info.authSeqId }] : null);
      if (!info) {
        viewer.highlightLoci(null);
        return;
      }
      const structure = viewer.getCurrentStructure();
      if (!structure) return;
      if (pickMode === "residue") {
        viewer.highlightLoci(visibleLoci(structure, residueLoci(structure, info.chainId, info.authSeqId)));
      } else {
        // atom-precise (hidden atoms are unpickable, so no subtraction needed)
        viewer.highlightLoci(
          executeQuery(buildAtomQuery(info.chainId, info.authSeqId, info.atomId, info.altId || undefined), structure),
        );
      }
    });
  }, [viewer, pickMode, visibleLoci, hoverBus, hoverStore]);

  // --- density: chains automatically once the models an entry opens with are in the scene ---

  useEffect(() => {
    const ctx = viewer?.ctx;
    const sf = entry?.sf ?? null; // null: a map-less entry (NMR ensemble) — no density lab
    if (!ctx || !entry || !sf || !primaryLoaded || !aTable) return;
    if (!sceneModels.settled) return; // the ghosts an entry opens with go in first
    if (densityState !== "idle" || densityRunRef.current === entry.id) return;
    densityRunRef.current = entry.id;
    setDensityState("loading");
    // an entry switch (or retry) rewrites densityRunRef; a stale in-flight run must stop
    // touching state that now belongs to the new entry
    const stale = () => densityRunRef.current !== entry.id;
    void (async () => {
      try {
        setStage("sf-fetch", "active");
        const mb = sf.sizeBytes != null ? sf.sizeBytes / 1e6 : null;
        if (mb != null && mb > SF_CONFIRM_MB && !window.confirm(`${entry.pdbId} structure factors are ~${mb.toFixed(0)} MB. Download anyway?`)) {
          throw new Error(`structure factors skipped (~${mb.toFixed(0)} MB); "retry density" asks again`);
        }
        const text = await fetchText(toFetchableUrl(sf.url));
        if (stale()) return;
        setStage("sf-fetch", "done");
        setProvenance((prev) => [
          ...prev.filter((p) => p.role !== "structure factors" && p.role !== "maps"),
          {
            role: "structure factors",
            desc: `${sf.note} (${mb != null ? `~${mb.toFixed(1)} MB` : "size unknown"})`,
            url: sf.url,
          },
        ]);
        setStage("fft", "active");
        const worker = computeWorker;
        let vols = await loadStructureFactors(ctx, text, { entryId: entry.pdbId, label: `${entry.pdbId}-sf`, worker });
        if (stale()) return;
        // deposited amplitudes without phases: the maps come from the coefficients PDBe keeps
        let coefficientsUrl: string | null = null;
        if (!vols.twoFoFc && !vols.foFc) {
          if (!entry.pdbId) throw new Error("no map coefficients found in the sf file");
          coefficientsUrl = pdbeMapCoefficientsUrl(entry.pdbId);
          let coefficients: ArrayBuffer;
          try {
            coefficients = await fetchBytes(coefficientsUrl);
          } catch {
            throw new Error("no map coefficients in the sf file, and PDBe keeps none for this entry");
          }
          if (stale()) return;
          vols = await loadMapCoefficientsMtz(ctx, coefficients, { entryId: entry.pdbId, label: `${entry.pdbId}-map-coefficients` });
          if (stale()) return;
          if (!vols.twoFoFc && !vols.foFc) throw new Error("no map coefficients in the sf file or in PDBe's");
        }
        setStage("fft", "done");
        setStage("carve", "active");
        const structure = viewer?.getCurrentStructure();
        if (!structure) throw new Error("no structure loaded to carve around");
        await carveDensityToStructure(ctx, vols, structure, worker);
        if (stale()) return;
        setStage("carve", "done");
        setStage("iso", "active");
        const vis = visRef.current;
        const reprs = await buildIsosurfaces(ctx, vols, {
          hidden: {
            twoFoFc: !(vis.show2fofc && vis.showDensity),
            foFc: !(vis.showFofc && vis.showDensity),
          },
        });
        if (stale()) return;
        setStage("iso", "done");
        volsRef.current = vols;
        reprsRef.current = reprs;
        setProvenance((prev) => [
          ...prev,
          coefficientsUrl
            ? {
                role: "maps",
                desc: "2Fo-Fc / Fo-Fc: the deposited structure factors carry no map coefficients, so these are a client-side FFT of the coefficients PDBe keeps for the entry (its Refmac run on the deposited model and data), carved to the model",
                url: coefficientsUrl,
              }
            : {
                role: "maps",
                desc: "2Fo-Fc / Fo-Fc: client-side FFT of the sf-cif's 2mFo-DFc / mFo-DFc coefficients (Mol* sfcif provider), carved to the model; not fetched — computed in the browser",
              },
        ]);
        setDensityState("ready");
      } catch (e) {
        if (stale()) return;
        setStages((prev) => {
          const next = { ...prev };
          for (const s of ["sf-fetch", "fft", "carve", "iso"] as StageId[]) {
            if (next[s] === "active") next[s] = "error";
          }
          return next;
        });
        setDensityState("error");
        setLoadError(`density failed: ${e instanceof Error ? e.message : String(e)}`);
      }
    })();
  }, [viewer, entry, primaryLoaded, sceneModels.settled, aTable, densityState, setStage, computeWorker]);

  const retryDensity = useCallback(() => {
    densityRunRef.current = null;
    setLoadError(null);
    setStages((prev) => ({ ...prev, "sf-fetch": "pending", fft: "pending", carve: "pending", iso: "pending" }));
    setDensityState("idle");
  }, []);

  // --- density layer visibility + contour (the master switch gates both maps) ---

  useEffect(() => {
    const ctx = viewer?.ctx;
    const r = reprsRef.current;
    if (!ctx || !r?.twoFoFc) return;
    setSubtreeVisibility(ctx.state.data, r.twoFoFc, !(show2fofc && showDensity));
  }, [viewer, show2fofc, showDensity, densityState, densityVersion]);

  useEffect(() => {
    const ctx = viewer?.ctx;
    const r = reprsRef.current;
    if (!ctx) return;
    for (const ref of [r?.foFcPos, r?.foFcNeg]) {
      if (ref) setSubtreeVisibility(ctx.state.data, ref, !(showFofc && showDensity));
    }
  }, [viewer, showFofc, showDensity, densityState, densityVersion]);

  useEffect(() => {
    const ctx = viewer?.ctx;
    const ref = reprsRef.current?.twoFoFc;
    if (!ctx || !ref || densityState !== "ready") return;
    const t = setTimeout(() => runStyling("iso-sigma", () => updateIsoSigma(ctx, ref, sigma)), 80);
    return () => clearTimeout(t);
  }, [viewer, sigma, densityState, densityVersion, runStyling]);

  // opacity slider: factor over both maps' base alphas, debounced like the contour
  useEffect(() => {
    const ctx = viewer?.ctx;
    const r = reprsRef.current;
    if (!ctx || !r || densityState !== "ready") return;
    const t = setTimeout(() => runStyling("density-alpha", () => setDensityAlpha(ctx, r, densityOpacity)), 80);
    return () => clearTimeout(t);
  }, [viewer, densityOpacity, densityState, densityVersion, runStyling]);

  // --- density quality: re-carve from the pristine grids, tear down + rebuild surfaces ---

  const changeDensityQuality = useCallback(
    (q: DensityQuality) => {
      const ctx = viewer?.ctx;
      const vols = volsRef.current;
      const oldReprs = reprsRef.current;
      if (!ctx || !viewer || !vols || !oldReprs || densityState !== "ready" || densityBusy) return;
      if (q === densityQuality) return;
      const structure = viewer.getCurrentStructure();
      if (!structure) return;
      setDensityQuality(q);
      setDensityBusy(true);
      const spec = DENSITY_QUALITY[q];
      void (async () => {
        try {
          await carveDensityToStructure(ctx, vols, structure, computeWorker, CARVE_RADIUS, { maxPoints: spec.maxPoints });
          // the carve swapped the grids under the volumes outside the state tree, so the
          // surfaces are rebuilt rather than updated in place
          for (const ref of [oldReprs.twoFoFc, oldReprs.foFcPos, oldReprs.foFcNeg]) {
            if (ref) await removeNode(ctx, ref);
          }
          reprsRef.current = await buildIsosurfaces(ctx, vols, {
            sigma,
            alphaFactor: densityOpacity,
            gpuDataType: spec.gpuDataType,
            hidden: {
              twoFoFc: !(show2fofc && showDensity),
              foFc: !(showFofc && showDensity),
            },
          });
          setDensityVersion((v) => v + 1);
        } catch (e) {
          setStatus(`density quality change failed: ${e instanceof Error ? e.message : String(e)}`);
        } finally {
          setDensityBusy(false);
        }
      })();
    },
    [viewer, densityState, densityBusy, densityQuality, sigma, densityOpacity, showDensity, show2fofc, showFofc, computeWorker],
  );

  // --- ensemble members: one AtomTable per MODEL frame of the main model ---

  const ensembleInfo = useMemo(() => (aFile ? summarizeEnsemble(aFile) : null), [aFile]);
  const memberTables = useMemo<AtomTable[]>(
    () => (aFile ? memberTablesOfFile(aFile, ensembleInfo) : []),
    [aFile, ensembleInfo],
  );

  // Switch the visible member. The slider moves at once (memberTarget); the frame itself is
  // one task on the styling queue, so it never overlaps a style commit and a drag collapses
  // to the newest member asked for while Mol* is still building the one before. Only when a
  // frame is up do the member, its atom table and the frame count move, in one render: that
  // swap recomputes everything downstream (altlocs, lanes, metrics, the selection support
  // table), and it used to run for every input event of a drag, ahead of the frame.
  const memberTablesRef = useRef(memberTables);
  memberTablesRef.current = memberTables;
  const setMember = useCallback(
    (i: number) => {
      if (!memberTables.length || !viewer) return;
      const clamped = Math.max(0, Math.min(memberTables.length - 1, i));
      setMemberTarget(clamped);
      const structureRef = viewer.getPrimaryStructureRef();
      runStyling("member", async () => {
        // the model was replaced while this waited
        if (viewer.getPrimaryStructureRef() !== structureRef || memberTablesRef.current !== memberTables) return;
        await viewer.setModelIndex(clamped);
        setMemberIndex(clamped);
        setATable(memberTables[clamped]);
        setFrameVersion((v) => v + 1);
      });
    },
    [memberTables, viewer, runStyling],
  );
  // a model that returns as the main view steps back to the member it was left on
  useEffect(() => {
    if (!primaryLoaded) return;
    const member = restoreMemberRef.current;
    restoreMemberRef.current = 0;
    if (member > 0 && member < memberTables.length) setMember(member);
  }, [primaryLoaded, memberTables, setMember]);

  // --- cross-member bond presence: compute every member's bond set off-tree (each
  // trajectory frame -> Structure.ofModel -> the same interaction pass the current-frame
  // list uses), so the UI can say a bond exists in some ensemble states but not others.
  // One sequential background pass per loaded entry; scrubbing does not re-run it.
  const [memberBonds, setMemberBonds] = useState<Map<string, MemberBondRecord> | null>(null);
  const [memberBondsDone, setMemberBondsDone] = useState(0);
  useEffect(() => {
    setMemberBonds(null);
    setMemberBondsDone(0);
    const ctx = viewer?.ctx;
    if (!ctx || !viewer || !primaryLoaded || memberTables.length < 2) return;
    let stale = false;
    (async () => {
      const acc = new Map<string, MemberBondRecord>();
      for (let i = 0; i < memberTables.length; i++) {
        const model = await viewer.getFrameModel(i);
        if (stale) return;
        if (!model) continue;
        const frameBonds = await computeBonds(ctx, Structure.ofModel(model));
        if (stale) return;
        for (const pair of frameBonds) {
          const k = bondKey(pair);
          const rec = acc.get(k);
          if (rec) rec.members.push(i);
          else acc.set(k, { pair, members: [i] });
        }
        setMemberBondsDone(i + 1);
      }
      setMemberBonds(acc);
    })().catch((e) => console.error("member bond computation failed:", e));
    return () => {
      stale = true;
    };
  }, [viewer, primaryLoaded, memberTables]);

  // --- metrics of any model of the entry, and their projection onto the 2Fo-Fc surface ---

  // densityVersion: the samplers read volsRef, refreshed when the maps rebuild
  /* eslint-disable react-hooks/exhaustive-deps */
  const densitySampler = useMemo(() => {
    const ctx = viewer?.ctx;
    if (!ctx || densityState !== "ready") return null;
    return samplerForVolume(ctx, volsRef.current?.twoFoFc ?? null, { relative: true });
  }, [viewer, densityState, densityVersion]);

  const fofcSampler = useMemo(() => {
    const ctx = viewer?.ctx;
    if (!ctx || densityState !== "ready") return null;
    return samplerForVolume(ctx, volsRef.current?.foFc ?? null, { relative: true });
  }, [viewer, densityState, densityVersion]);
  /* eslint-enable react-hooks/exhaustive-deps */

  const mapSamplers = useMemo(() => ({ twoFoFc: densitySampler, foFc: fofcSampler }), [densitySampler, fofcSampler]);

  // the one metric that needs the main view's interaction pass
  const bondVariability = useMemo<Track | string | null>(() => {
    if (!aTable) return null;
    if (!bonds) return "computing interactions";
    return bondVariabilityTrack(aTable, bonds, confDependent, memberBonds, memberTables.length);
  }, [aTable, bonds, confDependent, memberBonds, memberTables]);

  const primaryModel = useMemo<PrimaryModel | null>(
    () =>
      mainModelId && aTable && bondVariability
        ? { modelId: mainModelId, table: aTable, members: memberTables, local: { "bond-variability": bondVariability } }
        : null,
    [mainModelId, aTable, memberTables, bondVariability],
  );

  const catalogued = entry?.source === "dpdb";
  const catalogueEntryId = catalogued ? (entry?.id ?? null) : null;
  const requestStoredResidueData = storedResidueData.request;
  const needStoredResidueData = useCallback(
    (storedModelId: string) => {
      if (catalogueEntryId) requestStoredResidueData(catalogueEntryId, storedModelId);
    },
    [catalogueEntryId, requestStoredResidueData],
  );
  // the models drawn in the main view: the main one and whatever stands behind it
  // (held to one array while its contents are the same: any change to any card makes a new
  // list here, and the metrics, the paints and the style board all hang off it)
  const sceneModelIds = useSameList(
    useMemo(
      () => (entry ? entry.models.filter((model) => model.id === mainModelId || cards[model.id]?.sceneVisible).map((model) => model.id) : []),
      [entry, mainModelId, cards],
    ),
  );
  useEffect(() => {
    for (const id of sceneModelIds) needStoredResidueData(id);
  }, [sceneModelIds, needStoredResidueData]);
  // a model that is to be drawn needs its file; so does one waiting to become the main view
  useEffect(() => {
    if (!primaryLoaded || !entry) return;
    for (const model of entry.models) {
      if (!isLoadable(model)) continue;
      if (sceneModelIds.includes(model.id) || model.id === pendingMainId) requestBundle(model);
    }
  }, [primaryLoaded, entry, sceneModelIds, pendingMainId, requestBundle]);
  // the rest are fetched ahead, one at a time and smallest first, so that activating one
  // waits on nothing; a large file is left until its model is asked for
  useEffect(() => {
    if (!primaryLoaded || !entry) return;
    const waiting = entry.models
      .filter((model): model is LoadableModel => isLoadable(model) && isSmallFile(model))
      .filter((model) => !bundles.states.has(model.id))
      .sort((a, b) => (a.sizeBytes ?? 0) - (b.sizeBytes ?? 0));
    const busy = entry.models.some((model) => bundles.states.get(model.id)?.status === "loading");
    if (!waiting.length || busy) return;
    const timer = setTimeout(() => requestBundle(waiting[0]), 300);
    return () => clearTimeout(timer);
  }, [primaryLoaded, entry, bundles.states, requestBundle]);

  // the reference model: every pair metric, in the lanes and in the replicas, compares against it
  const referenceId = useMemo(() => {
    if (!entry || !mainModelId) return null;
    if (referenceChoice && entry.models.some((m) => m.id === referenceChoice && m.url && m.format)) return referenceChoice;
    return defaultReferenceId(entry.models, mainModelId);
  }, [entry, mainModelId, referenceChoice]);
  const referenceModel = useMemo(
    () => entry?.models.find((m) => m.id === referenceId) ?? null,
    [entry, referenceId],
  );
  // the reference is fetched once the main view's model is in (a file already here is not fetched again)
  useEffect(() => {
    if (!primaryLoaded || !referenceModel || !isLoadable(referenceModel) || referenceModel.id === mainModelId) return;
    requestBundle(referenceModel);
  }, [primaryLoaded, mainModelId, referenceModel, requestBundle]);
  const referenceState = referenceId ? bundles.states.get(referenceId) : undefined;
  const referenceTable =
    referenceId && referenceId === mainModelId ? aTable : referenceState?.status === "ready" ? referenceState.bundle.table : null;

  // the models compared with one another: those drawn in the main view and those with a replica
  const comparedIds = useSameList(
    useMemo(() => [...new Set([...sceneModelIds, ...boxedModelIds])], [sceneModelIds, boxedModelIds]),
  );
  const onBoxedModels = useCallback((ids: readonly string[]) => {
    setBoxedModelIds((prev) => (prev.length === ids.length && prev.every((id, i) => id === ids[i]) ? prev : ids));
  }, []);

  const withheldByModel = useMemo(() => withheldMetrics(entry?.models ?? []), [entry]);
  const modelMetrics = useModelMetrics({
    worker: computeWorker,
    entryId: entry?.id ?? null,
    catalogued,
    bundles,
    stored: storedResidueData.tracks,
    withheld: withheldByModel,
    primary: primaryModel,
    referenceId,
    comparedIds,
    maps: mapSamplers,
    resolution: entry?.resolution ?? null,
  });

  // The metrics of the main view's model, as the lanes, the sequence colour and the map paint
  // read them: a whole-model track, or the reason there is none. A metric is resolved when
  // it is first asked for. All of them used to be resolved here on every change of the
  // model's atoms (each step of the member slider, each model that came in), shown or not.
  // The object and its entries keep their identity while every answer already given still
  // holds, so a replica loading another model does not repaint the lanes or the density;
  // when one changed, a new object goes out and its readers ask again for what they show.
  const laneMetricsRef = useRef<LaneMetricsState | null>(null);
  const lastLaneAnswersRef = useRef(new Map<string, LaneAnswer>());
  const laneMetrics = useMemo<LaneMetricSource>(() => {
    const resolve = (id: string, kept: LaneAnswer): LaneAnswer => {
      if (!mainModelId || !primaryModel) return undefined;
      const metricId = id as MetricId;
      const outcome = modelMetrics.resolve(mainModelId, metricId);
      if (typeof outcome === "string") return outcome;
      if (kept && typeof kept !== "string" && kept.track === outcome) return kept;
      return {
        id,
        name: metricLabel(metricId),
        unit: metricUnit(metricId) || null,
        colors: METRIC_UI[metricId].colors,
        domain: displayDomain(metricId, outcome),
        track: outcome,
      };
    };
    const previous = laneMetricsRef.current;
    const last = lastLaneAnswersRef.current;
    let unchanged = previous !== null;
    if (previous) {
      for (const [id, given] of previous.given) {
        const now = resolve(id, given);
        last.set(id, now);
        if (now !== given) unchanged = false;
      }
    }
    if (previous && unchanged) {
      previous.resolve = resolve;
      return previous.source;
    }
    // what is asked of the new source is resolved again, which the metric engine answers
    // from its cache; what is not asked for any more is dropped here
    const next = laneMetricsState(resolve, last);
    laneMetricsRef.current = next;
    return next.source;
  }, [mainModelId, primaryModel, modelMetrics]);

  const metricLaneModules = useMemo(
    () => METRIC_ORDER.map((id) => makeMetricLane(id, metricLabel(id), metricDescription(id))),
    [],
  );

  // --- metric paints in 3D: the main view's model, the models behind it, the replicas and
  // the map. Each metric gets ONE range over everything showing it, so a colour means the
  // same value wherever it appears; resolved here, applied by the styling effects above (a
  // model's look shows through while its metric is unavailable).

  const paintCacheRef = useRef(new WeakMap<Track, { low: number; high: number; paint: TrackPaint }>());
  const paintsMemo = useMemo<Paints>(() => {
    if (!entry || !mainModelId) return NO_PAINTS;
    const shown: { modelId: string; id: MetricId; track: Track }[] = [];
    for (const model of entry.models) {
      const card = cards[model.id];
      // a model's metric is resolved while it is drawn somewhere: as the main view, behind it, or as a replica
      if (!card || !(model.id === mainModelId || card.sceneVisible || boxedModelIds.includes(model.id))) continue;
      const id = metricOfSource(card.look.color);
      if (!id) continue;
      const outcome = modelMetrics.resolve(model.id, id);
      if (typeof outcome !== "string") shown.push({ modelId: model.id, id, track: outcome });
    }
    const domains = new Map<MetricId, [number, number]>();
    const widen = (id: MetricId, own: [number, number]) => {
      const previous = domains.get(id);
      domains.set(id, previous ? [Math.min(previous[0], own[0]), Math.max(previous[1], own[1])] : own);
    };
    for (const { id, track } of shown) widen(id, displayDomain(id, track));
    // the map is painted with the main view's model
    if (metricId !== "none") {
      const outcome = modelMetrics.resolve(mainModelId, metricId);
      if (typeof outcome !== "string") widen(metricId, displayDomain(metricId, outcome));
    }
    const paintFor = (id: MetricId, track: Track): TrackPaint => {
      const [low, high] = domains.get(id) as [number, number];
      let cached = paintCacheRef.current.get(track);
      if (!cached || cached.low !== low || cached.high !== high) {
        cached = { low, high, paint: trackPaint(track, [low, high], METRIC_UI[id].colors) };
        paintCacheRef.current.set(track, cached);
      }
      return cached.paint;
    };
    const models = new Map<string, TrackPaint>();
    for (const { modelId, id, track } of shown) models.set(modelId, paintFor(id, track));
    return { main: models.get(mainModelId) ?? null, models, domains };
  }, [entry, mainModelId, cards, boxedModelIds, metricId, modelMetrics]);
  useEffect(() => {
    setPaints((previous) => {
      const sameMap = <K, V>(a: ReadonlyMap<K, V>, b: ReadonlyMap<K, V>, same: (x: V, y: V) => boolean) =>
        a.size === b.size && [...a].every(([key, value]) => b.has(key) && same(value, b.get(key) as V));
      const identical = (x: TrackPaint, y: TrackPaint) => x === y;
      const unchanged =
        previous.main === paintsMemo.main &&
        sameMap(previous.models, paintsMemo.models, identical) &&
        sameMap(previous.domains, paintsMemo.domains, (x, y) => x[0] === y[0] && x[1] === y[1]);
      return unchanged ? previous : paintsMemo;
    });
  }, [paintsMemo]);
  const sequenceMetric = sequenceColorId === "none" ? undefined : laneMetrics.get(sequenceColorId);
  const sequenceColorBy = sequenceMetric && typeof sequenceMetric !== "string" ? sequenceMetric : null;

  const projectedMetric = metricId === "none" ? null : (laneMetrics.get(metricId) ?? null);
  const paintedLocusScore = paintLocusId ? (locusScores.get(paintLocusId) ?? null) : null;
  useEffect(() => {
    const ctx = viewer?.ctx;
    if (!ctx || !aTable) return;
    const r = reprsRef.current;
    const clearPaint = () => {
      if (!r?.twoFoFc || !projectorRef.current.getVolumeRef()) return;
      runProjection(async () => {
        await projectorRef.current.clear(ctx, new Map([[r.twoFoFc as string, TWO_FOFC_COLOR]]));
        setProjected(null);
        setStatus(null);
      });
    };
    // a locus: its residues' RSCC, splatted from the atoms that define its shared mask at
    // the mask radius, so exactly the mask is coloured and the rest of the map keeps its own
    if (paintLocusId) {
      if (!paintedLocusScore || !paintedLocusScore.paintPoints.length) {
        clearPaint();
        return;
      }
      if (densityState !== "ready" || !r?.twoFoFc) return;
      const points = paintedLocusScore.paintPoints;
      const t = setTimeout(() => {
        runProjection(async () => {
          await projectorRef.current.project(ctx, {
            points,
            targets: [r.twoFoFc],
            domain: LOCUS_RSCC_DOMAIN,
            colors: METRIC_UI["rscc-computed"].colors,
            spacing: 0.5,
            radius: RSCC_DEFAULT_MASK_RADIUS,
            defaultColor: TWO_FOFC_COLOR,
            label: "RSCC (computed) of a locus",
          });
          setProjected(null);
            setStatus(`RSCC (computed) of a locus: painted inside its mask from ${points.length} atoms`);
        });
      }, 120);
      return () => clearTimeout(t);
    }
    // nothing to show: no metric chosen, or one computed on request that was erased or whose
    // inputs (the reference, the map) were replaced since
    if (metricId === "none" || projectedMetric === NOT_COMPUTED) {
      clearPaint();
      return;
    }
    if (densityState !== "ready" || !r?.twoFoFc) return; // the projection target is the 2Fo-Fc surface
    const m = projectedMetric;
    if (!m || typeof m === "string") return;
    const ui = METRIC_UI[metricId];
    const mapDomain = paints.domains.get(metricId) ?? m.domain;
    const t = setTimeout(() => {
      let points = trackToPoints(aTable, m.track);
      if (ui.unionSplat && referenceTable) points = points.concat(trackToPoints(referenceTable, m.track));
      if (!points.length) return;
      runProjection(async () => {
        await projectorRef.current.project(ctx, {
          points,
          targets: [r.twoFoFc],
          domain: mapDomain,
          colors: ui.colors,
          label: metricLabel(metricId),
        });
        setProjected({ id: metricId, domain: mapDomain });
        setStatus(`${metricLabel(metricId)}: projected from ${points.length} atoms`);
      });
    }, 120);
    return () => clearTimeout(t);
  }, [viewer, aTable, referenceTable, metricId, densityState, densityVersion, projectedMetric, paints.domains, paintLocusId, paintedLocusScore, runProjection]);

  // --- selection helpers (popup + flyout + lanes) ---

  // an author-keyed lane residue as a PickInfo, centroid included (what a 3D pick carries)
  const pickFromRef = useCallback(
    (ref: ResidueRef): PickInfo | null => {
      if (!aTable) return null;
      const res = aTable.residues.find((r) => r.ref.chain === ref.chain && r.ref.seq === ref.seq);
      if (!res) return null;
      const info: PickInfo = { chainId: res.ref.chain, authSeqId: res.ref.seq, compId: res.compId, atomId: "", altId: "", insCode: res.ref.ins };
      const c = residueCentroid(aTable, info);
      return { ...info, position3d: c ?? undefined };
    },
    [aTable],
  );

  // a selection of exactly one residue behaves like the old single pick: it feeds the
  // support table and the popup's comp header (the clicked atom's altId is not tracked)
  const soleResidue = useMemo(
    () => (residueRanges.length === 1 && residueRanges[0].from === residueRanges[0].to ? residueRanges[0] : null),
    [residueRanges],
  );
  const picked = useMemo<PickInfo | null>(
    () => (soleResidue ? pickFromRef({ chain: soleResidue.chain, seq: soleResidue.from, ins: "" }) : null),
    [soleResidue, pickFromRef],
  );

  const pickedKey = picked ? residueIdKey({ chain: picked.chainId, seq: picked.authSeqId, ins: picked.insCode }) : null;
  const pickedAltIds = pickedKey ? (confPlan.byKey.get(pickedKey)?.altIds ?? []) : [];
  const pickedConformerCount = pickedKey ? (pickedAltIds.length || 1) : null;
  const pickedShown = !!(pickedKey && shownConformers.has(pickedKey));

  // aggregates over the whole selection: what the actions panel acts on, plus the
  // occupancy/heterogeneity summary the selection flyout reports
  const selectionInfo = useMemo(() => {
    if (!aTable || !residueRanges.length) return null;
    const splitKeys: string[] = [];
    const letters = new Set<string>();
    const histogram = new Map<number, number>();
    let residueCount = 0;
    let bSum = 0, bN = 0, occSum = 0, occN = 0;
    for (const res of aTable.residues) {
      if (WATER_COMPS.has(res.compId)) continue;
      if (!rangesContain(residueRanges, res.ref.chain, res.ref.seq)) continue;
      residueCount++;
      const key = residueKey(res.ref);
      const alt = confPlan.byKey.get(key);
      const nConf = alt?.altIds.length || 1;
      histogram.set(nConf, (histogram.get(nConf) ?? 0) + 1);
      if (alt && alt.altIds.length > 1) {
        splitKeys.push(key);
        for (const l of alt.altIds) letters.add(l);
      }
      for (const r of res.rows) {
        const e = aTable.element[r];
        if (e === "H" || e === "D") continue;
        const b = aTable.bIso[r];
        if (!Number.isNaN(b)) { bSum += b; bN++; }
        if (aTable.altId[r]) { occSum += aTable.occupancy[r]; occN++; }
      }
    }
    return {
      residueCount,
      splitKeys,
      letters: [...letters].sort(),
      stats: selectionStats(aTable, residueRanges),
      histogram: [...histogram.entries()].sort((a, b) => a[0] - b[0]) as [number, number][],
      meanAltOcc: occN ? occSum / occN : null,
      meanB: bN ? bSum / bN : null,
    };
  }, [aTable, residueRanges, confPlan]);

  // --- annotated bond rows: which conformers form each selection bond, whether it is
  // missing under some conformer of its residues, in how many ensemble members it
  // exists, plus grayed "ghost" bonds formed only in OTHER members.

  const bondRows = useMemo<BondRow[]>(() => {
    const memberCount = memberBonds ? memberTables.length : null;
    const rows: BondRow[] = [];
    const currentKeys = new Set<string>();
    for (const pair of selectionBonds) {
      const k = bondKey(pair);
      currentKeys.add(k);
      rows.push({
        pair,
        dependent: confDependent(pair),
        presentIn: memberBonds ? (memberBonds.get(k)?.members.length ?? 0) : null,
        memberCount,
        ghost: false,
      });
    }
    if (memberBonds && residueRanges.length) {
      for (const { pair, members } of memberBonds.values()) {
        if (members.includes(memberIndex) || currentKeys.has(bondKey(pair))) continue;
        if (
          !rangesContain(residueRanges, pair.a.chain, pair.a.seq) &&
          !rangesContain(residueRanges, pair.b.chain, pair.b.seq)
        )
          continue;
        rows.push({ pair, dependent: false, presentIn: members.length, memberCount, ghost: true });
      }
    }
    return rows;
  }, [selectionBonds, memberBonds, memberTables.length, confDependent, residueRanges, memberIndex]);

  const bondSummary = useMemo<string | null>(() => {
    const parts: string[] = [];
    const confDiff = bondRows.filter((r) => !r.ghost && r.dependent).length;
    if (confDiff) parts.push(`${confDiff} bond${confDiff === 1 ? " differs" : "s differ"} across conformers`);
    if (memberBonds) {
      const partial = bondRows.filter((r) => !r.ghost && r.presentIn != null && r.presentIn < memberTables.length).length;
      const ghosts = bondRows.filter((r) => r.ghost).length;
      if (partial) parts.push(`${partial} vary across members`);
      if (ghosts) parts.push(`${ghosts} only in other members`);
    } else if (memberTables.length >= 2 && primaryLoaded) {
      parts.push(`mapping member bonds ${memberBondsDone}/${memberTables.length}…`);
    }
    return parts.length ? parts.join(" · ") : null;
  }, [bondRows, memberBonds, memberBondsDone, memberTables.length, primaryLoaded]);

  const selectionSummary = useMemo<SelectionSummary | null>(
    () =>
      residueRanges.length && selectionInfo
        ? {
            label: formatRanges(residueRanges, { maxSegments: 3 }),
            residueCount: selectionInfo.residueCount,
            splitCount: selectionInfo.splitKeys.length,
            histogram: selectionInfo.histogram,
            meanAltOcc: selectionInfo.meanAltOcc,
            meanB: selectionInfo.meanB,
          }
        : null,
    [residueRanges, selectionInfo],
  );

  const popupShown =
    !!selectionInfo &&
    selectionInfo.splitKeys.length > 0 &&
    selectionInfo.splitKeys.every((k) => shownConformers.has(k));

  // toggles EVERY split residue of the selection at once (all shown -> collapse all,
  // otherwise expand all)
  const togglePopupConformers = useCallback(() => {
    const keys = selectionInfo?.splitKeys ?? [];
    if (!keys.length) return;
    setShownConformers((prev) => {
      const next = new Set(prev);
      const allShown = keys.every((k) => next.has(k));
      for (const k of keys) {
        if (allShown) next.delete(k);
        else next.add(k);
      }
      return next;
    });
  }, [selectionInfo]);

  // --- distance measurements: conformer spread + clear (the two-click measure mode
  // lives in the click handler above) ---

  // every split atom of the selection with its altloc letters: explicit atom picks
  // measure just those atoms, range-selected residues measure all their split atoms
  const spreadTargets = useMemo(() => {
    if (!aTable) return [];
    const targets: { chain: string; seq: number; atom: string; letters: string[] }[] = [];
    const seen = new Set<string>();
    const pushResidueAtoms = (res: (typeof aTable.residues)[number], onlyAtom?: string) => {
      const byName = new Map<string, Set<string>>();
      for (const r of res.rows) {
        const name = aTable.atomName[r];
        if (onlyAtom && name !== onlyAtom) continue;
        const alt = aTable.altId[r];
        if (!alt || !isHeavy(aTable, r)) continue; // hydrogens are never drawn
        let letters = byName.get(name);
        if (!letters) {
          letters = new Set();
          byName.set(name, letters);
        }
        letters.add(alt);
      }
      for (const [name, letters] of byName) {
        if (letters.size < 2) continue;
        const key = `${res.ref.chain}|${res.ref.seq}|${name}`;
        if (seen.has(key)) continue;
        seen.add(key);
        targets.push({ chain: res.ref.chain, seq: res.ref.seq, atom: name, letters: [...letters].sort() });
      }
    };
    for (const res of aTable.residues) {
      if (WATER_COMPS.has(res.compId)) continue;
      if (rangesContain(sel.ranges, res.ref.chain, res.ref.seq)) {
        pushResidueAtoms(res);
        continue;
      }
      for (const a of sel.atoms) {
        if (a.chain === res.ref.chain && a.seq === res.ref.seq) pushResidueAtoms(res, a.atom);
      }
    }
    return targets;
  }, [aTable, sel]);

  const MEASURE_SPREAD_CAP = 30;
  const addConformerSpread = useCallback(() => {
    const ctx = viewer?.ctx;
    if (!ctx || !viewer || !spreadTargets.length) return;
    runStyling(`measure-${++measureSeqRef.current}`, async () => {
      const structure = viewer.getCurrentStructure();
      if (!structure) return;
      let added = 0;
      let capped = false;
      outer: for (const t of spreadTargets) {
        for (let i = 0; i < t.letters.length; i++) {
          for (let j = i + 1; j < t.letters.length; j++) {
            if (added >= MEASURE_SPREAD_CAP) {
              capped = true;
              break outer;
            }
            const la = executeQuery(buildAtomQuery(t.chain, t.seq, t.atom, t.letters[i]), structure);
            const lb = executeQuery(buildAtomQuery(t.chain, t.seq, t.atom, t.letters[j]), structure);
            if (!la || !lb) continue;
            await addDistanceMeasurement(ctx, la, lb);
            added++;
          }
        }
      }
      setMeasureVersion((v) => v + 1);
      setStatus(
        added
          ? `${added} conformer distance${added === 1 ? "" : "s"} added${capped ? ` (capped at ${MEASURE_SPREAD_CAP})` : ""}`
          : "no split atoms in the selection",
      );
    });
  }, [viewer, spreadTargets, runStyling]);

  const clearAllMeasurements = useCallback(() => {
    const ctx = viewer?.ctx;
    if (!ctx) return;
    runStyling(`measure-${++measureSeqRef.current}`, async () => {
      await clearMeasurements(ctx);
      setMeasureVersion((v) => v + 1);
    });
  }, [viewer, runStyling]);

  // --- persistent overlay toggles + whole-view reset ---

  const currentRangesKey = useMemo(() => rangesKey(residueRanges), [residueRanges]);

  const bondsOverlayActive = bondOverlays.some((o) => o.key === currentRangesKey);
  const toggleBondsOverlay = useCallback(() => {
    if (!residueRanges.length) return;
    const key = rangesKey(residueRanges);
    setBondOverlays((prev) =>
      prev.some((o) => o.key === key) ? prev.filter((o) => o.key !== key) : [...prev, { key, ranges: residueRanges }],
    );
  }, [residueRanges]);

  const selRepActive = selRepOverlays.find((o) => o.key === currentRangesKey)?.type ?? null;
  const setSelRep = useCallback(
    (type: RepType | null) => {
      if (!residueRanges.length) return;
      const key = rangesKey(residueRanges);
      setSelRepOverlays((prev) => {
        const rest = prev.filter((o) => o.key !== key);
        return type ? [...rest, { key, ranges: residueRanges, type }] : rest;
      });
    },
    [residueRanges],
  );

  // per-letter conformer toggles for the CURRENT selection's expanded residues: a letter
  // is "off" when every selection residue carrying it is muted; toggling flips them all
  const selectionMutedLetters = useMemo<string[]>(() => {
    const keys = selectionInfo?.splitKeys ?? [];
    if (!keys.length) return [];
    return (selectionInfo?.letters ?? []).filter((letter) => {
      const carriers = keys.filter((k) => confPlan.byKey.get(k)?.altIds.includes(letter));
      return carriers.length > 0 && carriers.every((k) => mutedAlts.has(`${k}|${letter}`));
    });
  }, [selectionInfo, confPlan, mutedAlts]);

  const toggleConformerLetter = useCallback(
    (letter: string) => {
      const keys = selectionInfo?.splitKeys ?? [];
      const carriers = keys.filter((k) => confPlan.byKey.get(k)?.altIds.includes(letter));
      if (!carriers.length) return;
      setMutedAlts((prev) => {
        const next = new Set(prev);
        const allMuted = carriers.every((k) => prev.has(`${k}|${letter}`));
        for (const k of carriers) {
          if (allMuted) next.delete(`${k}|${letter}`);
          else next.add(`${k}|${letter}`);
        }
        return next;
      });
    },
    [selectionInfo, confPlan],
  );

  // back to the freshly-loaded look: conformers collapsed, default style, no overlays,
  // no clip, no measurements, empty selection. Loci and density settings persist.
  const resetAll = useCallback(() => {
    setSel(EMPTY_SELECTION);
    setPopup(null);
    setShownConformers(new Set());
    setGlobalAlt(null);
    setModuleState(undefined);
    setMutedAlts(new Set());
    setBaseStyle(sanitizeRepStyle(null, preset.repStyle));
    if (mainModelId) {
      setCards((previous) =>
        withCard(previous, mainModelId, (card) => ({
          ...card,
          sceneVisible: true,
          look: { color: lookSource(preset.repStyle.colorMode), rep: preset.repStyle.type, het: true, ions: true },
        })),
      );
    }
    setClip(null);
    setBondOverlays([]);
    setSelRepOverlays([]);
    setSelPaints([]);
    setHiddenRanges([]);
    clearAllMeasurements();
  }, [clearAllMeasurements, preset.repStyle, mainModelId]);

  // --- the main view moves to another model of the entry, in place. The maps, the camera,
  // the other models, the selection, the clip sphere, the loci and the per-selection
  // overrides stay: they are keyed by chain and residue number and re-assert on the new
  // model through their own effects. What belongs to the old model's atoms goes with it.
  // Held back while the maps are being built, whose writes to the tree a load must not
  // overlap; a model whose file is not in yet becomes the main view once it is. ---

  const canSwitchMain = primaryLoaded && densityState !== "loading";
  const switchMain = useCallback(
    (modelId: string) => {
      const ctx = viewer?.ctx;
      if (!ctx || !entry || !mainModelId || modelId === mainModelId) return;
      const state = bundles.states.get(modelId);
      if (!canSwitchMain || state?.status !== "ready") {
        setPendingMainId(modelId);
        return;
      }
      const bundle = state.bundle;
      const previousId = mainModelId;
      timing.begin(`main view to ${bundle.model.title} (${(bundle.text.length / 1e6).toFixed(1)} MB of text)`);
      timingLoadedRef.current = false;
      // the model that is left keeps what it was showing; the one that returns gets its own back
      keptModelStateRef.current.set(previousId, liveModelStateRef.current);
      const kept = keptModelStateRef.current.get(modelId);
      restoreMemberRef.current = kept?.memberIndex ?? 0;
      setPendingMainId(null);
      setPrimaryLoaded(false);
      mainHiddenRef.current = true;
      setMainRevealed(false);
      setMemberIndex(0);
      setMemberTarget(0);
      setShownConformers(kept?.shownConformers ?? new Set());
      setGlobalAlt(kept?.globalAlt ?? null);
      setModuleState(kept?.moduleState);
      setMutedAlts(kept?.mutedAlts ?? new Set());
      setPopup(null);
      hoverStore.set(null);
      setBondOverlays([]);
      setMeasureArm(null);
      bondWatersRef.current = null;
      bondWatersReprRef.current = null;
      bondSticksRef.current = null;
      selRepRefs.current.clear();
      locusNodesRef.current.clear();
      moduleSticksRef.current = null;
      // the nodes at the root that were built from the old model's atoms go first; the swap
      // itself follows on the same queue (MolstarViewer's schedule), once the new text is set
      runStyling("switch-main", async () => {
        await clearMeasurements(ctx);
        bondDashRef.current = await ensureBondDashes(ctx, bondDashRef.current, [], []);
        setMeasureVersion((v) => v + 1);
        timing.mark("queue wait, root nodes of the old model removed");
        // every model keeps its own look; a ghost that becomes the main view trades with the model it replaces
        setCards((previous) => withMainMoved(previous, previousId, modelId));
        setMainModelId(modelId);
        setAText(bundle.text);
        setATable(bundle.table);
        setAFile(bundle.file);
      });
    },
    [viewer, entry, mainModelId, bundles.states, canSwitchMain, runStyling, hoverStore],
  );
  useEffect(() => {
    switchMainRef.current = switchMain;
  }, [switchMain]);
  useEffect(() => {
    if (!pendingMainId || !canSwitchMain) return;
    const status = bundles.states.get(pendingMainId)?.status;
    if (status === "ready") switchMain(pendingMainId);
    else if (status === "error") setPendingMainId(null);
  }, [pendingMainId, canSwitchMain, bundles.states, switchMain]);

  const measureCount = useMemo(
    () => (viewer?.ctx ? measurementCount(viewer.ctx) : 0),
    // measureVersion/primaryLoaded are the change signals: the manager's state is read imperatively
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [viewer, measureVersion, primaryLoaded],
  );

  const applyClip = useCallback(
    (mode: ClipMode, radius: number) => {
      if (mode === "off") {
        setClip(null);
        return;
      }
      const c = selectionInfo?.stats?.centroid ?? null;
      if (c) setClip({ center: c, radius, includeModel: mode === "all" });
    },
    [selectionInfo],
  );

  const clearSelection = useCallback(() => {
    setSel(EMPTY_SELECTION);
    setClip(null);
    setPopup(null);
  }, []);

  // --- loci: load per entry; persist ONLY from the action callbacks (a save-on-change
  // effect would clobber storage with [] during the entry switch) ---

  const lociEntryId = entry?.pdbId ?? null;
  useEffect(() => {
    setLoci(lociEntryId ? loadLoci(lociEntryId) : []);
    readoutSerialRef.current++;
    setMetricReadout(null);
    setLocusScores(new Map());
    setLocusComputing(new Set());
    setPaintLocusId(null);
    setPerspectiveId(null);
  }, [lociEntryId]);
  // a locus that is gone is no longer what the switchboard is on
  useEffect(() => {
    if (perspectiveId && !loci.some((locus) => locus.id === perspectiveId)) setPerspectiveId(null);
  }, [loci, perspectiveId]);

  const updateLoci = useCallback(
    (change: (previous: Locus[]) => Locus[]) => {
      if (!lociEntryId) return;
      setLoci((previous) => {
        const next = change(previous);
        saveLoci(lociEntryId, next);
        return next;
      });
    },
    [lociEntryId],
  );

  const createLocus = useCallback(() => {
    if (selectionIsEmpty(sel)) return;
    updateLoci((previous) => [...previous, newLocus(sel, previous)]);
    setLociOpen(true);
  }, [sel, updateLoci]);

  const eraseLocusScore = useCallback((locusId: string) => {
    setLocusScores((previous) => {
      const next = new Map(previous);
      next.delete(locusId);
      return next;
    });
    setPaintLocusId((current) => (current === locusId ? null : current));
  }, []);

  const deleteLocus = useCallback(
    (locusId: string) => {
      updateLoci((previous) => previous.filter((locus) => locus.id !== locusId));
      eraseLocusScore(locusId);
    },
    [updateLoci, eraseLocusScore],
  );

  const toggleLocusVisible = useCallback(
    (locusId: string) =>
      updateLoci((previous) => previous.map((locus) => (locus.id === locusId ? { ...locus, visible: !locus.visible } : locus))),
    [updateLoci],
  );

  const toggleLocusMask = useCallback(
    (locusId: string) =>
      updateLoci((previous) => previous.map((locus) => (locus.id === locusId ? { ...locus, maskShown: !locus.maskShown } : locus))),
    [updateLoci],
  );

  const selectLocus = useCallback(
    (locusId: string) => {
      const locus = loci.find((candidate) => candidate.id === locusId);
      if (locus) setSel(normalizeSelection(locus.selection));
    },
    [loci],
  );

  // the selection joins a locus or leaves it; its atoms changed, so its score is dropped
  const addSelectionToLocus = useCallback(
    (locusId: string) => {
      updateLoci((previous) =>
        previous.map((locus) => (locus.id === locusId ? { ...locus, selection: unionSelection(locus.selection, sel) } : locus)),
      );
      eraseLocusScore(locusId);
    },
    [sel, updateLoci, eraseLocusScore],
  );
  const removeSelectionFromLocus = useCallback(
    (locusId: string) => {
      updateLoci((previous) =>
        previous.flatMap((locus) => {
          if (locus.id !== locusId) return [locus];
          const selection = subtractSelection(locus.selection, sel);
          return selectionIsEmpty(selection) ? [] : [{ ...locus, selection }];
        }),
      );
      eraseLocusScore(locusId);
    },
    [sel, updateLoci, eraseLocusScore],
  );
  // the Models Switchboard goes onto a locus (opening if it was folded), or back onto whole models
  const togglePerspective = useCallback((locusId: string) => {
    setPerspectiveId((current) => (current === locusId ? null : locusId));
    setSwitchboardOpen(true);
  }, []);

  // what a locus is scored from: the main view's model first, then the reference and the
  // other compared models that are loaded. Read through a ref by the deferred computation.
  const locusInputs = useMemo(() => {
    const sample = mapSamplers.twoFoFc;
    const ids = mainModelId ? [...new Set([mainModelId, ...(referenceId ? [referenceId] : []), ...comparedIds])] : [];
    const models: LocusModel[] = [];
    for (const id of ids) {
      const states = modelMetrics.statesOf(id);
      const model = entry?.models.find((candidate) => candidate.id === id);
      if (!states || !model || !entry) continue;
      models.push({ modelId: id, name: modelDisplayName(model, entry.models), states });
    }
    return { sample, models: models.slice(0, 8), resolution: entry?.resolution ?? FALLBACK_RESOLUTION };
  }, [mapSamplers, mainModelId, referenceId, comparedIds, modelMetrics, entry]);
  const locusInputsRef = useRef(locusInputs);
  useEffect(() => {
    locusInputsRef.current = locusInputs;
  }, [locusInputs]);
  const locusBlocked = !locusInputs.sample ? "enables with the density" : !locusInputs.models.length ? "model not loaded" : null;

  const computeLocusScore = useCallback(
    (locusId: string) => {
      const locus = loci.find((candidate) => candidate.id === locusId);
      if (!locus) return;
      setLocusComputing((previous) => new Set(previous).add(locusId));
      const { sample, models, resolution } = locusInputsRef.current;
      const run = sample && models.length ? computeWorker.locus(locus.selection, models, sample, resolution) : Promise.resolve(null);
      void run
        .then((score) => {
          if (score) setLocusScores((previous) => new Map(previous).set(locusId, score));
        })
        .catch((e) => {
          if (!(e instanceof Error && e.name === "AbortError")) console.error("scoring a locus failed:", e);
        })
        .finally(() =>
          setLocusComputing((previous) => {
            const next = new Set(previous);
            next.delete(locusId);
            return next;
          }),
        );
    },
    [loci, computeWorker],
  );

  // one thing is painted on the density at a time: a metric of the model, or a locus
  const chooseMetric = useCallback((id: MetricId | "none") => {
    setMetricId(id);
    setPaintLocusId(null);
  }, []);
  const paintLocus = useCallback((locusId: string | null) => {
    setPaintLocusId(locusId);
    if (locusId) {
      setMetricId("none");
      setShowDensity(true);
    }
  }, []);

  // --- the style board: every target that has a look against every row a look is made of.
  // The targets are built here from whatever exists right now (each model of the entry, the
  // map, the sequence lane); the board itself knows none of them. It opens whole from the
  // tray, on one model from that model's card, and on the sequence lane from the lanes strip:
  // one catalogue of rows, three sets of columns. ---

  /** open the board on a scope; asked for the scope it is already open on (with no column to mark), it closes */
  const openBoard = useCallback((scope: BoardScope, focus: string | null = null) => {
    setColorBoard((previous) =>
      previous.open && !focus && sameScope(previous.scope, scope) ? { open: false, scope, focus: null } : { open: true, scope, focus },
    );
  }, []);
  const openColor = useCallback((targetId?: string) => openBoard(SCOPE_ALL, targetId ?? null), [openBoard]);
  const openModelStyle = useCallback((modelId: string) => openBoard({ kind: "model", modelId }), [openBoard]);
  const openSequenceColor = useCallback(() => openBoard({ kind: "sequence" }), [openBoard]);
  const closeColor = useCallback(() => setColorBoard((previous) => ({ ...previous, open: false, focus: null })), []);

  const lociNames = useMemo(() => loci.map((locus) => ({ id: locus.id, label: locusLabel(locus) })), [loci]);
  const boardTabs = useMemo<BoardTab[]>(
    () => [
      {
        id: "colour",
        title: "Colour",
        groups: colorSourceGroups({
          colorModes: preset.colorModes,
          loci: lociNames.map((locus) => ({ ...locus, ramp: METRIC_UI["rscc-computed"].colors })),
        }),
      },
      { id: "shape", title: "Representation", groups: shapeGroups() },
    ],
    [preset.colorModes, lociNames],
  );

  const mapColorSource: ColorSourceId = paintLocusId
    ? locusSource(paintLocusId)
    : metricId === "none"
      ? SOURCE_NONE
      : metricSource(metricId);
  const sequenceColorSource: ColorSourceId = sequenceColorId === "none" ? SOURCE_NONE : metricSource(sequenceColorId);

  const sfFile = entry?.sf?.url.split("/").pop() ?? null;
  const hasMaps = !!entry?.sf;

  const boardTargets = useMemo<BoardTarget[]>(() => {
    if (!entry || !mainModelId) return [];
    const available: BoardCell = { state: "available" };
    // whether a metric can be shown, asked without computing it: the board lists every
    // metric against every target, and most of those cells are never chosen
    const modelMetricCell = (modelId: string, id: MetricId): BoardCell =>
      metricCell(modelMetrics.unavailable(modelId, id), modelMetrics.requested(modelId, id));
    const mainMetricCell = (id: MetricId): BoardCell => modelMetricCell(mainModelId, id);
    // a metric computed on request is computed by choosing it
    const computeFor = (modelId: string, id: MetricId) => {
      if (modelMetrics.requested(modelId, id)?.status === "absent") modelMetrics.compute(modelId, id);
    };
    const locusCell = (locusId: string): BoardCell => {
      if (locusScores.has(locusId)) return available;
      if (locusComputing.has(locusId)) return { state: "request", status: "computing" };
      return locusBlocked ? { state: "unavailable", reason: locusBlocked } : { state: "request", status: "absent" };
    };
    const setAppearance = (modelId: string, row: BoardRowId) =>
      setCards((previous) => withCard(previous, modelId, (card) => ({ ...card, look: appearanceWith(card.look, row) })));
    const modelTip = (model: ManifestModel, is: string): TipContent => ({
      title: modelDisplayName(model, entry.models),
      is,
      rows: modelDetailRows(model),
    });
    // the cells a model shows; the main view's own model is never a ghost
    const modelCell = (model: ManifestModel, row: BoardRowId, ghost: boolean): BoardCell => {
      if (isShapeRow(row)) return available;
      if (row === SOURCE_GHOST) return ghost ? available : null;
      const look = lookOfSource(row);
      if (look) return preset.colorModes.includes(look) ? available : null;
      const metric = metricOfSource(row);
      return metric ? modelMetricCell(model.id, metric) : null;
    };

    const targets: BoardTarget[] = [];
    // every model of the entry that has a file, the main view's own first
    const listed = entry.models.filter((model) => !!cards[model.id] && isLoadable(model));
    listed.sort((a, b) => Number(b.id === mainModelId) - Number(a.id === mainModelId));
    for (const model of listed) {
      const card = cards[model.id];
      const isMain = model.id === mainModelId;
      const name = modelDisplayName(model, entry.models);
      targets.push({
        id: modelTarget(model.id),
        group: "Models",
        label: modelColumnName(model, entry.models),
        title: name,
        tip: modelTip(
          model,
          isMain
            ? "The main view's model: picks, the lanes and the conformer tools act on it. Its replica looks the same."
            : "One look for the model, behind the main view's model and in its replica; a click never lands on it.",
        ),
        swatch: identityColors.get(model.id) ?? null,
        main: isMain,
        visible: card.sceneVisible,
        onVisible: (visible) => setCards((previous) => withCard(previous, model.id, (c) => ({ ...c, sceneVisible: visible }))),
        shows: (row) => appearanceShows(card.look, row),
        cell: (row) => modelCell(model, row, !isMain),
        choose: (row) => {
          const metric = metricOfSource(row);
          if (metric) computeFor(model.id, metric);
          const look = lookOfSource(row);
          // remembered as the look that shows through when a metric of the main model is unavailable
          if (isMain && look) setBaseStyle((style) => ({ ...style, colorMode: look }));
          setAppearance(model.id, row);
        },
      });
    }
    if (hasMaps) {
      targets.push({
        id: TARGET_MAP,
        group: "Map",
        label: "2Fo-Fc map",
        title: "the 2Fo-Fc map",
        tip: {
          title: "2Fo-Fc map",
          is: "The 2mFo-DFc electron density of the entry, drawn as a surface at the contour set in the maps flyout.",
          rows: [
            { label: "computed", text: "In the browser, by Fourier transform of the entry's structure factors." },
            { label: "phases", text: "One map per entry, whichever model is in the main view." },
            ...(sfFile ? [{ label: "file", text: sfFile }] : []),
            { label: "painted", text: "With a metric of the main view's model, or the RSCC of a locus." },
          ],
        },
        swatch: null,
        visible: densityState === "ready" ? showDensity : null,
        onVisible: setShowDensity,
        shows: (row) => mapColorSource === row,
        cell: (row) => {
          if (row === SOURCE_NONE) return available;
          const metric = metricOfSource(row);
          if (metric) return mainMetricCell(metric);
          const locusId = locusOfSource(row);
          return locusId ? locusCell(locusId) : null;
        },
        choose: (row) => {
          if (row === SOURCE_NONE) {
            chooseMetric("none");
            return;
          }
          const metric = metricOfSource(row);
          if (metric) {
            computeFor(mainModelId, metric);
            chooseMetric(metric);
            setShowDensity(true);
            return;
          }
          const locusId = locusOfSource(row);
          if (!locusId) return;
          if (!locusScores.has(locusId)) computeLocusScore(locusId);
          paintLocus(locusId);
        },
      });
    }
    targets.push({
      id: TARGET_SEQUENCE,
      group: "Sequence",
      label: "Sequence",
      title: "the residues of the sequence lane",
      tip: {
        title: "Sequence lane",
        is: "The residue letters of the main view's model in the sequence panel under the canvas.",
        rows: [{ label: "painted", text: "With a metric of the main view's model, residue by residue." }],
      },
      swatch: null,
      visible: null,
      shows: (row) => sequenceColorSource === row,
      cell: (row) => {
        if (row === SOURCE_NONE) return available;
        const metric = metricOfSource(row);
        return metric ? mainMetricCell(metric) : null;
      },
      choose: (row) => {
        const metric = metricOfSource(row);
        if (metric) computeFor(mainModelId, metric);
        setSequenceColorId(metric ?? "none");
      },
    });
    return targets;
  }, [
    entry,
    mainModelId,
    cards,
    preset.colorModes,
    mapColorSource,
    sequenceColorSource,
    locusScores,
    locusComputing,
    locusBlocked,
    computeLocusScore,
    chooseMetric,
    paintLocus,
    modelMetrics,
    identityColors,
    hasMaps,
    sfFile,
    densityState,
    showDensity,
  ]);

  // the columns of the board that is open: every model that is drawn somewhere and the map,
  // one model alone, or the sequence lane alone
  const boardScope = colorBoard.scope;
  const scopeModel = boardScope.kind === "model" ? (entry?.models.find((model) => model.id === boardScope.modelId) ?? null) : null;
  // (the lists and callbacks handed to the board keep their identity between the renders
  // that do not change them, so its matrix is skipped on those)
  const scopedTargets = useMemo(
    () =>
      boardTargets.filter((target) => {
        if (boardScope.kind === "sequence") return target.id === TARGET_SEQUENCE;
        if (boardScope.kind === "model") return target.id === modelTarget(boardScope.modelId);
        if (target.id === TARGET_SEQUENCE) return false;
        if (target.id === TARGET_MAP) return true;
        const model = entry?.models.find((candidate) => modelTarget(candidate.id) === target.id);
        const card = model ? cards[model.id] : undefined;
        return !!model && !!card && (model.id === mainModelId || card.sceneVisible || card.replica);
      }),
    [boardTargets, boardScope, entry, cards, mainModelId],
  );
  const boardTitle =
    boardScope.kind === "sequence"
      ? "Sequence colour"
      : scopeModel && entry
        ? `Style of ${modelColumnName(scopeModel, entry.models)}`
        : "Style";

  const referenceName = referenceModel && entry ? modelDisplayName(referenceModel, entry.models) : null;
  const boardTip = useCallback(
    (row: BoardRowId): TipContent | null => {
      const shape = shapeTip(row);
      if (shape) return shape;
      const metric = metricOfSource(row);
      return metric ? metricTooltip(metric, { referenceName, sfFile }) : lookTip(row);
    },
    [referenceName, sfFile],
  );

  // the end of a row: a representation's scale, and for a metric the range it is coloured on, with the recompute and erase of one computed on
  // request (acting on every shown model that has it)
  const requestModelIds = comparedIds;
  const paintDomains = paints.domains;
  const boardRowExtra = useCallback((row: BoardRowId) => {
    const kind = repOfRow(row);
    if (kind) {
      const type = repTypeOfKind(kind);
      // the trace is scaled on the plain cartoon row
      if (kind === "cartoon-sticks") return null;
      const sizeKey = type === "ball-and-stick" ? "ballStick" : type;
      const range = REP_SCALE_RANGE[type];
      return (
        <label className="flex items-center gap-1" title={`the size of every ${type} in the viewer`}>
          <span className="hs-label text-[8px]">scale</span>
          <input
            type="number"
            className="hs-field h-4 w-12 text-[9px]"
            min={range.min}
            max={range.max}
            step={range.step}
            value={baseStyle[sizeKey].sizeFactor}
            onChange={(event) => {
              const value = Number(event.target.value);
              if (Number.isFinite(value) && value > 0) setBaseStyle((style) => ({ ...style, [sizeKey]: { sizeFactor: value } }));
            }}
          />
        </label>
      );
    }
    const metric = metricOfSource(row);
    if (!metric) return null;
    const domain = paintDomains.get(metric);
    const unit = metricUnit(metric);
    const computed = METRIC_UI[metric].onRequest
      ? requestModelIds.filter((id) => modelMetrics.requested(id, metric)?.status === "ready")
      : [];
    if (!domain && !computed.length) return null;
    const what = `${metricLabel(metric)} of the ${computed.length === 1 ? "model" : `${computed.length} models`} that have it`;
    return (
      <span className="flex items-center gap-1.5">
        {domain && (
          <span className="hs-value text-[9px] text-ink-muted" title="the range the colours of this row run over, in every 3D view showing it">
            {formatBound(domain[0])} to {formatBound(domain[1])}
            {unit ? ` ${unit}` : ""}
          </span>
        )}
        {computed.length > 0 && (
          <span className="flex items-center gap-px">
            <button
              type="button"
              className="hs-btn hs-btn-sm"
              title={`compute ${what} again`}
              onClick={() => computed.forEach((id) => modelMetrics.compute(id, metric))}
            >
              redo
            </button>
            <button
              type="button"
              className="hs-btn hs-btn-sm hs-btn-danger"
              title={`erase ${what}`}
              onClick={() => computed.forEach((id) => modelMetrics.erase(id, metric))}
            >
              erase
            </button>
          </span>
        )}
      </span>
    );
  }, [baseStyle, paintDomains, requestModelIds, modelMetrics]);

  // every altloc letter of the main model, with how many residues carry it (the state buttons)
  const stateLetters = useMemo(() => {
    if (!altSummary) return [];
    return altSummary.altIds.map((letter) => ({
      letter,
      residueCount: altSummary.residues.filter((r) => r.altIds.includes(letter)).length,
    }));
  }, [altSummary]);

  // --- sequence lanes: the structure-sequence bridge ---
  // The deposited file carries the polymer scheme (SEQRES with author numbering) and the
  // secondary-structure records; qFit output has neither. So the deposited file frames the
  // main view's model whenever it is there, and the model's observed residues frame
  // themselves otherwise. Lanes
  // speak positions; everything that leaves them is an author-keyed residue or range.
  const depositedId = useMemo(() => (entry ? (depositedModel(entry)?.id ?? null) : null), [entry]);
  const depositedState = depositedId ? bundles.states.get(depositedId) : undefined;
  const scaffoldFile = (depositedState?.status === "ready" ? depositedState.bundle.file : null) ?? aFile;
  const seqModel = useMemo(
    () => (aTable && scaffoldFile ? buildSequenceModel(scaffoldFile, aTable) : null),
    [aTable, scaffoldFile],
  );
  const secondaryByChain = useMemo(
    () => (seqModel && scaffoldFile ? readSecondaryStructure(scaffoldFile, seqModel) : null),
    [seqModel, scaffoldFile],
  );

  // entry-level facts from the deposited CIF header (the main model's own header as fallback)
  const entryDesc = useMemo(() => (scaffoldFile ? describeEntry(scaffoldFile) : null), [scaffoldFile]);

  // PDBe annotations, one fetch per entry with a real wwPDB id (direct: the API sends
  // open CORS); conversion to lane coordinates waits for the sequence bridge
  useEffect(() => {
    const pdbId = entry?.pdbId;
    if (!pdbId || !/^[0-9][A-Za-z0-9]{3}$/.test(pdbId)) {
      setPdbeRaw(null);
      return;
    }
    let stale = false;
    setPdbeRaw("loading");
    void fetchPdbeAnnotations(pdbId).then((raw) => {
      if (!stale) setPdbeRaw(raw);
    });
    return () => {
      stale = true;
    };
  }, [entry]);

  const annotations = useMemo<AnnotationsBySource | "loading" | null>(() => {
    if (pdbeRaw === null || pdbeRaw === "loading") return pdbeRaw;
    if (!seqModel) return "loading";
    return mapAnnotations(pdbeRaw, seqModel);
  }, [pdbeRaw, seqModel]);

  // a lane click or drag lands here as an author-keyed range; a shift-drag stays purely
  // additive (a sweep means "make sure this is selected"), a shift-click on one residue
  // toggles it like a 3D shift-click
  const onLaneSelect = useCallback((range: ResidueRange, opts?: { additive?: boolean; toggle?: boolean }) => {
    // same policy as the 3D canvas: the click that dismissed the popup is consumed
    if (dismissClickRef.current) {
      dismissClickRef.current = false;
      return;
    }
    if (opts?.toggle) {
      setSel((prev) => toggleResidue(prev, range.chain, range.from));
      return;
    }
    setSel((prev) =>
      opts?.additive
        ? normalizeSelection({ ranges: addRange(prev.ranges, range), atoms: prev.atoms })
        : { ranges: [range], atoms: [] },
    );
    if (!opts?.additive) setPopup(null);
  }, []);

  // right click in the lanes follows the same policy as a right click in 3D: the popup
  // always opens; with no live selection the residue under the cursor seeds it first
  const onLaneContext = useCallback((anchor: { x: number; y: number }, ref: ResidueRef | null) => {
    if (selectionIsEmpty(selectionRef.current) && ref) {
      setSel({ ranges: [{ chain: ref.chain, from: ref.seq, to: ref.seq }], atoms: [] });
    }
    setPopup(anchor);
  }, []);

  // rAF-throttled: lane hover arrives at pointer rate; Mol*'s mark + redraw should run
  // at most once per frame, on the latest residue.
  const laneHoverRafRef = useRef<number | null>(null);
  const laneHoverPendingRef = useRef<ResidueRef | null>(null);
  const onLaneHover = useCallback(
    (ref: ResidueRef | null) => {
      if (!viewer) return;
      laneHoverPendingRef.current = ref;
      if (laneHoverRafRef.current !== null) return;
      laneHoverRafRef.current = requestAnimationFrame(() => {
        laneHoverRafRef.current = null;
        const r = laneHoverPendingRef.current;
        hoverBus.emit(r ? [{ chain: r.chain, from: r.seq, to: r.seq }] : null);
        if (!r) {
          viewer.highlightLoci(null);
          return;
        }
        const structure = viewer.getCurrentStructure();
        if (!structure) return;
        viewer.highlightLoci(visibleLoci(structure, residueLoci(structure, r.chain, r.seq)));
      });
    },
    [viewer, visibleLoci, hoverBus],
  );

  // a click on a switchboard replica: the main view goes to that residue of the primary
  // model (or to the clicked point when the primary lacks it), and an active clip sphere
  // moves there with it
  const navigateTo = useCallback(
    (picked: PickInfo) => {
      if (!viewer) return;
      const point = (aTable ? residueCentroid(aTable, picked) : null) ?? picked.position3d ?? null;
      if (point) setClip((prev) => (prev ? { ...prev, center: point } : prev));
      const structure = viewer.getCurrentStructure();
      const loci = structure ? residueLoci(structure, picked.chainId, picked.authSeqId) : null;
      if (loci) viewer.focusLoci(loci);
      else if (point) viewer.focusPoint(point, NAVIGATE_RADIUS);
    },
    [viewer, aTable],
  );

  const onPrimaryLoaded = useCallback((info: { freshScene: boolean }) => {
    timingLoadedRef.current = true;
    if (info.freshScene) frameOnRevealRef.current = true;
    setPrimaryLoaded(true);
  }, []);
  // the main model's loads ride the styling queue, so they never overlap another write to the tree
  const scheduleLoad = useCallback((load: () => Promise<void>) => runStyling("primary-load", load), [runStyling]);
  const ready = densityState === "ready";

  // drag the divider above the lanes strip to trade viewer height for lane height
  const startLanesResize = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const startY = e.clientY;
      const startH = lanesHeight;
      // one resize per frame, on the latest pointer position: every one of them renders this
      // component and resizes the 3D canvas
      let frame: number | null = null;
      let latestY = startY;
      const apply = () => {
        frame = null;
        setLanesOverride(clampLanes(startH + (startY - latestY)));
      };
      const onMove = (ev: MouseEvent) => {
        latestY = ev.clientY;
        if (frame === null) frame = requestAnimationFrame(apply);
      };
      const onUp = () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        if (frame !== null) {
          cancelAnimationFrame(frame);
          apply();
        }
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [lanesHeight],
  );

  // --- the selection menu's own actions: grow the selection, put the camera on it, paint or
  // hide it, and edit loci with it. Paints and hidden residues are overlays keyed by the
  // ranges they were made on, like the representation overrides. ---

  const partnerRanges = useMemo<ResidueRange[]>(() => {
    const out: ResidueRange[] = [];
    for (const pair of selectionBonds) {
      for (const end of [pair.a, pair.b]) {
        if (isWaterEnd(end) || rangesContain(residueRanges, end.chain, end.seq)) continue;
        out.push({ chain: end.chain, from: end.seq, to: end.seq });
      }
    }
    return normalizeRanges(out);
  }, [selectionBonds, residueRanges]);
  const secondaryRanges = useMemo(
    () =>
      aTable && seqModel && secondaryByChain && residueRanges.length
        ? wholeSecondaryElements(aTable, seqModel, secondaryByChain, residueRanges)
        : null,
    [aTable, seqModel, secondaryByChain, residueRanges],
  );
  const growActions = useMemo<GrowActions>(
    () => ({
      neighbours: (radius) => {
        if (aTable) setSel((previous) => withNeighbours(aTable, previous, radius));
      },
      partners: partnerRanges.length
        ? () => setSel((previous) => normalizeSelection({ ranges: [...previous.ranges, ...partnerRanges], atoms: previous.atoms }))
        : null,
      chain: () => {
        if (aTable) setSel((previous) => ({ ranges: wholeChains(aTable, selectionToRanges(previous)), atoms: [] }));
      },
      secondary: secondaryRanges ? () => setSel({ ranges: secondaryRanges, atoms: [] }) : null,
      clear: clearSelection,
    }),
    [aTable, partnerRanges, secondaryRanges, clearSelection],
  );

  const focusSelection = useCallback(() => {
    const structure = viewer?.getCurrentStructure();
    const loci = structure ? selectionLoci(structure, sel) : null;
    if (viewer && loci) viewer.focusLoci(loci);
  }, [viewer, sel]);

  const activePaint = selPaints.find((overlay) => overlay.key === currentRangesKey) ?? null;
  const paintActions = useMemo<PaintActions>(() => {
    const put = (paint: Pick<SelPaintOverlay, "kind" | "label" | "layers"> | null) => {
      if (!residueRanges.length) return;
      const key = rangesKey(residueRanges);
      setSelPaints((previous) => {
        const rest = previous.filter((overlay) => overlay.key !== key);
        return paint ? [...rest, { key, ranges: residueRanges, ...paint }] : rest;
      });
    };
    const metrics: { id: string; label: string }[] = [];
    // which metrics could paint, without computing any: one is resolved when it is chosen
    for (const id of METRIC_ORDER) {
      if (mainModelId && modelMetrics.unavailable(mainModelId, id) === null) metrics.push({ id, label: metricLabel(id) });
    }
    return {
      active: activePaint?.label ?? null,
      color: (color) => put({ kind: "color", label: "colour", layers: [{ color, ranges: residueRanges }] }),
      element: () => put(activePaint?.kind === "element" ? null : { kind: "element", label: "element", layers: [] }),
      metrics,
      metric: (id) => {
        const metric = laneMetrics.get(id);
        if (!metric || typeof metric === "string") return;
        // the colours of the moment, on the range the 3D views use for this metric when one is showing
        const domain = paints.domains.get(id as MetricId) ?? metric.domain;
        put({ kind: "metric", label: metric.name, layers: metricPaintLayers(metric.track, domain, metric.colors, residueRanges) });
      },
      clear:
        activePaint || selRepActive
          ? () => {
              put(null);
              setSelRep(null);
            }
          : null,
      hide: () => {
        setHiddenRanges((previous) => normalizeRanges([...previous, ...residueRanges]));
        // a hidden residue must not stay outlined by the selection marker
        setSel(EMPTY_SELECTION);
        setPopup(null);
      },
      hiddenCount: hiddenRanges.reduce((count, range) => count + range.to - range.from + 1, 0),
      showHidden: () => setHiddenRanges([]),
    };
  }, [residueRanges, laneMetrics, modelMetrics, mainModelId, activePaint, paints.domains, selRepActive, setSelRep, hiddenRanges]);

  const menuLoci = useMemo<MenuLocus[]>(
    () =>
      loci.map((locus) => ({
        id: locus.id,
        label: locusLabel(locus),
        color: locus.color,
        overlaps: selectionsOverlap(locus.selection, sel),
        score: locusScores.get(locus.id)?.models[0]?.value ?? null,
        computing: locusComputing.has(locus.id),
        perspective: locus.id === perspectiveId,
      })),
    [loci, sel, locusScores, locusComputing, perspectiveId],
  );
  const computePerspectiveScore = useCallback(() => {
    if (perspectiveId) computeLocusScore(perspectiveId);
  }, [perspectiveId, computeLocusScore]);

  // The lanes panel is memoized: these two are held still between renders that do not change
  // them, so a render of this component for something else (a slider, the popup, a model
  // loading) passes the panel by.
  const collapseLanes = useCallback(() => setLanesOpen(false), [setLanesOpen]);
  const selectionChip = useMemo(
    () =>
      residueRanges.length > 0 ? (
        <span className="hs-tag hs-tag-accent">
          {picked ? `${picked.compId} ${picked.chainId}/${picked.authSeqId}` : formatRanges(residueRanges, { maxSegments: 3 })}
          <button
            type="button"
            title="clear selection"
            aria-label="clear selection"
            onClick={clearSelection}
            className="leading-none text-accent/60 hover:text-accent"
          >
            {"×"}
          </button>
        </span>
      ) : null,
    [residueRanges, picked, clearSelection],
  );

  // null with an empty selection — the popup still renders (mode toggles) without it
  const popupTarget: ActionTarget | null =
    residueRanges.length && selectionInfo
      ? {
          ranges: residueRanges,
          label: formatRanges(residueRanges, { maxSegments: 3 }),
          residueCount: selectionInfo.residueCount,
          splitCount: selectionInfo.splitKeys.length,
          letters: selectionInfo.letters,
          compId: picked?.compId,
        }
      : null;
  // a fresh popup opens with the sphere that just encloses the selection
  const popupClipRadius =
    clip?.radius ??
    (selectionInfo?.stats
      ? Math.min(40, Math.max(5, Math.ceil(selectionInfo.stats.fitRadius)))
      : DEFAULT_CLIP_RADIUS);

  // --- the hold menu: the right button held still on the canvas lays the first-order controls
  // out around the cursor (components/compare/HoldMenu); a quick right click still opens the
  // Selection Actions Panel, which keeps everything else. ---

  useEffect(() => {
    const box = viewBoxRef.current;
    if (!box || !viewer) return;
    let disarm: (() => void) | null = null;
    const onDown = (event: MouseEvent) => {
      holdOpenedRef.current = false;
      disarm?.();
      // only a press on the 3D canvas itself: the trays and chips over it keep their own clicks
      if (event.button !== 2 || !(event.target instanceof HTMLCanvasElement)) return;
      const x = event.clientX;
      const y = event.clientY;
      const onMove = (move: MouseEvent) => {
        if (Math.hypot(move.clientX - x, move.clientY - y) > HOLD_SLOP) disarm?.();
      };
      const onUp = () => disarm?.();
      const timer = window.setTimeout(() => {
        disarm?.();
        holdOpenedRef.current = true;
        setPopup(null);
        setHold({ x, y, pick: viewer.pickAt(x, y) });
      }, HOLD_MS);
      disarm = () => {
        window.clearTimeout(timer);
        window.removeEventListener("mousemove", onMove, true);
        window.removeEventListener("mouseup", onUp, true);
        disarm = null;
      };
      window.addEventListener("mousemove", onMove, true);
      window.addEventListener("mouseup", onUp, true);
    };
    box.addEventListener("mousedown", onDown, true);
    return () => {
      box.removeEventListener("mousedown", onDown, true);
      disarm?.();
    };
  }, [viewer]);
  const closeHold = useCallback(() => setHold(null), []);

  // Built only while the menu is open. What the right-hand blocks act on is what the press
  // landed on: the whole selection when the residue is in it, that residue alone otherwise
  // (the selection is left as it is), the whole model on empty canvas.
  const holdMenu = (() => {
    if (!hold) return null;
    const pick = hold.pick;
    // empty canvas is the whole model, unless the Models Switchboard is on a locus: then it is that locus
    const perspectiveLocus = perspectiveId ? (loci.find((locus) => locus.id === perspectiveId) ?? null) : null;
    const kind: "model" | "locus" | "residue" | "selection" = !pick
      ? perspectiveLocus
        ? "locus"
        : "model"
      : rangesContain(residueRanges, pick.chainId, pick.authSeqId)
        ? "selection"
        : "residue";
    const onModel = kind === "model";
    const targetSelection: LabSelection =
      kind === "selection"
        ? sel
        : pick
          ? { ranges: [{ chain: pick.chainId, from: pick.authSeqId, to: pick.authSeqId }], atoms: [] }
          : perspectiveLocus
            ? normalizeSelection(perspectiveLocus.selection)
            : EMPTY_SELECTION;
    const targetRanges = kind === "selection" ? residueRanges : selectionToRanges(targetSelection);
    const targetLabel =
      kind === "selection"
        ? formatRanges(residueRanges, { maxSegments: 2 })
        : pick
          ? `${pick.compId} ${pick.chainId}/${pick.authSeqId}`
          : perspectiveLocus
            ? locusLabel(perspectiveLocus)
            : "";

    // representations: the model's own on empty canvas, an override on top of it otherwise
    const overlayKey = rangesKey(targetRanges);
    const overlayRep = onModel ? null : (selRepOverlays.find((overlay) => overlay.key === overlayKey)?.type ?? null);
    const setOverlayRep = (type: RepType | null) =>
      setSelRepOverlays((previous) => {
        const rest = previous.filter((overlay) => overlay.key !== overlayKey);
        return type ? [...rest, { key: overlayKey, ranges: targetRanges, type }] : rest;
      });
    const setModelRep = (rep: RepKind) => {
      if (mainModelId) setCards((previous) => withCard(previous, mainModelId, (card) => ({ ...card, look: { ...card.look, rep } })));
    };
    const modelRep = (id: string, label: string, rep: RepKind): HoldItem => ({
      id,
      label,
      pressed: mainRep === rep,
      run: () => setModelRep(rep),
    });
    const overRep = (id: string, label: string, type: RepType): HoldItem => ({
      id,
      label,
      pressed: overlayRep === type,
      run: () => setOverlayRep(overlayRep === type ? null : type),
    });
    const reps: HoldItem[] = onModel
      ? [
          modelRep("rep-cartoon", "cartoon", "cartoon"),
          modelRep("rep-cartoon-sticks", "cartoon + sticks", "cartoon-sticks"),
          modelRep("rep-sticks", "sticks", "ball-and-stick"),
          modelRep("rep-atoms", "atoms", "spacefill"),
        ]
      : [
          overRep("rep-sticks", "sticks", "ball-and-stick"),
          overRep("rep-atoms", "atoms", "spacefill"),
          { id: "rep-model", label: "as the model", disabled: !overlayRep, run: () => setOverlayRep(null) },
        ];

    // operations
    const stats = !onModel && aTable ? selectionStats(aTable, targetRanges) : null;
    const clipMode: ClipMode = clip ? (clip.includeModel ? "all" : "density") : "off";
    const clipAt = (includeModel: boolean) => {
      if (stats) setClip({ center: stats.centroid, radius: Math.min(40, Math.max(5, Math.ceil(stats.fitRadius))), includeModel });
    };
    // the clip sphere is on THIS target (isolate then undoes it; on another target it moves it)
    const clippedHere =
      !!clip && !!stats && Math.hypot(clip.center[0] - stats.centroid[0], clip.center[1] - stats.centroid[1], clip.center[2] - stats.centroid[2]) < 0.01;
    const focus = () => {
      if (!viewer) return;
      if (onModel) {
        void viewer.resetCamera();
        return;
      }
      const structure = viewer.getCurrentStructure();
      const loci = structure ? selectionLoci(structure, targetSelection) : null;
      if (loci) viewer.focusLoci(loci);
    };
    const targetBonds = onModel || !bonds ? [] : bondsForRanges(bonds, targetRanges);
    const bondsShown = !onModel && bondOverlays.some((overlay) => overlay.key === overlayKey);
    const partners: ResidueRange[] =
      onModel || !bonds
        ? []
        : normalizeRanges(
            targetBonds
              .flatMap((pair) => [pair.a, pair.b])
              .filter((end) => !isWaterEnd(end) && !rangesContain(targetRanges, end.chain, end.seq))
              .map((end) => ({ chain: end.chain, from: end.seq, to: end.seq })),
          );
    const secondary =
      !onModel && aTable && seqModel && secondaryByChain
        ? wholeSecondaryElements(aTable, seqModel, secondaryByChain, targetRanges)
        : null;
    const near = (radius: number): HoldItem => ({
      id: `op-near-${radius}`,
      label: `+ ${radius} Å`,
      disabled: onModel || !aTable,
      run: () => {
        if (aTable) setSel(withNeighbours(aTable, targetSelection, radius));
      },
    });

    // metrics of the target, one value per loaded model (the main view's, the reference, the
    // compared ones), shown on the readout card at the bottom left of the view
    const readoutTarget = onModel ? "whole model" : targetLabel;
    const scored = locusInputs.models;
    const trackMetric = (metricId: MetricId, label: string, digits: number): HoldItem => ({
      id: `metric-${metricId}`,
      label,
      disabled: !scored.length,
      run: () => {
        readoutSerialRef.current++;
        setMetricReadout({
          target: readoutTarget,
          metric: metricLabel(metricId),
          unit: metricUnit(metricId),
          digits,
          rows: scored.map((model) => {
            const outcome = modelMetrics.resolve(model.modelId, metricId);
            return typeof outcome === "string"
              ? { name: model.name, value: null, note: outcome }
              : { name: model.name, value: trackMeanOver(outcome, onModel ? null : targetRanges) };
          }),
        });
      },
    });
    const rsccMetric: HoldItem = {
      id: "metric-rscc",
      label: "rscc",
      // the whole model against the map is a different, much longer job: not from here
      disabled: onModel || !!locusBlocked,
      run: () => {
        const { sample, models, resolution } = locusInputsRef.current;
        if (!sample || !models.length) return;
        const serial = ++readoutSerialRef.current;
        const base = { target: readoutTarget, metric: "RSCC (computed), shared mask", unit: "", digits: 3 };
        const scoredLocusId = kind === "locus" ? perspectiveLocus?.id : undefined;
        setMetricReadout({ ...base, computing: true, rows: [] });
        void computeWorker
          .locus(targetSelection, models, sample, resolution)
          .then((score) => {
            // a locus keeps its score: the stack and the switchboard show it too
            if (scoredLocusId) setLocusScores((previous) => new Map(previous).set(scoredLocusId, score));
            if (readoutSerialRef.current !== serial) return;
            setMetricReadout({
              ...base,
              rows: score.models.map((model) => ({ name: model.name, value: Number.isNaN(model.value) ? null : model.value })),
            });
          })
          .catch((e) => {
            if (readoutSerialRef.current !== serial) return;
            console.error("scoring the hold menu's target failed:", e);
            setMetricReadout({ ...base, error: "failed", rows: [] });
          });
      },
    };

    const ops: HoldGroup[] = [
      {
        label: "view",
        items: [
          { id: "op-focus", label: onModel ? "whole model" : "focus", run: focus },
          {
            id: "op-isolate",
            label: "isolate",
            pressed: onModel ? clipMode === "all" : clippedHere && clipMode === "all",
            disabled: onModel ? clipMode !== "all" : !stats,
            run: () => {
              if (onModel || (clippedHere && clipMode === "all")) {
                setClip(null);
                return;
              }
              clipAt(true);
              focus();
            },
          },
        ],
      },
      {
        label: "expand",
        items: [
          near(4),
          near(8),
          {
            id: "op-partners",
            label: "+ partners",
            disabled: !partners.length,
            run: () => setSel(normalizeSelection({ ranges: [...targetSelection.ranges, ...partners], atoms: targetSelection.atoms })),
          },
          {
            id: "op-chain",
            label: "chain",
            disabled: onModel || !aTable,
            run: () => {
              if (aTable) setSel({ ranges: wholeChains(aTable, targetRanges), atoms: [] });
            },
          },
          {
            id: "op-secondary",
            label: "helix / strand",
            disabled: !secondary,
            run: () => {
              if (secondary) setSel({ ranges: secondary, atoms: [] });
            },
          },
        ],
      },
      {
        label: "bonds",
        items: [
          {
            id: "op-bonds",
            label: bonds === null ? "computing" : `${bondsShown ? "hide" : "show"} (${targetBonds.length})`,
            pressed: bondsShown,
            disabled: onModel || (!bondsShown && targetBonds.length === 0),
            run: () =>
              setBondOverlays((previous) =>
                previous.some((overlay) => overlay.key === overlayKey)
                  ? previous.filter((overlay) => overlay.key !== overlayKey)
                  : [...previous, { key: overlayKey, ranges: targetRanges }],
              ),
          },
          { id: "op-bonds-none", label: "hide all", disabled: bondOverlays.length === 0, run: () => setBondOverlays([]) },
        ],
      },
      {
        label: "clip",
        items: [
          { id: "op-clip-off", label: "off", pressed: clipMode === "off", disabled: clipMode === "off", run: () => setClip(null) },
          {
            id: "op-clip-density",
            label: "density",
            pressed: clipMode === "density" && clippedHere,
            disabled: !stats || !ready,
            run: () => clipAt(false),
          },
          {
            id: "op-clip-all",
            label: "density + model",
            pressed: clipMode === "all" && clippedHere,
            disabled: !stats,
            run: () => clipAt(true),
          },
        ],
      },
      {
        label: "metrics",
        items: [rsccMetric, trackMetric("b-iso-mean", "mean b", 1), trackMetric("motion-total", "motion", 2)],
      },
      {
        label: "pick",
        items: [
          { id: "pick-residue", label: "residue", pressed: pickMode === "residue", run: () => setPickMode("residue") },
          { id: "pick-atom", label: "atom / bond", pressed: pickMode === "atom", run: () => setPickMode("atom") },
        ],
      },
    ];

    // the left block: the selection being edited, then the loci
    const rows: HoldRow[] = [
      residueRanges.length
        ? {
            key: "selection",
            label: formatRanges(residueRanges, { maxSegments: 2 }),
            note: selectionInfo ? `${selectionInfo.residueCount} res` : undefined,
            extras: [
              { id: "sel-locus", label: "+ locus", disabled: !entry, run: createLocus },
              { id: "sel-clear", label: "clear", run: clearSelection },
            ],
          }
        : { key: "selection", label: "no selection", dim: true },
      ...loci.map(
        (locus): HoldRow => ({
          key: locus.id,
          pip: locus.color,
          label: locusLabel(locus),
          dim: !locus.visible,
          main: { id: `locus-${locus.id}`, label: "select", run: () => selectLocus(locus.id) },
          extras: [
            { id: `locus-select-${locus.id}`, label: "select", run: () => selectLocus(locus.id) },
            { id: `locus-eye-${locus.id}`, label: locus.visible ? "hide" : "show", run: () => toggleLocusVisible(locus.id) },
          ],
        }),
      ),
    ];

    return <HoldMenu anchor={hold} targetKind={kind} targetLabel={targetLabel} rows={rows} reps={reps} ops={ops} onClose={closeHold} />;
  })();

  // the two parent-built tray flyouts (state stays here; StyleTray only positions them)
  const densityFlyout = (
    <DensityFlyout
      densityReady={ready}
      densityBusy={densityBusy}
      show2fofc={show2fofc}
      onShow2fofc={setShow2fofc}
      sigma={sigma}
      onSigma={setSigma}
      showFofc={showFofc}
      onShowFofc={setShowFofc}
      opacity={densityOpacity}
      onOpacity={setDensityOpacity}
      densityQuality={densityQuality}
      onDensityQuality={changeDensityQuality}
      paintLabel={colorSourceLabel(mapColorSource, lociNames)}
      onOpenColor={() => openColor(TARGET_MAP)}
    />
  );
  const selectionFlyout = (
    <SelectionFlyout
      aTable={aTable}
      picked={picked}
      conformerCount={pickedConformerCount}
      conformersShown={pickedShown}
      densitySampler={densitySampler}
      fofcSampler={fofcSampler}
      selection={residueRanges}
      summary={selectionSummary}
      stateLetters={stateLetters}
      globalAlt={globalAlt}
      onGlobalAlt={setGlobalAlt}
      statesPanel={
        moduleOut?.statesPanel?.({ selection: residueRanges, densitySampler, fofcSampler, disabled: !primaryLoaded }) ?? null
      }
      primaryLoaded={primaryLoaded}
      memberNums={ensembleInfo?.modelNums ?? []}
      memberIndex={memberTarget}
      onMember={setMember}
      bondRows={bondRows}
      bondsReady={bonds !== null}
      bondSummary={bondSummary}
      onBondHover={onBondHover}
      onBondFocus={onBondFocus}
      onResetAll={resetAll}
    />
  );

  // one chip, on the rail's title line or, with the rail hidden, on the canvas
  const entryChip = (
    <EntryChip
      entry={entry}
      entryInput={entryInput}
      onEntryInput={setEntryInput}
      onLoad={() => startLoad(entryInput)}
      onPick={(id) => {
        setEntryInput(id);
        startLoad(id);
      }}
      examples={preset.entries}
      loading={loading}
      stages={stages}
      error={loadError}
      showRetryDensity={densityState === "error"}
      onRetryDensity={retryDensity}
    />
  );

  return (
    <div ref={rootRef} className={`hetstar ${className ?? ""}`} style={{ height: "100%", width: "100%" }}>
      <CardBoundsContext.Provider value={rootRef}>
      <div className="flex h-full min-h-0 flex-col bg-white text-[11px] text-ink-secondary">
        <div className="flex min-h-0 flex-1">
          {railOpen && (
            <aside data-hetstar-part="rail" className="hs-dense flex w-[248px] shrink-0 flex-col border-r border-line bg-white">
              <div className="flex h-[26px] shrink-0 items-center gap-1.5 border-b border-line pl-2 pr-1">
                {entryChip}
                <button
                  type="button"
                  className="hs-btn hs-btn-icon hs-btn-quiet ml-auto"
                  title="hide the entry panel"
                  aria-label="hide the entry panel"
                  onClick={() => setRailOpen(false)}
                >
                  {"\u00ab"}
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                <EntryCard
                  entry={entry}
                  desc={entryDesc}
                  aTable={aTable}
                  altSummary={altSummary}
                  memberCount={memberTables.length}
                  provenance={provenance}
                />
              </div>
            </aside>
          )}

          <div ref={viewBoxRef} className="relative min-w-0 flex-1" onContextMenu={(e) => e.preventDefault()}>
            <MolstarViewer
              data={aText}
              sceneKey={String(sceneSerial)}
              schedule={scheduleLoad}
              binary={false}
              bare
              onReady={setViewer}
              onLoaded={onPrimaryLoaded}
              colorThemes={mainColorThemes}
            />
            {!railOpen && (
              <div data-hetstar-part="rail-chip" className={`absolute left-2 top-2 z-10 flex h-6 items-center gap-1 pl-2 pr-0.5 ${CARD_SHELL}`}>
                {entryChip}
                <button
                  type="button"
                  className="hs-btn hs-btn-icon hs-btn-quiet"
                  title="show the entry panel"
                  aria-label="show the entry panel"
                  onClick={() => setRailOpen(true)}
                >
                  {"\u00bb"}
                </button>
              </div>
            )}
            {/* faint scrim while the bundle loads: covers the fetch/table phase AND the
                window where Mol* is still parsing and the model is being put together
                hidden (loading is already false, mainRevealed not yet true: the slow part
                for big ensembles) */}
            {!loadError && (loading || (!!aText && !mainRevealed)) && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/40 backdrop-blur-[1px]">
                <div className={`flex items-center gap-2 px-2.5 py-1.5 ${CARD_SHELL}`}>
                  <Spinner className="h-3.5 w-3.5" />
                  <span className="hs-label">loading model</span>
                </div>
              </div>
            )}
            {pickMode === "measure" && (
              <div className={`pointer-events-none absolute left-2 z-10 px-1.5 py-0.5 text-[10.5px] text-ink-secondary ${railOpen ? "top-2" : "top-10"} ${CARD_SHELL}`}>
                {measureArm
                  ? `measuring from ${measureArm.comp} ${measureArm.chain}/${measureArm.seq} ${measureArm.atom}${measureArm.alt ? ` alt ${measureArm.alt}` : ""} — click the second atom`
                  : "measure: click two atoms"}
              </div>
            )}
            <div data-hetstar-part="tray" className="absolute right-2 top-2 z-10 flex items-start gap-1.5">
              <LociTray
                loci={loci}
                open={lociOpen}
                onOpen={setLociOpen}
                onVisible={toggleLocusVisible}
                onMask={toggleLocusMask}
                perspectiveId={perspectiveId}
                onPerspective={togglePerspective}
                onSelect={selectLocus}
                onDelete={deleteLocus}
                scores={locusScores}
                computing={locusComputing}
                blocked={locusBlocked}
                onCompute={computeLocusScore}
                onErase={eraseLocusScore}
                paintedId={paintLocusId}
                onPaint={paintLocus}
                paintDomain={LOCUS_RSCC_DOMAIN}
              />
              <StyleTray
                ready={primaryLoaded}
                densityReady={ready}
                showDensity={showDensity}
                onShowDensity={setShowDensity}
                densityFlyout={densityFlyout}
                selectionFlyout={selectionFlyout}
                selectionFlyoutWidth={moduleOut?.statesPanel ? (moduleOut.statesPanelWidth ?? 300) : 300}
                boardOpen={colorBoard.open}
                onBoard={openColor}
              />
            </div>
            {colorBoard.open && scopedTargets.length > 0 && (
              <StyleBoard
                kind={boardScope.kind}
                title={boardTitle}
                targets={scopedTargets}
                tabs={boardTabs}
                focus={colorBoard.focus}
                onClose={closeColor}
                tipFor={boardTip}
                rowExtra={boardRowExtra}
                defaultWidth={boardScope.kind === "all" ? 880 : 400}
                defaultPlace={boardScope.kind === "sequence" ? { left: 8, bottom: 8 } : { right: 8, top: 34 }}
                note={
                  boardScope.kind === "sequence" ? (
                    <span className="hs-label min-w-0 truncate" title="the residue letters of the sequence lane are coloured by a metric of the main view's model">
                      of the main view&apos;s model
                    </span>
                  ) : (
                    <span className="flex min-w-0 items-baseline gap-1" title="the model every comparison is made against; mark another with the ref button of its card">
                      <span className="hs-label">ref</span>
                      <span className="max-w-[160px] truncate text-[10.5px] text-ink">{referenceName ?? "none"}</span>
                    </span>
                  )
                }
                footer={
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[9.5px] text-ink-muted">
                    <span className="flex items-center gap-1">
                      <span className="hs-cell w-auto" aria-pressed="true">
                        <span className="hs-cell-mark" />
                      </span>
                      shown
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="hs-cell w-auto">
                        <span className="hs-cell-mark" />
                      </span>
                      available
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="hs-cell w-auto" data-request="true">
                        <span className="hs-cell-mark" />
                      </span>
                      computed on choosing
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="hs-cell-off" />
                      not available (hover for why)
                    </span>
                    {projected && metricId !== "none" && !paintLocusId && <span>grey on the map = no data</span>}
                    {status && (
                      <span className="min-w-0 max-w-[280px] truncate" title={status}>
                        {status}
                      </span>
                    )}
                    <label className="ml-auto flex items-center gap-1" title="the mesh detail of every model's representation">
                      <span className="hs-label text-[8px]">mesh</span>
                      <select
                        className="hs-field h-4 text-[9px]"
                        aria-label="mesh quality"
                        value={baseStyle.quality}
                        onChange={(event) => setBaseStyle((style) => ({ ...style, quality: event.target.value as RepStyle["quality"] }))}
                      >
                        {(["auto", "high", "medium", "low"] as const).map((quality) => (
                          <option key={quality} value={quality}>
                            {quality}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                }
              />
            )}
            {/* bottom-left stack: the hover readout above the folded sequence panel's chip */}
            <div className="pointer-events-none absolute bottom-2 left-2 z-10 flex flex-col items-start gap-1.5">
              {metricReadout && (
                <div className={`pointer-events-auto flex min-w-[150px] flex-col gap-0.5 px-2 py-1 ${CARD_SHELL}`}>
                  <div className="flex items-center gap-2">
                    <span className="hs-label">{metricReadout.metric}</span>
                    <span className="hs-value min-w-0 max-w-[180px] flex-1 truncate" title={metricReadout.target}>
                      {metricReadout.target}
                    </span>
                    <button
                      type="button"
                      className="hs-btn hs-btn-sm hs-btn-icon hs-btn-quiet"
                      aria-label="dismiss the metric readout"
                      onClick={() => setMetricReadout(null)}
                    >
                      {"×"}
                    </button>
                  </div>
                  {metricReadout.computing && <span className="hs-label">computing…</span>}
                  {metricReadout.error && <span className="hs-label">{metricReadout.error}</span>}
                  {metricReadout.rows.map((row) => (
                    <div key={row.name} className="flex items-baseline justify-between gap-3" title={row.note}>
                      <span className="min-w-0 max-w-[200px] truncate text-[10.5px] text-ink-secondary">{row.name}</span>
                      <span className="hs-value shrink-0">
                        {row.value === null ? "n/a" : row.value.toFixed(metricReadout.digits)}
                        {row.value !== null && metricReadout.unit && <span className="hs-unit"> {metricReadout.unit}</span>}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <HoverReadout store={hoverStore} atoms={pickMode !== "residue"} />
              {!lanesOpen && (
                <button
                  type="button"
                  data-hetstar-part="lanes-chip"
                  title="show the sequence panel"
                  aria-expanded={false}
                  onClick={() => setLanesOpen(true)}
                  className={`pointer-events-auto flex h-6 items-center gap-1.5 pl-2.5 pr-2 ${CARD_SHELL} bg-surface-head shadow-[inset_2px_0_0_#663be4,0_6px_18px_rgba(26,30,42,0.1)]`}
                >
                  <span className="hs-chevron" aria-hidden />
                  <span className="hs-head-title">Sequence</span>
                </button>
              )}
            </div>
            {popup && (
              <SelectionActionsPopup
                anchor={popup}
                target={popupTarget}
                pickMode={pickMode}
                onPickMode={setPickMode}
                grow={growActions}
                onFocus={focusSelection}
                conformersShown={popupShown}
                mutedLetters={selectionMutedLetters}
                onToggleLetter={toggleConformerLetter}
                onToggleConformers={togglePopupConformers}
                onConformerSpread={spreadTargets.length ? addConformerSpread : null}
                bondsReady={bonds !== null}
                bondCount={selectionBonds.length}
                showBonds3d={bondsOverlayActive}
                onShowBonds3d={toggleBondsOverlay}
                selRep={selRepActive}
                onSelRep={setSelRep}
                paint={paintActions}
                densityReady={ready}
                clipMode={clip ? (clip.includeModel ? "all" : "density") : "off"}
                clipRadius={popupClipRadius}
                onClip={applyClip}
                onCreateLocus={popupTarget && entry ? createLocus : null}
                loci={menuLoci}
                locusBlocked={locusBlocked}
                onLocusAdd={addSelectionToLocus}
                onLocusRemove={removeSelectionFromLocus}
                onLocusPerspective={togglePerspective}
                onLocusScore={computeLocusScore}
                onClose={closePopup}
                measureCount={measureCount}
                onClearMeasurements={clearAllMeasurements}
                onResetAll={resetAll}
              />
            )}
            {holdMenu}
            {/* bottom-right: the folded Models Switchboard's chip */}
            {switchboard !== false && !switchboardOpen && (
              <div className="pointer-events-none absolute bottom-2 right-2 z-10">
                <button
                  type="button"
                  data-hetstar-part="switchboard-chip"
                  title="show the Models Switchboard"
                  aria-expanded={false}
                  onClick={() => setSwitchboardOpen(true)}
                  className={`pointer-events-auto flex h-6 items-center gap-1.5 pl-2.5 pr-2 ${CARD_SHELL} bg-surface-head shadow-[inset_2px_0_0_#663be4,0_6px_18px_rgba(26,30,42,0.1)]`}
                >
                  <span className="hs-chevron" aria-hidden />
                  <span className="hs-head-title">Models Switchboard</span>
                </button>
              </div>
            )}
          </div>

          {switchboard !== false && (
            <ModelsSwitchboard
              open={switchboardOpen}
              onOpen={setSwitchboardOpen}
              mainViewer={viewer}
              primaryLoaded={primaryLoaded}
              entry={entry}
              mainId={mainModelId}
              mainTable={aTable}
              onMain={switchMain}
              pendingMainId={pendingMainId}
              referenceId={referenceId}
              onReference={setReferenceChoice}
              cards={cards}
              onCards={setCards}
              onBoxedModels={onBoxedModels}
              colors={identityColors}
              paints={paints.models}
              onStyle={openModelStyle}
              styleModelId={colorBoard.open && boardScope.kind === "model" ? boardScope.modelId : null}
              memberNumbers={ensembleInfo?.modelNums ?? NO_MEMBERS}
              memberIndex={memberTarget}
              onMember={setMember}
              bundles={bundles}
              metrics={modelMetrics}
              onNeedStoredData={needStoredResidueData}
              preset={preset}
              selection={sel}
              selRepOverlays={selRepOverlays}
              hoverBus={hoverBus}
              clip={clip}
              onNavigate={navigateTo}
              onHoverResidue={onLaneHover}
              loci={loci}
              perspectiveId={perspectiveId}
              onPerspective={setPerspectiveId}
              locusScore={perspectiveId ? (locusScores.get(perspectiveId) ?? null) : null}
              locusComputing={!!perspectiveId && locusComputing.has(perspectiveId)}
              locusBlocked={locusBlocked}
              onLocusScore={computePerspectiveScore}
              options={switchboardOptions}
            />
          )}

        </div>

        {/* the lanes strip stays mounted while folded away, so its chain and zoom are kept */}
        <div className={lanesOpen ? "contents" : "hidden"}>
          <div
            title="drag to resize the lanes; double-click to fit them"
            className="h-1 shrink-0 cursor-row-resize border-t border-line bg-surface-muted hover:bg-accent/40"
            onMouseDown={startLanesResize}
            onDoubleClick={() => setLanesOverride(null)}
          />
          <div className="flex shrink-0 items-start bg-white" style={{ height: lanesHeight }}>
            <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
              <SequenceLanes
                model={seqModel}
                aTable={aTable}
                confPlan={confPlan}
                secondaryByChain={secondaryByChain}
                metrics={laneMetrics}
                annotations={annotations}
                metricLanes={metricLaneModules}
                hover={hoverStore}
                selection={residueRanges}
                onHover={onLaneHover}
                onSelect={onLaneSelect}
                onContext={onLaneContext}
                onNaturalHeight={onNaturalHeight}
                colorBy={sequenceColorBy}
                colorLabel={colorSourceLabel(sequenceColorSource)}
                onOpenColor={openSequenceColor}
                onCollapse={collapseLanes}
                selectionChip={selectionChip}
              />
            </div>
          </div>
        </div>
      </div>
      </CardBoundsContext.Provider>
    </div>
  );
}
