import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Find care in New York City: senior assistance, babysitting, pet sitting, housekeeping",
  description: "Browse background-checked neighbours in New York City for senior assistance, babysitting, pet sitting and housekeeping. See prices, reviews and availability, then book.",
  alternates: { canonical: "/providers" },
};

export default function Layout({ children }: { children: React.ReactNode }) { return children; }
