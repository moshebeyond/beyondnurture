import { admin, getUser, stripe } from "@/lib/server";

// Refresh what Stripe knows about this user (saved card, or payout setup) and return it.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const { data: row } = await admin.from("stripe_accounts").select("*").eq("user_id", user.id).maybeSingle();
  const patch: Record<string, unknown> = {};
  let oneTime: { id: string; brand: string; last4: string } | null = null;

  if (body.session_id && row?.stripe_customer_id) {
    const s = await stripe.checkout.sessions.retrieve(String(body.session_id), { expand: ["setup_intent.payment_method"] });
    const si = s.setup_intent && typeof s.setup_intent !== "string" ? s.setup_intent : null;
    const pm = si?.payment_method && typeof si.payment_method !== "string" ? si.payment_method : null;
    const cust = typeof s.customer === "string" ? s.customer : s.customer?.id;
    if (cust === row.stripe_customer_id && si?.status === "succeeded" && pm?.card) {
      patch.default_payment_method_id = pm.id;
      patch.card_brand = pm.card.brand;
      patch.card_last4 = pm.card.last4;
    }
  }
  if (body.setup_intent && row?.stripe_customer_id) {
    const si = await stripe.setupIntents.retrieve(String(body.setup_intent), { expand: ["payment_method"] });
    const cust = typeof si.customer === "string" ? si.customer : si.customer?.id;
    const pm = si.payment_method && typeof si.payment_method !== "string" ? si.payment_method : null;
    if (cust === row.stripe_customer_id && si.status === "succeeded" && pm?.card) {
      if (body.keep === false) {
        // "Book without saving the card": remember it only for this booking, never as a saved or default card.
        await stripe.paymentMethods.update(pm.id, { metadata: { one_time: "1" } });
        oneTime = { id: pm.id, brand: pm.card.brand, last4: pm.card.last4 };
      } else {
        patch.default_payment_method_id = pm.id;
        patch.card_brand = pm.card.brand;
        patch.card_last4 = pm.card.last4;
        oneTime = { id: pm.id, brand: pm.card.brand, last4: pm.card.last4 };
      }
    }
  }
  // Fallback: if a card was saved on Stripe but we missed the return trip, pick it up from the customer.
  if (!patch.default_payment_method_id && !oneTime && row?.stripe_customer_id && !row.card_last4) {
    const list = await stripe.paymentMethods.list({ customer: row.stripe_customer_id, type: "card", limit: 10 });
    const pm = list.data.find((x) => x.metadata?.one_time !== "1");
    if (pm?.card) {
      patch.default_payment_method_id = pm.id;
      patch.card_brand = pm.card.brand;
      patch.card_last4 = pm.card.last4;
    }
  }
  if (row?.connect_account_id) {
    try {
      const a = await stripe.v2.core.accounts.retrieve(row.connect_account_id, {
        include: ["configuration.recipient", "requirements"],
      });
      if (!a.configuration?.recipient) throw new Error("not a v2 recipient account");
      const status = a.configuration?.recipient?.capabilities?.stripe_balance?.stripe_transfers?.status;
      patch.payouts_enabled = status === "active";
      patch.details_submitted = status === "active" || !(a.requirements?.entries ?? []).length;
    } catch {
      try {
        const a = await stripe.accounts.retrieve(row.connect_account_id);
        patch.payouts_enabled = a.capabilities?.transfers === "active" && !!a.payouts_enabled;
        patch.details_submitted = !!a.details_submitted;
      } catch (e) {
        // Stripe can't be reached or the account isn't readable: keep what we already know instead of failing the whole check.
        console.error("stripe account lookup failed:", e instanceof Error ? e.message : e);
      }
    }
  }
  if (Object.keys(patch).length) {
    patch.updated_at = new Date().toISOString();
    await admin.from("stripe_accounts").update(patch).eq("user_id", user.id);
  }
  const { data: fresh } = await admin
    .from("stripe_accounts")
    .select("card_brand, card_last4, payouts_enabled, details_submitted, connect_account_id")
    .eq("user_id", user.id)
    .maybeSingle();
  return Response.json({
    card: fresh?.card_last4 ? { brand: fresh.card_brand, last4: fresh.card_last4 } : null,
    payoutsEnabled: !!fresh?.payouts_enabled,
    detailsSubmitted: !!fresh?.details_submitted,
    hasConnect: !!fresh?.connect_account_id,
    paymentMethod: oneTime,
  });
}
