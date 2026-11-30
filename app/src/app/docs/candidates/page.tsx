import { Eq, M, Page, Section, Src, tex } from "@/docs/components";
import Fig from "@/docs/Fig";

const TOC = [
  { id: "table", title: "At a glance" },
  { id: "state", title: "Variable and state scores" },
  { id: "rsr", title: "RSR and RSRZ" },
  { id: "rszd", title: "RSZD and RSZO" },
  { id: "edia", title: "EDIA" },
  { id: "ccfree", title: "CC-work, CC-free, CC*" },
  { id: "llg", title: "Free log-likelihood" },
  { id: "mapmodel", title: "The map-model CCs of cryo-EM" },
  { id: "joint", title: "Scores of the joint" },
  { id: "order", title: "What we would build, in order" },
];

export default function Candidates() {
  return (
    <Page
      href="/docs/candidates"
      kicker="hetstar / docs / for the formal work"
      title="Metrics to add"
      lede={
        <>
          The scores we do not have, each weighed the same way: what it is, what it would tell us that RSCC, Q-score and the R-factors
          do not, how it behaves on each kind of model, and what it costs. Classes 1 and 2 refer to the{" "}
          <a href="/docs/theory#classes">two classes of metric</a>: functions of the model&apos;s mean density, which can be made
          comparable across kinds, and functions of atom positions, which cannot.
        </>
      }
      toc={TOC}
    >
      <Section id="table" title="At a glance">
        <div className="docs-tablewrap">
          <table>
            <thead>
              <tr>
                <th>Score</th>
                <th>Class</th>
                <th>Keeps scale</th>
                <th>Local</th>
                <th>Needs</th>
                <th>Verdict</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Variable RSCC, state support</td>
                <td>1</td>
                <td>no</td>
                <td>yes</td>
                <td>what we have; a variable definition</td>
                <td>first: port from the hetcif repository</td>
              </tr>
              <tr>
                <td>Population by least squares</td>
                <td>1</td>
                <td>yes</td>
                <td>yes</td>
                <td>what we have</td>
                <td>try on real maps; promising on the toy</td>
              </tr>
              <tr>
                <td>Fo-Fc extremes over a region (RSZD-like)</td>
                <td>1</td>
                <td>in sigma</td>
                <td>yes</td>
                <td>a difference map per model to be right</td>
                <td>now on the deposited map, properly later</td>
              </tr>
              <tr>
                <td>RSR, RSRZ</td>
                <td>1</td>
                <td>yes</td>
                <td>yes</td>
                <td>a real Fc map on the map&apos;s scale</td>
                <td>with the Fc map, not before</td>
              </tr>
              <tr>
                <td>EDIA, EDIAm</td>
                <td>2</td>
                <td>partly</td>
                <td>per atom</td>
                <td>the map only</td>
                <td>borrow two ideas; do not add the score</td>
              </tr>
              <tr>
                <td>CC-work, CC-free, CC*</td>
                <td>1</td>
                <td>no</td>
                <td>no</td>
                <td>a structure-factor calculation on a server</td>
                <td>with the uniform R recomputation</td>
              </tr>
              <tr>
                <td>Free log-likelihood</td>
                <td>1</td>
                <td>yes</td>
                <td>no</td>
                <td>a refinement program</td>
                <td>record it when the ETL runs one</td>
              </tr>
              <tr>
                <td>Entropy, mutual information, clash-free mass</td>
                <td>no data</td>
                <td>does not apply</td>
                <td>per variable, per table</td>
                <td>a hetcif file</td>
                <td>port from the hetcif repository</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="state" title="Variable and state scores">
        <p>
          Defined in <a href="/docs/theory#adapting">Theory</a> (T8 to T11), demonstrated in{" "}
          <a href="/docs/rscc#states">figure R8</a>, and already computed in Python in the hetcif repository (
          <Src>hetcif/rscc.py</Src>: <Src>variable_cc</Src>, <Src>state_support</Src>). They are the scores that most directly
          answer the questions a multiconformer model raises: is this state needed, and is its population right.
        </p>
        <p>
          <b>What they add.</b> A unit that matches the heterogeneity, and evidence per state instead of per mixture. On 7A1X the
          state-alone correlation separates the three states of Arg102 as 0.973, 0.832 and 0.543 where a per-conformer correlation
          of the mixture gives 0.984, 0.985 and 0.985.
        </p>
        <p>
          <b>Across kinds.</b> Nothing to do for a single conformer. For a split or qFit model a variable is a residue (or a run of
          residues with the same letters and occupancies) until a hetcif file names it. For hetcif it is native. For an ensemble the
          members have to be clustered into states first.
        </p>
        <p>
          <b>Cost.</b> hetkit already has the function: <Src>realSpaceCorrelationOfSelection</Src> with the model as filed and the
          state-alone variants scored over <Src>{"{ of: 0 }"}</Src>, which is how the docs figure computes them. What is missing is
          building the variants from a hetcif file or from altloc letters, and a place in the selection popup.
        </p>
      </Section>

      <Section id="rsr" title="RSR and RSRZ">
        <p>The real-space R of Jones et al. (1991), over the same kind of region as RSCC:</p>
        <Eq n="C1">{tex`\mathrm{RSR}(V) \;=\; \frac{\sum_{i\in V}\bigl|\rho_o(\mathbf{x}_i)-\rho_c(\mathbf{x}_i)\bigr|}{\sum_{i\in V}\bigl|\rho_o(\mathbf{x}_i)+\rho_c(\mathbf{x}_i)\bigr|}`}</Eq>
        <p>
          with both densities on one scale. 0 is perfect; values above about 0.4 are poor. RSRZ, as in wwPDB validation reports, is
          RSR turned into a Z-score against residues of the same type in structures of similar resolution, and an outlier is a
          residue with RSRZ above 2.
        </p>
        <p>
          <b>What it adds.</b> Scale. RSR reacts when the model has the right shape and the wrong amount of density, which RSCC by
          construction does not. In figure R7 the docs compute an RSR beside RSCC for each spoiled model; it moves wherever RSCC
          moves and by more. It does not move when all occupancies are halved in the toy, because the toy rescales the model density
          over the mask before comparing, which a production RSR would not do: the scale comes from the whole map.
        </p>
        <p>
          <b>Across kinds.</b> Class 1: the same as RSCC, mask problem included. RSRZ needs reference distributions, and those were
          compiled for single-conformer residues; a Z-score for a multiconformer residue against that reference is not defined.
        </p>
        <p>
          <b>Cost.</b> The formula is one line. The requirement is not: the map and the model density must be on one absolute
          scale, which our sigma-unit map and Gaussian stand-in do not provide. With a real Fc map from the ETL it comes at once.
        </p>
      </Section>

      <Section id="rszd" title="RSZD and RSZO">
        <p>
          Tickle (2012) separates two things RSR and RSCC mix. <b>Accuracy</b>: is there difference density in the residue&apos;s
          region beyond what noise explains. <b>Precision</b>: how strong is the density against the noise.
        </p>
        <Eq n="C2">{tex`\mathrm{RSZD}^{\pm} \;=\; \max_{i\in V}\ \frac{\pm\,\Delta\rho(\mathbf{x}_i)}{\sigma(\Delta\rho)}, \qquad \mathrm{RSZO} \;=\; \frac{\operatorname{mean}_{i\in V}\ \rho_o(\mathbf{x}_i)}{\sigma(\Delta\rho)}`}</Eq>
        <p>
          <M>{tex`\Delta\rho`}</M> is the difference map of the model being scored and <M>{tex`\sigma(\Delta\rho)`}</M> its noise
          level. RSZD+ beyond about 3 says density is missing from the model in this region; RSZD− says the model has density the
          data do not.
        </p>
        <p>
          <b>What it adds.</b> It looks at the whole region, so it sees the positive peak of a missing conformer that our Fo-Fc at
          the atoms misses (<a href="/docs/difference-density">figure D1</a> computes the region extreme as its third fact: 24 sigma
          where the atom-centre readings show under 4). And it reports missing and excess density separately, which map directly
          onto &quot;a state is missing&quot; and &quot;a state is unsupported&quot;.
        </p>
        <p>
          <b>Across kinds.</b> Class 1, and nearly immune to the mask problem: a maximum over a region changes little when the region
          grows into empty space. It is the natural accuracy score for comparing kinds. It requires each model&apos;s own
          difference map; on the deposited model&apos;s map it measures something else (see the difference-density page).
        </p>
        <p>
          <b>Cost.</b> A pass over lattice points we already visit. A noise estimate for the difference map (its standard deviation
          over the cell is the crude version). Per-model maps for it to mean what it says.
        </p>
      </Section>

      <Section id="edia" title="EDIA">
        <p>
          The electron density score for individual atoms (Meyder et al. 2017). For each atom, the 2mFo-DFc map is averaged over
          grid points around it with a weight that is positive inside a radius set by the element and the resolution and negative in
          a shell beyond it, so that density the atom should have counts for it and unexplained density next to it counts against.
          Atom scores are combined into a residue or ligand score, EDIAm, by a power mean with a negative exponent, which lets the
          worst atoms dominate.
        </p>
        <p>
          <b>What it adds.</b> Two ideas more than a number. A <b>soft, resolution-aware region</b> instead of a hard 1.5 Å mask:
          applied to RSCC it would remove most of the sensitivity to mask size. And an <b>aggregate that does not dilute</b>: a
          power mean over the atoms of a residue, or over the states of a variable, cannot hide one bad member the way an
          occupancy-weighted mean does (the Q-score page&apos;s weak point 3).
        </p>
        <p>
          <b>Across kinds.</b> Class 2: it reads the map at atom positions and has no model density, so it shares the Q-score&apos;s
          problems. An atom at 30% occupancy has a low EDIA because its density is low, whether or not it is right; an ensemble
          would be scored member by member against averaged density.
        </p>
        <p>
          <b>Verdict.</b> Take the weighting curve and the power mean into the metrics we have. Do not add a third position-based
          score beside Q and the map-at-atoms readings.
        </p>
      </Section>

      <Section id="ccfree" title="CC-work, CC-free, CC*">
        <p>
          Karplus and Diederichs (2012). CC-work and CC-free are the Pearson correlations between observed and calculated
          intensities over the working and the test reflections. CC1/2 is the correlation between two random halves of the
          unmerged data, and
        </p>
        <Eq n="C3">{tex`CC^{*} \;=\; \sqrt{\frac{2\,CC_{1/2}}{1+CC_{1/2}}}`}</Eq>
        <p>estimates the correlation of the measured data with the true signal.</p>
        <p>
          <b>What they add.</b> A yardstick from the data alone. A model cannot legitimately correlate with the data better than the
          data correlate with the truth: CC-work above CC* in a resolution shell is overfitting, and CC-free approaching CC* means
          the model explains what there is to explain. An R-factor has no such reference point. Correlations are also indifferent to
          the overall scale, which removes one source of disagreement between programs.
        </p>
        <p>
          <b>Across kinds.</b> Class 1 in reciprocal space: everything said about R-work and R-free applies, including the need for
          one preserved test set. For models with many parameters (qFit, ensembles) the comparison with CC* by resolution shell is
          the most informative single diagnostic available, because it says where in resolution the extra parameters are fitting
          noise.
        </p>
        <p>
          <b>Cost.</b> CC-work and CC-free come free with any structure-factor calculation (the toy shows them, on amplitudes, in{" "}
          <a href="/docs/r-factors#ladder">figure F1</a>). CC* needs CC1/2 per shell, which many deposited files report and which
          cannot be recomputed without unmerged data.
        </p>
      </Section>

      <Section id="llg" title="Free log-likelihood">
        <p>
          Refinement programs do not minimise R; they maximise a likelihood of the observed amplitudes given the model, with error
          terms estimated from the test set. The value of that target over the test reflections is the statistically proper score for
          comparing models of different size on the same data.
        </p>
        <p>
          <b>What it adds.</b> A principled answer to &quot;was the added state worth its parameters&quot;: the change in free
          log-likelihood when the state is removed. It is more sensitive than R-free to small improvements.
        </p>
        <p>
          <b>Across kinds.</b> Class 1. Defined for every kind, the ensemble included, and blind to the joint like everything else.
        </p>
        <p>
          <b>Cost.</b> It is a by-product of a refinement run and nothing we can compute ourselves. Worth recording in the catalogue
          whenever the ETL runs phenix on a model.
        </p>
      </Section>

      <Section id="mapmodel" title="The map-model CCs of cryo-EM">
        <p>
          phenix reports several real-space correlations for cryo-EM models that differ only in the region (Afonine et al. 2018):
          CC_mask over a mask around the atoms, CC_volume over the highest-valued points of the model map, CC_peaks over the union
          of the highest-valued points of both maps, CC_box over the whole box.
        </p>
        <p>
          <b>What they add for us.</b> A vocabulary for the mask question. Our own-mask RSCC is a per-residue CC_mask. CC_peaks is
          the interesting one: its region is defined partly by the <i>experimental</i> map, so a model is scored where the data have
          density whether or not the model has atoms there. A per-residue version (the strongest map points within reach of the
          residue in any model, united with the model&apos;s own strongest) is one concrete form of &quot;a region no model
          defines&quot;.
        </p>
        <p>
          <b>Later.</b> If the viewer takes cryo-EM entries, these and the Q-score are the native scores, the map no longer carries a
          model&apos;s phases, and heterogeneity can come as several maps (one per class) instead of one average. Per-class maps
          are the one setting in which a joint over a whole molecule is observed directly; nothing on these pages covers that yet.
        </p>
      </Section>

      <Section id="joint" title="Scores of the joint">
        <p>
          No score of fit reaches the joint (<a href="/docs/theory#marginals">the marginals theorem</a>). What can be scored about
          it, from a hetcif file alone:
        </p>
        <ul>
          <li>
            <b>Consistency</b>: every state probability equals the occupancy of its atoms. A validation rule that runs first.
          </li>
          <li>
            <b>Entropy</b> per variable and per component, in bits: how much heterogeneity is described, without counting a network
            once per residue as the viewer&apos;s occupancy entropy does.
          </li>
          <li>
            <b>Mutual information</b> of a table: how strong a recorded dependence is. 0.97 bits for the toy&apos;s coupled pair,
            the maximum its marginals allow; 0.425 bits for the table asserted between Arg102 and its backbone segment in the
            7A1X flagship file.
          </li>
          <li>
            <b>Plausibility</b>: the probability an encoding places on worlds without steric clashes. 0.52 for the independent
            reading of the toy, 1 for the coupled one.
          </li>
          <li>
            <b>Legal worlds</b> of a component against the product of its variables&apos; state counts: 10 of 18, 7 of 9 and 18 of
            18 for the three components of the 7A1X flagship file.
          </li>
        </ul>
        <Fig id="joint" label="Figure C1">
          <p>
            The figure of the theory page, read here for its table: the rows from &quot;probability on clashing worlds&quot; down
            are these scores, for two joints that no data metric can tell apart.
          </p>
        </Fig>
        <p>
          All of these are implemented in the hetcif repository (<Src>hetcif/metrics.py</Src>, <Src>hetcif/plausibility.py</Src>)
          and belong in the viewer&apos;s hetcif module, next to the worlds panel. The one experimental handle on the joint,
          agreement between predicted and measured diffuse scattering, is a research topic of its own and outside these docs.
        </p>
      </Section>

      <Section id="order" title="What we would build, in order">
        <ol>
          <li>
            <b>In hetkit, with what the browser has</b>: state-alone and exclusive-atom RSCC; the least-squares population; Fo-Fc
            extremes over the residue region; per-conformer Q. All four reuse the lattice and the functions that exist.
          </li>
          <li>
            <b>In the hetcif module of the viewer</b>: entropy, mutual information, plausibility and legal-world counts, from the
            Python that exists.
          </li>
          <li>
            <b>In the ETL, one server-side run per model</b>: R-work, R-free, CC-work, CC-free on one preserved test set; map
            coefficients and a difference map per model; a real Fc map. This single step unlocks RSR, RSZD as it is meant, a fair
            RSCC between kinds, and the removal of the deposited-phase caveat from every page of these docs.
          </li>
          <li>
            <b>After that</b>: soft weights for the RSCC region, an entry-wide region, a validation set, error bars from T7.
          </li>
        </ol>
      </Section>
    </Page>
  );
}
