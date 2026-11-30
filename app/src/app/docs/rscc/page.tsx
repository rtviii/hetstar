import { ByKind, Eq, M, Page, Section, Src, Tag, Weak, tex } from "@/docs/components";
import Fig from "@/docs/Fig";

const TOC = [
  { id: "brief", title: "In brief" },
  { id: "theory", title: "Theory" },
  { id: "compute", title: "Exactly how we compute it" },
  { id: "products", title: "The four numbers called RSCC" },
  { id: "agreement", title: "Agreement with references" },
  { id: "weak", title: "Weak points" },
  { id: "states", title: "Scoring one state" },
  { id: "kinds", title: "By model kind" },
  { id: "order", title: "Ways out, in order" },
];

export default function Rscc() {
  return (
    <Page
      href="/docs/rscc"
      kicker="hetstar / docs / implemented"
      title="RSCC: real-space correlation"
      lede={
        <>
          The correlation, over the points of space near a residue, between the experimental map and the density the model predicts.
          It is our primary per-residue score of fit, it is the one people recognise from validation reports, and it is the one whose
          value depends most on choices that differ between model kinds.
        </>
      }
      toc={TOC}
    >
      <Section id="brief" title="In brief">
        <p>
          Take a region of space around a residue. At every point of it read two numbers: the value of the 2mFo-DFc map, and the
          value of a density computed from the model. RSCC is the Pearson correlation of the two lists. It is 1 when the model&apos;s
          density has the same shape as the map over that region, whatever the two scales are, and it falls as the shapes differ.
          Values above about 0.9 are unremarkable for well-ordered residues at high resolution; below 0.8 a residue is worth looking
          at.
        </p>
        <p>
          We compute it in the browser from the model alone, without structure factors: the model&apos;s density is simulated with one
          Gaussian per atom. That makes it an approximation of the validation report&apos;s number: within 0.02 to 0.04 of it on
          average, on the two entries we checked.
        </p>
      </Section>

      <Section id="theory" title="Theory">
        <p>
          Let <M>{tex`\rho_o`}</M> be the experimental map and <M>{tex`\rho_c`}</M> the density calculated from the model, both
          sampled on the points <M>{tex`\mathbf{x}_i`}</M> of a region <M>{tex`V`}</M>, the <b>mask</b>. With bars for means over{" "}
          <M>{tex`V`}</M>,
        </p>
        <Eq n="R1">{tex`\mathrm{RSCC}(V) \;=\; \frac{\sum_{i\in V}\bigl(\rho_o(\mathbf{x}_i)-\bar\rho_o\bigr)\bigl(\rho_c(\mathbf{x}_i)-\bar\rho_c\bigr)}{\sqrt{\sum_{i\in V}\bigl(\rho_o(\mathbf{x}_i)-\bar\rho_o\bigr)^2\;\sum_{i\in V}\bigl(\rho_c(\mathbf{x}_i)-\bar\rho_c\bigr)^2}}`}</Eq>
        <p>Four properties follow from the definition, and each returns as a weak point below.</p>
        <ul>
          <li>
            <b>Scale and offset do not matter.</b> Replacing <M>{tex`\rho_c`}</M> by <M>{tex`a\rho_c+b`}</M> with{" "}
            <M>{tex`a>0`}</M> leaves it unchanged. So the map can be in sigma units or in e/Å³, the missing F(000) is harmless, and an
            ensemble&apos;s members need not be divided by their number. It also means RSCC cannot see an error that only rescales the
            density in the mask, such as every occupancy of the residue being too low.
          </li>
          <li>
            <b>It is a function of the mask.</b> The same two densities give different values over different regions. Points far from
            any atom, where both densities are flat and the map is mostly noise, pull the value down; a mask that hugs the peaks pushes
            it up. A value without its mask is not defined.
          </li>
          <li>
            <b>It needs a model density, and there are several.</b> The reference choice is the Fc map: the Fourier synthesis of the
            calculated structure factors, cut at the resolution of the data, with bulk solvent. Anything else approximates it.
          </li>
          <li>
            <b>The map is not independent of a model.</b> <M>{tex`2mF_o-DF_c`}</M> takes its phases, and part of its amplitudes, from
            a model. A model scored against a map made from itself is flattered; one scored against a map made from another model is
            not.
          </li>
        </ul>
        <p>
          Its older relative, the real-space R of Jones et al. (1991), sums absolute differences instead of correlating and therefore
          does depend on scale; see <a href="/docs/candidates#rsr">Metrics to add</a>. The validation report gives both, computed
          from maps that are recalculated from the deposited model and data.
        </p>
        <Fig id="rscc-anatomy" label="Figure R1">
          <p>
            The four ingredients for one residue of the toy. The map and the model&apos;s simulated density are contoured at the same
            level; the third and fourth boxes show one layer of the lattice points that make up the mask, painted by the map and by
            the simulated density. The chart puts every mask point (all layers) at its two values: RSCC is the correlation of that
            cloud. Switch to the single conformer to see the cloud grow a second arm: points near the missing hydroxyl, where the map
            has density and the model has none.
          </p>
        </Fig>
      </Section>

      <Section id="compute" title="Exactly how we compute it">
        <p>
          All of it is <Src>scoreGroups</Src> in <Src>packages/hetkit/src/metrics/rscc.ts</Src>; the three exported functions (
          <Src>realSpaceCorrelation</Src>, <Src>realSpaceCorrelationJoint</Src>, <Src>realSpaceCorrelationOfSelection</Src>) are ways
          of calling it.
        </p>
        <h3>Inputs</h3>
        <ul>
          <li>
            The model as its coordinate frames: one atom table, or one per ensemble member (see{" "}
            <a href="/docs/models#hetkit">how hetkit holds a model</a>).
          </li>
          <li>
            The map as a function of position: 2mFo-DFc from the coefficients in the deposited structure-factor file, Fourier
            transformed in the browser by Mol*, read by trilinear interpolation on the full-cell grid, in sigma units.
          </li>
          <li>
            The resolution limit <M>{tex`d`}</M> of the data, one number per entry from the catalogue (2 Å when the entry does not
            state one).
          </li>
        </ul>
        <h3>The model&apos;s density</h3>
        <p>
          Every non-hydrogen atom with positive occupancy, of every frame, contributes one isotropic Gaussian:
        </p>
        <Eq n="R2">{tex`\rho_c(\mathbf{x}) \;=\; \sum_{\text{frames}}\;\sum_{j}\; n_j\,Z_j\left(\frac{4\pi}{w_j}\right)^{3/2}\exp\!\left(-\frac{4\pi^2\,|\mathbf{x}-\mathbf{x}_j|^2}{w_j}\right),\qquad w_j \;=\; \max(1,\,B_j)\;+\;6\,d^2`}</Eq>
        <p>
          <M>{tex`n_j`}</M> is the occupancy as filed, <M>{tex`Z_j`}</M> the number of electrons of the element. This is the density
          of a point scatterer of <M>{tex`Z_j`}</M> electrons with B-factor <M>{tex`w_j`}</M>: the atom&apos;s own B plus a{" "}
          <b>blur</b> of <M>{tex`6d^2`}</M> Å² that stands in for two things the formula leaves out, the width of the atom&apos;s
          electron cloud (its form factor) and the smearing caused by cutting the data at <M>{tex`d`}</M>. At 1.5 Å the blur is 13.5
          Å², larger than most B-factors: at our resolutions the width of a simulated atom is set mostly by the resolution.
        </p>
        <ul>
          <li>
            The factor 6 is the one that agreed best with the stored RSCC of two deposited models. <Tag kind="fitted" /> On the toy,
            the best factor is between 6 and 7 at every resolution from 1 to 3 Å (figure R5). <Tag kind="measured" />
          </li>
          <li>
            A missing B becomes 20, B is floored at 1, an element not in the table counts 8 electrons, hydrogens are skipped.{" "}
            <Tag kind="arbitrary" />
          </li>
          <li>
            Each Gaussian is added out to where it has decayed to 0.1% of its peak, at most 3.5 Å. <Tag kind="arbitrary" />
          </li>
          <li>
            Altloc copies and ensemble members are summed at the occupancy written in the file. For an ensemble that makes the density{" "}
            <M>{tex`N`}</M> times too large, which the correlation ignores.
          </li>
        </ul>
        <h3>The lattice</h3>
        <p>
          One regular lattice over the bounding box of the atoms, padded by the mask radius plus 1 Å, with spacing{" "}
          <M>{tex`d/4`}</M> kept within 0.35 to 0.7 Å, and coarsened if that would exceed six million points.{" "}
          <Tag kind="arbitrary" /> The lattice is ours, not the map&apos;s grid: the map is interpolated onto it. When several models
          are scored together they share one lattice, so their numbers come from the same points.
        </p>
        <h3>The mask</h3>
        <p>
          The mask of a residue in a model is every lattice point within 1.5 Å of any non-hydrogen atom of that residue, in any altloc
          copy and any ensemble member. <Tag kind="fitted" /> When several models are scored in one pass, a rule says which points
          each is scored over:
        </p>
        <ul>
          <li>
            <Src>own</Src>: each model over its own mask;
          </li>
          <li>
            <Src>union</Src>: every model over the points in any model&apos;s mask;
          </li>
          <li>
            <Src>intersection</Src>: every model over the points in every model&apos;s mask;
          </li>
          <li>
            <Src>{"{ of: n }"}</Src>: every model over the mask of model <M>{tex`n`}</M>.
          </li>
        </ul>
        <p>
          Residues are matched between models by author chain, residue number and insertion code. At most eight models go in one pass.
        </p>
        <h3>The correlation</h3>
        <p>
          The map is sampled once at every point that is in some mask. Formula R1 is then evaluated per residue and per model over the
          points its rule admits, skipping points where the map has no data. Fewer than 8 points, or a flat map or model density over
          them, gives no value. <Tag kind="arbitrary" />
        </p>
        <p>
          It runs when asked for, on the main thread, and takes seconds for a large ensemble. The result is kept until the reference
          model or the map changes.
        </p>
      </Section>

      <Section id="products" title="The four numbers called RSCC">
        <div className="docs-tablewrap">
          <table>
            <thead>
              <tr>
                <th>In the viewer</th>
                <th>What is correlated</th>
                <th>Mask</th>
                <th>Scope</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>RSCC (computed)</td>
                <td>the entry&apos;s 2mFo-DFc map with the model&apos;s simulated density</td>
                <td>the model&apos;s own</td>
                <td>every residue, ligands and waters included</td>
              </tr>
              <tr>
                <td>RSCC vs reference</td>
                <td>the same, for the model and for the reference; the value shown is the difference</td>
                <td>union of the two models&apos; masks</td>
                <td>polymer residues</td>
              </tr>
              <tr>
                <td>RSCC of a locus</td>
                <td>the same, for a user selection of atoms, one value per loaded model</td>
                <td>union of the masks of all loaded models</td>
                <td>the selected atoms, pooled, and residue by residue</td>
              </tr>
              <tr>
                <td>RSCC (stored)</td>
                <td>the validation report&apos;s maps and Fc of that model, as served by RCSB</td>
                <td>the report&apos;s own</td>
                <td>models with stored rows in the catalogue</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          The first three share the simulated density and the map and differ in the mask. The fourth is a different quantity: another
          map (phased by that model), another model density (a real Fc), another mask. It is the right number to quote for one model
          and the wrong one to compare with the others.
        </p>
      </Section>

      <Section id="agreement" title="Agreement with references">
        <div className="docs-tablewrap">
          <table>
            <thead>
              <tr>
                <th>Check</th>
                <th>Entry</th>
                <th>Residues</th>
                <th>r</th>
                <th>Mean difference</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>computed against stored RSCC, deposited model</td>
                <td className="v">4N0X, 1.63 Å</td>
                <td className="v">258</td>
                <td className="v">0.91</td>
                <td className="v">0.016</td>
              </tr>
              <tr>
                <td>computed against stored RSCC, deposited model</td>
                <td className="v">7APT, 1.13 Å</td>
                <td className="v">127</td>
                <td className="v">0.74</td>
                <td className="v">0.040</td>
              </tr>
              <tr>
                <td>hetcif&apos;s gemmi implementation against phenix.real_space_correlation, single-conformer residues</td>
                <td className="v">7A1X, 1.32 Å</td>
                <td className="v">375</td>
                <td className="v">not recorded</td>
                <td className="v">0.003 (s.d. 0.016)</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          The first two rows are the viewer&apos;s computation, deposited models only. <Tag kind="measured" /> Nothing at 2 Å or
          worse, and no check of any kind for qFit or ensemble models, because no reference number exists for them.{" "}
          <Tag kind="gap" /> The third row is the Python implementation in the hetcif repository, which uses a band-limited Fc map and
          agrees with its reference several times more closely (a different reference program, so the two rows are not strictly
          comparable). Most of that gap is the price of the Gaussian stand-in, taken up under weak point 4.
        </p>
      </Section>

      <Section id="weak" title="Weak points">
        <Weak
          id="weak-mask"
          title="1. The mask depends on the model"
          fix={
            <>
              <p>
                Three steps, cheapest first. (a) Show the number of points next to every RSCC, so that a reader sees when two values
                rest on different regions. (b) Adopt one region for all models of an entry: the union of the masks of every model in
                the catalogue for that entry, computed once, so that it stops depending on what is loaded. (c) Stop using a binary
                mask: weight each point by its distance to the nearest atom of any model, as EDIA does, so that the far edge of a
                large mask counts for little. Step (c) also removes most of the sensitivity to the 1.5 Å radius.
              </p>
            </>
          }
        >
          <p>
            A model with more states has atoms in more places, so its mask is larger. A larger mask takes in more of the weak density
            between and around atoms, and the correlation changes for that reason alone. On 4N0X the 67-member ensemble&apos;s mean
            RSCC is 0.016 below the re-refined model&apos;s on own masks and only 0.002 to 0.004 below on a common mask: most of the
            apparent gap was the mask. <Tag kind="measured" />
          </p>
          <Fig id="rscc-masks" label="Figure R2">
            <p>
              One residue, four models, four masks. The dark points are in every model&apos;s mask; the light ones are where a model
              reaches beyond the common core. In the toy the correlation moves in the third decimal with the mask rule, far less than
              on 4N0X: the toy cell is empty around the residue, so the extra points hold neither neighbours nor much noise. The point
              counts are the part that carries over.
            </p>
          </Fig>
        </Weak>

        <Weak
          title="2. Two different unions in two places"
          fix={
            <p>
              One definition of the shared region, used by both. If it is the entry-wide region of 1(b), both numbers agree by
              construction and neither changes when a model is loaded or unloaded.
            </p>
          }
        >
          <p>
            RSCC vs reference scores a pair on the union of the two models&apos; masks. RSCC of a locus scores every loaded model on
            the union of all their masks. The same residue and the same two models therefore get different numbers in the two places,
            and the locus number changes when a third model is loaded. <Tag kind="gap" /> The union was chosen over the intersection
            because it marks a model down for density near the other model&apos;s atoms that it leaves unexplained; that is an
            argument, not a result. <Tag kind="arbitrary" />
          </p>
          <Fig id="rscc-rules" label="Figure R3">
            <p>
              The single conformer as reference and the ensemble as model. On own masks each is scored where its own atoms are. On
              the union, the single conformer is also scored at the second hydroxyl position, where it has nothing, and loses. On the
              union of all four loaded models the numbers move again. With an ensemble in the pair the union on 4N0X is two to nine
              times a single model&apos;s mask (4,400 to 9,200 points against about 1,000 for surface side chains): at that size the
              score describes the neighbourhood more than the residue. <Tag kind="measured" />
            </p>
          </Fig>
        </Weak>

        <Weak
          title="3. The residue is a blunt unit"
          fix={
            <p>
              Score the unit that the heterogeneity has. Today that is a locus drawn by hand. With a hetcif file it is a variable: the
              atoms that move together, over all their states (see <a href="#states">Scoring one state</a>). Without one, a workable
              default is to score side chain and backbone separately for every residue, as validation software already does for RSR.
            </p>
          }
        >
          <p>
            A residue&apos;s score pools all its atoms. When one atom of six is wrong, five atoms that fit well carry the correlation.
            In the toy, the single conformer, which lacks 40% of a hydroxyl, still scores 0.96 as a residue; restricted to the side
            chain it scores 0.92, and the split model is unmoved. The reverse also happens: a network of five residues that switch
            together is one decision scored five times.
          </p>
          <Fig id="rscc-unit" label="Figure R4" />
        </Weak>

        <Weak
          title="4. The model&apos;s density is not an Fc map"
          fix={
            <>
              <p>
                Symmetry mates are the cheap part: the operators are already built for the Q-score and reach the engine; adding the
                mates to the atoms that are splatted (not to the masks) would remove the contact artefact. A real Fc is the larger
                step. Either on a server, where gemmi does it in a few lines (the hetcif repository already has this: band-limited Fc
                on the map&apos;s grid, 0.003 from phenix), or in the browser by Fourier-filtering the simulated density at{" "}
                <M>{tex`d`}</M>, which needs an FFT over the model&apos;s box and no structure-factor file.
              </p>
            </>
          }
        >
          <p>
            Formula R2 has no form factors and no resolution cut, so no series-termination ripples; the blur imitates their combined
            width and nothing else. <Tag kind="arbitrary" /> It has no bulk solvent and no symmetry mates, so residues at lattice
            contacts and on the surface read lower than they should. <Tag kind="gap" /> It is isotropic: anisotropic displacement
            parameters and TLS are ignored. <Tag kind="gap" />
          </p>
          <Fig id="rscc-gaussian" label="Figure R5">
            <p>
              The same atoms as a simulated density and as a proper Fc map. They look alike and correlate 0.99 with each other, and
              the residue&apos;s RSCC is 0.01 lower with the stand-in at 1.5 Å. The chart repeats the comparison at other resolutions
              and for other blur factors: the factor we fitted on two real entries is also the toy&apos;s optimum, and the loss
              against an Fc map grows from 0.006 at 1 Å to about 0.03 at 2.5 to 3 Å. We have never checked a real entry at 2 Å or
              worse.
            </p>
          </Fig>
        </Weak>

        <Weak
          title="5. One map, phased by the deposited model"
          fix={
            <p>
              A map per model. It cannot be made in the browser (it needs structure factors with bulk solvent and scaling for each
              model), so it belongs in the ETL: for every model of an entry, run the same program on the same data and store the map
              coefficients next to the model. The viewer then scores each model against its own map and, for comparison between
              models, against one agreed map.
            </p>
          }
        >
          <p>
            Every model of an entry is scored against the 2mFo-DFc map of the deposited model. The size of the bias toward the
            deposited model is not known in general. <Tag kind="gap" /> One measurement exists. On 7A1X the same qFit model was
            correlated, region by region, with the map made from its own phases and with the deposited one: its correlation is 0.005
            to 0.024 lower against the deposited map (for example 0.974 against 0.950 for the segment 40 to 41), and the ranking of
            states is the same in both.
          </p>
          <Fig id="rscc-phases" label="Figure R6">
            <p>
              Three maps of the toy. In a structure of six atoms a missing 40% of one oxygen hardly disturbs the phases, and 2Fo-Fc
              compensates for most of what is left, so the three maps nearly agree: the second hydroxyl stands at 0.67 of the first
              in the deposited-phase map and 0.69 in the others. Read this figure as the method, not as the size of the effect; the
              7A1X numbers above are the size we know.
            </p>
          </Fig>
        </Weak>

        <Weak
          title="6. Blind to scale, and to what cannot be told from shape"
          fix={
            <p>
              Pair RSCC with a score that keeps the scale. RSR is the classic one, but it needs the map and the model density on a
              common absolute scale, which our sigma-unit map and Gaussian stand-in do not give; with a real Fc map (weak point 4) it
              comes for free. Until then, the ratio of the map&apos;s mean in the mask to the model&apos;s, compared with the same
              ratio for the neighbouring well-ordered residues, is a usable occupancy check.
            </p>
          }
        >
          <p>
            Because scale and offset drop out of formula R1, RSCC does not react when every occupancy in the mask is wrong by the same
            factor. It reacts to occupancies only through the shape they give the density, and to B-factors through the width.
          </p>
          <Fig id="sees" label="Figure R7">
            <p>
              The fitted split model and four spoiled copies of it. Swapping the occupancies or tripling the B-factors changes the
              shape of the density, and RSCC falls. Halving every occupancy changes nothing that RSCC can see. (In the toy it changes
              nothing R-work can see either, because the toy&apos;s overall scale is fitted to this one residue; in a real crystal the
              scale is set by thousands of atoms and R would notice.) The Q-score ignores all three and reacts only when an atom is
              moved off its peak.
            </p>
          </Fig>
        </Weak>

        <Weak
          title="7. States are summed as filed"
          fix={
            <p>
              Read the ensemble files once and write down what they carry: whether members are equally weighted, what the B column
              holds, whether occupancies are 1. If the B column is a whole-molecule TLS term, summing members with it is right. If
              members carry full refined B-factors, the ensemble&apos;s density is smeared twice, and the remedy is to drop B (or keep
              a small floor) when there are many members.
            </p>
          }
        >
          <p>
            Every altloc copy and every ensemble member contributes its atoms at the occupancy and B in the file. For an ensemble this
            assumes that members are equally weighted and that their B-factors describe only what the spread of the members does not.
            We have not checked what the catalogue&apos;s ensemble files carry. <Tag kind="gap" />
          </p>
        </Weak>

        <Weak
          title="8. Nothing guards against rewarding model size"
          fix={
            <p>
              Two partial answers. Read every real-space comparison between models of different size next to their R-free, recomputed
              on one free set (see <a href="/docs/r-factors">R-work and R-free</a>). And score added states one at a time (
              <a href="#states">below</a>): a state that the map does not support on its own exclusive atoms has not earned its
              parameters, however much the mixture&apos;s RSCC improved.
            </p>
          }
        >
          <p>
            Extra conformers, or 67 members, can raise a real-space score without being more right: more adjustable density fits any
            map better. Reciprocal space has R-free for this. A real-space score has no equivalent, because the map itself is built
            from all reflections and from a model. <Tag kind="gap" />
          </p>
        </Weak>

        <Weak
          title="9. Calibrated on two entries"
          fix={
            <p>
              A validation set: a few tens of entries from 1 to 3 Å, each scored by one reference program (phenix real-space
              correlation on a per-model map is the natural choice, since the hetcif implementation already agrees with it), for the
              deposited model and for one qFit model each. The toy in figure R5 says where to expect the stand-in to fail first: at
              low resolution.
            </p>
          }
        >
          <p>
            The blur factor and the mask radius were fitted on 4N0X and 7APT, both better than 1.7 Å, deposited models only, on own
            masks. The radius is reused for shared masks without refitting. <Tag kind="fitted" /> <Tag kind="arbitrary" />
          </p>
        </Weak>

        <Weak
          title="10. Frames and matching"
          fix={<p>Refuse to score, or score with a visible warning, when the frame offset the switchboard already computes exceeds a threshold or when fewer than most residues match.</p>}
        >
          <p>
            A model is assumed to sit in the frame of the map. One filed at another origin or symmetry copy is scored where it is, and
            reads as wrong everywhere. Residues are matched across models by author chain, number and insertion code; a renumbered or
            rechained model silently loses residues. <Tag kind="gap" />
          </p>
        </Weak>
      </Section>

      <Section id="states" title="Scoring one state">
        <p>
          The mixture&apos;s RSCC says whether the states together explain the map. It does not say whether each state is needed. The
          hetcif repository computes two further numbers for that, and the toy reproduces them with hetkit:
        </p>
        <ul>
          <li>
            <b>State alone over the region.</b> Replace the variable&apos;s atoms by one state at occupancy 1, keep the region of the
            mixture, correlate. Scale does not matter, so occupancy 1 is as good as any; what matters is that the other states&apos;
            density is now unexplained.
          </li>
          <li>
            <b>State alone at its exclusive atoms.</b> The same model, scored only around the atoms of that state that are not close
            to an atom of any other state (farther than 0.5 Å in hetcif). This is the sharpest number and the noisiest, because it
            rests on few atoms.
          </li>
          <li>
            <b>Population by least squares</b> (a proposal, computed in the figure, implemented nowhere else). Both numbers above
            are correlations, so neither can say whether a state&apos;s occupancy is right. Fit the map over the region as a constant
            plus a weighted sum of the states&apos; densities, each state drawn alone at occupancy 1, and normalise the weights to
            sum to 1. The weights are the populations the map asks for, on the map&apos;s own scale; a state the map does not need
            gets a weight near zero. This is a local, linear occupancy refinement in real space, and it is the scale-aware companion
            that weak point 6 asks for.
          </li>
        </ul>
        <Fig id="rscc-support" label="Figure R8">
          <p>
            The qFit-style model of the toy and its three conformers, each drawn alone. A and B keep most of the correlation; C,
            which the crystal does not hold, drops to 0.48 at its hydroxyl, and the map there is at 0.07 e/Å³. The fourth fact is the
            per-conformer readout the viewer has today, the mean map value at each conformer&apos;s atoms: it barely separates the
            three, because five of the six atoms of each conformer are backbone copies that sit on the same density. The last is the
            least-squares population: the map asks for 0.61, 0.36 and 0.03 where the file has 0.54, 0.36 and 0.10. The same fit
            stays within about 0.05 of the true populations from 1 to 2.5 Å on the toy; it has not been tried on a real map.
          </p>
        </Fig>
        <p>On 7A1X, with the qFit model, its own map and a band-limited Fc (hetcif repository, 2026-11-09):</p>
        <div className="docs-tablewrap">
          <table>
            <thead>
              <tr>
                <th>Variable</th>
                <th>State</th>
                <th>p</th>
                <th>CC mixture</th>
                <th>CC state alone</th>
                <th>CC exclusive atoms (n)</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Arg102 side chain", "A", "0.759", "0.977", "0.973", "0.981 (1)"],
                ["Arg102 side chain", "B", "0.169", "0.977", "0.832", "0.700 (1)"],
                ["Arg102 side chain", "C", "0.072", "0.977", "0.543", "0.449 (4)"],
                ["segment 97 to 102", "A", "0.481", "0.979", "0.935", "0.855 (4)"],
                ["segment 97 to 102", "D", "0.112", "0.979", "0.867", "0.634 (4)"],
                ["segment 97 to 102", "E", "0.407", "0.979", "0.910", "0.781 (7)"],
                ["Asp119", "B", "0.007", "0.991", "0.783", "0.542 (1)"],
              ].map((row) => (
                <tr key={row[0] + row[1]}>
                  {row.map((cell, i) => (
                    <td key={i} className={i > 1 ? "v" : undefined}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          The mixture beats every state alone, everywhere. The state-alone column ranks the states the way the R-free ladder does, and
          it is far more discriminating than a per-conformer correlation of the mixture&apos;s density, which phenix reports as 0.984,
          0.985 and 0.985 for the three states of Arg102.
        </p>
      </Section>

      <Section id="kinds" title="By model kind">
        <ByKind
          rows={[
            {
              verdict: "ok",
              text: (
                <p>
                  The case the metric was made for and the only one we calibrated. The number is an approximation of the report&apos;s
                  (weak points 4 and 9). For the deposited model the map is its own, so this is also the one kind that is flattered by
                  the map.
                </p>
              ),
            },
            {
              verdict: "ok",
              text: (
                <p>
                  Formula R2 handles altloc copies correctly: each at its occupancy. The mask grows by the volume the second
                  conformer adds, a few percent for one side chain. Comparable with a single conformer on a shared mask.
                </p>
              ),
            },
            {
              verdict: "care",
              text: (
                <p>
                  The density is right for the same reason. Two things differ. Whole-residue copies widen the mask along the whole
                  backbone, so own-mask values are not comparable with a single model&apos;s even for residues whose side chains
                  agree. And the model has conformers whose only evidence is the fit of the mixture: use the state-alone scores
                  before believing a low-occupancy state.
                </p>
              ),
            },
            {
              verdict: "care",
              text: (
                <p>
                  The density is right if members are equally weighted and their B means what we assume (weak point 7). The mask is
                  the trouble: every member contributes, the mask is several times a single model&apos;s, and the own-mask value
                  cannot be set beside any other kind&apos;s. On a shared mask the comparison is fair in principle and the region is
                  undecided in practice. There are no states to score alone; members would have to be clustered into states first.
                </p>
              ),
            },
            {
              verdict: "blind",
              text: (
                <p>
                  A hetcif file gives the value of the model its atoms came from, exactly, whatever its joint says. What it changes
                  is the unit: score a variable (all its atoms over all its states) instead of a residue, and each state alone, as in
                  the section above. Both use the function we already have with a different selection. A table of the file that
                  assigns probability to a world with no density is caught by the state-alone score; a table whose probabilities are
                  merely wrong is not.
                </p>
              ),
            },
          ]}
        />
      </Section>

      <Section id="order" title="Ways out, in order">
        <p>What we would do, cheapest and most useful first.</p>
        <ol>
          <li>Show the point count next to every RSCC, and say which mask it used.</li>
          <li>One shared-mask definition for the pairwise and the locus views.</li>
          <li>Symmetry mates in the simulated density, from the operators the engine already has.</li>
          <li>State-alone and exclusive-atom scores in the viewer, for split, qFit and hetcif models, with the least-squares population beside them once it has been tried on real maps.</li>
          <li>Read the ensemble files and settle how members enter the density.</li>
          <li>An entry-wide scoring region, then soft weights in place of the binary mask.</li>
          <li>A real Fc map and a map per model, computed in the ETL; with them RSR and a validation set.</li>
        </ol>
      </Section>
    </Page>
  );
}
