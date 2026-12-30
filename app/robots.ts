import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/admin", "/dashboard", "/settings", "/messages", "/agency", "/payouts", "/bg-done", "/auth", "/r/", "/art-options", "/banner-options", "/delete-account", "/reset-password", "/forgot-password"],
    }],
    sitemap: "https://nurtche.com/sitemap.xml",
    host: "https://nurtche.com",
  };
}
