import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact Nurtche",
  description: "Questions about Nurtche? Contact our team at hello@nurtche.com.",
  alternates: { canonical: "/contact" },
};

export default function Layout({ children }: { children: React.ReactNode }) { return children; }
