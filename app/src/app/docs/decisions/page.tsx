import { Page, Section, Src, Tag } from "@/docs/components";

const TOC = [
  { id: "findings", title: "What came out of building these pages" },
  { id: "decisions", title: "Decisions we owe" },
  { id: "people", title: "Questions for other people" },
  { id: "constants", title: "Every constant" },
];

interface Decision {
  title: string;
  question: string;
  today: string;
  lean?: string;
  where: string;
  href: string;
}

const DECISIONS: Decision[] = [
  {
    title: "Which map each model is scored against",
    question: "The one deposited-phase map for all, a map per model from recomputed structure factors, or an omit-style map that favours none.",
    today: "One map, phased by the deposited model.",
    lean: "A map per model from the ETL, plus one agreed map for comparisons. It also turns Fo-Fc into what its name says for every model.",
    where: "RSCC, weak point 5",
    href: "/docs/rscc#weak",
  },
  {
    title: "One region for cross-model comparison, used everywhere",
    question: "Union, intersection, a reference model's mask, or a region no model defines; then the radius, and whether the pairwise and locus views share one definition.",
    today: "Union, 1.5 Å, two different unions in two places.",
    lean: "An entry-wide region (union over every catalogued model of the entry), then soft weights. One definition for both views in any case.",
    where: "RSCC, weak points 1 and 2",
    href: "/docs/rscc#weak-mask",
  },
  {
    title: "Simulated Gaussians or a real Fc map",
    question: "Keep the browser approximation and state its limits, or compute Fc with form factors, solvent, symmetry and anisotropy on a server.",
    today: "Gaussians in the browser.",
    lean: "Both: Gaussians for interaction (with symmetry mates added), a stored Fc-based RSCC per model from the ETL as the number of record.",
    where: "RSCC, weak point 4",
    href: "/docs/rscc#weak",
  },
  {
    title: "How an ensemble enters a density and a score",
    question: "Member weights, what the member B-factors mean, and whether members are scored as they are or grouped into states first.",
    today: "Members summed as filed for RSCC; mean over members for Q; one member for the map-at-atoms metrics.",
    lean: "Read the files first. Then cluster members into states for every score that is not a function of the mean density.",
    where: "Theory, ensembles",
    href: "/docs/theory#ensembles",
  },
  {
    title: "What the Q-score is for here",
    question: "A resolvability readout within one entry, an adapted score (width following resolution, a defensible rule for conformers), or nothing for crystallographic entries.",
    today: "MapQ's definition with three departures of our own.",
    lean: "Keep it as a resolvability readout, add the per-conformer value, and do not show a member mean for ensembles.",
    where: "Q-score",
    href: "/docs/qscore#order",
  },
  {
    title: "Absolute values per model, or only differences on a shared region",
    question: "The absolute computed RSCC is the number people recognise, and it is the one that misleads between model kinds.",
    today: "Both, with a caveat in the tooltip.",
    lean: "Both, each with its point count and, once we trust it, an error from formula T7.",
    where: "Theory, noise",
    href: "/docs/theory#noise",
  },
  {
    title: "A validation set and a reference implementation",
    question: "How many entries over which resolution range, and which program is the reference for each metric.",
    today: "4N0X and 7APT for the viewer; 7A1X against phenix for the hetcif implementation.",
    lean: "phenix.real_space_correlation on per-model maps as the reference for RSCC; a few tens of entries from 1 to 3 Å; a qFit model for each.",
    where: "RSCC, weak point 9",
    href: "/docs/rscc#weak",
  },
  {
    title: "A guard against rewarding model size",
    question: "Whether a real-space score between models of very different parameter counts needs a cross-validated form, or should always be read next to R-free.",
    today: "Nothing.",
    lean: "No cross-validated real-space score exists. Use R-free recomputed on one test set, and per-state evidence (state alone, exclusive atoms, least-squares population).",
    where: "Theory, parameters",
    href: "/docs/theory#parameters",
  },
  {
    title: "Frame and matching checks",
    question: "Refuse, warn or remap when a model is not in the map's frame or does not share the numbering.",
    today: "The offset is displayed; the metrics run regardless.",
    lean: "Warn on the track and refuse above a threshold.",
    where: "RSCC, weak point 10",
    href: "/docs/rscc#weak",
  },
  {
    title: "The unit of scoring",
    question: "Residue, side chain and backbone separately, a hand-drawn locus, or a variable and its states.",
    today: "Residue, and a hand-drawn locus.",
    lean: "Variable and state wherever a model has them (hetcif natively, split and qFit models by residue or run of letters); residue otherwise.",
    where: "Theory, adapting",
    href: "/docs/theory#adapting",
  },
  {
    title: "Uniform R-factors",
    question: "Keep showing each file's header values, or recompute R-work and R-free for every model with one program and one test set.",
    today: "Header values, side by side.",
    lean: "Recompute in the ETL, show both, and say which test set each refers to.",
    where: "R-work and R-free",
    href: "/docs/r-factors#weak",
  },
  {
    title: "What to do with the map-at-atoms metrics",
    question: "Rename and keep, repair (region extremes, exclusive atoms, observed over predicted), or retire.",
    today: "Shown under names that are right for the deposited model only.",
    lean: "Rename Fo-Fc for non-deposited models now; add region extremes; replace density support.",
    where: "Difference density",
    href: "/docs/difference-density#order",
  },
];

