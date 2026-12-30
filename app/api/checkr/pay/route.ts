import { admin, getUser, siteOrigin, stripe } from "@/lib/server";
import { beginCheck } from "@/lib/checkrStart";

const STATES = /^[A-Z]{2}$/;
export const BG_FEE_CENTS = 1999;

// Step 1 of the caregiver background check: pay the one-time fee on Stripe's page. The $3.99 monthly starts one month later (see /complete).
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { state?: string; consent?: boolean; app?: boolean };
  if (!body.consent) return Response.json({ error: "Please confirm that you agree." }, { status: 400 });
  const state = String(body.state ?? "").toUpperCase();
  if (!STATES.test(state)) return Response.json({ error: "Please choose your state." }, { status: 400 });
  const { data: p } = await admin.from("provider_profiles").select("agency_id, background_status, bg_paid_at, bg_customer_id, bg_fee_waived").eq("id", user.id).maybeSingle();
  if (!p) return Response.json({ error: "Caregiver profile not found." }, { status: 404 });
  if (p.agency_id) return Response.json({ error: "Agencies confirm their own background checks." }, { status: 409 });
  if (p.background_status === "clear") return Response.json({ error: "Your background check is already clear." }, { status: 409 });
  if (p.bg_paid_at) return Response.json({ error: "You've already paid. Check your email from Checkr, or contact us if it didn't arrive." }, { status: 409 });

  // The owner can waive the fee for a caregiver in the admin portal: no payment and no monthly, the check starts right away.
  if (p.bg_fee_waived) {
    const r = await beginCheck(user.id, user.email!, state);
    if (!r.ok) return Response.json({ error: r.error }, { status: r.status });
    await admin.from("provider_profiles").update({ bg_paid_at: new Date().toISOString(), bg_state: state }).eq("id", user.id);
    return Response.json({ ok: true, waived: true });
  }

  let customer = p.bg_customer_id as string | null;
  if (!customer) {
    const c = await stripe.customers.create({ email: user.email!, metadata: { user_id: user.id, kind: "caregiver_bg" } });
    customer = c.id;
    await admin.from("provider_profiles").update({ bg_customer_id: customer }).eq("id", user.id);
  }
  const origin = siteOrigin(req);
  const s = await stripe.checkout.sessions.create({
    mode: "payment",
    customer,
    line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: BG_FEE_CENTS, product_data: { name: "Nurtche caregiver background check", description: "One-time fee. The $3.99 monthly fee starts one month later." } } }],
    payment_intent_data: { setup_future_usage: "off_session", metadata: { kind: "caregiver_bg", user_id: user.id } },
    metadata: { kind: "caregiver_bg", user_id: user.id, state },
    success_url: body.app ? `${origin}/bg-done` : `${origin}/dashboard?view=caregiver&bgpaid={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/dashboard?view=caregiver&tab=requests`,
  });
  return Response.json({ url: s.url, session_id: s.id });
}
