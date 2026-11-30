"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { dynamicpdbPreset, type HetstarPreset } from "@dynamic-pdb/hetstar";
import { LOCAL_ENTRIES } from "@/lib/local-entries";

// The viewer as dynamicpdb.com mounts it: the dynamicpdb card look and no module. Mol* needs
// the browser, so no SSR. `?entry=<id>` picks the entry; the default, 7APT, is resolved
// through the live catalogue like on the website. The only addition to the website's preset
// is the example list: two qFit and deposited pairs that need no catalogue
// (lib/local-entries.ts), for when dynamicpdb.com is unreachable. The hetcif preset has a
// page of its own at /hetcif.
const HetstarViewer = dynamic(() => import("@dynamic-pdb/hetstar").then((m) => m.HetstarViewer), { ssr: false });

const DEFAULT_ENTRY = "7APT";
const preset: HetstarPreset = { ...dynamicpdbPreset, entries: [...LOCAL_ENTRIES, ...dynamicpdbPreset.entries] };

export default function Page() {
  const [entry, setEntry] = useState<string | null>(null);
  useEffect(() => {
    setEntry(new URLSearchParams(window.location.search).get("entry") ?? DEFAULT_ENTRY);
  }, []);
  if (!entry) return null;
  return (
    <main style={{ height: "calc(100vh - var(--devbar-height))" }}>
      <HetstarViewer entryId={entry} preset={preset} />
    </main>
  );
}
