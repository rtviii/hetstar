"use client";
import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import type { FigureId } from "./figures/registry";

// Mol* needs the browser, so a figure is never rendered on the server; its caption is.
const FigureView = dynamic(() => import("./figures/FigureView"), {
  ssr: false,
  loading: () => <div className="docs-figure docs-figure-waiting">loading the figure</div>,
});

export default function Fig({ id, label, children }: { id: FigureId; label?: string; children?: ReactNode }) {
  return (
    <FigureView id={id} label={label}>
      {children}
    </FigureView>
  );
}
