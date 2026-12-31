import { admin, getUser } from "@/lib/server";
import { createHash } from "crypto";

// Privacy-friendly page-view counter: no cookies, no IP stored. A daily-rotating hash tells visitors apart.
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|headless|lighthouse|monitor|curl|python|go-http/i;

export async function POST(req: Request) {
  const ua = req.headers.get("user-agent") ?? "";
  if (!ua || BOT.test(ua)) return Response.json({ ok: true });
  const b = (await req.json().catch(() => ({}))) as { path?: unknown; ref?: unknown };
  const path = typeof b.path === "string" ? b.path.split("?")[0].slice(0, 200) : "";
  if (!path.startsWith("/") || path.startsWith("/admin") || path.startsWith("/api")) return Response.json({ ok: true });
  let ref = typeof b.ref === "string" ? b.ref.slice(0, 200) : "";
  try { const h = new URL(ref).hostname.replace(/^www\./, ""); ref = h === "nurtche.com" ? "" : h; } catch { ref = ""; }
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  const day = new Date().toISOString().slice(0, 10);
  const visitor = createHash("sha256").update(`${ip}|${ua}|${day}|${process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""}`).digest("hex").slice(0, 20);
  const device = /mobile|android|iphone|ipad/i.test(ua) ? "mobile" : "desktop";
  const user = await getUser(req).catch(() => null);
  await admin.from("page_views").insert({ path, referrer: ref || null, visitor, device, country: req.headers.get("x-vercel-ip-country"), user_id: user?.id ?? null });
  return Response.json({ ok: true });
}
