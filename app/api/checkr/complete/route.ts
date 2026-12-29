import { admin, getUser, stripe } from "@/lib/server";
import { beginCheck } from "@/lib/checkrStart";

// Step 2: after Stripe returns, confirm the payment, start the $3.99 monthly (first charge in 30 days) and order the Checkr check.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { session_id?: string };
  const sid = String(body.session_id ?? "");
  if (!sid.startsWith("cs_")) return Response.json({ error: "Missing payment." }, { status: 400 });
  const { data: p } = await admin.from("provider_profiles").select("bg_pay_session, bg_sub_id, bg_customer_id, bg_state").eq("id", user.id).maybeSingle();
  if (!p) return Response.json({ error: "Caregiver profile not found." }, { status: 404 });

  const s = await stripe.checkout.sessions.retrieve(sid, { expand: ["payment_intent"] });
  const cust = typeof s.customer === "string" ? s.customer : s.customer?.id;
  if (s.metadata?.user_id !== user.id || s.metadata?.kind !== "caregiver_bg" || cust !== p.bg_customer_id) return Response.json({ error: "Payment not found." }, { status: 404 });
  if (s.payment_status !== "paid") return Response.json({ error: "Your payment didn't go through. Please try again." }, { status: 402 });
  const state = String(s.metadata?.state ?? "").toUpperCase();

  if (p.bg_pay_session !== sid) {
    const pi = s.payment_intent && typeof s.payment_intent !== "string" ? s.payment_intent : null;
    const pm = pi?.payment_method ? (typeof pi.payment_method === "string" ? pi.payment_method : pi.payment_method.id) : null;
    let subId = p.bg_sub_id as string | null;
    if (!subId) {
      const found = await stripe.prices.list({ lookup_keys: ["nurtche_bg_monthly"], limit: 1 });
      const price = found.data[0] ?? (await stripe.prices.create({ currency: "usd", unit_amount: 399, recurring: { interval: "month" }, lookup_key: "nurtche_bg_monthly", product_data: { name: "Nurtche background check monthly" } }));
      const sub = await stripe.subscriptions.create(
        { customer: cust!, items: [{ price: price.id }], trial_period_days: 30, ...(pm ? { default_payment_method: pm } : {}), metadata: { user_id: user.id, kind: "caregiver_bg" } },
        { idempotencyKey: `bgsub-${user.id}-${sid}` },
      );
      subId = sub.id;
    }
    await admin.from("provider_profiles").update({ bg_paid_at: new Date().toISOString(), bg_pay_session: sid, bg_sub_id: subId, bg_state: state }).eq("id", user.id);
  }
  const r = await beginCheck(user.id, user.email!, state);
  if (!r.ok && r.status !== 409) return Response.json({ ok: true, started: false, error: r.error });
  return Response.json({ ok: true, started: true });
}
