import { admin, getUser, stripe } from "@/lib/server";

// Caregiver: payouts from their Stripe balance to their bank, plus what is still sitting in the balance.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const { data: row } = await admin.from("stripe_accounts").select("connect_account_id").eq("user_id", user.id).maybeSingle();
  const acct = row?.connect_account_id;
  if (!acct) return Response.json({ payouts: [], balance: null });
  try {
    const [list, bal] = await Promise.all([
      stripe.payouts.list({ limit: 50 }, { stripeAccount: acct }),
      stripe.balance.retrieve({}, { stripeAccount: acct }),
    ]);
    const usd = (arr: { amount: number; currency: string }[]) => arr.filter((x) => x.currency === "usd").reduce((t, x) => t + x.amount, 0);
    return Response.json({
      payouts: list.data.map((p) => ({ id: p.id, amount: p.amount, status: p.status, created: p.created, arrival: p.arrival_date, failure: p.failure_message ?? null })),
      balance: { available: usd(bal.available), pending: usd(bal.pending) },
    });
  } catch (e) {
    console.error("payouts list failed:", e instanceof Error ? e.message : e);
    return Response.json({ payouts: [], balance: null, unavailable: true });
  }
}
