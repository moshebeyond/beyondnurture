import { admin, getUser, stripe } from "@/lib/server";
import { MIN_CASHOUT_CENTS } from "@/lib/rewards";

export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const { data: acct } = await admin.from("stripe_accounts").select("connect_account_id, payouts_enabled").eq("user_id", user.id).maybeSingle();
  if (!acct?.connect_account_id || !acct.payouts_enabled) return Response.json({ error: "Set up payouts first, then you can withdraw." }, { status: 409 });
  const { data, error } = await admin.rpc("request_cashout", { p_provider: user.id, p_min: MIN_CASHOUT_CENTS });
  if (error) return Response.json({ error: "Could not start the withdraw." }, { status: 500 });
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) return Response.json({ error: `You can withdraw once your balance reaches $${(MIN_CASHOUT_CENTS / 100).toFixed(2)}.` }, { status: 409 });
  try {
    const t = await stripe.transfers.create(
      { amount: row.amount, currency: "usd", destination: acct.connect_account_id, metadata: { reward_payout_id: row.id } },
      { idempotencyKey: `reward-${row.id}` },
    );
    await admin.from("reward_payouts").update({ status: "paid", transfer_id: t.id }).eq("id", row.id);
    return Response.json({ ok: true, amount: row.amount });
  } catch (e) {
    await admin.from("reward_payouts").update({ status: "failed" }).eq("id", row.id);
    console.error("reward cashout failed:", e instanceof Error ? e.message : e);
    return Response.json({ error: "The transfer didn't go through. Your balance is safe. Please try again later." }, { status: 502 });
  }
}
