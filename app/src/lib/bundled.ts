// Server-only: the catalogue answers recorded into the repository (src/bundled/, written by
// scripts/bundle-entry.mjs), keyed by the request path under /api/v1. The catalogue proxy
// answers from here first, so the bundled entries open whatever the catalogue is doing.

import carbonicAnhydrase from "@/bundled/dpdb_llq1s674.json";
import lysozyme from "@/bundled/dpdb_pmlupz47.json";

const RECORDED = new Map<string, unknown>();
for (const file of [lysozyme, carbonicAnhydrase]) {
  for (const [path, document] of Object.entries(file.responses)) RECORDED.set(path, document);
}

/** the recorded document for a catalogue path ("entries/dpdb_.../models"), or undefined */
export function bundledResponse(path: string): unknown {
  return RECORDED.get(path.toLowerCase());
}
