import { admin, getUser, siteOrigin, stripe } from "@/lib/server";

// Caregiver: create (or reuse) a Stripe Express account and return the bank-setup link.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const { data: pp } = await admin.from("provider_profiles").select("id, status").eq("id", user.id).maybeSingle();
  if (!pp) return Response.json({ error: "Only caregivers can set up payouts." }, { status: 403 });

  const { data: row } = await admin.from("stripe_accounts").select("connect_account_id").eq("user_id", user.id).maybeSingle();
  let accountId = row?.connect_account_id ?? null;
  if (!accountId) {
    const acct = await stripe.accounts.create({
      type: "express",
      country: "US",
      email: user.email ?? undefined,
      business_type: "individual",
      capabilities: { transfers: { requested: true } },
      metadata: { user_id: user.id },
    });
    accountId = acct.id;
    await admin.from("stripe_accounts").upsert({ user_id: user.id, connect_account_id: accountId, updated_at: new Date().toISOString() });
  }
  const origin = siteOrigin(req);
  const link = await stripe.accountLinks.create({
    account: accountId,
    refresh_url: `${origin}/dashboard?connect=refresh`,
    return_url: `${origin}/dashboard?connect=done`,
    type: "account_onboarding",
  });
  return Response.json({ url: link.url });
}