type Origin = "fitted" | "arbitrary" | "copied" | null;

const CONSTANTS: [string, string, Origin, string][] = [
  ["RSCC blur added to every B", "6 × d² Å²", "fitted", "on 4N0X and 7APT; the toy's optimum is 6 to 7 from 1 to 3 Å"],
  ["RSCC mask radius", "1.5 Å", "fitted", "on own masks, reused for shared ones"],
  ["RSCC lattice spacing", "d / 4, within 0.35 to 0.7 Å", "arbitrary", "coarsened above 6 million points"],
  ["RSCC atom reach", "to 0.1% of the peak, at most 3.5 Å", "arbitrary", ""],
  ["RSCC minimum points for a value", "8", "arbitrary", ""],
  ["B when missing; B floor; electrons when unknown", "20; 1; 8", "arbitrary", ""],
  ["Models scored in one pass", "at most 8", null, "engineering limit"],
  ["Resolution when the entry states none", "2 Å", "arbitrary", ""],
  ["RSCC vs reference mask rule", "union of the two models", "arbitrary", ""],
  ["Q reference width", "0.6 Å", "copied", "from MapQ"],
  ["Q shells; points per shell; neighbour factor", "20 × 0.1 Å; 8; 0.9", "copied", "from MapQ"],
  ["Q retries of a shell", "50, with 8 to 106 candidates", "copied", "from MapQ"],
  ["Q minimum radii with data for a value", "3", "arbitrary", ""],
  ["Symmetry copies kept around the model", "within 4 Å of its box", null, "follows from the Q shell geometry"],
  ["hetcif exclusive-atom distance", "0.5 Å", "arbitrary", "hetcif repository"],
];

