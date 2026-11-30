import { Page, Section, Src, Tag, VerdictMark, type Verdict } from "@/docs/components";

const TOC = [
  { id: "situation", title: "The situation" },
  { id: "status", title: "What exists today" },
  { id: "matrix", title: "Which metric holds for which model" },
  { id: "reading", title: "How the pages are built" },
  { id: "tags", title: "Tags" },
  { id: "since", title: "Since the notes of 2026-11-20" },
];

interface Cell {
  verdict: Verdict;
  note: string;
}

// metric by model kind: single, deposited split, qFit, ensemble, hetcif
const MATRIX: { metric: string; href: string; cells: Cell[] }[] = [
  {
    metric: "R-work, R-free",
    href: "/docs/r-factors",
    cells: [
      { verdict: "ok", note: "the number it was designed for" },
      { verdict: "ok", note: "occupancies are ordinary parameters" },
      { verdict: "care", note: "refined against a test set of its own, not the deposited one" },
      { verdict: "care", note: "valid, but only R-free justifies that many parameters" },
      { verdict: "blind", note: "equals the source model's; cannot see the joint" },
    ],
  },
  {
    metric: "RSCC, own mask",
    href: "/docs/rscc",
    cells: [
      { verdict: "ok", note: "approximates the validation report" },
      { verdict: "ok", note: "mask grows a little" },
      { verdict: "care", note: "whole-residue copies widen the mask" },
      { verdict: "care", note: "mask two to nine times larger: not comparable to the others" },
      { verdict: "blind", note: "the source model's value; per-residue counts a network several times" },
    ],
  },
  {
    metric: "RSCC, shared mask",
    href: "/docs/rscc#weak-mask",
    cells: [
      { verdict: "ok", note: "the reference in most comparisons" },
      { verdict: "ok", note: "" },
      { verdict: "ok", note: "" },
      { verdict: "rule", note: "the union is set by the ensemble; which region is undecided" },
      { verdict: "ok", note: "per variable, once implemented" },
    ],
  },
  {
    metric: "Support of one state",
    href: "/docs/rscc#states",
    cells: [
      { verdict: "none", note: "one state" },
      { verdict: "ok", note: "hetcif repo only" },
      { verdict: "ok", note: "where it is most needed; hetcif repo only" },
      { verdict: "rule", note: "members are not states: needs a clustering first" },
      { verdict: "ok", note: "native: states are named" },
    ],
  },
  {
    metric: "Q-score",
    href: "/docs/qscore",
    cells: [
      { verdict: "care", note: "falls with resolution; cannot see a missing state" },
      { verdict: "rule", note: "the altloc shadow rule is ours" },
      { verdict: "rule", note: "the residue mean hides a bad conformer" },
      { verdict: "rule", note: "mean over members punishes spread" },
      { verdict: "rule", note: "per state, not per residue" },
    ],
  },
  {
    metric: "Fo-Fc at the atoms",
    href: "/docs/difference-density",
    cells: [
      { verdict: "care", note: "deposited model only: misses density away from atoms" },
      { verdict: "care", note: "same" },
      { verdict: "blind", note: "the map is the deposited model's difference map, not this model's" },
      { verdict: "blind", note: "same, and one member only" },
      { verdict: "blind", note: "same as its source" },
    ],
  },
  {
    metric: "Density support vs reference",
    href: "/docs/difference-density#support",
    cells: [
      { verdict: "care", note: "" },
      { verdict: "care", note: "a correct minor state lowers it" },
      { verdict: "care", note: "same" },
      { verdict: "blind", note: "one member only" },
      { verdict: "care", note: "" },
    ],
  },
];

