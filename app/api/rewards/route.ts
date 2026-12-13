import { getUser } from "@/lib/server";
import { admin } from "@/lib/server";
import { TIERS, REPEAT_BOOST, MIN_CASHOUT_CENTS, computeMonth, monthStart, balanceFor } from "@/lib/rewards";

export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const now = monthStart();
  const [cur, bal, { data: months }] = await Promise.all([
    computeMonth(user.id, now),
    balanceFor(user.id),
    admin.from("reward_months").select("month, raw_hours, pct, reward_cents").eq("provider_id", user.id).order("month", { ascending: false }).limit(6),
  ]);
  return Response.json({
    tiers: TIERS, boost: REPEAT_BOOST, min: MIN_CASHOUT_CENTS,
    month: { start: now.toISOString(), hours: cur.raw, boosted: cur.boosted, pct: cur.pct, estimate: cur.reward, next: cur.next },
    balance: bal.balance, earned: bal.earned, history: months ?? [],
  });
}
