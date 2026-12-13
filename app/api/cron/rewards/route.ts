import { admin } from "@/lib/server";
import { computeMonth } from "@/lib/rewards";

// Runs on the 5th. Locks in last month's cashback for every caregiver who earned a tier.
export async function GET() {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const { data } = await admin.from("bookings").select("provider_id").eq("status", "completed").in("payment_status", ["paid", "released"]).gte("starts_at", start.toISOString()).lt("starts_at", end.toISOString());
  const ids = Array.from(new Set((data ?? []).map((r) => r.provider_id)));
  let saved = 0;
  for (const id of ids) {
    const c = await computeMonth(id, start);
    if (c.reward <= 0) continue;
    const { error } = await admin.from("reward_months").upsert(
      { provider_id: id, month: start.toISOString().slice(0, 10), raw_hours: c.raw, boosted_hours: c.boosted, pct: c.pct, base_cents: c.base, reward_cents: c.reward },
      { onConflict: "provider_id,month", ignoreDuplicates: true },
    );
    if (!error) saved++;
  }
  return Response.json({ month: start.toISOString().slice(0, 7), caregivers: ids.length, saved });
}
