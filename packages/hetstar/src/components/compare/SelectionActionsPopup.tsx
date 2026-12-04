"use client";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ResidueRange } from "../../lib/molstar/conformers";
import type { RepType } from "../../lib/molstar/repstyle";
import { altColorCss } from "../../lib/molstar/altloc-theme";
import { hexCss } from "../../lib/lab/color";
import { CARD_SHELL, IconButton, Segmented, SwitchButton, Tooltip, useDismiss } from "./ui";
import { AtomModeIcon, BondsIcon, ConformersIcon, ReplicaIcon, ResidueModeIcon, RulerIcon, SpreadIcon } from "./icons";

// The Selection Actions Panel: opened by a (non-drag) right click, fixed at the cursor
// and clamped to the viewport. Always acts on the WHOLE current selection, one residue or
// many ranges. It is laid out as labelled rows, in the order a selection is worked with:
//   select      grow it (neighbours in space, bond partners, its chain, its helix or strand)
//   view        put the camera on it, cut everything else away
//   conformers  show its alternate conformers, switch letters, measure between them
//   bonds       its non-covalent bonds as dashes with both partners drawn
//   draw as     atoms or sticks over the model's own representation
//   colour      paint it (a colour, by element, by a metric), hide it, undo both
//   clip        the clip sphere, by hand
//   loci        set it apart, add it to or take it out of a locus, put the switchboard on one
// The conformer chips carry the SAME letter colours the 3D overpaint uses (altloc-theme's
// AltColors), so the panel doubles as the legend once conformers are shown. It opens even
// without a selection (target null): the pick modes, the loci and the reset stay reachable.
// Compact by design: short words and icons, explained by Tooltip, no inline prose.

const WIDTH = 276;
const EDGE = 8;

export type PickMode = "residue" | "atom" | "measure";

export type ClipMode = "off" | "density" | "all";

export interface ActionTarget {
  ranges: ResidueRange[];
  /** formatted range label ("A 15-22, 41") */
  label: string;
  /** non-water residues inside the selection */
  residueCount: number;
  /** how many of them are split into conformers */
  splitCount: number;
  /** union of altloc letters across the selection */
  letters: string[];
  /** set only when the target is a sole residue */
  compId?: string;
}

/** a locus as the menu lists it */
export interface MenuLocus {
  id: string;
  label: string;
  color: number;
  /** some residue of the selection is in it */
  overlaps: boolean;
  /** its RSCC in the main view's model, when computed */
  score: number | null;
  computing: boolean;
  /** the Models Switchboard is on it */
  perspective: boolean;
}

/** what growing the selection offers; a null entry has nothing to add */
export interface GrowActions {
  neighbours: (radius: number) => void;
  partners: (() => void) | null;
  chain: () => void;
  secondary: (() => void) | null;
  clear: () => void;
}

/** what painting the selection offers, and what is painted on it now */
export interface PaintActions {
  /** the paint on exactly these residues: "colour", "element", a metric's name; null when none */
  active: string | null;
  color: (color: number) => void;
  element: () => void;
  metrics: readonly { id: string; label: string }[];
  metric: (id: string) => void;
  /** drop the paint and the representation override on these residues */
  clear: (() => void) | null;
  hide: () => void;
  /** residues hidden from this menu, anywhere in the model */
  hiddenCount: number;
  showHidden: () => void;
}

const CLIP_MODES: { id: ClipMode; label: string }[] = [
  { id: "off", label: "off" },
  { id: "density", label: "density" },
  { id: "all", label: "density + model" },
];

const SWATCHES = [0xe07a1f, 0x0f9d8f, 0x2a7de1, 0xd1387d, 0x5c9e31, 0xb8860b];

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 border-t border-line px-2 py-1">
      <span className="hs-label w-[58px] shrink-0 pt-[5px]">{label}</span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">{children}</div>
    </div>
  );
}

