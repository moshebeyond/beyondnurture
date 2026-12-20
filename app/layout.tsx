import type { Metadata } from "next";
import { Suspense } from "react";
import { DM_Serif_Display, DM_Sans } from "next/font/google";
import "./globals.css";
import SiteFooter from "./SiteFooter";
import LastPage from "./LastPage";

const displayFont = DM_Serif_Display({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["400"],
});

const bodyFont = DM_Sans({
  subsets: ["latin"],
  variable: "--font-body",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Nurtche – trusted care, close to home",
  description:
    "Book verified neighbours for pet sitting, housekeeping, babysitting and senior assistance.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
  appleWebApp: { capable: true, title: "Nurtche", statusBarStyle: "default" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${displayFont.variable} ${bodyFont.variable}`}>
      <body
        style={{
          fontFamily: "var(--font-body), system-ui, sans-serif",
          background: "#FBF8F2",
          color: "#26332B",
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>{children}</div>
        <Suspense fallback={null}><LastPage /></Suspense>
        <Suspense fallback={null}><SiteFooter /></Suspense>
      </body>
    </html>
  );
}
