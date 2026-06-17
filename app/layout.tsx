import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RWA Tokenization Workflow",
  description: "Control dashboard for the multi-agent RWA tokenization pipeline",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="font-sans">{children}</body>
    </html>
  );
}
