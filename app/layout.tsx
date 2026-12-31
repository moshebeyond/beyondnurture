import type { Metadata } from "next";
import { Suspense } from "react";
import { DM_Serif_Display, DM_Sans } from "next/font/google";
import "./globals.css";
import SiteFooter from "./SiteFooter";
import LastPage from "./LastPage";
import Track from "./Track";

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

const SITE = "https://nurtche.com";
const DESC = "Find and book trusted, background-checked neighbours in New York City for senior assistance, babysitting, pet sitting and housekeeping.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Nurtche: care, close to home in New York City", template: "%s | Nurtche" },
  description: DESC,
  applicationName: "Nurtche",
  keywords: ["babysitter NYC", "pet sitter NYC", "senior care New York City", "home care New York", "housekeeping NYC", "background-checked caregivers", "Nurtche"],
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: "Nurtche", url: SITE, title: "Nurtche: care, close to home in New York City", description: DESC, locale: "en_US" },
  twitter: { card: "summary_large_image", title: "Nurtche: care, close to home in New York City", description: DESC },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
  appleWebApp: { capable: true, title: "Nurtche", statusBarStyle: "default" },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION } : undefined,
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": `${SITE}/#org`, name: "Nurtche", legalName: "Nurtche Inc", url: SITE, logo: `${SITE}/logo.png`, email: "hello@nurtche.com", telephone: "+1-347-447-0842", address: { "@type": "PostalAddress", streetAddress: "193 Bates Dr", addressLocality: "Monsey", addressRegion: "NY", postalCode: "10952", addressCountry: "US" } },
    { "@type": "WebSite", "@id": `${SITE}/#site`, url: SITE, name: "Nurtche", publisher: { "@id": `${SITE}/#org` }, inLanguage: "en-US" },
    { "@type": "Service", name: "Nurtche care marketplace", provider: { "@id": `${SITE}/#org` }, areaServed: { "@type": "City", name: "New York City" }, serviceType: ["Senior assistance", "Babysitting", "Pet sitting", "Housekeeping"], description: DESC },
  ],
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
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>{children}</div>
        <Suspense fallback={null}><LastPage /></Suspense>
        <Suspense fallback={null}><Track /></Suspense>
        <Suspense fallback={null}><SiteFooter /></Suspense>
      </body>
    </html>
  );
}
