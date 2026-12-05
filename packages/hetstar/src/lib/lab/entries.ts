// Example entries: deposited NMR ensembles fetched straight from RCSB for the ensemble views,
// plus whatever list a preset brings (presets/types.ts `entries`). A row either names its
// files itself or points at a catalogue entry (`dpdb`); everything not listed is resolved
// from the catalogue (lib/dpdb/). Both paths produce the same EntryManifest
// (lib/dpdb/types.ts) via lib/dpdb/resolve.ts.

export interface EntrySource {
  url: string;
  /** provenance prose: what the file IS and how it was obtained (shown in "sources") */
  note: string;
}

export const ENSEMBLE_GROUP = "deposited ensembles (multi-model)";

export interface EntryDef {
  id: string;
  label: string;
  /** the heading this entry sits under in the entry chip's example dropdown, verbatim;
   * groups are listed in the order their first entry appears */
  group: string;
  /** one sentence on what the example shows, for the dropdown's description line */
  blurb?: string;
  /** a catalogue entry listed as an example: its dpdb id. The entry is then resolved through
   * the catalogue like any typed dpdb id, and the three file fields below are not read. */
  dpdb?: string;
  /** model A: qFit multiconformer CIF */
  qfit?: EntrySource;
  /** model B, or the ONLY model (an NMR/ensemble mmCIF) when qfit is absent */
  deposited?: EntrySource;
  /** structure factors (map coefficients) for the client-side FFT; absent = no density */
  sf?: EntrySource & { approxMB: number };
}

/** deposited NMR and refinement ensembles, fetched from RCSB: the multi-model examples */
export const ENSEMBLE_ENTRIES: readonly EntryDef[] = [
  {
    // multi-MODEL exercise entry: ubiquitin NMR bundle, 10 members, no structure factors.
    id: "1D3Z",
    label: "1D3Z (NMR ensemble)",
    group: ENSEMBLE_GROUP,
    deposited: {
      url: "https://files.rcsb.org/download/1D3Z.cif",
      note: "deposited NMR ensemble (ubiquitin, 10 MODEL frames), fetched from RCSB at load time",
    },
  },
  // Meatier ensemble entries (model counts verified against the RCSB data API 2026-09):
  {
    id: "1E8L",
    label: "1E8L (lysozyme, 50 models)",
    group: ENSEMBLE_GROUP,
    deposited: {
      url: "https://files.rcsb.org/download/1E8L.cif",
      note: "deposited NMR ensemble (hen lysozyme, 129 residues, 50 MODEL frames), fetched from RCSB at load time",
    },
  },
  {
    id: "2K39",
    label: "2K39 (ubiquitin RDC, 116 models)",
    group: ENSEMBLE_GROUP,
    deposited: {
      url: "https://files.rcsb.org/download/2K39.cif",
      note: "RDC-derived ubiquitin ensemble (EROS; motions up to microseconds), 116 MODEL frames, fetched from RCSB at load time",
    },
  },
  {
    id: "1XQQ",
    label: "1XQQ (ubiquitin DER, 128 models)",
    group: ENSEMBLE_GROUP,
    deposited: {
      url: "https://files.rcsb.org/download/1XQQ.cif",
      note: "dynamic-ensemble-refinement ubiquitin (structure + dynamics simultaneously), 128 MODEL frames, fetched from RCSB at load time",
    },
  },
  {
    id: "2KOX",
    label: "2KOX (ubiquitin, 640 models — stress test)",
    group: ENSEMBLE_GROUP,
    deposited: {
      url: "https://files.rcsb.org/download/2KOX.cif",
      note: "RDC ensemble probing correlated backbone motions, 640 MODEL frames — the heavy scrubber/RMSF stress case, fetched from RCSB at load time",
    },
  },
];

export function findEntry(id: string, entries: readonly EntryDef[] = ENSEMBLE_ENTRIES): EntryDef | null {
  const norm = id.trim().toUpperCase();
  return entries.find((e) => e.id === norm) ?? null;
}

/** water component ids, excluded from residue aggregates and ligand listings */
export const WATER_COMPS = new Set(["HOH", "DOD", "WAT"]);

// Loader pipeline stages, in order. Each renders as a status dot in the loader panel.
export const STAGES = ["catalogue", "models", "tables", "sf-fetch", "fft", "carve", "iso"] as const;
export type StageId = (typeof STAGES)[number];
export type StageState = "pending" | "active" | "done" | "error";

export const STAGE_LABELS: Record<StageId, string> = {
  catalogue: "catalogue lookup",
  models: "model files",
  tables: "atom tables",
  "sf-fetch": "structure factors",
  fft: "FFT to maps",
  carve: "carve to model",
  iso: "isosurfaces",
};

export interface ProvenanceRecord {
  role: "main model" | "deposited model" | "structure factors" | "maps";
  /** prose: what the file is and where it came from */
  desc: string;
  /** the concrete URL (rendered as a link) or app-served path (rendered as mono text) */
  url?: string;
}
