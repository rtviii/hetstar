import { Eq, M, Page, Section, Src, Tag, tex } from "@/docs/components";
import Fig from "@/docs/Fig";

const TOC = [
  { id: "five", title: "Five ways to write one crystal down" },
  { id: "single", title: "Single conformer" },
  { id: "split", title: "Deposited, split" },
  { id: "qfit", title: "qFit" },
  { id: "ensemble", title: "Ensemble" },
  { id: "hetcif", title: "hetcif" },
  { id: "common", title: "What they share" },
  { id: "toy", title: "The toy crystal" },
  { id: "hetkit", title: "How hetkit holds a model" },
];

export default function Models() {
  return (
    <Page
      href="/docs/models"
      kicker="hetstar / docs / start here"
      title="Model kinds and the toy"
      lede={
        <>
          The five kinds of model the viewer meets, drawn on one crystal whose content we know, with the density each kind predicts
          written as a formula. The rest of the docs refers back to these five and to this toy.
        </>
      }
      toc={TOC}
    >
      <Section id="five" title="Five ways to write one crystal down">
        <p>
          The toy crystal holds two serines whose hydroxyls face each other. Each hydroxyl sits in one of two rotamers, A or B, and the
          two residues switch together: both in A in 60% of the unit cells, both in B in 40%. One in A with the other in B would put
          the two oxygens 1.9 Å apart, and does not occur. The first box shows this; the other five show the same crystal as each kind
          of model writes it.
        </p>
        <Fig id="kinds" label="Figure M1">
          <p>
            Every model was given its coordinates and had its B-factors and occupancies fitted to the toy data by least squares on the
            working reflections. The single conformer can only widen the hydroxyl&apos;s B. The split model recovers the populations.
            The qFit-style model carries a third conformer, C, that the crystal does not hold, fixed at occupancy 0.10 as a stand-in
            for an over-split residue. The ensemble has 12 members, 7 in A and 5 in B, each a complete copy with its own small
            displacements. The hetcif file has the split model&apos;s atoms, row for row, and one thing more: the statement that the
            two residues are in the same state.
          </p>
        </Fig>
      </Section>

      <Section id="single" title="Single conformer">
        <p>
          One position per atom, an occupancy that is 1 almost everywhere, and a B-factor. Everything the atom does besides sitting at
          its mean position goes into B: thermal vibration, and any discrete heterogeneity the model does not spell out. With{" "}
          <M>{tex`g_B`}</M> the density of one atom smeared by its B-factor,
        </p>
        <Eq n="M1">{tex`\rho_{\text{calc}}(\mathbf{x}) \;=\; \sum_{j} n_j \; g_{B_j}\!\left(\mathbf{x}-\mathbf{x}_j\right)`}</Eq>
        <p>
          Four parameters per atom (three coordinates and B), or nine with anisotropic displacement. In the toy the hydroxyl of the
          single model ends at B = 25 Å² against 9 for the atoms around it: the refinement is telling us the atom is not all there.
          That inflated B is the only trace the missing state leaves in the model.
        </p>
      </Section>

      <Section id="split" title="Deposited, split">
        <p>
          The atoms that differ between conformers are written once per conformer, each copy with an altloc letter and an occupancy;
          the rest of the residue is written once. The occupancies of the copies of one atom are meant to sum to 1 (nothing in the
          format enforces it). With <M>{tex`a`}</M> running over altloc letters and <M>{tex`q_a`}</M> the occupancy of letter{" "}
          <M>{tex`a`}</M> at a residue,
        </p>
        <Eq n="M2">{tex`\rho_{\text{calc}}(\mathbf{x}) \;=\; \sum_{j\,\in\,\text{unsplit}} g_{B_j}(\mathbf{x}-\mathbf{x}_j) \;+\; \sum_{a} q_a \sum_{j\,\in\,a} g_{B_j}(\mathbf{x}-\mathbf{x}_j)`}</Eq>
        <p>
          What the file does not say is how the letters of different residues relate. By convention letter A of one residue goes with
          letter A of its neighbour, but two residues with occupancies 0.6 and 0.7 for their A copies cannot be in the same state all
          the time, and the file is silent on what happens then. In the toy this model fits best of the five: it has exactly the
          freedom the crystal uses.
        </p>
      </Section>

      <Section id="qfit" title="qFit">
        <p>
          The same format as a split deposited model, and the same formula M2, but produced by a procedure and at a different scale.
          qFit samples side-chain and backbone conformations for every residue, picks up to five whose weighted sum explains the local
          density best, and writes each chosen conformer as a complete copy of the residue, backbone included. In one qFit file we
          use in development, 158 of 533 residues are split and 88% of the atoms carry an altloc letter. Three things follow for the
          metrics.
        </p>
        <ul>
          <li>
            A split residue has near-coincident backbone copies. They add little to the density and a lot to the atom count, and any
            score that averages over a conformer&apos;s atoms is dominated by them (the per-conformer support on the{" "}
            <a href="/docs/rscc#states">RSCC page</a> shows this).
          </li>
          <li>
            Low-occupancy conformers exist that the density barely supports. On 7A1X the qFit model has a conformer of Arg102 at
            occupancy 0.072 that correlates 0.54 with the map when drawn alone, and one of Asp119 at 0.007.
          </li>
          <li>
            The parameter count is several times a single model&apos;s, so a fit to the working data improves for that reason alone,
            and the free set is the only check. See the finding on the free set on the <a href="/docs/r-factors#weak-free">R-factor page</a>.
          </li>
        </ul>
      </Section>

      <Section id="ensemble" title="Ensemble">
        <p>
          <M>{tex`N`}</M> complete copies of the molecule, each written as a MODEL with every atom at occupancy 1. The prediction is
          the plain average of the members:
        </p>
        <Eq n="M3">{tex`\rho_{\text{calc}}(\mathbf{x}) \;=\; \frac{1}{N}\sum_{m=1}^{N}\;\sum_{j} g_{B_{mj}}\!\left(\mathbf{x}-\mathbf{x}_{mj}\right)`}</Eq>
        <p>
          In ensemble refinement as phenix does it (Burnley et al. 2012), the members are snapshots of a restrained molecular-dynamics
          run whose time average is fitted to the data, and the B-factor left on each atom is the part of the disorder assigned to a
          rigid-body (TLS) motion of the whole molecule; local disorder is carried by the spread of the members. We have not checked
          that the ensemble files in the catalogue follow this (equal weights, B meaning the TLS part). <Tag kind="gap" /> The 4N0X
          ensemble has 67 members.
        </p>
        <p>
          An ensemble is the one kind besides hetcif that can express which states occur together: within a member, the two serines
          of the toy are always in the same state. It pays for it with a parameter count two orders of magnitude above a single
          model&apos;s, and its heterogeneity comes as a cloud, not as named states: there is no &quot;state B&quot; in the file,
          only members that happen to be near it.
        </p>
      </Section>

      <Section id="hetcif" title="hetcif">
        <p>
          A hetcif file is an mmCIF file whose ATOM_SITE is untouched, with eight added categories that say what the altloc letters
          cannot: which atoms move together (a <b>variable</b>, which can span a segment of several residues), which alternatives each
          variable has (its <b>states</b>, with probabilities), and how variables depend on one another (<b>conditional tables</b>,
          from which a joint distribution over all variables follows). One assignment of a state to every variable is a{" "}
          <b>world</b>: a complete, single-conformer structure that some unit cell could contain.
        </p>
        <Eq n="M4">{tex`\rho_{\text{calc}}(\mathbf{x}) \;=\; \sum_{w} P(w)\,\rho_w(\mathbf{x}) \;=\; \sum_{v}\sum_{s\,\in\,v} p_{v}(s)\;\rho_{v,s}(\mathbf{x}) \;+\; \rho_{\text{fixed}}(\mathbf{x})`}</Eq>
        <p>
          The first form is the average over worlds; the second says that this average needs only the marginal probability{" "}
          <M>{tex`p_v(s)`}</M> of each state of each variable, which is the occupancy already in ATOM_SITE. This is why a hetcif file
          and the model it was made from give the same R-factors and the same RSCC to the last digit (verified on 7A1X: 0.1131 and
          0.1105 for both), and why the joint has to be supported by something other than these metrics.
        </p>
      </Section>

      <Section id="common" title="What they share">
        <p>
          Formulas M1 to M4 are one formula. Each kind describes a set of states <M>{tex`s`}</M> with weights <M>{tex`w_s`}</M> that
          sum to 1, and predicts the weighted sum of their densities:
        </p>
        <Eq n="M5">{tex`\rho_{\text{calc}}(\mathbf{x}) \;=\; \sum_{s} w_s\,\rho_s(\mathbf{x})`}</Eq>
        <p>
          A single conformer has one state. A split or qFit model has, at each residue, its altloc copies weighted by occupancy. An
          ensemble has its members, equally weighted. A hetcif file has its worlds, weighted by the joint. The kinds differ in three
          ways that the metrics feel:
        </p>
        <ul>
          <li>
            <b>where the weights live</b>: on atoms (occupancy), on whole copies of the molecule (1/N), or on worlds;
          </li>
          <li>
            <b>how much of the disorder is in B and how much in the states</b>: almost all in B for a single conformer, almost none for
            an ensemble;
          </li>
          <li>
            <b>how much space the model&apos;s atoms cover</b>, which sets the region a real-space score is taken over.
          </li>
        </ul>
        <p>
          The viewer&apos;s motion metrics put the second point on one scale (motion from B, motion across states, and their sum). The
          data metrics of these docs have to deal with the first and the third.
        </p>
      </Section>

      <Section id="toy" title="The toy crystal">
        <p>What the figures compute on, so that their numbers can be read for what they are.</p>
        <ul>
          <li>
            <b>Molecule.</b> A serine built from ideal bond lengths and angles, in a frame where CB and the two hydroxyl positions lie
            in the plane of the screen and the backbone is behind it. The second serine is the first turned by 180° about the viewing
            axis. Hydroxyls are 3.0 Å apart when the residues are in the same state and 1.9 Å apart otherwise. Figures on one residue
            use a crystal with one serine; figures on the joint use the pair.
          </li>
          <li>
            <b>Truth.</b> State A at chi1 = +60° with population 0.6, state B at −60° with 0.4. Each state is an arc, not a point:
            three hydroxyl positions at −15°, 0 and +15° around the rotamer, weighted 1:2:1, each with B = 10 Å². No model with one
            isotropic atom per state can be exactly right.
          </li>
          <li>
            <b>Cell and data.</b> P1, 12 × 18 × 11 Å, orthogonal. Structure factors by direct summation with Cromer-Mann form factors
            to 1.5 Å (1,465 unique reflections), Gaussian noise on the amplitudes with a standard deviation of 8% of the mean
            amplitude, one tenth of the reflections held out as a free set.
          </li>
          <li>
            <b>Models.</b> Coordinates are given. B-factors and occupancies (two to four numbers per model) are fitted to the working
            amplitudes by least squares with one overall scale. Nothing can be overfitted with so few parameters, so R-work and
            R-free of a toy model differ by sampling only.
          </li>
          <li>
            <b>Maps.</b> The &quot;map&quot; of a figure is 2Fo − Fc with the phases of the single-conformer model, which plays the
            deposited model: that is the situation in the viewer. No figure-of-merit weighting. Surfaces are contoured at 0.6 e/Å³,
            about where a 1.5 sigma contour sits in a protein crystal at this resolution.
          </li>
          <li>
            <b>What the toy lacks.</b> Bulk solvent, symmetry mates, anisotropy, neighbours. The cell is mostly empty, so a map&apos;s
            sigma is small and values quoted in sigma are large; absolute scores are higher than on real entries; and effects that
            come from a crowded environment (a larger mask reaching into neighbouring residues) are muted.
          </li>
        </ul>
        <p>
          Code: <Src>app/src/docs/toy</Src> (<Src>serine.ts</Src>, <Src>crystal.ts</Src>, <Src>lab.ts</Src>) and{" "}
          <Src>app/src/docs/figures</Src>. The figures call hetkit&apos;s <Src>realSpaceCorrelationJoint</Src>,{" "}
          <Src>realSpaceCorrelationOfSelection</Src>, <Src>qScore</Src>, <Src>mapValueTracks</Src>, <Src>mapSupportDelta</Src> and{" "}
          <Src>conformerSupport</Src> on the toy models; where a figure draws the lattice points a residue was scored over, the points
          are rebuilt by the rules of <Src>rscc.ts</Src>, and the correlation over the rebuilt points equals hetkit&apos;s to six
          decimals.
        </p>
      </Section>

      <Section id="hetkit" title="How hetkit holds a model">
        <p>
          Every metric takes a model as its <b>coordinate frames</b>: a list of atom tables. A single, split or qFit model is one
          table, and its altloc copies are rows of that table with their occupancies. An ensemble is one table per member (the engine
          passes the members when there are two or more). So formula M5 is computed as &quot;every row of every frame contributes at
          its occupancy&quot;, and for an ensemble the 1/N is left out, which a correlation does not notice.
        </p>
        <p>
          A hetcif file reaches the metrics as the one table of its ATOM_SITE: the registry knows nothing of variables or worlds.
          Scoring a variable or a state means building the selection or the single-state table first and handing that in, which is
          what <a href="/docs/rscc#states">figure R8</a> does.
        </p>
      </Section>
    </Page>
  );
}
