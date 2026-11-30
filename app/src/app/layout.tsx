import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import "molstar/build/viewer/molstar.css";
import "@dynamic-pdb/hetstar/styles.css";
import "./globals.css";
import DevBar from "./DevBar";

// IBM Plex: Plex Sans for UI text, Plex Mono for residue labels and numeric readouts. The
// viewer reads these through --font-plex-sans / --font-plex-mono and falls back to system fonts.
const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-plex-sans",
});
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
});

export const metadata: Metadata = {
  title: "hetstar",
  description: "Dynamic PDB heterogeneity viewer",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${plexSans.variable} ${plexMono.variable}`}>
        <DevBar />
        {children}
      </body>
    </html>
  );
}
