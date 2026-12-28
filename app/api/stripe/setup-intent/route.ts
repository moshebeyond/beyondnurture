import { admin, getUser, stripe } from "@/lib/server";

// Customer: start saving a card inside our own page (Stripe Elements). No card details touch our server.
export async function POST(req: Request) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
    const { data: prof } = await admin.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
    const { data: row } = await admin.from("stripe_accounts").select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
    let customerId = row?.stripe_customer_id ?? null;
    if (!customerId) {
      const c = await stripe.customers.create({ email: user.email ?? undefined, name: prof?.full_name, metadata: { user_id: user.id } });
      customerId = c.id;
      const up = await admin.from("stripe_accounts").upsert({ user_id: user.id, stripe_customer_id: customerId, updated_at: new Date().toISOString() });
      if (up.error) return Response.json({ error: "Could not save your payment setup. Please try again." }, { status: 500 });
    }
    const si = await stripe.setupIntents.create({ customer: customerId, usage: "off_session", automatic_payment_methods: { enabled: true }, ...({ excluded_payment_method_types: ["link"] } as object) });
    return Response.json({ client_secret: si.client_secret });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Payments are not available right now. Please try again later." }, { status: 500 });
  }
}
