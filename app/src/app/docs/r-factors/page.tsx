import { ByKind, Eq, M, Page, Section, Src, Tag, Weak, tex } from "@/docs/components";
import Fig from "@/docs/Fig";

const TOC = [
  { id: "brief", title: "In brief" },
  { id: "theory", title: "Theory" },
  { id: "compute", title: "Where our numbers come from" },
  { id: "ladder", title: "The ladder" },
  { id: "weak", title: "Weak points" },
  { id: "kinds", title: "By model kind" },
  { id: "order", title: "Ways out, in order" },
];

const LADDER: [string, string, string][] = [
  ["deposited 7A1X", "0.1443", "0.1675"],
  ["qFit multiconformer (the mixture)", "0.1131", "0.1105"],
  ["hetcif layer one, flattened", "0.1131", "0.1105"],
  ["hetcif layer two (four asserted tables), flattened", "0.1131", "0.1105"],
  ["most probable world, every variable, occupancy 1", "0.2081", "0.2082"],
  ["most probable world, occupancies kept", "0.2727", "0.2751"],
  ["segment 97 to 102 collapsed to A (p = 0.481), rest the mixture", "0.1191", "0.1190"],
  ["segment 97 to 102 collapsed to D (p = 0.112), rest the mixture", "0.1275", "0.1233"],
  ["segment 97 to 102 collapsed to E (p = 0.407), rest the mixture", "0.1210", "0.1173"],
  ["Arg102 collapsed to A (p = 0.759), rest the mixture", "0.1133", "0.1106"],
  ["Arg102 collapsed to B (p = 0.169), rest the mixture", "0.1157", "0.1147"],
  ["Arg102 collapsed to C (p = 0.072), rest the mixture", "0.1195", "0.1169"],
];

