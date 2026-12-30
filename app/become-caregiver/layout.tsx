import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Become a caregiver: earn money caring for neighbours in NYC",
  description: "Set your own rates and hours. Offer senior assistance, babysitting, pet sitting or housekeeping in New York City and get paid reliably through Nurtche.",
  alternates: { canonical: "/become-caregiver" },
};

export default function Layout({ children }: { children: React.ReactNode }) { return children; }
