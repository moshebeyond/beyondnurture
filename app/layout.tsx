import type { Metadata } from "next";
import { Fraunces, Public_Sans } from "next/font/google";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  weight: ["500", "600"],
});

const publicSans = Public_Sans({
  subsets: ["latin"],
  variable: "--font-public",
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Beyond Nurture – trusted care, close to home",
  description:
    "Book verified neighbours for pet care, house care, child care and elderly care.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${fraunces.variable} ${publicSans.variable}`}>
      <body
        style={{
          fontFamily: "var(--font-public), system-ui, sans-serif",
          background: "#E9F6EE",
          color: "#10331F",
        }}
      >
        {children}
      </body>
    </html>
  );
}
