"use client";
import { usePathname } from "next/navigation";
import { DOCS_GROUPS, DOCS_PAGES } from "@/docs/nav";

// The docs sidebar: every page, grouped, the current one marked.
export default function DocsNav() {
  const pathname = usePathname();
  return (
    <nav className="docs-nav" aria-label="docs pages">
      {DOCS_GROUPS.map((group) => (
        <div key={group.id} className="docs-nav-group">
          <div className="docs-label">{group.title}</div>
          {DOCS_PAGES.filter((page) => page.group === group.id).map((page) => (
            <a key={page.href} href={page.href} aria-current={pathname === page.href ? "page" : undefined}>
              <b>{page.title}</b>
              <span>{page.about}</span>
            </a>
          ))}
        </div>
      ))}
      <div className="docs-nav-group">
        <div className="docs-label">Earlier</div>
        <a href="/docs/metrics-2026-11-20.html">
          <b>Notes of 2026-11-20</b>
          <span>the page these replace</span>
        </a>
      </div>
    </nav>
  );
}
