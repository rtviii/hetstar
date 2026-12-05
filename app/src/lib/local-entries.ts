import type { EntryDef } from "@dynamic-pdb/hetstar";

// The dev app's examples, ahead of the preset's own.
//
// Bundled: two catalogue entries with every kind of model the catalogue holds (deposited,
// re-refined, qFit multiconformer, ensemble refinement), recorded into the repository by
// scripts/bundle-entry.mjs: the catalogue's answers in src/bundled/, the model files and the
// structure factors in public/bundled/. The catalogue proxy answers for them from the record,
// so they open with no network and are what the app opens on.
//
// Live: catalogue entries fetched from dynamicpdb.com when picked.
//
// qFit pairs: a plain qFit file served from public/qfit/ (copies of ~/dev/hetcif/examples/qfit)
// with the deposited model and the structure factors from RCSB; no catalogue involved.

const BUNDLED_GROUP = "in the repository (all four model kinds, no network)";
const LIVE_GROUP = "from dynamicpdb.com (live catalogue)";
const QFIT_GROUP = "qFit file in the repository, the rest from RCSB";

export const DEFAULT_ENTRY = "7BCX";

export const LOCAL_ENTRIES: readonly EntryDef[] = [
  {
    id: "7BCX",
    label: "7BCX: lysozyme with NAMI-A, 1.06 A",
    group: BUNDLED_GROUP,
    blurb: "Hen egg-white lysozyme at 1.06 A: deposited, re-refined, qFit and ensemble models, all from the repository.",
    dpdb: "dpdb_pmlupz47",
  },
  {
    id: "4N0X",
    label: "4N0X: carbonic anhydrase II, room temperature, 1.63 A",
    group: BUNDLED_GROUP,
    blurb: "Human carbonic anhydrase II at room temperature: deposited, re-refined, qFit and ensemble models, all from the repository.",
    dpdb: "dpdb_llq1s674",
  },
  {
    id: "7APT",
    label: "7APT: FKBP51 Fk1 domain with a ligand, 1.13 A",
    group: LIVE_GROUP,
    blurb: "Deposited, qFit and ensemble models, fetched from dynamicpdb.com.",
    dpdb: "dpdb_kytgultv",
  },
  {
    id: "5GQJ",
    label: "5GQJ: cypovirus polyhedra mutant, 1.5 A",
    group: LIVE_GROUP,
    blurb: "All four model kinds, fetched from dynamicpdb.com; the ensemble file is 35 MB.",
    dpdb: "dpdb_0dn17ijl",
  },
  {
    id: "7A1X",
    label: "7A1X: qFit model (local file) against the deposited model",
    group: QFIT_GROUP,
    qfit: {
      url: "/qfit/7a1x_qFit_010.cif",
      note: "7A1X qFit multiconformer model from the Dynamic PDB corpus; local file served by the dev app",
    },
    deposited: {
      url: "https://files.rcsb.org/download/7A1X.cif",
      note: "deposited 7A1X model, fetched from RCSB at load time",
    },
    sf: {
      url: "https://files.rcsb.org/download/7A1X-sf.cif",
      approxMB: 5.6,
      note: "deposited 7A1X structure factors with map coefficients, fetched from RCSB at load time",
    },
  },
  {
    id: "9JD2",
    label: "9JD2: qFit model (local file) against the deposited model",
    group: QFIT_GROUP,
    qfit: {
      url: "/qfit/9jd2_qFit_010.cif",
      note: "9JD2 qFit multiconformer model from the Dynamic PDB corpus; local file served by the dev app",
    },
    deposited: {
      url: "https://files.rcsb.org/download/9JD2.cif",
      note: "deposited 9JD2 model, fetched from RCSB at load time",
    },
    sf: {
      url: "https://files.rcsb.org/download/9JD2-sf.cif",
      approxMB: 24.6,
      note: "deposited 9JD2 structure factors, fetched from RCSB at load time",
    },
  },
];
