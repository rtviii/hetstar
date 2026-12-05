"use client";
import { usePathname } from "next/navigation";

// The dev app's own strip above the viewer: its pages and the docs. It belongs to this app,
// not to the viewer package, so a host that mounts HetstarViewer never sees it.
const LINKS = [
  { href: "/", label: "viewer" },
  { href: "/switchboard", label: "switchboard" },
  { href: "/hetcif", label: "hetcif" },
  { href: "/docs", label: "docs" },
];

export default function DevBar() {
  const pathname = usePathname();
  // the docs are several pages under one link
  const current = (href: string) => (href === "/docs" ? pathname.startsWith("/docs") : pathname === href);
  return (
    <nav className="devbar" aria-label="hetstar dev pages">
      <span className="devbar-name">hetstar</span>
      {LINKS.map((link) => (
        <a key={link.href} href={link.href} aria-current={current(link.href) ? "page" : undefined}>
          {link.label}
        </a>
      ))}
    </nav>
  );
}