export default function SelectionActionsPopup({
  anchor,
  target,
  pickMode,
  onPickMode,
  grow,
  onFocus,
  conformersShown,
  mutedLetters,
  onToggleLetter,
  onToggleConformers,
  onConformerSpread,
  bondsReady,
  bondCount,
  showBonds3d,
  onShowBonds3d,
  selRep,
  onSelRep,
  paint,
  densityReady,
  clipMode,
  clipRadius,
  onClip,
  onCreateLocus,
  loci,
  locusBlocked,
  onLocusAdd,
  onLocusRemove,
  onLocusPerspective,
  onLocusScore,
  measureCount,
  onClearMeasurements,
  onResetAll,
  onClose,
}: {
  anchor: { x: number; y: number };
  /** null with an empty selection: the header, the loci and the reset still render */
  target: ActionTarget | null;
  pickMode: PickMode;
  onPickMode: (mode: PickMode) => void;
  grow: GrowActions;
  /** put the camera on the selection */
  onFocus: () => void;
  /** residue: its conformers expanded; range: EVERY split residue in it expanded */
  conformersShown: boolean;
  /** letters currently toggled OFF for this selection (only meaningful while shown) */
  mutedLetters: string[];
  /** toggle one conformer letter on/off across the selection's split residues */
  onToggleLetter: (letter: string) => void;
  onToggleConformers: () => void;
  /** add pairwise distances between the conformer copies of the selection's split atoms */
  onConformerSpread: (() => void) | null;
  /** false while the interaction computation is still running */
  bondsReady: boolean;
  /** non-covalent bonds touching the selection */
  bondCount: number;
  /** a persistent bonds overlay exists for THIS selection's ranges */
  showBonds3d: boolean;
  /** toggle the persistent bonds overlay on this selection (it outlives the selection) */
  onShowBonds3d: () => void;
  /** the selection's representation override, null when it follows the global style */
  selRep: RepType | null;
  /** set/clear a persistent representation override on this selection */
  onSelRep: (type: RepType | null) => void;
  paint: PaintActions;
  densityReady: boolean;
  clipMode: ClipMode;
  clipRadius: number;
  /** apply (or with "off" clear) the clip sphere over the target */
  onClip: (mode: ClipMode, radius: number) => void;
  /** set the selection apart as a locus; null when there is nothing to set apart */
  onCreateLocus: (() => void) | null;
  loci: readonly MenuLocus[];
  /** why no locus can be scored now; null when one can */
  locusBlocked: string | null;
  onLocusAdd: (id: string) => void;
  onLocusRemove: (id: string) => void;
  /** put the Models Switchboard on this locus, or back on whole models */
  onLocusPerspective: (id: string) => void;
  onLocusScore: (id: string) => void;
  /** live distance-measurement count */
  measureCount: number;
  onClearMeasurements: () => void;
  /** reset every structure change (conformers, style, overlays, paints, clip, measurements) */
  onResetAll: () => void;
  onClose: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [radius, setRadius] = useState(clipRadius);
  const [reach, setReach] = useState(4);
  // placed at the cursor, then pulled inside the viewport once its height is known (the
  // rows it shows depend on the selection)
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const height = cardRef.current?.offsetHeight ?? 0;
    const left = Math.max(EDGE, Math.min(anchor.x, window.innerWidth - WIDTH - EDGE));
    const top = Math.max(EDGE, Math.min(anchor.y, window.innerHeight - height - EDGE));
    setPlace((previous) => (previous && previous.left === left && previous.top === top ? previous : { left, top }));
  });

  // Escape and outside-mousedown close the panel.
  useDismiss(cardRef, true, onClose);

  const multi = !!target && target.residueCount > 1;
  const split = !!target && target.splitCount > 0;
  const header = target ? (target.compId ? `${target.compId} ${target.label}` : target.label) : null;
  const subline = target
    ? multi
      ? `${target.residueCount} residues, ${target.splitCount} split`
      : split
        ? `${target.letters.length} conformers`
        : "one conformer"
    : null;
  // a whole-selection clip sphere routinely needs more room than a single residue
  const maxRadius = multi ? 40 : 20;

  return (
    <div
      ref={cardRef}
      data-selection-popup
      className={`fixed z-50 flex flex-col overflow-y-auto text-[10.5px] text-ink-secondary ${CARD_SHELL}`}
      style={{
        left: place?.left ?? anchor.x,
        top: place?.top ?? anchor.y,
        width: WIDTH,
        maxHeight: `calc(100vh - ${2 * EDGE}px)`,
        visibility: place ? "visible" : "hidden",
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* header: identity left, pick/measure modes right */}
      <div className="hs-head shrink-0 justify-between pr-1">
        <span className="flex min-w-0 items-baseline gap-1.5">
          <span className="hs-value min-w-0 truncate font-medium" title={header ?? undefined}>
            {header ?? <span className="hs-label">no selection</span>}
          </span>
          {subline && <span className="hs-label shrink-0">{subline}</span>}
        </span>
        <div className="flex shrink-0 items-center gap-px">
          <Tooltip content="residue-wise selection">
            <SwitchButton pressed={pickMode === "residue"} onClick={() => onPickMode("residue")}>
              <ResidueModeIcon />
            </SwitchButton>
          </Tooltip>
          <Tooltip content="atom/bond-wise selection (a bond pick takes both atoms)">
            <SwitchButton pressed={pickMode === "atom"} onClick={() => onPickMode("atom")}>
              <AtomModeIcon />
            </SwitchButton>
          </Tooltip>
          <Tooltip content="measure: click two atoms in the 3D view to add a distance between them">
            <SwitchButton pressed={pickMode === "measure"} onClick={() => onPickMode("measure")}>
              <RulerIcon />
            </SwitchButton>
          </Tooltip>
        </div>
      </div>

      {target && (
        <Row label="select">
          <Tooltip
            content={{
              title: "Add the neighbours",
              is: "Every residue with a heavy atom within this many angstrom of the selection.",
              rows: [{ label: "left out", text: "Waters." }],
            }}
          >
            <span className="hs-seg">
              <button type="button" className="hs-btn" onClick={() => grow.neighbours(reach)}>
                + within
              </button>
              <input
                type="number"
                className="hs-field h-5 w-9 rounded-l-none border-l-0 text-[9.5px]"
                aria-label="neighbour distance in angstrom"
                min={2}
                max={12}
                step={0.5}
                value={reach}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (Number.isFinite(value) && value > 0) setReach(value);
                }}
              />
            </span>
          </Tooltip>
          <Tooltip content="add the residues the selection is bonded to (hydrogen bonds, salt bridges, stacking)">
            <button type="button" className="hs-btn" disabled={!grow.partners} onClick={() => grow.partners?.()}>
              + partners
            </button>
          </Tooltip>
          <Tooltip content="the whole of every chain the selection touches">
            <button type="button" className="hs-btn" onClick={grow.chain}>
              chain
            </button>
          </Tooltip>
          <Tooltip content="the whole of every helix or strand the selection touches">
            <button type="button" className="hs-btn" disabled={!grow.secondary} onClick={() => grow.secondary?.()}>
              helix / strand
            </button>
          </Tooltip>
          <Tooltip content="clear the selection">
            <button type="button" className="hs-btn" onClick={grow.clear}>
              clear
            </button>
          </Tooltip>
        </Row>
      )}

      {target && (
        <Row label="view">
          <Tooltip content="put the camera on the selection">
            <button type="button" className="hs-btn" onClick={onFocus}>
              focus
            </button>
          </Tooltip>
          <Tooltip
            content={{
              title: "Isolate",
              is: "Frames the selection and cuts the models and the map down to a sphere around it.",
              rows: [
                { label: "undo", text: "Press again, or set the clip below to off." },
                { label: "size", text: "The clip radius below." },
              ],
            }}
          >
            <SwitchButton
              pressed={clipMode === "all"}
              onClick={() => {
                if (clipMode === "all") {
                  onClip("off", radius);
                  return;
                }
                onClip("all", radius);
                onFocus();
              }}
            >
              isolate
            </SwitchButton>
          </Tooltip>
        </Row>
      )}

      {split && target && (
        <Row label="conformers">
          {target.letters.map((letter) => {
            const muted = conformersShown && mutedLetters.includes(letter);
            const chip = (
              <>
                <span
                  className="hs-pip"
                  style={{ background: altColorCss(letter), opacity: conformersShown ? (muted ? 0.25 : 1) : 0.3 }}
                />
                <span className={muted ? "line-through opacity-60" : undefined}>{letter}</span>
              </>
            );
            // while the conformers are shown, each chip toggles its letter (and the
            // letter's bonds in the overlay) on/off across the selection
            return conformersShown ? (
              <Tooltip key={letter} content={muted ? `show conformer ${letter} again` : `hide conformer ${letter} (and its bonds)`}>
                <button
                  type="button"
                  onClick={() => onToggleLetter(letter)}
                  className={`hs-tag bg-white hover:border-accent-line ${muted ? "text-ink-faint" : "border-line-strong"}`}
                >
                  {chip}
                </button>
              </Tooltip>
            ) : (
              <span key={letter} className="hs-tag bg-white text-ink-muted">
                {chip}
              </span>
            );
          })}
          <div className="ml-auto flex shrink-0 items-center gap-px">
            <Tooltip
              content={
                conformersShown
                  ? `collapse conformers${target.splitCount > 1 ? ` on ${target.splitCount} residues` : ""}`
                  : target.splitCount > 1
                    ? `show conformers on ${target.splitCount} split residues, colored as the chips`
                    : "show conformers, colored as the chips"
              }
            >
              <SwitchButton pressed={conformersShown} onClick={onToggleConformers}>
                <ConformersIcon />
              </SwitchButton>
            </Tooltip>
            <Tooltip content="distances between the conformer copies of every split atom in the selection (capped to avoid clutter)">
              <IconButton disabled={!onConformerSpread} label="conformer distances" onClick={() => onConformerSpread?.()}>
                <SpreadIcon />
              </IconButton>
            </Tooltip>
          </div>
        </Row>
      )}

      {target && (
        <Row label="bonds">
          <span className="hs-value">{!bondsReady ? "computing…" : bondCount}</span>
          <div className="ml-auto">
            <Tooltip
              content={{
                title: "Bonds in 3D",
                is: "This selection's non-covalent bonds as dashes, with both partners of each drawn.",
                rows: [
                  { label: "partners", text: "Residues as sticks in the model's look; waters as small spheres." },
                  { label: "letters", text: "A conformer that shows is drawn in its letter colour, and so is its half of a dash." },
                  { label: "collapsed", text: "A residue whose conformers are collapsed shows the bonds of the one that is drawn." },
                  { label: "stays", text: "After the selection clears, until toggled off here on the same residues." },
                ],
              }}
            >
              <SwitchButton pressed={showBonds3d} disabled={!bondsReady || bondCount === 0} onClick={onShowBonds3d}>
                <BondsIcon />
              </SwitchButton>
            </Tooltip>
          </div>
        </Row>
      )}

      {target && (
        <Row label="draw as">
          <div className="hs-seg">
            <Tooltip
              content={{
                title: "As atoms",
                is: "This selection as spacefill on top of the global style.",
                rows: [{ label: "stays", text: "Until pressed again on the same residues." }],
              }}
            >
              <SwitchButton pressed={selRep === "spacefill"} onClick={() => onSelRep(selRep === "spacefill" ? null : "spacefill")}>
                atoms
              </SwitchButton>
            </Tooltip>
            <Tooltip
              content={{
                title: "As sticks",
                is: "This selection as ball-and-stick on top of the global style.",
                rows: [{ label: "stays", text: "Until pressed again on the same residues." }],
              }}
            >
              <SwitchButton
                pressed={selRep === "ball-and-stick"}
                onClick={() => onSelRep(selRep === "ball-and-stick" ? null : "ball-and-stick")}
              >
                sticks
              </SwitchButton>
            </Tooltip>
          </div>
        </Row>
      )}

      {target && (
        <Row label="colour">
          <span className="flex items-center gap-px" role="group" aria-label="paint the selection one colour">
            {SWATCHES.map((color) => (
              <button
                key={color}
                type="button"
                className="h-4 w-4 rounded-sm border border-line-strong hover:border-ink"
                style={{ background: hexCss(color) }}
                title="paint the selection this colour, over the model's look"
                aria-label={`paint the selection ${hexCss(color)}`}
                onClick={() => paint.color(color)}
              />
            ))}
          </span>
          <Tooltip
            content={{
              title: "By element",
              is: "Nitrogen, oxygen, sulfur and phosphorus of the selection in their element colours.",
              rows: [{ label: "carbons", text: "Keep the model's look." }],
            }}
          >
            <SwitchButton pressed={paint.active === "element"} onClick={paint.element}>
              element
            </SwitchButton>
          </Tooltip>
          {paint.metrics.length > 0 && (
            <select
              className="hs-field h-5 max-w-[84px] text-[9.5px]"
              aria-label="paint the selection by a metric"
              title="paint the selection's residues by a metric of the main view's model, on the metric's own colour scale"
              value=""
              onChange={(event) => {
                if (event.target.value) paint.metric(event.target.value);
              }}
            >
              <option value="">metric…</option>
              {paint.metrics.map((metric) => (
                <option key={metric.id} value={metric.id}>
                  {metric.label}
                </option>
              ))}
            </select>
          )}
          <Tooltip content="hide the selection in the main view; it comes back with 'show hidden' or a reset">
            <button type="button" className="hs-btn" onClick={paint.hide}>
              hide
            </button>
          </Tooltip>
          {(paint.active || paint.clear) && (
            <span className="flex w-full items-center justify-between gap-1">
              <span className="hs-label min-w-0 truncate">{paint.active ? `painted: ${paint.active}` : "drawn apart"}</span>
              <Tooltip content="take the paint and the atoms/sticks override off these residues">
                <button type="button" className="hs-btn" disabled={!paint.clear} onClick={() => paint.clear?.()}>
                  model&apos;s look
                </button>
              </Tooltip>
            </span>
          )}
        </Row>
      )}

      {target && (
        <Row label="clip">
          <Segmented label="clip around selection">
            {CLIP_MODES.map((m) => (
              <SwitchButton
                key={m.id}
                pressed={clipMode === m.id}
                disabled={m.id === "density" && !densityReady}
                onClick={() => onClip(m.id, radius)}
              >
                {m.label}
              </SwitchButton>
            ))}
          </Segmented>
          <label className="flex w-full items-center gap-1.5">
            <span className="hs-label">radius</span>
            <input
              type="range"
              className="h-2 min-w-0 flex-1"
              min={2}
              max={maxRadius}
              step={0.5}
              value={radius}
              onChange={(e) => {
                const r = Number(e.target.value);
                setRadius(r);
                if (clipMode !== "off") onClip(clipMode, r);
              }}
            />
            <span className="hs-value whitespace-nowrap text-right text-[9.5px]">
              {radius.toFixed(1)}
              <span className="hs-unit"> Å</span>
            </span>
          </label>
        </Row>
      )}

      {(target || loci.length > 0) && (
        <Row label="loci">
          {target && (
            <Tooltip
              content={{
                title: "Create a locus",
                is: "Sets this selection apart as a component of its own.",
                rows: [
                  { label: "drawn", text: "Sticks in the look of its model: the model's colours, its conformers, its metric." },
                  { label: "where", text: "A row in the loci stack (the bracket icon, top right): hide, select again, remove." },
                  { label: "models", text: "The Models Switchboard can be put on it: every replica then draws just this locus of its model." },
                  { label: "metrics", text: "Its RSCC against the density, per model, from the stack, the switchboard or the row below." },
                  { label: "kept", text: "For this entry, any number of them." },
                ],
              }}
            >
              <button
                type="button"
                className="hs-btn"
                disabled={!onCreateLocus}
                onClick={() => {
                  onCreateLocus?.();
                  onClose();
                }}
              >
                + create locus
              </button>
            </Tooltip>
          )}
          {loci.map((locus) => (
            <div key={locus.id} className="flex w-full items-center gap-1">
              <span className="hs-pip" style={{ background: hexCss(locus.color) }} />
              <span className="hs-value min-w-0 flex-1 truncate" title={locus.label}>
                {locus.label}
              </span>
              {locus.score !== null && (
                <span className="hs-value shrink-0 text-[9.5px] text-ink-muted" title="RSCC of this locus in the main view's model, computed in the browser">
                  {Number.isNaN(locus.score) ? "n/a" : locus.score.toFixed(3)}
                </span>
              )}
              <span className="flex shrink-0 items-center gap-px">
                <Tooltip content="add the selection to this locus">
                  <IconButton disabled={!target} label={`add the selection to ${locus.label}`} onClick={() => onLocusAdd(locus.id)}>
                    +
                  </IconButton>
                </Tooltip>
                <Tooltip content="take the selection out of this locus (a locus left empty is removed)">
                  <IconButton
                    disabled={!target || !locus.overlaps}
                    label={`take the selection out of ${locus.label}`}
                    onClick={() => onLocusRemove(locus.id)}
                  >
                    {"−"}
                  </IconButton>
                </Tooltip>
                <Tooltip
                  content={
                    locus.perspective
                      ? "the Models Switchboard is on this locus; press to put it back on whole models"
                      : "put the Models Switchboard on this locus: every replica draws just this part of its model"
                  }
                >
                  <SwitchButton pressed={locus.perspective} onClick={() => onLocusPerspective(locus.id)}>
                    <ReplicaIcon />
                  </SwitchButton>
                </Tooltip>
                <Tooltip content={locusBlocked ?? "RSCC of this locus in every loaded model, computed in the browser over the mask they share"}>
                  <button
                    type="button"
                    className="hs-btn"
                    disabled={!!locusBlocked || locus.computing}
                    onClick={() => onLocusScore(locus.id)}
                  >
                    {locus.computing ? "…" : "rscc"}
                  </button>
                </Tooltip>
              </span>
            </div>
          ))}
        </Row>
      )}

      <div className="flex shrink-0 items-center gap-2 border-t border-line px-2 py-1">
        {measureCount > 0 && (
          <span className="flex items-center gap-1">
            <span className="hs-label">
              {measureCount} distance{measureCount === 1 ? "" : "s"}
            </span>
            <Tooltip content="remove every distance measurement">
              <IconButton label="clear measurements" onClick={onClearMeasurements}>
                <span className="text-[11px] leading-none">{"×"}</span>
              </IconButton>
            </Tooltip>
          </span>
        )}
        {paint.hiddenCount > 0 && (
          <Tooltip content="show every residue hidden from this menu again">
            <button type="button" className="hs-btn" onClick={paint.showHidden}>
              show hidden ({paint.hiddenCount})
            </button>
          </Tooltip>
        )}
        <span className="ml-auto">
          <Tooltip
            content={{
              title: "Reset the view",
              is: "Back to the freshly loaded look.",
              rows: [
                {
                  label: "undone",
                  text: "Expanded conformers, style changes, bond and representation overlays, paints and hidden residues, the clip, measurements, the selection.",
                },
                { label: "kept", text: "Loci and the map settings." },
              ],
            }}
          >
            <button
              type="button"
              className="hs-btn hs-btn-danger"
              onClick={() => {
                onResetAll();
                onClose();
              }}
            >
              reset all
            </button>
          </Tooltip>
        </span>
      </div>
    </div>
  );
}
