import { admin, getUser, siteOrigin, stripe } from "@/lib/server";

// Lets a caregiver fix the card for their $3.99 monthly (Stripe's secure billing page).
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const { data: p } = await admin.from("provider_profiles").select("bg_customer_id").eq("id", user.id).maybeSingle();
  if (!p?.bg_customer_id) return Response.json({ error: "No monthly plan found." }, { status: 404 });
  try {
    const s = await stripe.billingPortal.sessions.create({ customer: p.bg_customer_id, return_url: `${siteOrigin(req)}/dashboard?view=caregiver&tab=requests` });
    return Response.json({ url: s.url });
  } catch {
    return Response.json({ error: "Couldn't open the billing page. Please contact hello@nurtche.com." }, { status: 502 });
  }
}
