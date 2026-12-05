import { ByKind, Eq, M, Page, Section, Src, Tag, Weak, tex } from "@/docs/components";
import Fig from "@/docs/Fig";

const TOC = [
  { id: "brief", title: "In brief" },
  { id: "theory", title: "Theory" },
  { id: "compute", title: "Exactly how we compute it" },
  { id: "agreement", title: "Agreement with ChimeraX" },
  { id: "weak", title: "Weak points" },
  { id: "kinds", title: "By model kind" },
  { id: "order", title: "Ways out, in order" },
];

export default function QScore() {
  return (
    <Page
      href="/docs/qscore"
      kicker="hetstar / docs / implemented"
      title="Q-score"
      lede={
        <>
          How closely the map around one atom looks like the map of a well-resolved atom. It was defined for cryo-EM maps; we apply it
          to crystallographic ones. It needs no model density at all, which is its attraction and the root of everything it cannot
          see.
        </>
      }
      toc={TOC}
    >
      <Section id="brief" title="In brief">
        <p>
          Around each atom, sample the map on spherical shells out to 2 Å, at points that are closer to this atom than to any other.
          Correlate those values with a Gaussian of fixed width (0.6 Å) centred on the atom. That correlation is the atom&apos;s Q: 1
          when the map falls away from the atom exactly like the reference Gaussian, lower when the peak is displaced, broad, weak
          against its surroundings, or absent. A residue&apos;s Q is the mean over its atoms.
        </p>
        <p>
          It answers &quot;is this atom sitting on a resolved peak&quot;. It does not answer &quot;does the model explain the
          density here&quot;: the B-factor and the occupancy of the atom never enter.
        </p>
      </Section>

      <Section id="theory" title="Theory">
        <p>
          Pintilie et al. (2020) define, for an atom at <M>{tex`\mathbf{x}_a`}</M>, a set of points <M>{tex`\mathbf{p}_i`}</M> at
          distances <M>{tex`r_i \le 2`}</M> Å that are nearer to this atom than to any other atom of the model, the map values{" "}
          <M>{tex`u_i = \rho_o(\mathbf{p}_i)`}</M> and reference values
        </p>
        <Eq n="Q1">{tex`v_i \;=\; A\,\exp\!\left(-\frac{r_i^2}{2\sigma^2}\right) + B,\qquad \sigma = 0.6\ \text{\AA}`}</Eq>
        <p>and the score is their correlation about the means:</p>
        <Eq n="Q2">{tex`Q \;=\; \frac{\sum_i (u_i-\bar u)(v_i-\bar v)}{\sqrt{\sum_i (u_i-\bar u)^2\,\sum_i (v_i-\bar v)^2}}`}</Eq>
        <p>
          <M>{tex`A`}</M> and <M>{tex`B`}</M> are set from the map&apos;s statistics in the original; a correlation does not depend
          on them, so the definition has one real parameter, <M>{tex`\sigma`}</M>, and one real choice, the set of points.
        </p>
        <p>Read against the RSCC of the previous page, Q is the same formula with three things fixed in advance:</p>
        <ul>
          <li>
            the <b>model density</b> is the same Gaussian for every atom, whatever its element, B-factor or occupancy;
          </li>
          <li>
            the <b>mask</b> is the atom&apos;s own neighbourhood, cut where another atom is nearer;
          </li>
          <li>
            the <b>unit</b> is the atom.
          </li>
        </ul>
        <p>
          So Q shares RSCC&apos;s blindness to scale and adds blindness to B. In exchange it needs nothing but coordinates and a map,
          and it measures something RSCC does not: how peaked the map is at the atom, the atom&apos;s <b>resolvability</b>. In
          cryo-EM, where the map is the data and resolution varies across the molecule, that is the quantity one wants, and the mean Q
          of a map falls steadily with its resolution, which the original work uses as a calibration curve.
        </p>
        <Fig id="q-anatomy" label="Figure Q1">
          <p>
            The shell points of three atoms of the split model (every second shell drawn, first attempt of each). Purple points are
            sampled; grey ones are nearer to another atom than 0.9 of their shell radius and are dropped. CB, bonded on three sides,
            loses a third of its directions. The chart shows what is correlated: the map&apos;s mean value at each distance, against
            the reference Gaussian. The hydroxyl in state B has a lower peak (it is 40% occupied) but nearly the same shape, and
            nearly the same Q.
          </p>
        </Fig>
      </Section>

      <Section id="compute" title="Exactly how we compute it">
        <p>
          <Src>packages/hetkit/src/metrics/qscore.ts</Src>, following MapQ&apos;s default path. <Tag kind="copied" /> One table is
          scored by <Src>qScoreAtoms</Src>; <Src>qScore</Src> combines the frames of a model.
        </p>
        <h3>Per atom</h3>
        <ol>
          <li>
            <b>Neighbours.</b> All non-hydrogen atoms of the table, plus the model&apos;s symmetry copies within 4 Å of its bounding
            box when the entry states a cell and a space group. Hydrogens neither score nor shadow.
          </li>
          <li>
            <b>Centre.</b> The map at the atom, entered 8 times, so that it weighs as much as one shell.
          </li>
          <li>
            <b>Shells.</b> Radii 0.1, 0.2, … 2.0 Å. On each, 8 candidate points on a fixed spiral. A candidate is kept when no
            neighbour is nearer to it than 0.9 of the shell radius. If fewer than 8 are kept, the shell is retried with 10, 12, … up
            to 106 candidates, and the first attempt that keeps at least 8 is used with all its kept points. A shell that never
            reaches 8 is skipped.
          </li>
          <li>
            <b>Score.</b> Formula Q2 over the centre and all kept points, with <M>{tex`v = \exp(-r^2/2\sigma^2)`}</M>. No value when
            the map has data at fewer than 3 distinct radii, or is flat there.
          </li>
        </ol>
        <h3>Where we depart from MapQ</h3>
        <ul>
          <li>
            <b>Symmetry copies shadow.</b> MapQ has none: its models are cryo-EM. Without them an atom at a crystal contact would
            sample its neighbour&apos;s density as its own surroundings.
          </li>
          <li>
            <b>The altloc rule.</b> An atom with an altloc label is shadowed only by atoms with the same label or with none; an
            unlabelled atom is shadowed by everything. In MapQ the conformers of a residue shadow each other. <Tag kind="arbitrary" />
          </li>
          <li>
            <b>The residue value</b> is the occupancy-weighted mean over the residue&apos;s atoms; MapQ takes the plain mean.{" "}
            <Tag kind="arbitrary" />
          </li>
        </ul>
        <h3>Per model</h3>
        <ul>
          <li>A single, split or qFit model is one table; the altloc rule above is all that distinguishes its conformers.</li>
          <li>
            An ensemble is scored member by member, each alone against the full map with its own atoms and symmetry copies as
            neighbours. The residue takes the mean over the members that have it. <Tag kind="arbitrary" />
          </li>
          <li>Polymer residues get a value. Ligands, ions and waters shadow and are not scored.</li>
        </ul>
        <p>Computed on request; kept until the map changes.</p>
      </Section>

      <Section id="agreement" title="Agreement with ChimeraX">
        <div className="docs-tablewrap">
          <table>
            <thead>
              <tr>
                <th>Entry</th>
                <th>Resolution</th>
                <th>Residues</th>
                <th>r with ChimeraX QScore</th>
                <th>Mean difference</th>
                <th>Mean Q</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="v">4N0X</td>
                <td className="v">1.63 Å</td>
                <td className="v">258</td>
                <td className="v">0.995</td>
                <td className="v">0.008</td>
                <td className="v">0.95</td>
              </tr>
              <tr>
                <td className="v">7APT</td>
                <td className="v">1.13 Å</td>
                <td className="v">127</td>
                <td className="v">0.984</td>
                <td className="v">0.006</td>
                <td className="v">0.95</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          Same map, deposited models. Ours reads lower by the mean difference. Not checked against MapQ itself, nor at lower
          resolution, nor on any split residue (where our altloc rule makes us differ on purpose). <Tag kind="measured" />
        </p>
      </Section>

      <Section id="weak" title="Weak points">
        <Weak
          title="1. It looks at positions only"
          fix={
            <p>
              Not fixable inside Q; this is what Q is. The consequence is a rule of use: never read Q as evidence for a population or
              for a B-factor, and never use it alone to choose between two models that place atoms on the same peaks.
            </p>
          }
        >
          <p>
            Neither the B-factor nor the occupancy of an atom enters formula Q2. Occupancy appears only as a weight when atoms are
            averaged into a residue. Two models with the same coordinates and different populations get the same atom scores.
          </p>
          <Fig id="q-blind" label="Figure Q2">
            <p>
              The split model and the four spoiled copies of figure R7, painted by atom Q. Swapped occupancies, halved occupancies and
              tripled B-factors leave every atom&apos;s Q where it was (the residue value moves in the third decimal with the swap,
              through the weights). Only moving the hydroxyl 0.7 Å off its peak registers. RSCC, underneath, reacts to all but the
              halving.
            </p>
          </Fig>
        </Weak>

        <Weak
          title="2. It cannot see a state that is missing"
          fix={<p>Use Q together with a score that looks at the density between atoms: RSCC over the residue, or the difference density over a region.</p>}
        >
          <p>
            Q is computed at the atoms the model has. A model that leaves out a conformer has no atom there to score low. In the toy
            the single conformer scores 0.975 and the split model 0.976: the model that lacks 40% of a hydroxyl is indistinguishable
            from the one that has it.
          </p>
        </Weak>

        <Weak
          title="3. The residue mean hides a bad conformer"
          fix={
            <p>
              For a split residue, report the lowest per-conformer Q beside the mean (per conformer: the plain mean over that
              letter&apos;s atoms that are not shared), and paint by it. The per-atom values already exist in the result of{" "}
              <Src>qScore</Src>; nothing new is computed.
            </p>
          }
        >
          <p>
            The occupancy weighting was meant to keep a minor conformer from dominating a residue. It also means that a conformer the
            map does not support at all, at low occupancy, barely moves the residue.
          </p>
          <Fig id="q-kinds" label="Figure Q3">
            <p>
              Atoms painted by their Q. In the qFit-style model the hydroxyl of conformer C, which the crystal does not hold, scores
              0.24: Q finds it at once. The residue still reads 0.956, because C weighs 0.10. The ensemble reads lowest of all for a
              different reason, taken up next.
            </p>
          </Fig>
        </Weak>

        <Weak
          title="4. For an ensemble, the mean over members punishes spread"
          fix={
            <>
              <p>
                Three options, in order of effort. (a) Do not show Q for ensembles; say why. (b) Score the ensemble&apos;s mean
                position per atom instead of every member: one Q per atom at the centroid, which asks the question Q can answer
                (&quot;is the centre of this cloud on a peak&quot;) and is cheap. It fails for a bimodal atom, whose centroid lies
                between two peaks. (c) Cluster the members into states per residue, score each state&apos;s centroid, and report them
                like the conformers of a split model. That is the same clustering the state-alone RSCC needs for ensembles.
              </p>
            </>
          }
        >
          <p>
            Each member is scored alone against a map that is the average over all states. A member whose atom sits 0.3 Å from the
            peak, as a member of a faithful ensemble should when the atom really moves by that much, gets a lower Q than an atom at
            the peak. Averaging over members then gives a lower residue Q the more the ensemble spreads: in the toy 0.940 for the
            ensemble against 0.975 for the single conformer, although the ensemble describes the crystal better by every other
            measure. The mean over members is not wrong arithmetic; it is the answer to a question nobody is asking of an ensemble.{" "}
            <Tag kind="arbitrary" />
          </p>
        </Weak>

        <Weak
          title="5. The altloc rule is ours"
          fix={
            <p>
              Keep the rule, state it, and add a guard: when an atom&apos;s nearest atom of another conformer is closer than about 1
              Å, its Q is not a statement about this conformer; mark it as shared with that conformer instead of reporting two
              numbers.
            </p>
          }
        >
          <p>
            Letting conformers shadow each other, as MapQ does, starves split atoms of sample points: two copies of an atom 0.1 Å
            apart exclude nearly every point of each other&apos;s shells. Our rule avoids that by making conformers invisible to each
            other. The cost is that two conformers closer than the width of a peak both sample the same merged density, and each is
            scored as if the whole of it were its own. Their Q values are then not independent evidence for two states.
          </p>
        </Weak>

        <Weak
          title="6. One reference width for every resolution"
          fix={
            <p>
              Either let <M>{tex`\sigma`}</M> follow the resolution (fitted, at each <M>{tex`d`}</M>, to the profile of a
              well-ordered atom), or keep 0.6 Å and report Q relative to the value expected at the entry&apos;s resolution, from a
              curve calibrated on our own maps. The second keeps comparability with published Q-scores.
            </p>
          }
        >
          <p>
            At 1.1 to 1.6 Å the mean Q is 0.95 on both test entries: near the ceiling, it sets apart the poorly ordered residues and
            says little about the rest. <Tag kind="measured" /> As the resolution drops, atoms merge into broader peaks and Q falls
            for every model alike. It can compare the models of one entry, never two entries.
          </p>
          <Fig id="q-resolution" label="Figure Q4">
            <p>
              The toy cut at four resolutions. Q is flat near 0.98 down to 1.5 Å and then falls to 0.78 at 3 Å, identically for the
              split model and for the single conformer. RSCC, whose model density widens with the resolution, falls far less.
            </p>
          </Fig>
        </Weak>

        <Weak
          title="7. A crystallographic map is not a cryo-EM map"
          fix={<p>The same as for RSCC: a map per model, or at least a statement beside the score of whose phases the map has.</p>}
        >
          <p>
            Q assumes the map is the experiment. Ours is 2mFo-DFc with the deposited model&apos;s phases, cut sharply at the
            resolution limit. Two consequences. The map has ripples around every atom from the cut, which a Gaussian reference does
            not have; and the peaks at the deposited model&apos;s atoms are sharpened by its own phases, so the deposited model is
            favoured in a way that is not quantified. <Tag kind="gap" />
          </p>
        </Weak>

        <Weak title="8. It measures disorder as well as error">
          <p>
            An atom with a high B-factor has a broad, low peak and a low Q, even when the model describes it perfectly. That is
            intended (the atom is poorly resolved) but it means a low Q is not by itself a sign of a wrong model. Where the
            viewer&apos;s motion metrics are high, a low Q is expected.
          </p>
        </Weak>

        <Weak title="9. Smaller gaps">
          <ul>
            <li>An entry that states no cell or space group is scored without symmetry copies, silently for the reader of a track.</li>
            <li>Ligands, ions and waters get no residue value although their atoms are scored internally.</li>
            <li>The minimum of 3 radii for a value is our choice. <Tag kind="arbitrary" /></li>
          </ul>
        </Weak>
      </Section>

      <Section id="kinds" title="By model kind">
        <ByKind
          rows={[
            {
              verdict: "care",
              text: (
                <p>
                  Computed as MapQ computes it, plus symmetry copies. Meaningful as resolvability within one entry. It will not flag a
                  residue whose alternate state is missing (weak point 2).
                </p>
              ),
            },
            {
              verdict: "rule",
              text: (
                <p>
                  Depends on the altloc rule (ours) and on the weighting of the residue mean (ours). Well-separated conformers get
                  honest per-atom values; the minor one&apos;s is as high as the major one&apos;s when its peak is clean, whatever its
                  occupancy.
                </p>
              ),
            },
            {
              verdict: "rule",
              text: (
                <p>
                  As above, with two aggravations. The backbone copies of a split residue are a few hundredths of an ångström apart,
                  so by weak point 5 they are one peak scored several times. And unsupported low-occupancy conformers disappear in
                  the residue mean (weak point 3), which is exactly where a per-conformer Q would earn its keep: it found conformer C
                  at 0.24 in the toy.
                </p>
              ),
            },
            {
              verdict: "rule",
              text: (
                <p>
                  The mean over members is not a usable summary (weak point 4). Until one of the alternatives is chosen, the ensemble
                  column of a Q comparison should be read as &quot;how tightly do the members sit on the peaks&quot;, which mostly
                  measures the ensemble&apos;s spread.
                </p>
              ),
            },
            {
              verdict: "rule",
              text: (
                <p>
                  Same atoms, same atom scores as the source model. What a hetcif file adds is the grouping: a Q per state of a
                  variable (the mean over the state&apos;s exclusive atoms) is well defined, needs no rule of thumb about letters,
                  and is the natural companion of the state-alone RSCC.
                </p>
              ),
            },
          ]}
        />
      </Section>

      <Section id="order" title="Ways out, in order">
        <ol>
          <li>Per-conformer Q (the lowest beside the mean) for split and qFit residues.</li>
          <li>Decide what an ensemble&apos;s Q is: none, the centroid&apos;s, or per clustered state.</li>
          <li>The overlap guard for conformers closer than about 1 Å.</li>
          <li>A calibration of Q against resolution on our own maps, and Q shown relative to it.</li>
          <li>Decide what Q is for here: a resolvability readout within one entry, which it does well, and nothing more.</li>
        </ol>
      </Section>
    </Page>
  );
}