export default function Overview() {
  return (
    <Page
      href="/docs"
      kicker="hetstar / docs"
      title="Fit-to-data metrics across model kinds"
      lede={
        <>
          hetstar shows several models of one experiment side by side: the deposited model, re-refinements, qFit multiconformer models,
          ensemble refinements, and now hetcif files. These pages say, for every score of agreement with the data that we show or could
          show, what it measures, exactly how we compute it, where our computation is weak, and whether the number means the same thing
          for each kind of model. Every figure is a row of Mol* boxes on a toy crystal of one or two serines, and every number in a
          figure is computed in your browser by the same hetkit code the viewer runs.
        </>
      }
      toc={TOC}
    >
      <Section id="situation" title="The situation">
        <p>
          An entry has one diffraction experiment and several models of it. The models differ in how they write heterogeneity down: one
          set of coordinates with B-factors, a few alternate conformers, many alternate conformers with fitted occupancies, tens of
          complete copies of the molecule, or atoms plus an explicit statement of which states occur together.{" "}
          <a href="/docs/models">Model kinds and the toy</a> draws all five on the same crystal.
        </p>
        <p>Any score of a model against the data needs two things, and both depend on the kind of model:</p>
        <ul>
          <li>
            <b>what the model predicts</b>: structure factors or a density, obtained by adding up the model&apos;s states with their
            weights;
          </li>
          <li>
            <b>where the comparison is made</b>: over all reflections, or over a region of space around some atoms.
          </li>
        </ul>
        <p>
          One fact governs everything that follows. A diffraction experiment records the average over all unit cells, and the average
          depends only on how often each atom position is occupied, not on which positions are occupied together. Every metric on these
          pages is a function of that average. So all of them can be made fair between model kinds with enough care about weights and
          regions, and none of them can tell two models apart that differ only in which states co-occur.{" "}
          <a href="/docs/theory">Theory</a> states this formally and shows it on the toy.
        </p>
        <p>
          There is also only one map per entry in the viewer: 2mFo-DFc and mFo-DFc computed in the browser from the coefficients in the
          deposited structure-factor file, which are phased by the deposited model. Every other model is scored against a map made
          with another model&apos;s phases. <Tag kind="gap" />
        </p>
      </Section>

      <Section id="status" title="What exists today">
        <div className="docs-tablewrap">
          <table>
            <thead>
              <tr>
                <th>Metric</th>
                <th>Where it comes from</th>
                <th>Standing</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <a href="/docs/rscc">RSCC (computed)</a>
                </td>
                <td>
                  hetkit <Src>metrics/rscc.ts</Src>, in the browser, per residue, on request
                </td>
                <td>Implemented. An approximation of the validation report&apos;s number; own mask per model.</td>
              </tr>
              <tr>
                <td>
                  <a href="/docs/rscc#products">RSCC vs reference</a>
                </td>
                <td>the same pass over two models on the union of their masks</td>
                <td>Implemented. Our current answer to cross-model comparison; provisional for ensembles.</td>
              </tr>
              <tr>
                <td>
                  <a href="/docs/rscc#products">RSCC of a locus</a>
                </td>
                <td>the same pass over a selection, up to eight models, union of all masks</td>
                <td>Implemented. A different union from the one above.</td>
              </tr>
              <tr>
                <td>
                  <a href="/docs/rscc#products">RSCC (stored)</a>
                </td>
                <td>the wwPDB validation report as served by RCSB, kept in the catalogue</td>
                <td>Stored. Exists for models with stored rows only; made with that model&apos;s own maps.</td>
              </tr>
              <tr>
                <td>
                  <a href="/docs/qscore">Q-score</a>
                </td>
                <td>
                  hetkit <Src>metrics/qscore.ts</Src>, in the browser, per atom and per residue, on request
                </td>
                <td>Implemented. MapQ&apos;s definition with three departures of our own.</td>
              </tr>
              <tr>
                <td>
                  <a href="/docs/difference-density">Fo-Fc mean and peak, density support, per-conformer support</a>
                </td>
                <td>
                  hetkit <Src>metrics/map.ts</Src>: the maps sampled at atom centres
                </td>
                <td>Implemented. Cheap, and the weakest of what we have.</td>
              </tr>
              <tr>
                <td>
                  <a href="/docs/r-factors">R-work, R-free</a>
                </td>
                <td>
                  the catalogue (each model&apos;s own refinement) and <Src>_refine</Src> of the mmCIF
                </td>
                <td>Stored, never computed in hetstar. Recomputed with phenix in the hetcif repository only.</td>
              </tr>
              <tr>
                <td>
                  <a href="/docs/rscc#states">Per-variable RSCC, support of one state</a>
                </td>
                <td>
                  the hetcif repository, <Src>hetcif/rscc.py</Src> (gemmi)
                </td>
                <td>Exists outside the viewer; numbers on 7A1X are quoted on the RSCC page.</td>
              </tr>
              <tr>
                <td>
                  <a href="/docs/candidates">RSR, RSZD, EDIA, CC-work and CC-free, map-model CC of cryo-EM</a>
                </td>
                <td>nowhere yet</td>
                <td>Not implemented. Each is weighed for our model kinds on its page.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          The motion and heterogeneity metrics of the viewer (motion from B and across states, conformer count, occupancy entropy,
          differential bonds, model displacement) describe a model without reference to the data and are not covered here.
        </p>
      </Section>

      <Section id="matrix" title="Which metric holds for which model">
        <p>
          The short answer to &quot;can I use this number as is on this kind of model&quot;. Each cell links to the argument through
          the metric&apos;s name. &quot;As is&quot; means the number is what it claims to be for that kind; it does not mean two kinds
          can be compared with it, which is the business of the shared-mask row.
        </p>
        <div className="docs-tablewrap">
          <table className="docs-matrix">
            <thead>
              <tr>
                <th>Metric</th>
                <th>Single conformer</th>
                <th>Deposited, split</th>
                <th>qFit</th>
                <th>Ensemble</th>
                <th>hetcif</th>
              </tr>
            </thead>
            <tbody>
              {MATRIX.map((row) => (
                <tr key={row.metric}>
                  <td>
                    <a href={row.href}>{row.metric}</a>
                  </td>
                  {row.cells.map((cell, i) => (
                    <td key={i}>
                      <VerdictMark verdict={cell.verdict}>{cell.note || undefined}</VerdictMark>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>Three things stand out.</p>
        <ul>
          <li>
            Nothing in the table is &quot;as is&quot; for an ensemble. Every score either changes meaning (the mask, the mean over
            members) or looks at one member only. The ensemble is the kind that needs rules written down before numbers are shown.
          </li>
          <li>
            hetcif inherits every data metric from the model its atoms came from, and adds nothing to them, because what it adds is the
            joint. What it changes is the unit of scoring (a variable or a state in place of a residue) and it brings metrics that need
            no data at all: entropy, mutual information, the probability placed on clashing combinations.
          </li>
          <li>
            The qFit column is mostly a statement about the files, not about the method: whole-residue copies, and a test set
            that is not the deposited model&apos;s. Both are fixable outside the metric.
          </li>
        </ul>
      </Section>

      <Section id="reading" title="How the pages are built">
        <p>Each page on an implemented metric has the same parts, in this order.</p>
        <ol>
          <li>
            <b>In brief</b>: what the number is, in two or three sentences.
          </li>
          <li>
            <b>Theory</b>: the definition and the properties that follow from it, kept short.
          </li>
          <li>
            <b>Exactly how we compute it</b>: the steps of our code with every constant, and where each constant came from.
          </li>
          <li>
            <b>Weak points</b>: one by one, each with a figure where a figure helps and with a way out where we have one.
          </li>
          <li>
            <b>By model kind</b>: the five kinds in turn.
          </li>
        </ol>
        <p>
          <a href="/docs/theory">Theory</a> then goes from one sentence to the formal statement, for the work of adapting these metrics
          to qFit models and to hetcif. <a href="/docs/candidates">Metrics to add</a> weighs what we do not have.{" "}
          <a href="/docs/decisions">Open decisions</a> lists what is still ours to decide and every constant in one table.
        </p>
        <p>
          The figures run on a toy: one serine, or two serines facing each other, in a small P1 cell, with a hydroxyl that sits in one
          of two rotamers (60% and 40%). The truth is known, which is the point: we can say which model is right and watch what each
          score does. The toy has no bulk solvent, no symmetry mates and little noise, so its absolute values are higher than real
          ones and effects that depend on a crowded cell are smaller. Where we have a number measured on a real entry (4N0X, 7APT,
          7A1X), the text quotes it next to the toy&apos;s.
        </p>
      </Section>

      <Section id="tags" title="Tags">
        <p>Choices and numbers in the implementation sections carry one of five tags.</p>
        <ul>
          <li>
            <Tag kind="measured" /> checked against a reference program or a reference number.
          </li>
          <li>
            <Tag kind="fitted" /> tuned, on the two entries we calibrated on (4N0X at 1.63 Å, 7APT at 1.13 Å).
          </li>
          <li>
            <Tag kind="copied" /> taken from the published method.
          </li>
          <li>
            <Tag kind="arbitrary" /> our pick, with no evidence behind it.
          </li>
          <li>
            <Tag kind="gap" /> we know it is wrong or missing.
          </li>
        </ul>
      </Section>

      <Section id="since" title="Since the notes of 2026-11-20">
        <p>
          These pages replace the single page of working notes (kept at{" "}
          <a href="/docs/metrics-2026-11-20.html">/docs/metrics-2026-11-20.html</a>). Everything in it is carried over: the measured
          agreements, the constants, the nine decisions. What is new:
        </p>
        <ul>
          <li>one page per metric, with theory, the computation step by step, weak points and ways out;</li>
          <li>R-work and R-free, which the notes left out, including what the 7A1X headers say about the qFit test set;</li>
          <li>the difference-density metrics, which the notes also left out, and which turn out to have the most serious weak points;</li>
          <li>hetcif as a fifth model kind, with the per-variable and per-state scores of the hetcif repository;</li>
          <li>live figures on a toy crystal, and a few results that came out of building them (listed on the decisions page);</li>
          <li>a formal page and a page on metrics we could add.</li>
        </ul>
      </Section>
    </Page>
  );
}
