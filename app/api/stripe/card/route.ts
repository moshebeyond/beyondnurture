import { keyKind, admin, getUser, siteOrigin, stripe } from "@/lib/server";
import { safeNext } from "@/lib/redirect";

// Customer: open Stripe's secure page to save a card (no card details touch our server).
export async function POST(req: Request) {
  try {
    return await handle(req);
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Payments are not available right now. Please try again later." }, { status: 500 });
  }
}

async function handle(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const { data: prof } = await admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();

  const { data: row } = await admin.from("stripe_accounts").select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
  let customerId = row?.stripe_customer_id ?? null;
  if (!customerId) {
    const c = await stripe.customers.create({ email: user.email ?? undefined, name: prof?.full_name, metadata: { user_id: user.id } });
    customerId = c.id;
    const up = await admin.from("stripe_accounts").upsert({ user_id: user.id, stripe_customer_id: customerId, updated_at: new Date().toISOString() });
    if (up.error) console.error("stripe_accounts save failed:", up.error.message, "key:", keyKind());
    if (up.error) return Response.json({ error: "Could not save your payment setup. Please try again." }, { status: 500 });
  }
  const origin = siteOrigin(req);
  // Where to come back to after saving the card (e.g. the booking page), default: dashboard.
  const body = await req.json().catch(() => ({}));
  const back = safeNext(typeof body.return_to === "string" ? body.return_to : null) ?? "/settings/payment";
  const sep = back.includes("?") ? "&" : "?";
  const session = await stripe.checkout.sessions.create({
    mode: "setup",
    customer: customerId,
    currency: "usd",
    // Cards only (no Link wallet), so the saved card can be charged later
    ...({ allowed_payment_method_types: ["card"] } as object),
    success_url: `${origin}${back}${sep}card=ok&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}${back}${sep}card=cancelled`,
  });
  return Response.json({ url: session.url });
}
