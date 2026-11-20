import type { EntryDef } from "@dynamic-pdb/hetstar";

// Entries the dev app can open while the Dynamic PDB catalogue is unreachable: a plain qFit
// multiconformer model served from app/public/qfit/ (copies of ~/dev/hetcif/examples/qfit,
// the Dynamic PDB qFit output as it is, no extension categories), with the deposited model
// and the structure factors from RCSB. The viewer reads them like any qFit and deposited
// pair, so everything but the catalogue's extra models and stored metrics can be shown.

const LOCAL_GROUP = "qFit and deposited, no catalogue needed";

export const LOCAL_ENTRIES: readonly EntryDef[] = [
  {
    id: "7A1X",
    label: "7A1X: qFit model (local file) against the deposited model",
    group: LOCAL_GROUP,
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
    group: LOCAL_GROUP,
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
