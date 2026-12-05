// The toy molecule of the docs figures: a serine whose hydroxyl sits in one of two chi1
// rotamers. Built from ideal bond lengths and angles, then put in a frame chosen for
// drawing: CB and the two OG positions lie in the plane z = 0, state A on the left (-x),
// state B on the right (+x), the side chain pointing up (+y) and the backbone behind the
// plane (z < 0). A second serine is the first turned by 180 degrees about the z axis through
// the origin, so the two hydroxyls face each other: 3.0 A apart when both residues are in
// the same state (a hydrogen bond), 1.9 A apart when they are in different states (a clash).

export type Vec = [number, number, number];

export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: Vec, s: number): Vec => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a: Vec): number => Math.sqrt(dot(a, a));
export const unit = (a: Vec): Vec => scale(a, 1 / length(a));
export const distance = (a: Vec, b: Vec): number => length(sub(a, b));

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** The point d with |cd| = bond, angle(b, c, d) = angle and torsion(a, b, c, d) = torsion. */
function place(a: Vec, b: Vec, c: Vec, bond: number, angle: number, torsion: number): Vec {
  const bc = unit(sub(c, b));
  const n = unit(cross(sub(b, a), bc));
  const m = cross(n, bc);
  const theta = radians(angle);
  const phi = radians(torsion);
  return add(
    c,
    add(
      scale(bc, -bond * Math.cos(theta)),
      add(scale(m, bond * Math.sin(theta) * Math.cos(phi)), scale(n, bond * Math.sin(theta) * Math.sin(phi))),
    ),
  );
}

/** chi1 of the two states the toy crystal holds, of the third staggered rotamer (which it
 * does not hold), and the half-width of the arc each state is smeared over. */
export const CHI_A = 60;
export const CHI_B = -60;
export const CHI_C = 180;
export const ARC = 15;

/** hydroxyl to hydroxyl across the pair, in A: same state, and different states */
export const SAME_STATE_DISTANCE = 3.0;
export const MIXED_STATE_DISTANCE = 1.9;

export const CORE_ATOMS = ["N", "CA", "C", "O", "CB"] as const;
export type AtomName = (typeof CORE_ATOMS)[number] | "OG";

export const ELEMENT_OF: Record<AtomName, "C" | "N" | "O"> = { N: "N", CA: "C", C: "C", O: "O", CB: "C", OG: "O" };

export const BONDS: [AtomName, AtomName][] = [
  ["N", "CA"],
  ["CA", "C"],
  ["C", "O"],
  ["CA", "CB"],
  ["CB", "OG"],
];

interface LocalSerine {
  core: Record<(typeof CORE_ATOMS)[number], Vec>;
  og: (chi1: number) => Vec;
}

function localSerine(): LocalSerine {
  const N: Vec = [0, 0, 0];
  const CA: Vec = [1.458, 0, 0];
  const C = place([0, 1, 0], N, CA, 1.525, 111.0, 180);
  const O = place(N, CA, C, 1.231, 120.5, -40);
  // the L amino acid: (N - CA) . ((C - CA) x (CB - CA)) is positive
  const handed = (cb: Vec) => dot(sub(N, CA), cross(sub(C, CA), sub(cb, CA)));
  let CB = place(C, N, CA, 1.53, 110.5, 122.6);
  if (handed(CB) < 0) CB = place(C, N, CA, 1.53, 110.5, -122.6);
  return { core: { N, CA, C, O, CB }, og: (chi1) => place(N, CA, CB, 1.417, 111.1, chi1) };
}

export interface Serine {
  /** positions of N, CA, C, O, CB */
  core: Record<(typeof CORE_ATOMS)[number], Vec>;
  /** position of OG at a chi1 angle in degrees */
  og: (chi1: number) => Vec;
}

function drawingFrame(): { first: Serine; second: Serine } {
  const local = localSerine();
  const a = local.og(CHI_A);
  const b = local.og(CHI_B);
  const mid = scale(add(a, b), 0.5);
  let x = unit(sub(b, a));
  const y = unit(sub(mid, local.core.CB));
  let z = cross(x, y);
  // backbone behind the drawing plane; a flip of z needs a flip of x to stay right-handed
  if (dot(sub(local.core.CA, local.core.CB), z) > 0) {
    x = scale(x, -1);
    z = scale(z, -1);
  }
  // the origin lies beyond the hydroxyls so that the 180 degree copy gives the two distances
  const half = distance(a, b) / 2;
  const lift = MIXED_STATE_DISTANCE / 2;
  if (Math.abs(Math.sqrt(lift * lift + half * half) * 2 - SAME_STATE_DISTANCE) > 0.15) {
    throw new Error("toy serine: the pair distances no longer fit the rotamer geometry");
  }
  const origin = add(mid, scale(y, lift));
  const toFrame = (p: Vec): Vec => {
    const r = sub(p, origin);
    return [dot(r, x), dot(r, y), dot(r, z)];
  };
  const turned = (p: Vec): Vec => [-p[0], -p[1], p[2]];
  const core = Object.fromEntries(CORE_ATOMS.map((name) => [name, toFrame(local.core[name])])) as Serine["core"];
  const coreTurned = Object.fromEntries(CORE_ATOMS.map((name) => [name, turned(core[name])])) as Serine["core"];
  return {
    first: { core, og: (chi1) => toFrame(local.og(chi1)) },
    second: { core: coreTurned, og: (chi1) => turned(toFrame(local.og(chi1))) },
  };
}

const frame = drawingFrame();

/** residue 1 and residue 2 of the toy, in the drawing frame */
export const SERINES: readonly [Serine, Serine] = [frame.first, frame.second];
