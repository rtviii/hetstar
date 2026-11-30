// Dev proxy for the Dynamic PDB catalogue: /api/dpdb/<path> -> https://dynamicpdb.com/api/v1/<path>
// DPDB_API_UPSTREAM points it elsewhere, e.g. at the local stand-in of the dynamic-pdb
// repository (tools/local-catalogue, http://localhost:8080/v1) when the site is unreachable.
// Set it in app/.env.local: `next dev` picks the file up without a restart.

import { proxyUpstream } from "@/lib/dpdb-proxy";

export const dynamic = "force-dynamic";

const UPSTREAM = (process.env.DPDB_API_UPSTREAM ?? "https://dynamicpdb.com/api/v1").replace(/\/+$/, "");

export async function GET(req: Request, { params }: { params: { path: string[] } }) {
  if (params.path.some((s) => s === "" || s === "..")) return new Response("bad path", { status: 400 });
  const search = new URL(req.url).search;
  return proxyUpstream(`${UPSTREAM}/${params.path.map(encodeURIComponent).join("/")}${search}`);
}
