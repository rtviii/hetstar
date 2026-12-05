"use client";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import Chart from "./Chart";
import { CameraGroup, PaneViewer } from "./pane";
import { FIGURES, type FigureId } from "./registry";
import type { Scene, View } from "./scene";
import type { FigureData, FigureDef, LegendItem } from "./types";

// A figure of the docs: a row of Mol* boxes on the toy crystal, the numbers under them, and
// optionally a chart and a table. The figure is computed and its boxes are mounted only
// while it is near the viewport: a page has more boxes than a browser grants WebGL contexts.

const hex = (color: number) => `#${color.toString(16).padStart(6, "0")}`;

// the margin is kept small on purpose: every box near the viewport holds a WebGL context,
// and a browser grants about sixteen
function useNearViewport<T extends Element>(margin = "250px"): [React.RefObject<T>, boolean] {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: margin });
    observer.observe(element);
    return () => observer.disconnect();
  }, [margin]);
  return [ref, near];
}

function Pane({ scene, view, cameras }: { scene: Scene; view: View; cameras: CameraGroup }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    // a host of this viewer alone, so that a remount (StrictMode) never meets an old canvas
    const host = document.createElement("div");
    host.className = "docs-pane-host";
    container.appendChild(host);
    const viewer = new PaneViewer();
    viewer
      .init(host, cameras)
      .then((ready) => (ready ? viewer.draw(scene, view) : undefined))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
    const observer = new ResizeObserver(() => viewer.handleResize());
    observer.observe(host);
    return () => {
      observer.disconnect();
      viewer.dispose();
      host.remove();
    };
  }, [scene, view, cameras]);
  return (
    <div ref={containerRef} className="docs-pane-canvas">
      {error && <div className="docs-pane-error">{error}</div>}
    </div>
  );
}

function Legend({ items }: { items: LegendItem[] }) {
  return (
    <div className="docs-legend">
      {items.map((item) => (
        <span key={`${item.color}-${item.label}`}>
          <i className={`docs-swatch docs-swatch-${item.kind ?? "dot"}`} style={{ background: hex(item.color), color: hex(item.color) }} />
          {item.label}
        </span>
      ))}
    </div>
  );
}

export default function FigureView({ id, label, children }: { id: FigureId; label?: string; children?: ReactNode }) {
  const def: FigureDef = FIGURES[id];
  const [ref, near] = useNearViewport<HTMLElement>();
  const [choice, setChoice] = useState(def.options?.choices[0].id ?? "");
  const [data, setData] = useState<{ choice: string; data: FigureData } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cameras = useMemo(() => new CameraGroup(), []);

  // computed once it comes near, after the placeholder has been painted
  const wanted = near || data !== null;
  useEffect(() => {
    if (!wanted || data?.choice === choice) return;
    const timer = setTimeout(() => {
      try {
        setData({ choice, data: def.build(choice) });
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    }, 30);
    return () => clearTimeout(timer);
  }, [wanted, choice, data, def]);

  const columns = def.columns ?? data?.data.panes.length ?? 4;
  return (
    <figure ref={ref} className="docs-figure" id={`figure-${id}`}>
      <header className="docs-figure-head">
        <span className="docs-figure-label">{label ?? "Figure"}</span>
        <span className="docs-figure-title">{def.title}</span>
        {def.options && (
          <span className="docs-figure-options">
            <span className="docs-figure-option-label">{def.options.label}</span>
            {def.options.choices.map((option) => (
              <button key={option.id} type="button" aria-pressed={choice === option.id} onClick={() => setChoice(option.id)}>
                {option.label}
              </button>
            ))}
          </span>
        )}
      </header>
      {error && <div className="docs-pane-error">This figure failed to compute: {error}</div>}
      {!data && !error && <div className="docs-figure-waiting">computed when scrolled into view</div>}
      {data && (
        <>
          <div className="docs-panes" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {data.data.panes.map((pane, index) => (
              <div className="docs-pane" key={`${data.choice}-${index}`}>
                <div className="docs-pane-head">
                  <b>{pane.title}</b>
                  {pane.subtitle && <span>{pane.subtitle}</span>}
                </div>
                {near ? <Pane scene={pane.scene} view={data.data.view} cameras={cameras} /> : <div className="docs-pane-canvas" />}
                {pane.facts && (
                  <dl className="docs-facts">
                    {pane.facts.map((fact) => (
                      <div key={fact.label}>
                        <dt>{fact.label}</dt>
                        <dd className={fact.tone ? `docs-tone-${fact.tone}` : undefined}>{fact.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            ))}
          </div>
          {data.data.legend && <Legend items={data.data.legend} />}
          {(data.data.charts || data.data.table) && (
            <div className="docs-figure-extra">
              {data.data.charts?.map((chart) => <Chart key={chart.title} chart={chart} />)}
              {data.data.table && (
                <div className="docs-tablewrap">
                  <table>
                    <thead>
                      <tr>
                        {data.data.table.head.map((cell) => (
                          <th key={cell}>{cell}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.data.table.rows.map((row) => (
                        <tr key={row[0]}>
                          {row.map((cell, i) => (
                            <td key={i} className={i > 0 ? "docs-num" : undefined}>
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
          {data.data.readout?.map((line) => (
            <p className="docs-readout" key={line}>
              {line}
            </p>
          ))}
        </>
      )}
      {children && <figcaption>{children}</figcaption>}
      <div className="docs-figure-foot">Toy crystal, computed in your browser by hetkit. Drag a box to turn all of them.</div>
    </figure>
  );
}
