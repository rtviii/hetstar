// Records Dynamic PDB entries into the repository, so the dev app can open them with no
// network: the catalogue's answers for the entry and each of its models, and every model
// file and the structure factors they point at.
//
//   node app/scripts/bundle-entry.mjs dpdb_pmlupz47 dpdb_llq1s674
//
// Per entry it writes
//   app/src/bundled/<dpdb id>.json     the recorded API documents, keyed by request path
//   app/public/bundled/<PDB>/<file>    the files, under their own names
// In the recorded artifact lists each downloaded file's `uri` is the app's own path to the
// copy, and the published address is kept beside it as `source_uri`. The catalogue proxy
// (src/app/api/dpdb) answers from these records before it asks any upstream; a new entry
// also needs its import in src/lib/bundled.ts and, to be listed, a row in
// src/lib/local-entries.ts.

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const API = "https://dynamicpdb.com/api/v1";
const APP = join(dirname(fileURLToPath(import.meta.url)), "..");
/** artifact types the viewer reads; logs and the rest stay where they are */
const BUNDLED_TYPES = new Set(["model", "structure_factors"]);

async function get(path) {
  const response = await fetch(`${API}/${path}`);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

async function bundle(entryId) {
  const responses = {};
  const record = async (path) => (responses[path] = await get(path));

  const entry = await record(`entries/${entryId}`);
  const pdb = (entry.data.attributes.external_refs?.pdb ?? "").toUpperCase();
  if (!pdb) throw new Error(`${entryId} names no PDB id`);
  const filesDir = join(APP, "public", "bundled", pdb);
  await mkdir(filesDir, { recursive: true });

  /** published uri -> size of the copy; a file several models list is fetched once */
  const fetched = new Map();
  const models = await record(`entries/${entryId}/models`);
  for (const model of models.data) {
    await record(`entries/${entryId}/models/${model.id}`);
    const artifacts = await record(`entries/${entryId}/models/${model.id}/artifacts`);
    for (const artifact of artifacts.data) {
      const attributes = artifact.attributes;
      if (!BUNDLED_TYPES.has(attributes.type)) continue;
      const uri = attributes.uri;
      const name = decodeURIComponent(new URL(uri).pathname.split("/").pop());
      if (!fetched.has(uri)) {
        const response = await fetch(uri);
        if (!response.ok) throw new Error(`${uri}: ${response.status}`);
        const bytes = Buffer.from(await response.arrayBuffer());
        await writeFile(join(filesDir, name), bytes);
        fetched.set(uri, bytes.length);
        console.log(`  ${pdb}/${name}  ${(bytes.length / 1e6).toFixed(2)} MB`);
      }
      attributes.source_uri = uri;
      attributes.uri = `/bundled/${pdb}/${name}`;
      attributes.size_bytes = fetched.get(uri);
    }
  }

  const out = join(APP, "src", "bundled", `${entryId}.json`);
  await mkdir(dirname(out), { recursive: true });
  const about = `Dynamic PDB ${entryId} (PDB ${pdb}) as ${API} answered on ${new Date().toISOString().slice(0, 10)}; written by app/scripts/bundle-entry.mjs, not by hand`;
  await writeFile(out, `${JSON.stringify({ about, pdb, responses }, null, 1)}\n`);
  console.log(`${entryId} (${pdb}): ${Object.keys(responses).length} documents, ${fetched.size} files`);
}

const ids = process.argv.slice(2);
if (!ids.length) {
  console.error("usage: node app/scripts/bundle-entry.mjs <dpdb id> [...]");
  process.exit(1);
}
for (const id of ids) await bundle(id.toLowerCase());
