import { admin } from "@/lib/server";

// Monthly loyalty cashback for caregivers. Hours are counted per calendar month (UTC).
export const TIERS = [
  { hours: 10, pct: 1 },
  { hours: 25, pct: 2 },
  { hours: 40, pct: 3 },
  { hours: 60, pct: 5 },
] as const;
export const REPEAT_BOOST = 1.5; // hours for a returning client count 1.5x toward the tier
export const MIN_CASHOUT_CENTS = 500;

export function tierFor(boosted: number) {
  let pct = 0;
  for (const t of TIERS) if (boosted >= t.hours) pct = t.pct;
  const next = TIERS.find((t) => t.hours > boosted) ?? null;
  return { pct, next };
}

export function monthStart(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

// Counts finished, paid, not-refunded, not-on-hold jobs the caregiver did that month.
export async function computeMonth(providerId: string, start: Date) {
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
  const { data } = await admin
    .from("bookings")
    .select("id, customer_id, starts_at, hours, amount_cents, status, payment_status, payout_hold")
    .eq("provider_id", providerId)
    .eq("status", "completed")
    .in("payment_status", ["paid", "released"])
    .lt("starts_at", end.toISOString())
    .order("starts_at", { ascending: true });
  const seen = new Set<string>();
  let raw = 0, boosted = 0, base = 0;
  for (const b of data ?? []) {
    const repeat = seen.has(b.customer_id);
    seen.add(b.customer_id);
    if (b.customer_id === providerId || b.payout_hold) continue;
    if (new Date(b.starts_at) < start) continue; // earlier months only matter for spotting repeat clients
    const h = Number(b.hours);
    raw += h;
    boosted += repeat ? h * REPEAT_BOOST : h;
    base += b.amount_cents ?? 0;
  }
  const { pct, next } = tierFor(boosted);
  return { raw, boosted, base, pct, next, reward: Math.round((base * pct) / 100) };
}

export async function balanceFor(providerId: string) {
  const [{ data: m }, { data: p }] = await Promise.all([
    admin.from("reward_months").select("reward_cents").eq("provider_id", providerId),
    admin.from("reward_payouts").select("amount_cents").eq("provider_id", providerId).neq("status", "failed"),
  ]);
  const earned = (m ?? []).reduce((t, r) => t + r.reward_cents, 0);
  const paid = (p ?? []).reduce((t, r) => t + r.amount_cents, 0);
  return { earned, paid, balance: earned - paid };
}
