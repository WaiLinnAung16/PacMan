import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pac-Man Challenge",
  description: "Responsive Pac-Man built with Next.js 16 and React 19.",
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
