// The pages of the docs, in reading order. The sidebar and the "next page" links read this.

export interface DocsPage {
  href: string;
  title: string;
  /** one line under the title in the sidebar */
  about: string;
  group: "start" | "implemented" | "ahead";
}

export const DOCS_PAGES: DocsPage[] = [
  { href: "/docs", title: "Overview", about: "what is implemented, what holds for which model", group: "start" },
  { href: "/docs/models", title: "Model kinds and the toy", about: "five ways to write one crystal down", group: "start" },
  { href: "/docs/rscc", title: "RSCC", about: "real-space correlation, computed and stored", group: "implemented" },
  { href: "/docs/qscore", title: "Q-score", about: "MapQ's score on crystallographic maps", group: "implemented" },
  { href: "/docs/r-factors", title: "R-work and R-free", about: "stored, recomputed in hetcif", group: "implemented" },
  { href: "/docs/difference-density", title: "Difference density", about: "Fo-Fc at the atoms, density support", group: "implemented" },
  { href: "/docs/theory", title: "Theory", about: "from one sentence to the formal statement", group: "ahead" },
  { href: "/docs/candidates", title: "Metrics to add", about: "RSR, RSZD, EDIA, CC-free, per-state support", group: "ahead" },
  { href: "/docs/decisions", title: "Open decisions", about: "what we owe, and every constant", group: "ahead" },
];

export const DOCS_GROUPS: { id: DocsPage["group"]; title: string }[] = [
  { id: "start", title: "Start here" },
  { id: "implemented", title: "Implemented" },
  { id: "ahead", title: "For the formal work" },
];