export default function Decisions() {
  return (
    <Page
      href="/docs/decisions"
      kicker="hetstar / docs / for the formal work"
      title="Open decisions and every constant"
      lede={
        <>
          What is still ours to decide, with what we do today and which way the argument on these pages leans; what building the
          pages turned up; what we need to ask others; and every constant of the two implemented metrics in one table.
        </>
      }
      toc={TOC}
    >
      <Section id="findings" title="What came out of building these pages">
        <p>
          Writing the figures meant running our own code on a crystal whose content is known. Ten things came out that were not in
          the notes of 2026-11-20. The toy results are indications; each says what to check on a real entry.
        </p>
        <ol>
          <li>
            <b>The blur factor holds.</b> The factor 6 fitted on two entries is also the optimum on the toy from 1 to 3 Å. The loss
            against a band-limited Fc map grows from 0.006 at 1 Å to about 0.03 at 2.5 to 3 Å. (<a href="/docs/rscc#weak">RSCC</a>,
            figure R5)
          </li>
          <li>
            <b>Density support has the wrong sign for a correct minor state.</b> The right model reads 0.24 sigma <i>less</i>{" "}
            supported than the single conformer. (<a href="/docs/difference-density#support">Difference density</a>, weak point 5)
          </li>
          <li>
            <b>Fo-Fc at the atoms misses the main signal of a missing conformer</b>: a 24 sigma peak 1.5 Å from the nearest atom,
            against readings under 4 sigma at the atoms. And for any model but the deposited one, the map is not that model&apos;s
            difference map. (<a href="/docs/difference-density#weak">Difference density</a>, weak points 1 and 2)
          </li>
          <li>
            <b>Per-conformer support cannot separate whole-residue conformers</b>: 15.7, 14.8 and 13.7 sigma for three conformers
            of which one does not exist. (<a href="/docs/rscc#states">RSCC</a>, figure R8)
          </li>
          <li>
            <b>The Q-score ranks a faithful ensemble below a single conformer</b> (0.940 against 0.975), and hides an unsupported
            conformer whose own atom scores 0.24 inside a residue value of 0.956. (<a href="/docs/qscore#weak">Q-score</a>, weak
            points 3 and 4)
          </li>
          <li>
            <b>The map-at-atoms metrics score an ensemble through one member.</b> Read from the code, not from the toy. (
            <a href="/docs/difference-density#weak">Difference density</a>, weak point 4)
          </li>
          <li>
            <b>The qFit file of 7A1X has a test set of its own</b> (1,990 reflections against the deposited 1,747). Its header
            R-free is not &quot;the deposited value copied through&quot;, as the hetcif notes have it. (
            <a href="/docs/r-factors#weak-free">R-factors</a>, weak point 2)
          </li>
          <li>
            <b>A per-residue RSCC has a standard error of about 0.004 at 1.5 Å</b> and 0.02 at 2.5 Å, by a count of independent map
            values. We show three decimals. (<a href="/docs/theory#noise">Theory</a>, T7)
          </li>
          <li>
            <b>A least-squares fit of the map to the states&apos; densities recovers the populations</b> on the toy (0.61, 0.36,
            0.03 for a model filed at 0.54, 0.36, 0.10). Untried on real maps. (<a href="/docs/theory#adapting">Theory</a>, T11)
          </li>
          <li>
            <b>The map prefers an impossible world to a real minority one.</b> Collapsed to a single world, the clashing
            combinations of the pair score between the two legal ones. (<a href="/docs/theory#adapting">Theory</a>, figure T3)
          </li>
        </ol>
      </Section>

      <Section id="decisions" title="Decisions we owe">
        <p>
          The nine of the earlier notes, restated, and three that these pages add (the last three). &quot;Leaning&quot; is where the
          argument points, not a decision taken.
        </p>
        <div className="docs-decisions">
          {DECISIONS.map((decision, i) => (
            <div key={decision.title} className="docs-decision">
              <h3>
                <span className="docs-decision-n">{i + 1}</span>
                {decision.title}
              </h3>
              <p>{decision.question}</p>
              <p className="docs-decision-row">
                <span className="docs-label">today</span> {decision.today}
              </p>
              {decision.lean && (
                <p className="docs-decision-row">
                  <span className="docs-label">leaning</span> {decision.lean}
                </p>
              )}
              <p className="docs-decision-row">
                <span className="docs-label">argued in</span> <a href={decision.href}>{decision.where}</a>
              </p>
            </div>
          ))}
        </div>
      </Section>

      <Section id="people" title="Questions for other people">
        <ul>
          <li>
            <b>The qFit authors</b>: which test-set flags the Dynamic PDB qFit pipeline refines against, and whether the deposited
            flags can be carried through. Whether low-occupancy conformers are filtered after the final refinement.
          </li>
          <li>
            <b>Whoever produced the ensemble refinements in the catalogue</b>: what the B column of a member holds (the TLS part
            only, or a full B), whether members are equally weighted, and how the number of members was chosen.
          </li>
          <li>
            <b>The catalogue</b>: whether per-model map coefficients and uniformly recomputed R-factors can be added to the ETL;
            whether CC1/2 by shell is available for the entries.
          </li>
        </ul>
      </Section>

      <Section id="constants" title="Every constant">
        <div className="docs-tablewrap">
          <table>
            <thead>
              <tr>
                <th>Constant</th>
                <th>Value</th>
                <th>Origin</th>
              </tr>
            </thead>
            <tbody>
              {CONSTANTS.map(([name, value, origin, note]) => (
                <tr key={name}>
                  <td>{name}</td>
                  <td className="v">{value}</td>
                  <td>
                    {origin && <Tag kind={origin} />} {note}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Sources: <Src>packages/hetkit/src/metrics/rscc.ts</Src>, <Src>qscore.ts</Src>, <Src>map.ts</Src>, <Src>registry.ts</Src>,{" "}
          <Src>engine.ts</Src>, and the metric tooltips in <Src>packages/hetstar/src/components/compare/metrics.ts</Src>, where the
          measured numbers quoted on these pages are recorded. The docs themselves are <Src>app/src/app/docs</Src> (pages) and{" "}
          <Src>app/src/docs</Src> (toy crystal, figures).
        </p>
      </Section>
    </Page>
  );
}
