import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TokenForge",
  description: "TokenForge — multi-agent real-world-asset tokenization workflow",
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
