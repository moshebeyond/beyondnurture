// Only allow redirects to paths on this site (blocks "https://evil.com" and "//evil.com").
export function safeNext(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return null;
  if (raw.startsWith("/login") || raw.startsWith("/signup")) return null;
  return raw;
}

// Client-side: send a signed-out visitor to log in, then come back to this exact page.
export function loginHref(): string {
  if (typeof window === "undefined") return "/login";
  const here = window.location.pathname + window.location.search;
  return safeNext(here) ? `/login?next=${encodeURIComponent(here)}` : "/login";
}
