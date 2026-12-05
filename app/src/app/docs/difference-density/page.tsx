import { ByKind, Eq, M, Page, Section, Src, Tag, Weak, tex } from "@/docs/components";
import Fig from "@/docs/Fig";

const TOC = [
  { id: "brief", title: "In brief" },
  { id: "theory", title: "Theory" },
  { id: "compute", title: "Exactly how we compute them" },
  { id: "weak", title: "Weak points" },
  { id: "support", title: "Density support, in particular" },
  { id: "kinds", title: "By model kind" },
  { id: "order", title: "Ways out, in order" },
];

export default function DifferenceDensity() {
  return (
    <Page
      href="/docs/difference-density"
      kicker="hetstar / docs / implemented"
      title="Difference density and density support"
      lede={
        <>
          The cheapest scores we have: the maps read at the centres of the model&apos;s atoms. Fo-Fc mean and peak, the density
          support of a model against a reference, and the per-conformer support of the selection popup. They cost nothing to compute
          and are always available, and they have the most serious weak points of anything on these pages.
        </>
      }
      toc={TOC}
    >
      <Section id="brief" title="In brief">
        <p>
          The difference map shows where the data ask for more density than the model has (positive) or less (negative). We read it at
          each atom of a residue and report the occupancy-weighted mean and the value of largest magnitude. Separately, we read the
          2Fo-Fc map at the atoms of two models and report the difference of the means, as a measure of which model sits in more
          density.
        </p>
        <p>
          Both readings are taken only where a model has atoms, and both use maps that belong to the deposited model. A missing
          conformer shows up in a difference map as a peak where the model has <i>no</i> atom, and so not in these scores.
        </p>
      </Section>

      <Section id="theory" title="Theory">
        <p>
          With <M>{tex`\varphi_c`}</M> the phases calculated from a model, <M>{tex`m`}</M> the figure of merit of each reflection and{" "}
          <M>{tex`D`}</M> the scale that accounts for the model&apos;s error and incompleteness, the two standard maps are the Fourier
          syntheses of
        </p>
        <Eq n="D1">{tex`\bigl(2m|F_o| - D|F_c|\bigr)\,e^{i\varphi_c} \qquad\text{and}\qquad \bigl(m|F_o| - D|F_c|\bigr)\,e^{i\varphi_c}`}</Eq>
        <p>
          The first approximates the true density with reduced bias toward the model; the second, the difference map, approximates
          half of what the true density has and the model lacks. Three properties matter here.
        </p>
        <ul>
          <li>
            <b>A difference map is the difference map of one model.</b> Its amplitudes contain that model&apos;s{" "}
            <M>{tex`F_c`}</M> and its phases are that model&apos;s. It answers &quot;what does <i>this</i> model leave
            unexplained&quot;. Read at the atoms of another model, it answers a different question.
          </li>
          <li>
            <b>Its features sit where the error is, not where the atoms are.</b> An atom with too high an occupancy or too low a B
            has a negative feature on it. A missing atom or conformer has a positive feature where it should be, which is by
            definition a place without an atom.
          </li>
          <li>
            <b>Sigma is a property of the map.</b> Difference maps are conventionally read in units of their own standard deviation
            over the cell (peaks beyond 3 sigma are looked at). The better the model, the flatter the map, the smaller sigma, and the
            larger every remaining ripple reads.
          </li>
        </ul>
      </Section>

      <Section id="compute" title="Exactly how we compute them">
        <p>
          <Src>packages/hetkit/src/metrics/map.ts</Src>. The maps are the entry&apos;s 2mFo-DFc and mFo-DFc from the deposited
          coefficients, in sigma units, read by trilinear interpolation.
        </p>
        <h3>Fo-Fc mean and Fo-Fc peak</h3>
        <p>
          <Src>mapValueTracks</Src>, per residue. The difference map is sampled at the centre of every non-hydrogen atom of the
          residue.
        </p>
        <ul>
          <li>
            <b>Mean</b>: the occupancy-weighted mean of the samples (an atom at occupancy 0 gets a token weight), so that the copies
            of a split atom count in proportion to their populations.
          </li>
          <li>
            <b>Peak</b>: the signed sample of largest magnitude among the residue&apos;s atoms.
          </li>
        </ul>
        <p>
          The model enters as one atom table. For an ensemble that is one member: the one in the main view, or the first of the file
          in a replica.
        </p>
        <h3>Density support vs reference</h3>
        <p>
          <Src>mapSupportDelta</Src>, per residue: the occupancy-weighted mean of the 2Fo-Fc map at the model&apos;s atom centres,
          minus the same for the reference model&apos;s residue, matched by chain, number and insertion code. Positive is read as
          &quot;the model is better supported&quot;.
        </p>
        <h3>Per-conformer support</h3>
        <p>
          <Src>conformerSupport</Src>, used by the selection popup for one residue: its atoms are grouped by altloc letter (plus a
          row for unsplit atoms) and each group reports the plain mean of the map at its atoms, with the group&apos;s occupancy
          beside it. It is run on 2Fo-Fc for support and on Fo-Fc for local error.
        </p>
        <p>
          No constants are fitted in any of the three. <Tag kind="arbitrary" /> applies to the designs themselves: atom centres as
          the sampling points, and occupancy as the weight.
        </p>
      </Section>

      <Section id="weak" title="Weak points">
        <Weak
          title="1. The difference map belongs to the deposited model"
          fix={
            <>
              <p>
                Now: say so in the viewer. For any model other than the one the map was made from, label the metric as the deposited
                model&apos;s residual at this model&apos;s atoms, and reverse its reading (positive is support). Properly: a
                difference map per model, from the ETL, as for RSCC. With per-model maps, Fo-Fc becomes the most direct display of
                what each model fails to explain.
              </p>
            </>
          }
        >
          <p>
            The viewer has one mFo-DFc map per entry, and its <M>{tex`F_c`}</M> is the deposited model&apos;s. For the deposited
            model, a sample of it is unexplained density. For a qFit model, an ensemble or a re-refinement, a positive value at an
            atom means &quot;the deposited model lacks density here, and this model has an atom here&quot;: evidence <i>for</i> this
            model&apos;s atom, the opposite of what the metric&apos;s description (&quot;signed unexplained density&quot;) says.{" "}
            <Tag kind="gap" /> The number is useful under the right name. Under the current one it invites the reading that a qFit
            conformer sitting in a strong positive peak is badly fitted.
          </p>
        </Weak>

        <Weak
          title="2. Sampled at atom centres only"
          fix={
            <p>
              Sample the region, not the atoms: over the residue&apos;s mask (the same lattice as RSCC, a wider radius of about 2.5
              Å), report the largest positive and the largest negative value and how far each lies from the nearest atom. That is the
              idea of RSZD (see <a href="/docs/candidates#rszd">Metrics to add</a>), and the figure below computes exactly this as
              its third fact. It costs one pass over points we already visit for RSCC.
            </p>
          }
        >
          <p>
            The typical trace of a missing conformer is a positive peak one to two ångströms from the atoms that are modelled. None
            of the model&apos;s atoms is on it, so neither the mean nor the peak, as we compute them, sees it.
          </p>
          <Fig id="fofc" label="Figure D1">
            <p>
              Each box has the difference map of its own model, which the toy can afford. For the single conformer the map has a
              strong positive peak at the missing hydroxyl position, 1.5 Å from the nearest atom; read at the atoms, the residue
              shows a mean near zero and a peak of a few sigma, negative, on an atom that is modelled. The metric reports a lesser
              symptom and misses the cause. For the qFit-style model the unsupported conformer has an atom in the
              negative density it creates, so there the peak is caught. For the split model nothing is left, yet its largest ripple
              reads above 5 sigma: see the next point.
            </p>
          </Fig>
        </Weak>

        <Weak
          title="3. Sigma units move with the model"
          fix={
            <p>
              Keep sigma for display, since that is what people contour by, and add a scale that does not depend on the map&apos;s
              flatness: e/Å³ where the coefficients are on an absolute scale, or the value relative to the 2Fo-Fc density at the
              same atom (a difference of 0.5 e/Å³ on a 2 e/Å³ atom is a quarter of an atom).
            </p>
          }
        >
          <p>
            A sample of +4 sigma means different amounts of density in different entries, and in the maps of different models of one
            entry. In the toy, whose cell is mostly empty and whose split model is nearly perfect, a ripple of 0.05 e/Å³ reads as 5
            sigma, and the genuine 0.55 e/Å³ peak of the single model as 24. Real maps are less extreme, but the direction holds: the
            better the model a difference map was made from, the more alarming its noise looks in sigma.
          </p>
        </Weak>

        <Weak
          title="4. One member stands for an ensemble"
          fix={<p>Either loop over the members and average (the 2Fo-Fc support can be done this way today), or mark the metric unavailable for ensembles until it is.</p>}
        >
          <p>
            These three functions take one atom table. An ensemble is scored through whichever member is in view, and the track
            changes as the member slider moves. <Tag kind="gap" />
          </p>
        </Weak>
      </Section>

      <Section id="support" title="Density support, in particular">
        <Weak
          title="5. Density support rewards sitting on the tallest peak"
          fix={
            <>
              <p>
                Compare each atom&apos;s map value with what the model predicts there, not with nothing. The model&apos;s predicted
                density at an atom centre is available from the same Gaussians RSCC uses; the ratio of observed to predicted, per
                atom, is 1 for a correct atom at any occupancy, below 1 for an atom with too much occupancy, above 1 for one with too
                little. Its occupancy-weighted mean over a residue is a support score that does not punish correct minor states. This
                is close to RSZO and to what EDIA does with distance weights.
              </p>
              <p>Or retire the metric in favour of RSCC vs reference, which asks the better question with the same inputs.</p>
            </>
          }
        >
          <p>
            The score is the occupancy-weighted mean of the map at a model&apos;s atoms. A model that places a correct minor
            conformer adds atoms on a lower peak (lower because the state is less populated) and takes weight away from the atoms on
            the high peak. Its mean falls. In figure D1 the split model, which is the right one, has a density support of −0.24 sigma
            against the single conformer: the metric says the wrong model is better supported. <Tag kind="measured" /> (toy)
          </p>
          <p>
            The comparison is also made on the deposited model&apos;s map, as the description of the metric already admits.
          </p>
        </Weak>

        <Weak
          title="6. Per-conformer support is swamped by shared positions"
          fix={
            <p>
              Average over each conformer&apos;s <b>exclusive</b> atoms only: those farther than about 0.5 Å from every atom of
              every other conformer of the residue. For a deposited split side chain nothing changes. For a qFit residue the backbone
              copies drop out and the number becomes what its name says. When a conformer has no exclusive atom, say so instead of
              reporting a mean.
            </p>
          }
        >
          <p>
            The mean is over all atoms that carry the letter. In a deposited model those are the atoms that differ. In a qFit model
            they are the whole residue, and four or five of them are backbone copies within a few hundredths of an ångström of the
            other conformers&apos; copies, all on the same density. In the toy the three conformers of the qFit-style model read 15.7,
            14.8 and 13.7 sigma, although the third does not exist in the crystal (figure R8 on the{" "}
            <a href="/docs/rscc#states">RSCC page</a>).
          </p>
        </Weak>
      </Section>

      <Section id="kinds" title="By model kind">
        <p>
          For these metrics the kind of model matters less than whether the model is the one the maps were made from. The rows below
          assume the usual case: the deposited model is a single conformer or has a few split residues, and everything else is
          something other than the deposited model.
        </p>
        <ByKind
          rows={[
            {
              verdict: "care",
              text: (
                <p>
                  If it is the deposited model: Fo-Fc at the atoms means what it says, with the blind spot of weak point 2. If it is a
                  re-refinement: weak point 1 applies, and the reading reverses.
                </p>
              ),
            },
            {
              verdict: "care",
              text: (
                <p>
                  As above. The occupancy weighting does what it was meant to for the mean. Density support treats its minor
                  conformers as a liability (weak point 5).
                </p>
              ),
            },
            {
              verdict: "blind",
              text: (
                <p>
                  Never the model of the map. Fo-Fc at its atoms measures the deposited model&apos;s residual, which for a conformer
                  the deposited model lacks is exactly the evidence that put it there: useful, and to be read as support. Density
                  support and per-conformer support are both distorted by whole-residue copies (weak points 5 and 6).
                </p>
              ),
            },
            {
              verdict: "blind",
              text: <p>All of the above, on one member (weak point 4). Not usable as it stands.</p>,
            },
            {
              verdict: "blind",
              text: (
                <p>
                  The same atoms as the source model, the same numbers. With variables and states named, the exclusive-atom version
                  of per-conformer support (weak point 6) is defined without a distance threshold on letters: per state of a
                  variable, over the atoms that state does not share.
                </p>
              ),
            },
          ]}
        />
      </Section>

      <Section id="order" title="Ways out, in order">
        <ol>
          <li>Rename Fo-Fc at the atoms for models that are not the map&apos;s model, and flip the legend.</li>
          <li>Largest positive and negative difference density over the residue&apos;s region, with the distance to the nearest atom.</li>
          <li>Exclusive atoms in the per-conformer readout.</li>
          <li>Replace density support by observed over predicted density at the atoms, or by RSCC vs reference.</li>
          <li>Members looped or the metrics switched off for ensembles.</li>
          <li>Per-model difference maps from the ETL.</li>
        </ol>
      </Section>
    </Page>
  );
}
