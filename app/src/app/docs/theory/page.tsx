import { Eq, M, Page, Section, Src, tex } from "@/docs/components";
import Fig from "@/docs/Fig";

const TOC = [
  { id: "sentence", title: "In one sentence" },
  { id: "pictures", title: "In pictures" },
  { id: "setup", title: "The setup" },
  { id: "marginals", title: "The marginals theorem" },
  { id: "joint", title: "Where the joint lives" },
  { id: "kinds", title: "The five kinds as descriptions of P" },
  { id: "classes", title: "Two classes of metric" },
  { id: "admissible", title: "When a metric is comparable across kinds" },
  { id: "limits", title: "What no local score can separate" },
  { id: "noise", title: "How large a difference means something" },
  { id: "parameters", title: "Parameters and cross-validation" },
  { id: "adapting", title: "Adapting the metrics to variables and states" },
  { id: "ensembles", title: "Bringing ensembles into the same frame" },
  { id: "summary", title: "Summary" },
];

export default function Theory() {
  return (
    <Page
      href="/docs/theory"
      kicker="hetstar / docs / for the formal work"
      title="Theory: from one sentence to the formal statement"
      lede={
        <>
          The same argument four times over, each time with more in it: a sentence, two figures, definitions and a short proof, and
          then what it implies for each metric and each kind of model. Meant as the base for writing down which scores can be carried
          over to qFit models and to hetcif files as they are, which need a rule, and which cannot answer the question at all.
        </>
      }
      toc={TOC}
    >
      <Section id="sentence" title="In one sentence">
        <p>
          A crystal diffracts as the average of its unit cells, the average of a mixture depends only on how often each atom position
          is filled, and so every score built on Bragg data or on a map sees the occupancies of a model and is blind to which states
          occur together.
        </p>
        <p>Two shorter consequences, which the rest of the page earns:</p>
        <ul>
          <li>
            A score is comparable across model kinds exactly when it depends on the model through its average density alone, taken
            over a region that the model does not choose.
          </li>
          <li>
            Statements about co-occurrence (the joint) can be checked for consistency and for plausibility, and tested with other
            experiments; no number on these pages can confirm them.
          </li>
        </ul>
      </Section>

      <Section id="pictures" title="In pictures">
        <Fig id="average" label="Figure T1">
          <p>
            The pair of serines is in world AA in 60% of the unit cells and in world BB in 40%. Each world has an ordinary,
            single-conformer density. The crystal diffracts as their weighted sum, and the weighted sum is, point for point, the
            density of the split model with occupancies 0.6 and 0.4. The map on the right is what comes back from the experiment: it
            looks like the third box and like neither of the first two.
          </p>
        </Fig>
        <Fig id="joint" label="Figure T2">
          <p>
            The four combinations of states of the two residues. Give each residue the same occupancies and read them in two ways:
            as a coupled pair (only AA and BB occur), or as independent residues (all four occur, the two clashing ones 48% of the
            time). The table shows the two readings predicting the same structure factors to rounding error, hence the same R, RSCC
            and Q-score, while differing in everything that describes the joint: the probability placed on impossible structures, the
            entropy, the mutual information. The chart shows the one diffraction quantity that does differ, the variance of the
            structure factor from cell to cell, reflection by reflection; it is the source of diffuse scattering and is not part of
            any Bragg intensity.
          </p>
        </Fig>
      </Section>

      <Section id="setup" title="The setup">
        <p>
          Let a <b>world</b> <M>{tex`\omega`}</M> be one complete conformation of the contents of a unit cell: every atom in one
          place. Let <M>{tex`\Omega`}</M> be the set of worlds a crystal contains and <M>{tex`P`}</M> the probability that a given
          cell is in each. Write the structure factor of a world as a sum over all atom positions <M>{tex`j`}</M> that any world
          uses, with an indicator <M>{tex`\chi_j(\omega)\in\{0,1\}`}</M> that says whether <M>{tex`\omega`}</M> has an atom at{" "}
          <M>{tex`j`}</M>:
        </p>
        <Eq n="T1">{tex`F(\mathbf{h};\omega) \;=\; \sum_j \chi_j(\omega)\; a_j(\mathbf{h}), \qquad a_j(\mathbf{h}) = f_j(s)\,e^{-B_j s^2/4}\,e^{2\pi i\,\mathbf{h}\cdot\mathbf{x}_j}`}</Eq>
        <p>
          The B-factor in <M>{tex`a_j`}</M> stands for the motion of the atom <i>within</i> a state, which we take to be harmonic and
          independent of everything else. If the cells take their worlds independently of one another, the intensity scattered by a
          crystal of <M>{tex`N`}</M> cells splits into two parts (Guinier):
        </p>
        <Eq n="T2">{tex`I(\mathbf{q}) \;=\; \underbrace{\bigl|\langle F(\mathbf{q})\rangle\bigr|^2\,\Bigl|\sum_{\text{cells}} e^{2\pi i\,\mathbf{q}\cdot\mathbf{R}}\Bigr|^2}_{\text{Bragg: sharp, at reciprocal-lattice points}} \;+\; \underbrace{N\Bigl(\bigl\langle|F(\mathbf{q})|^2\bigr\rangle - \bigl|\langle F(\mathbf{q})\rangle\bigr|^2\Bigr)}_{\text{diffuse: smooth, everywhere}}`}</Eq>
        <p>
          with <M>{tex`\langle\cdot\rangle`}</M> the average over <M>{tex`P`}</M>. A standard data collection integrates the Bragg
          part and subtracts the rest as background. Everything downstream (amplitudes, maps, R-factors, real-space scores) is
          computed from <M>{tex`|\langle F\rangle|`}</M>.
        </p>
      </Section>

      <Section id="marginals" title="The marginals theorem">
        <p>
          Define the occupancy of position <M>{tex`j`}</M> as the probability that it is filled,{" "}
          <M>{tex`n_j = \langle\chi_j\rangle = P(\chi_j = 1)`}</M>. It is a <b>one-site marginal</b> of <M>{tex`P`}</M>. Averaging T1
          and using only that an average is linear:
        </p>
        <Eq n="T3">{tex`\langle F(\mathbf{h})\rangle \;=\; \sum_j n_j\,a_j(\mathbf{h}), \qquad \bar\rho(\mathbf{x}) \;=\; \langle\rho(\mathbf{x};\omega)\rangle \;=\; \sum_j n_j\,g_j(\mathbf{x}-\mathbf{x}_j)`}</Eq>
        <p>
          <b>Theorem.</b> Any quantity that is a function of the mean structure factors{" "}
          <M>{tex`\{\langle F(\mathbf{h})\rangle\}`}</M>, or equivalently of the mean density <M>{tex`\bar\rho`}</M>, depends on{" "}
          <M>{tex`P`}</M> only through the one-site marginals <M>{tex`\{n_j\}`}</M>.
        </p>
        <p>
          <b>Proof.</b> T3: the mean is a sum of terms each containing one <M>{tex`n_j`}</M> and nothing else of <M>{tex`P`}</M>.
        </p>
        <p>
          <b>Corollary 1.</b> Two distributions <M>{tex`P`}</M> and <M>{tex`P'`}</M> with the same one-site marginals give identical
          Bragg intensities, maps of any kind (the map coefficients are functions of <M>{tex`|F_o|`}</M> and of a model&apos;s{" "}
          <M>{tex`\langle F\rangle`}</M>), R-work, R-free, RSCC over any region, RSR, difference density, and Q-scores (which read a
          map at positions that are themselves the same in both). Figure T2 is this corollary on the toy; the 7A1X ladder on the{" "}
          <a href="/docs/r-factors#ladder">R-factor page</a> is it on real data (0.1131 and 0.1105 with and without four asserted
          tables).
        </p>
        <p>
          <b>Corollary 2.</b> ATOM_SITE, with its occupancies, is a complete record of everything Bragg data can determine about
          heterogeneity. What altloc letters suggest beyond that, what an ensemble&apos;s members contain beyond that, and what a
          hetcif table states beyond that, is outside the reach of these data, in any amount and at any resolution.
        </p>
        <p>
          The theorem assumes two things worth keeping in view. That within-state motion is independent of the state&apos;s identity
          and harmonic (else <M>{tex`a_j`}</M> is not a fixed function); anisotropic or anharmonic motion changes the{" "}
          <M>{tex`g_j`}</M>, not the argument. And that cells are statistically independent, which enters T2, not T3: correlations
          between cells reshape the diffuse part and leave the Bragg part as it is.
        </p>
      </Section>

      <Section id="joint" title="Where the joint lives">
        <p>The diffuse term of T2 contains the second moment, which is not linear in the indicators:</p>
        <Eq n="T4">{tex`\bigl\langle|F|^2\bigr\rangle - \bigl|\langle F\rangle\bigr|^2 \;=\; \sum_{j,k}\bigl(n_{jk} - n_j n_k\bigr)\,a_j\,a_k^{*}, \qquad n_{jk} = P(\chi_j = 1,\ \chi_k = 1)`}</Eq>
        <p>
          <M>{tex`n_{jk}`}</M> is a <b>two-site marginal</b>: how often positions <M>{tex`j`}</M> and <M>{tex`k`}</M> are filled
          together. The covariance <M>{tex`n_{jk}-n_jn_k`}</M> is zero for independent sites, positive for sites that go together,
          and <M>{tex`-n_jn_k`}</M> for sites that exclude each other. So:
        </p>
        <ul>
          <li>
            <b>Diffuse scattering</b> sees pair correlations, and nothing beyond pairs. It is the X-ray observable for the joint. Its
            term for a pair of sites is modulated in reciprocal space with the period of the vector between them, which is what the
            scatter in figure T2 shows: same total, different pattern.
          </li>
          <li>
            <b>Pairwise observables of other experiments</b> see the joint directly: NOE and RDC in NMR, distance distributions from
            DEER or FRET, crosslinks. Per-particle likelihoods in cryo-EM see whole worlds.
          </li>
          <li>
            <b>Stereochemistry</b> constrains the joint without any data: a world with overlapping atoms has probability zero. In the
            toy it removes the two mixed worlds and, given the marginals, determines the joint completely. In general it prunes.
          </li>
        </ul>
        <p>
          This is the sense in which a hetcif file <b>records</b> a joint and does not refine it: its probabilities are constrained
          to reproduce the occupancies (a validation rule), and otherwise come from sterics, from a method&apos;s assumptions, or
          from another experiment, with provenance.
        </p>
      </Section>

      <Section id="kinds" title="The five kinds as descriptions of P">
        <p>
          Each kind of model is a way of writing down a distribution over worlds, more or less completely (formulas M1 to M5 on the{" "}
          <a href="/docs/models#common">model kinds page</a>).
        </p>
        <ul>
          <li>
            <b>Single conformer.</b> <M>{tex`P`}</M> is a point mass on one world. All heterogeneity is in the within-state motion:
            the <M>{tex`g_j`}</M> carry large or anisotropic B.
          </li>
          <li>
            <b>Split and qFit models.</b> The one-site marginals <M>{tex`n_j`}</M> are given (the occupancies), grouped by altloc
            letter within a residue so that the atoms of one conformer share a value. The joint between residues is not given. Two
            readings are in circulation and neither is in the file: &quot;the same letter means the same world&quot;, which is
            consistent only when the occupancies of that letter agree along the chain, and &quot;residues are independent&quot;,
            which puts probability on clashing worlds (0.48 in the toy; on 7A1X, 0.09 for one adjacent pair and up to 0.68 for pairs
            of partial waters).
          </li>
          <li>
            <b>Ensemble.</b> <M>{tex`P`}</M> is the empirical distribution of <M>{tex`N`}</M> sampled worlds,{" "}
            <M>{tex`P = \tfrac1N\sum_m \delta_{\omega_m}`}</M>. It is a full joint. By the theorem, the data constrain only its
            marginals: exchange the conformations of one residue between two members and, as long as each member stays sterically
            sound, <M>{tex`\langle F\rangle`}</M> does not change at all. The co-occurrences in an ensemble therefore come from the
            force field and restraints that generated it, not from the diffraction data. Populations come in steps of{" "}
            <M>{tex`1/N`}</M>, with a sampling error near <M>{tex`\sqrt{p(1-p)/N}`}</M> (0.14 for the toy&apos;s 12 members).
          </li>
          <li>
            <b>hetcif.</b> <M>{tex`P`}</M> is given in factored form: variables with state probabilities, conditional tables between
            them, independence between components unless stated. The one-site marginals follow and must equal the occupancies.
          </li>
        </ul>
        <p>
          Two of the five (ensemble, hetcif) state a joint; three do not. All five state marginals, and those are what the metrics
          test.
        </p>
      </Section>

      <Section id="classes" title="Two classes of metric">
        <p>
          Call two models <b>density-equivalent</b> when they predict the same mean density <M>{tex`\bar\rho`}</M>. A single atom
          with a large B and a tight cluster of ensemble members with small B can be density-equivalent; so are a split model and
          any hetcif file built on it. The metrics fall into two classes by how they treat such pairs.
        </p>
        <h3>Class 1: functions of the mean density</h3>
        <p>The model enters only through <M>{tex`\bar\rho`}</M> or <M>{tex`\langle F\rangle`}</M>:</p>
        <Eq n="T5">{tex`M \;=\; \Phi\bigl(\rho_o,\ \bar\rho\,;\ V\bigr)`}</Eq>
        <p>
          R-work and R-free (<M>{tex`V`}</M> is all reflections), CC-work and CC-free, RSCC, RSR, and region statistics of a
          difference map belong here. They give density-equivalent models the same value, <i>provided the region</i>{" "}
          <M>{tex`V`}</M> <i>is the same</i>. They are the metrics that can be made comparable across kinds.
        </p>
        <h3>Class 2: functions of the atom positions</h3>
        <p>The model enters as a list of positions with weights, and the map is read at or around each:</p>
        <Eq n="T6">{tex`M \;=\; \sum_j w_j\; m\bigl(\rho_o\,;\ \mathbf{x}_j\bigr)\Big/\sum_j w_j`}</Eq>
        <p>
          The Q-score (with <M>{tex`m`}</M> the correlation with a fixed Gaussian around <M>{tex`\mathbf{x}_j`}</M>), Fo-Fc at the
          atoms, density support and per-conformer support (with <M>{tex`m`}</M> the map value at <M>{tex`\mathbf{x}_j`}</M>) belong
          here, and so does EDIA. They do <i>not</i> give density-equivalent models the same value: they reward a representation
          whose atoms sit at density maxima. A broad peak described as one atom at its centre scores high; the same peak described as
          a cloud of members scores lower, the same density notwithstanding. That is the formal content of &quot;the mean over
          members punishes spread&quot; on the Q-score page, and of &quot;density support rewards the tallest peak&quot;.
        </p>
        <p>
          A class 2 metric always needs a rule for the weights <M>{tex`w_j`}</M> and for how copies of one atom relate, and the rule
          is a convention, not a consequence of the data. A class 1 metric needs a rule only for <M>{tex`V`}</M>.
        </p>
      </Section>

      <Section id="admissible" title="When a metric is comparable across kinds">
        <p>
          A score can be set side by side for a single conformer, a multiconformer model, an ensemble and a hetcif file of the same
          entry when three conditions hold.
        </p>
        <ol>
          <li>
            <b>It is of class 1</b>: it depends on the model through <M>{tex`\bar\rho`}</M> only.
          </li>
          <li>
            <b>
              <M>{tex`\bar\rho`}</M> is formed the same way for every kind
            </b>
            : states weighted to sum to 1, the same form factors and resolution treatment, and no disorder counted twice (a member
            B-factor that already contains the spread of the members).
          </li>
          <li>
            <b>The region is not chosen by the model being scored</b>: all reflections, or a region of space fixed by the entry or by
            the full set of models.
          </li>
        </ol>
        <p>And a fourth that concerns the data side, not the metric:</p>
        <ol start={4}>
          <li>
            <b>The observation is not partial to one of the models</b>: amplitudes are not; a map with one model&apos;s phases is.
          </li>
        </ol>
        <div className="docs-tablewrap">
          <table>
            <thead>
              <tr>
                <th>Metric as we have it</th>
                <th>1 class</th>
                <th>2 same density rule</th>
                <th>3 region</th>
                <th>4 observation</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>R-work, R-free (recomputed uniformly)</td>
                <td>yes</td>
                <td>yes</td>
                <td>yes</td>
                <td>yes, if one test set is preserved</td>
              </tr>
              <tr>
                <td>R-work, R-free (as stored)</td>
                <td>yes</td>
                <td>no: each program&apos;s own scaling</td>
                <td>no: resolution cuts and test sets differ</td>
                <td>no</td>
              </tr>
              <tr>
                <td>RSCC, own mask</td>
                <td>yes</td>
                <td>yes, pending the ensemble B question</td>
                <td>no</td>
                <td>no: deposited phases</td>
              </tr>
              <tr>
                <td>RSCC, shared mask</td>
                <td>yes</td>
                <td>yes, pending the ensemble B question</td>
                <td>yes for the pair; depends on what is loaded for a locus</td>
                <td>no: deposited phases</td>
              </tr>
              <tr>
                <td>Q-score</td>
                <td>no</td>
                <td>does not apply</td>
                <td>per atom, by the model</td>
                <td>no: deposited phases</td>
              </tr>
              <tr>
                <td>Fo-Fc at atoms, density support</td>
                <td>no</td>
                <td>does not apply</td>
                <td>the atoms themselves</td>
                <td>no: the deposited model&apos;s difference map</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          Nothing passes all four today. Recomputed R-factors and a shared-region RSCC on per-model maps would; both are within
          reach and neither needs new theory. The class 2 metrics cannot be repaired into comparability; they can be kept for what
          they are good at inside one model kind.
        </p>
      </Section>

      <Section id="limits" title="What no local score can separate">
        <p>Three degeneracies sit underneath the metrics, whatever the implementation.</p>
        <h3>Scale: occupancy against B</h3>
        <p>
          At resolution <M>{tex`d`}</M> an atom appears in a map as a peak of height roughly{" "}
          <M>{tex`n\,Z\,(4\pi/(B+b_d))^{3/2}`}</M> and width set by <M>{tex`B + b_d`}</M>, where <M>{tex`b_d`}</M> is the blur of the
          resolution cut (about <M>{tex`6d^2`}</M> in our stand-in). When <M>{tex`b_d`}</M> dominates <M>{tex`B`}</M>, the width
          hardly depends on <M>{tex`B`}</M>, and a lower occupancy and a higher B produce nearly the same peak. Correlations, which
          discard height, cannot tell them apart at all; even scale-aware scores can only at high resolution. The toy&apos;s single
          conformer exploits this: it raises the hydroxyl&apos;s B to 25 Å² to imitate 60% occupancy.
        </p>
        <h3>Representation: B against discrete states</h3>
        <p>
          Two positions a distance <M>{tex`\delta`}</M> apart, each smeared to a Gaussian of standard deviation{" "}
          <M>{tex`\sigma_{\text{eff}} = \sqrt{(B+b_d)/8\pi^2}`}</M>, give a density with two maxima only when{" "}
          <M>{tex`\delta > 2\sigma_{\text{eff}}`}</M>. Below that the sum is one broadened peak, and a single atom with an
          anisotropic B is density-equivalent to the pair within the noise. At 1.5 Å and B = 10 Å²,{" "}
          <M>{tex`\sigma_{\text{eff}}\approx 0.55`}</M> Å: states closer than about 1.1 Å are a choice of representation, not a
          finding. This sets a floor on which variables of a qFit or hetcif model a data metric can support at all. The backbone
          copies of a qFit residue, a few hundredths of an ångström apart, are far below it.
        </p>
        <h3>Co-occurrence</h3>
        <p>The marginals theorem. No floor in resolution or noise: exact.</p>
      </Section>

      <Section id="noise" title="How large a difference means something">
        <p>
          A correlation over a mask is an estimate with a sampling error. For a Pearson correlation <M>{tex`r`}</M> over{" "}
          <M>{tex`n`}</M> independent points the standard error is close to
        </p>
        <Eq n="T7">{tex`\mathrm{SE}(r) \;\approx\; \frac{1-r^2}{\sqrt{n_{\text{eff}}-3}}, \qquad n_{\text{eff}} \;\approx\; \frac{4\pi}{3}\,\frac{|V|}{d^3}`}</Eq>
        <p>
          The lattice points of a mask are not independent: a map cut at resolution <M>{tex`d`}</M> has about{" "}
          <M>{tex`4\pi/3d^3`}</M> independent values per unit volume (the number of reflections per unit cell volume), and our
          lattice at <M>{tex`d/4`}</M> oversamples that many times. For a residue mask of 70 Å³ (the toy&apos;s 1,327 points at
          0.375 Å spacing):
        </p>
        <ul>
          <li>
            at 1.5 Å, <M>{tex`n_{\text{eff}}\approx 87`}</M>, and at <M>{tex`r = 0.98`}</M> the standard error is about 0.004;
          </li>
          <li>
            at 2.5 Å, <M>{tex`n_{\text{eff}}\approx 19`}</M>, and at <M>{tex`r = 0.95`}</M> it is about 0.02.
          </li>
        </ul>
        <p>
          This is an order of magnitude (map errors are neither white nor independent of the model), but the order is useful: a
          difference in per-residue RSCC of a few thousandths between two models at 1.5 Å, or of 0.02 at 2.5 Å, is not a finding.
          Larger units have larger <M>{tex`|V|`}</M> and smaller errors, which is a second argument for scoring variables and
          segments instead of residues. The viewer shows RSCC to three decimals without an error; T7 could supply one.
        </p>
      </Section>

      <Section id="parameters" title="Parameters and cross-validation">
        <p>
          A description with more free parameters fits a fixed data set better whether or not it is closer to the truth. The toy&apos;s
          descriptions of two residues have 48 (single), 58 (split), 148 (qFit-style) and 433 (ensemble) parameters. The question
          &quot;is the added state real&quot; is a question of model selection, and the tools for it differ by space.
        </p>
        <ul>
          <li>
            <b>Reciprocal space has a hold-out.</b> R-free, or better the log-likelihood of the test reflections, estimates the fit
            to data the model did not see. For one added state the statistic is the change in the test-set score when the state is
            removed and its occupancy redistributed: the per-variable ladder. It is global, so small against sampling error for one
            side chain (0.0001 for two states of Arg102 on 7A1X against an error near 0.003), and adequate for segments.
          </li>
          <li>
            <b>Real space has none.</b> The map is built from all reflections and from a model&apos;s phases; there is no set of map
            values the model has not influenced. Three substitutes exist. Omit maps: remove the state, re-refine, and look at the
            difference density that returns, which is what the Fo-Fc of the <i>deposited</i> model already is for any state the
            deposited model lacks. The state-alone and exclusive-atom scores, which ask for evidence where only that state has atoms.
            And the least-squares population of the <a href="/docs/rscc#states">RSCC page</a>, which lets the map set a state&apos;s
            weight to zero.
          </li>
          <li>
            <b>The representation floor</b> of the previous section applies before any of this: below it, a split is a parameter
            trade against B and no statistic will justify it.
          </li>
        </ul>
        <p>
          For an ensemble the unit of parametrisation is the member, and members are not individually testable: removing one
          changes every marginal by <M>{tex`1/N`}</M>. The ensemble as a whole stands or falls on its R-free, and its marginals can
          be tested state by state once members are grouped into states (below).
        </p>
      </Section>

      <Section id="adapting" title="Adapting the metrics to variables and states">
        <p>
          The proposal, stated once in notation so that it can be criticised. A <b>variable</b> <M>{tex`v`}</M> has states{" "}
          <M>{tex`s\in S_v`}</M> with probabilities <M>{tex`p_v(s)`}</M>, <M>{tex`\sum_s p_v(s)=1`}</M>, and each state has a set
          of atoms <M>{tex`A_{v,s}`}</M> (possibly empty: an absent water). A hetcif file names these; for a split or qFit model take
          one residue, or a run of residues sharing letters and occupancies, as a variable. Write{" "}
          <M>{tex`\rho_{v,s}`}</M> for the density of <M>{tex`A_{v,s}`}</M> at full occupancy,{" "}
          <M>{tex`\bar\rho_v=\sum_s p_v(s)\rho_{v,s}`}</M> for the variable&apos;s part of the mixture, and{" "}
          <M>{tex`N_r(A)`}</M> for the points within <M>{tex`r`}</M> of a set of atoms.
        </p>
        <h3>The region of a variable</h3>
        <Eq n="T8">{tex`V_v \;=\; N_r\Bigl(\,\bigcup_{s\in S_v} A_{v,s}\Bigr)`}</Eq>
        <p>
          Fixed by the variable, the same for every state and for every model that has the variable. It replaces the residue mask.
        </p>
        <h3>Variable RSCC</h3>
        <Eq n="T9">{tex`\mathrm{RSCC}_v \;=\; \mathrm{RSCC}\bigl(\rho_o,\ \bar\rho\,;\ V_v\bigr)`}</Eq>
        <p>One number for a network that switches together, where per-residue scoring counts one decision once per residue.</p>
        <h3>Support of a state</h3>
        <Eq n="T10">{tex`\mathrm{S}_{v}(s) \;=\; \mathrm{RSCC}\bigl(\rho_o,\ \bar\rho - \bar\rho_v + \rho_{v,s}\,;\ V_v\bigr)`}</Eq>
        <p>
          The mixture with this variable collapsed to state <M>{tex`s`}</M>. It lies below <M>{tex`\mathrm{RSCC}_v`}</M> when
          the mixture is right; the drop measures how much of the region&apos;s density the other states carry. The sharper variant
          restricts the region to <M>{tex`N_r(E_{v,s})`}</M>, with <M>{tex`E_{v,s}`}</M> the atoms of <M>{tex`s`}</M> farther than{" "}
          <M>{tex`\varepsilon`}</M> from every atom of every other state of <M>{tex`v`}</M>: evidence where only this state has
          atoms. A state with empty <M>{tex`E_{v,s}`}</M> is below the representation floor and has no support score.
        </p>
        <h3>Population of a state, from the map</h3>
        <Eq n="T11">{tex`\hat{\boldsymbol\alpha} \;=\; \arg\min_{c,\ \boldsymbol\alpha}\ \sum_{i\in V_v}\Bigl(\rho_o(\mathbf{x}_i) - \rho_{\text{rest}}(\mathbf{x}_i) - c - \sum_{s}\alpha_s\,\rho_{v,s}(\mathbf{x}_i)\Bigr)^2, \qquad \hat p_v(s) = \frac{\hat\alpha_s}{\sum_{s'}\hat\alpha_{s'}}`}</Eq>
        <p>
          A linear least-squares problem with as many unknowns as states, plus a constant. <M>{tex`\rho_{\text{rest}}`}</M> is the
          density of everything that is not the variable; the common scale between map and model cancels in the normalisation. Its
          output is on the scale the correlations discard: <M>{tex`\hat p_v(s)`}</M> against the filed <M>{tex`p_v(s)`}</M> is an
          occupancy check, and <M>{tex`\hat\alpha_s`}</M> against its standard error (from the residuals and T7&apos;s count of
          independent points) is a test of whether the state is needed. On the toy it returns 0.61, 0.36 and 0.03 for a model filed
          at 0.54, 0.36 and 0.10 over a crystal that holds 0.60, 0.40 and 0. It will be ill-conditioned exactly when states are
          below the representation floor, which is the right time for it to fail.
        </p>
        <h3>Worlds of a component</h3>
        <p>
          For a set of variables joined by tables (a component), each legal world <M>{tex`w`}</M> can be rendered and scored over
          the component&apos;s region as in T10. By the theorem this cannot confirm the table&apos;s probabilities. It does two
          smaller things: it catches a world with probability mass and no density, and it shows how little the map distinguishes
          legal from illegal worlds, which is a caution against reading it as more.
        </p>
        <Fig id="variable" label="Figure T3">
          <p>
            The coupled pair as one component. Scored residue by residue and as a whole, the mixture gives the same value three
            times. In the table each of the four worlds is drawn alone. The legal worlds AA and BB score 0.94 and 0.88; the two
            clashing worlds, which the joint gives zero probability, score 0.90, <i>between</i> them. The map prefers an impossible
            structure to a real minority one, because the impossible one has more of its atoms on the major peaks. Support scores
            rank worlds by density accounted for, and the joint has to come from elsewhere.
          </p>
        </Fig>
        <h3>Scores that need no data</h3>
        <p>
          The hetcif repository computes these from the file alone, and they are the only scores that speak about the joint: the
          entropy of each variable; the mutual information of a table, <M>{tex`I(\text{child};\text{parents})`}</M>, as the strength
          of a recorded dependence; the number of legal worlds of a component against the product of its variables&apos; state
          counts; and the probability an encoding places on worlds without clashes. On 7A1X the independent reading of the qFit
          model puts 0.093 of one pair&apos;s joint on clashing combinations, and a steric table removes it without touching a
          single occupancy.
        </p>
      </Section>

      <Section id="ensembles" title="Bringing ensembles into the same frame">
        <p>
          An ensemble has worlds and no variables. To score it with the tools above, and to compare it with a multiconformer or
          hetcif model at the level where they can agree or disagree, project it:
        </p>
        <ol>
          <li>
            <b>Cluster</b> the members&apos; conformations per residue or segment (rotamer bins, or a distance threshold above the
            representation floor). Each cluster is a state; its probability is its share of the members; its atoms are the
            cluster&apos;s mean positions, with the spread inside the cluster added to B.
          </li>
          <li>
            <b>Compare marginals.</b> The clustered ensemble and a multiconformer model can now be compared state by state:
            positions, and populations with the sampling error <M>{tex`\sqrt{p(1-p)/N}`}</M>. This is a model-against-model
            comparison that needs no map.
          </li>
          <li>
            <b>Score</b> the states with T9 to T11, on the same regions as the other model&apos;s.
          </li>
          <li>
            <b>Tabulate the joint</b> the ensemble implies: the contingency table of cluster labels between two residues across
            members, and its mutual information. That is the ensemble&apos;s recorded correlation, in the same form as a hetcif
            table, and with the same standing: untestable by Bragg data, checkable for sterics, and limited by{" "}
            <M>{tex`N`}</M> (with 67 members, a pair of two-state residues has cells of a few members each).
          </li>
        </ol>
        <p>
          Step 1 is also what the Q-score needs for ensembles, and it is a conversion from ensemble to hetcif in all but file format.
        </p>
      </Section>

      <Section id="summary" title="Summary">
        <ul>
          <li>Bragg data and every map determine one-site marginals and nothing else about heterogeneity (T3).</li>
          <li>Pair correlations appear in the variance of F across cells (T4): diffuse scattering, not any score we compute.</li>
          <li>
            Metrics of the mean density (R, CC, RSCC, RSR) can be made comparable across model kinds by fixing how the density is
            formed, the region, and the map. Metrics of atom positions (Q, map-at-atoms) cannot, and need conventions.
          </li>
          <li>Below a separation of about twice the effective peak width, discrete states and B-factors are interchangeable.</li>
          <li>A per-residue RSCC has a standard error of several thousandths at 1.5 Å and about 0.02 at 2.5 Å.</li>
          <li>
            For qFit and hetcif the unit to score is the variable and the state: region T8, scores T9 to T11. For ensembles, cluster
            first.
          </li>
          <li>The joint is scored for consistency (marginals), plausibility (clash-free mass) and strength (mutual information), not for fit.</li>
        </ul>
        <p>
          Sources for the formal part: the hetcif repository&apos;s <Src>docs/metrics.md</Src> (the governing fact, decisions D6 and
          D13) and the duino notes on the discrete core, of which this page is the metric-side reading.
        </p>
      </Section>
    </Page>
  );
}
