"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { hexCss } from "../../lib/lab/color";

// The hold menu: the first-order controls of the 3D view, laid out around the cursor while the
// right mouse button is held on the canvas, weapon-wheel style. Move onto an entry and let go
// to run it; let go anywhere else and nothing happens. Three blocks:
//   left of the cursor         the current selection and the loci
//   right, above the cursor    what the target is drawn as
//   right, below the cursor    operations on the target: view, grow, clip
// The target is whatever the press landed on (a residue, the whole selection when the residue
// is in it; on empty canvas the whole model, or the locus the Models Switchboard is on); it is
// named on the line through the cursor.
// The button is down the whole time, so nothing here listens for clicks: the menu tracks the
// pointer itself (window capture, which also keeps the moves from Mol*, where a right drag
// pans the camera) and hit-tests its entries by data-hold-item.

export interface HoldItem {
  id: string;
  label: ReactNode;
  pressed?: boolean;
  disabled?: boolean;
  run: () => void;
}

/** a row of the left block: letting go on the row runs `main`, on a button of it that button */
export interface HoldRow {
  key: string;
  /** a locus's colour */
  pip?: number;
  label: string;
  /** a count or a state, a step back from the label */
  note?: string;
  dim?: boolean;
  main?: HoldItem;
  extras?: HoldItem[];
}

export interface HoldGroup {
  label: string;
  items: HoldItem[];
}

const GAP = 14;
const BAND = 12;
const EDGE = 8;

function ItemButton({ item, active }: { item: HoldItem; active: string | null }) {
  return (
    <button
      type="button"
      className="hs-btn hs-hold-btn"
      data-hold-item={item.id}
      data-active={active === item.id}
      aria-pressed={item.pressed ?? undefined}
      disabled={item.disabled}
    >
      {item.label}
    </button>
  );
}

export default function HoldMenu({
  anchor,
  targetKind,
  targetLabel,
  rows,
  reps,
  ops,
  onClose,
}: {
  anchor: { x: number; y: number };
  targetKind: "model" | "locus" | "residue" | "selection";
  targetLabel: string;
  rows: HoldRow[];
  reps: HoldItem[];
  ops: HoldGroup[];
  onClose: () => void;
}) {
  const [active, setActive] = useState<string | null>(null);
  const activeRef = useRef<string | null>(null);

  // every entry by id, rebuilt each render: the release looks the entry up here
  const itemsRef = useRef(new Map<string, HoldItem>());
  const items = new Map<string, HoldItem>();
  for (const row of rows) {
    if (row.main) items.set(row.main.id, row.main);
    for (const extra of row.extras ?? []) items.set(extra.id, extra);
  }
  for (const item of reps) items.set(item.id, item);
  for (const group of ops) for (const item of group.items) items.set(item.id, item);
  itemsRef.current = items;

  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useLayoutEffect(() => {
    const itemAt = (x: number, y: number): string | null => {
      const hit = document.elementFromPoint(x, y)?.closest?.("[data-hold-item]");
      const id = hit?.getAttribute("data-hold-item") ?? null;
      return id && !itemsRef.current.get(id)?.disabled ? id : null;
    };
    const onMove = (event: MouseEvent) => {
      // Mol* listens for moves on window (bubble phase): stopped here, the held button never pans
      event.stopPropagation();
      const id = itemAt(event.clientX, event.clientY);
      if (id !== activeRef.current) {
        activeRef.current = id;
        setActive(id);
      }
    };
    // the release goes on to Mol*, which has to see the button come up
    const onUp = (event: MouseEvent) => {
      const id = itemAt(event.clientX, event.clientY);
      closeRef.current();
      if (id) itemsRef.current.get(id)?.run();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    const onBlur = () => closeRef.current();
    window.addEventListener("mousemove", onMove, true);
    window.addEventListener("mouseup", onUp, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("mousemove", onMove, true);
      window.removeEventListener("mouseup", onUp, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  // the blocks sit around the cursor; near an edge of the window the whole layout moves in
  const leftRef = useRef<HTMLDivElement>(null);
  const repsRef = useRef<HTMLDivElement>(null);
  const opsRef = useRef<HTMLDivElement>(null);
  const [center, setCenter] = useState<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const left = leftRef.current?.getBoundingClientRect();
    const top = repsRef.current?.getBoundingClientRect();
    const bottom = opsRef.current?.getBoundingClientRect();
    if (!left || !top || !bottom) return;
    const rightWidth = Math.max(top.width, bottom.width);
    const above = Math.max(top.height + BAND, left.height / 2);
    const below = Math.max(bottom.height + BAND, left.height / 2);
    const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));
    const x = clamp(anchor.x, left.width + GAP + EDGE, window.innerWidth - rightWidth - GAP - EDGE);
    const y = clamp(anchor.y, above + EDGE, window.innerHeight - below - EDGE);
    setCenter((previous) => (previous && previous.x === x && previous.y === y ? previous : { x, y }));
  }, [anchor.x, anchor.y, rows.length, reps.length, ops.length]);

  return (
    <div
      data-hold-menu
      className="fixed z-50 select-none"
      style={{ left: center?.x ?? anchor.x, top: center?.y ?? anchor.y, width: 0, height: 0, visibility: center ? "visible" : "hidden" }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span className="hs-hold-mark" aria-hidden />

      {/* left: the selection and the loci */}
      <div ref={leftRef} className="hs-hold-block absolute flex flex-col" style={{ right: GAP, top: 0, transform: "translateY(-50%)" }}>
        <span className="hs-label px-1.5 pb-0.5">selections</span>
        {rows.map((row) => (
          <div
            key={row.key}
            className="hs-hold-row"
            data-hold-item={row.main && !row.main.disabled ? row.main.id : undefined}
            data-active={!!row.main && active === row.main.id}
            data-dim={row.dim || undefined}
          >
            {row.pip !== undefined ? (
              <span className="hs-pip" style={{ background: hexCss(row.pip) }} />
            ) : (
              <span className="hs-hold-cursor" aria-hidden />
            )}
            <span className="hs-value min-w-0 max-w-[150px] flex-1 truncate">{row.label}</span>
            {row.note && <span className="hs-label hs-unit shrink-0">{row.note}</span>}
            {row.extras?.map((extra) => <ItemButton key={extra.id} item={extra} active={active} />)}
          </div>
        ))}
      </div>

      {/* the line through the cursor names what the right-hand blocks act on */}
      <div className="hs-hold-target absolute" style={{ left: GAP, top: 0, transform: "translateY(-50%)" }}>
        <span className="hs-label">{targetKind}</span>
        {targetKind !== "model" && <span className="hs-value">{targetLabel}</span>}
      </div>

      {/* right, above: representations */}
      <div ref={repsRef} className="hs-hold-block absolute flex flex-col gap-1" style={{ left: GAP, bottom: BAND }}>
        <span className="hs-label px-0.5">draw as</span>
        <div className="flex gap-1">
          {reps.map((item) => (
            <ItemButton key={item.id} item={item} active={active} />
          ))}
        </div>
      </div>

      {/* right, below: operations */}
      <div ref={opsRef} className="hs-hold-block absolute flex flex-col gap-1" style={{ left: GAP, top: BAND }}>
        {ops.map((group) => (
          <div key={group.label} className="flex items-center gap-1">
            <span className="hs-label w-[50px] shrink-0 px-0.5">{group.label}</span>
            {group.items.map((item) => (
              <ItemButton key={item.id} item={item} active={active} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
