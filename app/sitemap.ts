import type { MetadataRoute } from "next";

const BASE = "https://nurtche.com";
const pages: [string, number, MetadataRoute.Sitemap[number]["changeFrequency"]][] = [
  ["/", 1, "weekly"],
  ["/providers", 0.9, "daily"],
  ["/become-caregiver", 0.8, "monthly"],
  ["/about", 0.6, "monthly"],
  ["/faq", 0.6, "monthly"],
  ["/contact", 0.5, "monthly"],
  ["/get-the-app", 0.5, "monthly"],
  ["/privacy", 0.3, "yearly"],
  ["/terms", 0.3, "yearly"],
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return pages.map(([p, priority, changeFrequency]) => ({ url: `${BASE}${p === "/" ? "" : p}`, lastModified: now, changeFrequency, priority }));
}
