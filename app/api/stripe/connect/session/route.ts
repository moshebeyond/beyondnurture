import { keyKind, admin, getUser, stripe } from "@/lib/server";

// Caregiver: start the payout setup that runs inside Nurtche (Stripe embedded onboarding).
// The caregiver never creates a Stripe login. Stripe only collects the legally required ID and bank details.
export async function POST(req: Request) {
  try {
    return await handle(req);
  } catch (e) {
    console.error("connect session failed:", (e as Error).message);
    return Response.json({ error: "Payout setup is not available right now. Please try again later." }, { status: 500 });
  }
}

async function handle(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const { data: pp } = await admin.from("provider_profiles").select("id").eq("id", user.id).maybeSingle();
  const { data: ag } = await admin.from("agencies").select("id").eq("id", user.id).maybeSingle();
  if (!pp && !ag) return Response.json({ error: "Only caregivers and agencies can set up payouts." }, { status: 403 });
  if (pp && !ag && (await admin.from("provider_profiles").select("agency_id").eq("id", user.id).maybeSingle()).data?.agency_id) return Response.json({ error: "Your agency receives your payouts." }, { status: 403 });

  const { data: row } = await admin.from("stripe_accounts").select("connect_account_id").eq("user_id", user.id).maybeSingle();
  let accountId: string | null = row?.connect_account_id ?? null;

  // An older account made with Stripe's own dashboard login that was never finished is replaced by one that
  // is set up inside Nurtche. A finished account is always kept.
  const profile = {
    mcc: "7299",
    url: "https://nurtche.com",
    product_description: "Independent caregiver offering senior assistance, babysitting, pet sitting or housekeeping through the Nurtche marketplace.",
  };
  if (accountId) {
    const old = await stripe.accounts.retrieve(accountId);
    if (!old.details_submitted && old.metadata?.setup !== "inside") accountId = null;
    else if (!old.details_submitted) await stripe.accounts.update(accountId, { business_profile: profile });
  }

  if (!accountId) {
    const acct = await stripe.accounts.create({
      country: "US",
      email: user.email ?? undefined,
      business_type: "individual",
      business_profile: profile,
      controller: {
        stripe_dashboard: { type: "express" },
        fees: { payer: "application" },
        losses: { payments: "application" },
        requirement_collection: "stripe",
      },
      capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
      metadata: { user_id: user.id, setup: "inside" },
    }, { idempotencyKey: `nurtche-connect-v1-${user.id}` });
    accountId = acct.id;
    const up = await admin.from("stripe_accounts").upsert({ user_id: user.id, connect_account_id: accountId, updated_at: new Date().toISOString() });
    if (up.error) {
      console.error("stripe_accounts save failed:", up.error.message, "key:", keyKind());
      return Response.json({ error: "Could not save your payment setup. Please try again." }, { status: 500 });
    }
  }

  const session = await stripe.accountSessions.create({
    account: accountId,
    components: { account_onboarding: { enabled: true, features: { external_account_collection: true } } },
  });
  return Response.json({ client_secret: session.client_secret });
}
