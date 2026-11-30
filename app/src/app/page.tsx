"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { dynamicpdbPreset, type HetstarPreset } from "@dynamic-pdb/hetstar";
import { DEFAULT_ENTRY, LOCAL_ENTRIES } from "@/lib/local-entries";

// The viewer as dynamicpdb.com mounts it: the dynamicpdb card look and no module. Mol* needs
// the browser, so no SSR. `?entry=<id>` picks the entry; the default is an entry recorded
// into the repository, resolved through the catalogue path like on the website but answered
// by the dev proxy from the record, so the app opens with no network. The only addition to
// the website's preset is the example list (lib/local-entries.ts): the bundled entries,
// some live ones from dynamicpdb.com, and two qFit and deposited pairs. The hetcif preset
// has a page of its own at /hetcif.
const HetstarViewer = dynamic(() => import("@dynamic-pdb/hetstar").then((m) => m.HetstarViewer), { ssr: false });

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
