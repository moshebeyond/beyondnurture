import zipcodes from "zipcodes";
import { admin } from "@/lib/server";

export type OpenReq = {
  id: string; seeker_id: string; mode: "book" | "ask"; service: string; starts_at: string; hours: number; head_count: number;
  notes: string | null; address_id: string | null; payment_method_id: string | null; zip: string | null; radius_miles: number;
  max_rate: number | null; min_rating: number | null; language: string | null; status: string; filled_by: string | null; booking_id: string | null;
  matched_count: number; created_at: string; expires_at: string;
};
export type Match = { providerId: string; listingId: string; name: string; rate: number; total: number; miles: number | null };

const toRad = (d: number) => (d * Math.PI) / 180;
function miles(a: [number, number], b: [number, number]) {
  const dLat = toRad(b[0] - a[0]), dLng = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}

type Prov = { id: string; display_name: string | null; lat: number | null; lng: number | null; travel_radius_miles: number | null; min_notice_hours: number | null; languages: string[] | null };
type Listing = { id: string; provider_id: string; hourly_rate: number | null; travel_radius_miles: number | null; min_hours: number | null; max_count: number | null; extra_rate: number | null; included_count: number | null; min_notice_hours: number | null };

// The caregivers whose opted-in listings fit what the seeker asked for. Used to send the alerts and to check who may accept or reply.
export async function matchCaregivers(r: OpenReq, onlyProvider?: string): Promise<Match[]> {
  let pq = admin.from("provider_profiles").select("id, display_name, lat, lng, travel_radius_miles, min_notice_hours, languages").eq("status", "approved").eq("open_optin", true).is("agency_id", null).neq("id", r.seeker_id);
  if (onlyProvider) pq = pq.eq("id", onlyProvider);
  const { data: provs } = await pq;
  const ps = (provs ?? []) as Prov[];
  if (!ps.length) return [];
  const ids = ps.map((p) => p.id);
  const [{ data: ls }, { data: st }, { data: bl }] = await Promise.all([
    admin.from("provider_listings").select("id, provider_id, hourly_rate, travel_radius_miles, min_hours, max_count, extra_rate, included_count, min_notice_hours").eq("service", r.service).in("provider_id", ids),
    admin.from("provider_stats").select("provider_id, avg_rating, review_count").in("provider_id", ids),
    admin.from("user_blocks").select("blocker_id, blocked_id").or(`blocker_id.eq.${r.seeker_id},blocked_id.eq.${r.seeker_id}`),
  ]);
  const blocked = new Set((bl ?? []).flatMap((b) => [b.blocker_id as string, b.blocked_id as string]));
  const rating = new Map((st ?? []).map((s) => [s.provider_id as string, s.review_count && s.avg_rating != null ? Number(s.avg_rating) : null]));
  const z = r.zip && /^\d{5}$/.test(r.zip) ? zipcodes.lookup(r.zip) : undefined;
  const at: [number, number] | null = z ? [z.latitude, z.longitude] : null;
  const hoursAhead = (new Date(r.starts_at).getTime() - Date.now()) / 3600_000;
  const out: Match[] = [];
  for (const p of ps) {
    if (blocked.has(p.id)) continue;
    if (r.min_rating != null && !((rating.get(p.id) ?? 0) >= r.min_rating)) continue;
    if (r.language && !(p.languages ?? []).some((l) => l.toLowerCase() === r.language!.toLowerCase())) continue;
    const dist = at && p.lat != null && p.lng != null ? miles(at, [p.lat, p.lng]) : null;
    let best: Match | null = null;
    for (const l of (ls ?? []) as Listing[]) {
      if (l.provider_id !== p.id) continue;
      const rate0 = Number(l.hourly_rate ?? 0);
      if (!(rate0 > 0)) continue;
      const incl = Math.max(1, l.included_count ?? 1), extra = Number(l.extra_rate ?? 0);
      const cap = l.max_count ?? (extra > 0 ? 10 : incl);
      if (r.head_count > cap) continue;
      const rate = rate0 + Math.max(0, r.head_count - incl) * extra;
      if (r.max_rate != null && rate > r.max_rate) continue;
      if (l.min_hours != null && r.hours < Number(l.min_hours)) continue;
      if (hoursAhead < Number(l.min_notice_hours ?? p.min_notice_hours ?? 0)) continue;
      const reach = Math.min(r.radius_miles, l.travel_radius_miles ?? p.travel_radius_miles ?? r.radius_miles);
      if (dist != null && dist > reach) continue;
      if (!best || rate < best.rate) best = { providerId: p.id, listingId: l.id, name: p.display_name ?? "Caregiver", rate, total: Math.round(rate * r.hours * 100) / 100, miles: dist == null ? null : Math.round(dist * 10) / 10 };
    }
    if (best) out.push(best);
  }
  return out;
}
