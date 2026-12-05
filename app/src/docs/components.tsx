import katex from "katex";
import type { ReactNode } from "react";
import { DOCS_PAGES } from "./nav";

// The few building blocks of a docs page. All of them render on the server; formulas are
// typeset there by KaTeX, so a page ships no formula code.

/** write TeX without doubling backslashes: tex`\rho(x)` */
export const tex = String.raw;

/** an inline formula */
export function M({ children }: { children: string }) {
  return <span className="docs-math" dangerouslySetInnerHTML={{ __html: katex.renderToString(children, { throwOnError: false }) }} />;
}

/** a displayed formula, optionally numbered */
export function Eq({ children, n }: { children: string; n?: string }) {
  return (
    <div className="docs-eq">
      <div dangerouslySetInnerHTML={{ __html: katex.renderToString(children, { displayMode: true, throwOnError: false }) }} />
      {n && <span className="docs-eq-n">({n})</span>}
    </div>
  );
}

export interface TocEntry {
  id: string;
  title: string;
}

export function Page({
  href,
  kicker,
  title,
  lede,
  toc,
  children,
}: {
  /** this page's address, to find its neighbours */
  href: string;
  kicker: string;
  title: string;
  lede: ReactNode;
  toc: TocEntry[];
  children: ReactNode;
}) {
  const index = DOCS_PAGES.findIndex((page) => page.href === href);
  const previous = index > 0 ? DOCS_PAGES[index - 1] : null;
  const next = index >= 0 && index < DOCS_PAGES.length - 1 ? DOCS_PAGES[index + 1] : null;
  return (
    <article className="docs-page">
      <div className="docs-label">{kicker}</div>
      <h1>{title}</h1>
      <p className="docs-lede">{lede}</p>
      <ol className="docs-toc">
        {toc.map((entry) => (
          <li key={entry.id}>
            <a href={`#${entry.id}`}>{entry.title}</a>
          </li>
        ))}
      </ol>
      {children}
      <footer className="docs-pager">
        {previous ? <a href={previous.href}>Back: {previous.title}</a> : <span />}
        {next ? <a href={next.href}>Next: {next.title}</a> : <span />}
      </footer>
    </article>
  );
}

export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="docs-section">
      <h2>
        <a href={`#${id}`}>{title}</a>
      </h2>
      <div className="docs-body">{children}</div>
    </section>
  );
}

type TagKind = "measured" | "fitted" | "copied" | "arbitrary" | "gap";

const TAG_TEXT: Record<TagKind, string> = {
  measured: "measured",
  fitted: "fitted",
  copied: "copied",
  arbitrary: "arbitrary",
  gap: "known gap",
};

/** where a choice or a number came from; the legend is on the overview page */
export function Tag({ kind }: { kind: TagKind }) {
  return <span className={`docs-tag docs-tag-${kind}`}>{TAG_TEXT[kind]}</span>;
}

/** One weak point: what is wrong, and (when we have one) the way out. */
export function Weak({ id, title, fix, children }: { id?: string; title: string; fix?: ReactNode; children: ReactNode }) {
  return (
    <div className="docs-weak" id={id}>
      <h3>{title}</h3>
      {children}
      {fix && (
        <div className="docs-fix">
          <span className="docs-label">way out</span>
          <div>{fix}</div>
        </div>
      )}
    </div>
  );
}

export type Verdict = "ok" | "care" | "rule" | "blind" | "none";

const VERDICT_TEXT: Record<Verdict, string> = {
  ok: "as is",
  care: "with care",
  rule: "needs a rule",
  blind: "blind",
  none: "does not apply",
};

export function VerdictMark({ verdict, children }: { verdict: Verdict; children?: ReactNode }) {
  return (
    <span className={`docs-verdict docs-verdict-${verdict}`}>
      <b>{VERDICT_TEXT[verdict]}</b>
      {children && <span>{children}</span>}
    </span>
  );
}

export const KIND_NAMES = ["Single conformer", "Deposited, split", "qFit", "Ensemble", "hetcif"] as const;

/** A metric read for each of the five model kinds, one row per kind. */
export function ByKind({ rows }: { rows: { verdict: Verdict; text: ReactNode }[] }) {
  return (
    <div className="docs-bykind">
      {rows.map((row, i) => (
        <div key={KIND_NAMES[i]}>
          <div className="docs-bykind-kind">
            <b>{KIND_NAMES[i]}</b>
            <VerdictMark verdict={row.verdict} />
          </div>
          <div>{row.text}</div>
        </div>
      ))}
    </div>
  );
}

/** a source file or a function, as the reader would search for it */
export function Src({ children }: { children: ReactNode }) {
  return <code className="docs-src">{children}</code>;
}
