import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SAP AI Solution Matcher PoC",
  description:
    "Voice-and-avatar proof of concept for matching customer business use cases against SAP AI catalog solutions with OpenAI.",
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
