import { keyKind, admin, getUser, siteOrigin, stripe } from "@/lib/server";

// Caregiver: create (or reuse) a Stripe Express account and return the bank-setup link.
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
  const { data: pp } = await admin.from("provider_profiles").select("id, status").eq("id", user.id).maybeSingle();
  const { data: ag } = await admin.from("agencies").select("id").eq("id", user.id).maybeSingle();
  if (!pp && !ag) return Response.json({ error: "Only caregivers and agencies can set up payouts." }, { status: 403 });
  if (pp && !ag && (await admin.from("provider_profiles").select("agency_id").eq("id", user.id).maybeSingle()).data?.agency_id) return Response.json({ error: "Your agency receives your payouts." }, { status: 403 });

  const { data: row } = await admin.from("stripe_accounts").select("connect_account_id").eq("user_id", user.id).maybeSingle();
  let accountId = row?.connect_account_id ?? null;
  if (!accountId) {
    try {
      const acct = await stripe.v2.core.accounts.create({
        contact_email: user.email ?? undefined,
        identity: { country: "US" },
        dashboard: "express",
        defaults: { responsibilities: { fees_collector: "application", losses_collector: "application" } },
        configuration: {
          merchant: { capabilities: { card_payments: { requested: true } } },
          recipient: { capabilities: { stripe_balance: { stripe_transfers: { requested: true } } } },
        },
        metadata: { user_id: user.id },
      });
      accountId = acct.id;
    } catch (e) {
      // Fallback: classic Express account (v1) when the v2 Accounts API is refused for the platform.
      console.error("v2 account create failed, trying v1 express:", (e as Error).message);
      const acct = await stripe.accounts.create({
        type: "express",
        country: "US",
        email: user.email ?? undefined,
        business_type: "individual",
        capabilities: { transfers: { requested: true } },
        tos_acceptance: { service_agreement: "recipient" },
        metadata: { user_id: user.id },
      });
      accountId = acct.id;
    }
    const up = await admin.from("stripe_accounts").upsert({ user_id: user.id, connect_account_id: accountId, updated_at: new Date().toISOString() });
    if (up.error) console.error("stripe_accounts save failed:", up.error.message, "key:", keyKind());
    if (up.error) return Response.json({ error: "Could not save your payment setup. Please try again." }, { status: 500 });
  }
  const origin = siteOrigin(req);
  const refresh_url = `${origin}/dashboard?view=caregiver&connect=refresh`;
  const return_url = `${origin}/dashboard?view=caregiver&connect=done`;
  try {
    const link = await stripe.v2.core.accountLinks.create({
      account: accountId,
      use_case: { type: "account_onboarding", account_onboarding: { refresh_url, return_url } },
    });
    return Response.json({ url: link.url });
  } catch {
    const link = await stripe.accountLinks.create({ account: accountId, type: "account_onboarding", refresh_url, return_url });
    return Response.json({ url: link.url });
  }
}