export default function RFactors() {
  return (
    <Page
      href="/docs/r-factors"
      kicker="hetstar / docs / implemented"
      title="R-work and R-free"
      lede={
        <>
          The disagreement between measured and calculated structure-factor amplitudes, over the reflections used in refinement and
          over a set kept out of it. The only scores here taken in reciprocal space, the only ones with cross-validation built in, and
          the only ones hetstar does not compute: it shows what each model&apos;s file says.
        </>
      }
      toc={TOC}
    >
      <Section id="brief" title="In brief">
        <p>
          From a model one can calculate the amplitude of every reflection. R is the summed absolute difference between those and the
          measured amplitudes, divided by the summed measured amplitudes: 0 for perfect agreement, about 0.59 for a random arrangement
          of atoms, and for a refined protein model at resolution <M>{tex`d`}</M> typically near <M>{tex`d/10`}</M>. R-work is taken
          over the reflections the refinement used. R-free is taken over a small set, usually 5%, that the refinement never saw; it is
          the honest one. A gap between them much above 0.05 is the usual sign of overfitting.
        </p>
        <p>
          It is one number for the whole model. It says nothing about where a model is good or bad, and it is the only score on these
          pages that can say whether additional parameters were worth having.
        </p>
      </Section>

      <Section id="theory" title="Theory">
        <p>
          The calculated structure factor of reflection <M>{tex`\mathbf{h}`}</M> is a sum over atoms, each with its occupancy{" "}
          <M>{tex`n_j`}</M>, form factor <M>{tex`f_j`}</M> and B-factor, with <M>{tex`s = 1/d`}</M>:
        </p>
        <Eq n="F1">{tex`F_c(\mathbf{h}) \;=\; \sum_j n_j\, f_j(s)\, \exp\!\left(-\frac{B_j s^2}{4}\right) \exp\!\left(2\pi i\,\mathbf{h}\cdot\mathbf{x}_j\right)`}</Eq>
        <p>Before comparison it is completed with a bulk-solvent term and put on the scale of the data:</p>
        <Eq n="F2">{tex`F_{\text{model}}(\mathbf{h}) \;=\; k(\mathbf{h})\left[\,F_c(\mathbf{h}) \;+\; k_{\text{sol}}\,e^{-B_{\text{sol}}s^2/4}\,F_{\text{mask}}(\mathbf{h})\right]`}</Eq>
        <p>
          where <M>{tex`F_{\text{mask}}`}</M> is the transform of the region the model leaves empty and <M>{tex`k(\mathbf{h})`}</M> an
          overall, usually anisotropic, scale. Then, over a set <M>{tex`S`}</M> of reflections,
        </p>
        <Eq n="F3">{tex`R(S) \;=\; \frac{\sum_{\mathbf{h}\in S}\bigl|\,|F_o(\mathbf{h})| - |F_{\text{model}}(\mathbf{h})|\,\bigr|}{\sum_{\mathbf{h}\in S}|F_o(\mathbf{h})|}`}</Eq>
        <p>
          R-work is <M>{tex`R`}</M> over the working set, R-free over the test set (Brünger 1992). What follows from this, for our
          purposes:
        </p>
        <ul>
          <li>
            <b>It is global.</b> Every atom contributes to every reflection. A change in one residue moves every term of the sum a
            little, and R in the fourth decimal.
          </li>
          <li>
            <b>It depends on the scaling.</b> F2 has a solvent model and a scale that each program fits in its own way. Two programs
            give R-factors for the same model and data that differ in the third decimal, sometimes the second.
          </li>
          <li>
            <b>F1 is linear in occupancy.</b> For a model with states the structure factor is the weighted sum of the states&apos;
            structure factors, exactly as for the density (formula M5 on the <a href="/docs/models#common">model kinds page</a>). R is
            then taken on the amplitude of that sum. This is where the experiment forgets which states occur together; see{" "}
            <a href="/docs/theory">Theory</a>.
          </li>
          <li>
            <b>R-free is cross-validation only if the test reflections were never used</b>, by this refinement or by any refinement
            the model descends from. A model re-refined from a deposited one against all reflections has seen the deposited test set.
          </li>
          <li>
            <b>R-free has sampling error.</b> With 1,747 test reflections, as on 7A1X, it is uncertain by a few thousandths. A
            difference in the third decimal between two models is not a ranking.
          </li>
        </ul>
      </Section>

      <Section id="compute" title="Where our numbers come from">
        <p>hetstar computes no R-factor. It shows numbers from two places.</p>
        <ul>
          <li>
            <b>The catalogue.</b> Each model of a Dynamic PDB entry carries <Src>metrics.r_work</Src> and{" "}
            <Src>metrics.r_free</Src> (with clashscore and Ramachandran outliers), which the viewer reads through{" "}
            <Src>lib/dpdb/client.ts</Src> and shows in the entry card and beside each replica in the switchboard. They are the values
            of that model&apos;s own refinement.
          </li>
          <li>
            <b>The file.</b> For a model opened without the catalogue, hetkit&apos;s <Src>model/entry.ts</Src> reads{" "}
            <Src>_refine.ls_R_factor_R_work</Src> and <Src>_refine.ls_R_factor_R_free</Src> from the mmCIF.
          </li>
        </ul>
        <p>
          Both are what a refinement program wrote into a header. Neither is checked against the data by us, and neither can be: F2
          needs the bulk-solvent mask and the scaling, which is a refinement program&apos;s work and not something the browser does.
        </p>
        <p>
          The one place where we do compute them is the hetcif repository. <Src>hetcif/rfree.py</Src> runs{" "}
          <Src>phenix.model_vs_data</Src> on a model and the deposited structure-factor file with the test-set label given explicitly
          (<Src>pdbx_r_free_flag</Src>, test value 0, because the 7A1X file carries two flag columns and phenix will not choose). Every
          real number on this page comes from there. phenix is the reference; gemmi can compute Fc with solvent scaling but will not
          match phenix in the third digit.
        </p>
      </Section>

      <Section id="ladder" title="The ladder">
        <p>
          One R-factor says little. A ladder of them, for a model and for deliberately reduced versions of it, says what each piece of
          heterogeneity buys. On the toy pair:
        </p>
        <Fig id="r-ladder" label="Figure F1">
          <p>
            Six descriptions of the pair of serines against the same data. The split model fits best; the qFit-style model pays a
            little for its third conformer; the 12-member ensemble pays for approximating a 60:40 population with 7:5 and a smooth
            distribution with twelve points. Collapsing the split model to its most probable world costs more than the single
            conformer does, because the single conformer was allowed to refit its B-factors. And the last box: a world in which the
            two hydroxyls overlap, which cannot exist, scores 0.21, within 0.02 of the most probable world. R ranks single worlds by
            how much density they account for, not by whether they are possible. The chart shows what the two extremes look like
            reflection by reflection.
          </p>
        </Fig>
        <p>
          On a real entry, 7A1X at 1.32 Å, with phenix against the deposited structure factors and the deposited test set (hetcif
          repository, 2026-11-09). For the rows derived from the qFit model the R-free column is not a free R; see weak point 2.
        </p>
        <div className="docs-tablewrap">
          <table>
            <thead>
              <tr>
                <th>Model</th>
                <th>R-work</th>
                <th>R-free</th>
              </tr>
            </thead>
            <tbody>
              {LADDER.map(([model, work, free]) => (
                <tr key={model}>
                  <td>{model}</td>
                  <td className="v">{work}</td>
                  <td className="v">{free}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>What it shows:</p>
        <ul>
          <li>
            Flattening a hetcif file back to plain mmCIF reproduces the qFit model to the fourth digit, and a hetcif file with four
            added statements about which states co-occur equals the one without them. The joint is invisible to Bragg data.
          </li>
          <li>
            Collapsing every variable to its most probable state costs 0.10 in R-free; keeping the partial occupancies on the single
            remaining conformer costs 0.16 (one conformer at 48% is worse than one at 100%).
          </li>
          <li>
            Collapsing one variable at a time ranks its states: for the segment, D is the worst single explanation and A the best,
            and the mixture beats all three. For Arg102, state A alone is almost as good as the mixture, because it holds 76% of the
            population: its other two states together are worth 0.0001 in R-free. That is the per-variable ladder, and it is the
            closest thing reciprocal space has to a local score.
          </li>
        </ul>
      </Section>

      <Section id="weak" title="Weak points">
        <Weak
          title="1. The stored values are each model&apos;s own, not comparable with each other"
          fix={
            <p>
              Recompute R-work and R-free in the ETL for every model of an entry, with one program, one solvent model, one resolution
              range and the entry&apos;s one test set, and store them next to the header values. Show the recomputed pair when
              comparing models and keep the header pair as provenance.
            </p>
          }
        >
          <p>
            The deposited model&apos;s R-factors come from one program, a re-refinement&apos;s from another, a qFit model&apos;s from
            the refinement that ended the qFit pipeline, an ensemble&apos;s from ensemble refinement. Scaling, solvent treatment,
            resolution cuts and outlier rejection differ. Setting those numbers side by side, as the entry card does, compares
            programs as much as models. <Tag kind="gap" />
          </p>
        </Weak>

        <Weak
          id="weak-free"
          title="2. The qFit model has a test set of its own"
          fix={
            <>
              <p>
                Three things. In the viewer, stop setting a qFit R-free beside the deposited one as if they were the same statistic.
                In the ETL, recompute both models against the deposited flags and against the qFit flags, and store which set each
                number refers to. And ask the qFit authors which flags the Dynamic PDB pipeline refines against: if the deposited
                flags are carried through the pipeline, the problem disappears for future runs.
              </p>
            </>
          }
        >
          <p>
            The two 7A1X files do not share a test set. The deposited file reports 1,747 test reflections (5%) and R-free 0.1739. The
            qFit file&apos;s header reports 1,990 test reflections (5.7%), R-work 0.1114 and R-free 0.1379: the refinement that ended
            the qFit pipeline drew new flags. <Tag kind="measured" /> Three consequences.
          </p>
          <ul>
            <li>
              Against the deposited flags, as in the ladder above, the qFit model&apos;s &quot;R-free&quot; (0.1105) is <i>below</i>{" "}
              its R-work (0.1131), while the deposited model behaves normally (0.1675 against 0.1443). Most of those reflections were
              in qFit&apos;s working set. Every R-free of a qFit-derived row of the ladder is a working-set R. The ordering within the
              ladder stands; a cross-validated comparison with the deposited model does not exist yet.
            </li>
            <li>
              The header&apos;s 0.1379 is a free R with respect to qFit&apos;s own flags, but those flags were drawn on data the
              starting model had already been refined against: if the new flags were drawn at random, about 95% of qFit&apos;s
              test reflections were working reflections of the deposited refinement. How much memory of them survives in the qFit
              model is not known.
            </li>
            <li>0.1379 and 0.1739 are over different reflections and cannot be subtracted.</li>
          </ul>
          <p>
            One entry checked; whether the corpus is like this is not known. <Tag kind="gap" /> The hetcif notes (decision D12, flagship
            write-up) say the 0.1379 is &quot;the deposited value copied through&quot;. The headers do not support that reading: the
            deposited value is 0.1739 and the counts of test reflections differ. The conclusion drawn there (the ladder&apos;s R-free
            for qFit rows is a working-set R) is unaffected.
          </p>
        </Weak>

        <Weak
          title="3. One number for the whole model"
          fix={
            <p>
              The per-variable ladder: collapse one variable to each of its states in turn, keep everything else, recompute. It needs
              a server (one phenix or gemmi run per state) and a notion of variable, which a hetcif file provides and a plain
              multiconformer file provides approximately (one residue, or one run of residues sharing altloc letters).
            </p>
          }
        >
          <p>
            R cannot say where a model is better. A conformer that is right changes it in the fourth decimal; the test-set sampling
            error is in the third. For local questions the real-space scores are the tools, with their own problems.
          </p>
        </Weak>

        <Weak title="4. It sees occupancies, never co-occurrence">
          <p>
            Two descriptions with the same atoms, occupancies and B-factors have the same R whatever they say about which states go
            together. Shown on the toy in <a href="/docs/theory#joint">figure T2</a> and on 7A1X in the ladder above. This is not a
            defect of our handling; it is what Bragg data are. It decides what an R-factor can certify about a hetcif file: the
            conversion lost nothing (the round trip), and nothing about the joint.
          </p>
        </Weak>

        <Weak
          title="5. More parameters, and only R-free to pay for them"
          fix={
            <p>
              Show the parameter count, or at least atoms written per residue, next to R-work and R-free in the entry card, and the
              gap between the two. For ensembles, show R-free against the number of members if the refinement recorded it.
            </p>
          }
        >
          <p>
            The toy&apos;s descriptions have 48, 58, 148 and 433 free parameters for the same two residues. On real entries a qFit
            model has several times the atoms of the deposited one and an ensemble has tens of times. R-work must fall with that many
            parameters. R-free is the one check, which is why weak point 2 matters more for these kinds than for any other.
          </p>
        </Weak>

        <Weak
          title="6. Not computable in the viewer"
          fix={<p>A small service: model in, R-work and R-free out, with fixed settings. The hetcif wrapper around phenix.model_vs_data is that service minus the HTTP.</p>}
        >
          <p>
            Because of F2, nothing in the browser can answer &quot;what would R be if this conformer were removed&quot;. The viewer
            can show stored numbers and cannot explore.
          </p>
        </Weak>
      </Section>

      <Section id="kinds" title="By model kind">
        <ByKind
          rows={[
            {
              verdict: "ok",
              text: <p>The case the statistic was designed for. Comparable between two single-conformer models only when recomputed with the same settings and flags.</p>,
            },
            {
              verdict: "ok",
              text: (
                <p>
                  Occupancies are ordinary refined parameters and F1 handles them exactly. A handful of split residues adds few
                  parameters; R-free remains a fair judge of them.
                </p>
              ),
            },
            {
              verdict: "care",
              text: (
                <p>
                  Nothing is wrong with R for a multiconformer model in principle. In practice the qFit file we checked was refined
                  against a test set of its own (weak point 2), so its R-free cannot be set beside the deposited model&apos;s, and
                  the parameter count makes R-work alone meaningless. Until both are recomputed on one preserved test set, a
                  comparison of R-free between a qFit model and its deposited parent is not available.
                </p>
              ),
            },
            {
              verdict: "care",
              text: (
                <p>
                  Defined without ambiguity: the structure factor is the mean over members, then F2 and F3 as usual. Ensemble
                  refinement reports an R-free that is usually below the single model&apos;s, and with this many parameters it is the
                  only evidence that the members describe the data rather than fit it. It must be the R-free of the average over all
                  members; the R of any one member is far worse and means nothing.
                </p>
              ),
            },
            {
              verdict: "blind",
              text: (
                <p>
                  Identical to the model the file was made from. Useful three ways: as proof of a lossless conversion, as the ladder
                  per variable and per world, and as the negative control that a recorded correlation changes nothing. Useless for
                  judging the joint.
                </p>
              ),
            },
          ]}
        />
      </Section>

      <Section id="order" title="Ways out, in order">
        <ol>
          <li>Say in the viewer which test set an R-free refers to; check across the corpus whether qFit models keep the deposited flags.</li>
          <li>Recompute R-work and R-free uniformly in the ETL, store beside the header values.</li>
          <li>Show the R-free minus R-work gap and a size measure of the model next to them.</li>
          <li>A model-in, R-out service, then the per-variable ladder on top of it.</li>
          <li>
            Add CC-work and CC-free from the same run (see <a href="/docs/candidates#ccfree">Metrics to add</a>): they come free
            with the calculation and are less sensitive to scaling than R.
          </li>
        </ol>
      </Section>
    </Page>
  );
}
