import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Graph Visualizer",
  description:
    "Paste an edge list like [[1,2,2],[1,3,4]] to visualize weighted or unweighted graphs.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
