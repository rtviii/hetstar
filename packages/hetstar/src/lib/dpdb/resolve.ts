// Turns whatever the user typed into an EntryManifest: an RCSB example row, a dpdb id, or one
// of a few PDB ids we know the dpdb id for.

import { ENSEMBLE_ENTRIES, findEntry, type EntryDef } from "../lab/entries";
import { fetchEntryManifest } from "./client";
import type { EntryManifest, ManifestModel } from "./types";

// Stopgap until the catalogue resolves PDB ids itself (no filter or alias endpoint yet, and
// the site search ignores its query); these were looked up by hand on 2026-09-10.
export const PDB_ALIASES: Record<string, { dpdb: string; sfBytesHint?: number }> = {
  "7APT": { dpdb: "dpdb_kytgultv" },
  "5GQJ": { dpdb: "dpdb_0dn17ijl" },
  "5R8T": { dpdb: "dpdb_eknnmj7a", sfBytesHint: 445e6 }, // PanDDA deposit, unmerged data in the sf-cif
};

export function knownEntryIds(entries: readonly EntryDef[] = ENSEMBLE_ENTRIES): string[] {
  // a preset may list an alias as an example of its own
  return [...new Set([...entries.map((e) => e.id), ...Object.keys(PDB_ALIASES)])];
}

function manifestFromExample(def: EntryDef): EntryManifest {
  const blank = { sizeBytes: null, sha256: null, software: null, metrics: {} };
  const models: ManifestModel[] = [];
  if (def.qfit)
    models.push({ id: `${def.id}:qfit`, role: "qfit", title: "qFit model", format: "cif", url: def.qfit.url, note: def.qfit.note, ...blank });
  if (def.deposited)
    models.push({ id: `${def.id}:deposited`, role: "deposited", title: "Deposited model", format: "cif", url: def.deposited.url, note: def.deposited.note, ...blank });
  return {
    id: def.id,
    pdbId: def.id,
    title: def.label,
    resolution: null,
    source: "rcsb",
    models,
    sf: def.sf ? { url: def.sf.url, sizeBytes: Math.round(def.sf.approxMB * 1e6), note: def.sf.note } : null,
  };
}

export async function resolveEntry(input: string, entries: readonly EntryDef[] = ENSEMBLE_ENTRIES): Promise<EntryManifest> {
  const id = input.trim();
  const local = findEntry(id, entries);
  if (local?.dpdb) return fetchEntryManifest(local.dpdb.toLowerCase());
  if (local) return manifestFromExample(local);
  if (/^dpdb_/i.test(id)) return fetchEntryManifest(id.toLowerCase());
  const alias = PDB_ALIASES[id.toUpperCase()];
  if (alias) {
    const m = await fetchEntryManifest(alias.dpdb);
    if (alias.sfBytesHint && m.sf && m.sf.sizeBytes == null) m.sf.sizeBytes = alias.sfBytesHint;
    return m;
  }
  throw new Error(`unknown entry "${id}": use a dpdb_... id or one of ${knownEntryIds(entries).join(", ")}`);
}
