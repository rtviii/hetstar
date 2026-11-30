// Dev proxy for the Dynamic PDB catalogue: /api/dpdb/<path> -> https://dynamicpdb.com/api/v1/<path>
// The entries recorded into the repository (src/lib/bundled.ts) are answered from the
// record and never reach an upstream. For everything else DPDB_API_UPSTREAM points the proxy
// elsewhere, e.g. at the local stand-in of the dynamic-pdb repository (tools/local-catalogue,
// http://localhost:8080/v1). Set it in app/.env.local: `next dev` picks the file up without
// a restart.

import { bundledResponse } from "@/lib/bundled";
import { proxyUpstream } from "@/lib/dpdb-proxy";

export const dynamic = "force-dynamic";

const CATALOGUE = "https://dynamicpdb.com/api/v1";
const UPSTREAM = (process.env.DPDB_API_UPSTREAM ?? CATALOGUE).replace(/\/+$/, "");

export async function GET(req: Request, { params }: { params: { path: string[] } }) {
  if (params.path.some((s) => s === "" || s === "..")) return new Response("bad path", { status: 400 });
  const recorded = bundledResponse(params.path.join("/"));
  if (recorded) return Response.json(recorded, { headers: { "cache-control": "no-store" } });
  const rest = `${params.path.map(encodeURIComponent).join("/")}${new URL(req.url).search}`;
  // A configured upstream that does not answer (a stand-in that is not running) gives way to
  // the catalogue itself; a connection that fails there too is a 502 in one line, not a stack.
  for (const base of UPSTREAM === CATALOGUE ? [CATALOGUE] : [UPSTREAM, CATALOGUE]) {
    try {
      return await proxyUpstream(`${base}/${rest}`);
    } catch (e) {
      console.warn(`catalogue upstream ${base} is unreachable: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return new Response("no catalogue upstream is reachable", { status: 502 });
}
