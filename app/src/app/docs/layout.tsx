import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import "./docs.css";
import DocsNav from "./DocsNav";

export const metadata: Metadata = {
  title: "hetstar docs: fit-to-data metrics across model kinds",
};

// The docs of the dev app: a sidebar of pages and a column of prose and figures. They belong
// to this app, like the DevBar; the viewer package knows nothing of them.
export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="docs">
      <DocsNav />
      <main className="docs-main">{children}</main>
    </div>
  );
}
