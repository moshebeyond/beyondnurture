import type Stripe from "stripe";
import { admin, dropOneTimeCards, getUser, stripe } from "@/lib/server";

type Pm = Stripe.PaymentMethod;

// Customer: list saved cards, choose the default one, or remove one.
export async function POST(req: Request) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
    const body = (await req.json().catch(() => ({}))) as { action?: string; id?: string };
    const { data: row } = await admin.from("stripe_accounts").select("stripe_customer_id, default_payment_method_id").eq("user_id", user.id).maybeSingle();
    const customerId = row?.stripe_customer_id;
    if (!customerId) return Response.json({ cards: [] });
    await dropOneTimeCards(user.id);
    // Remove one-time cards that were entered more than an hour ago and never used for a booking.
    try {
      const all = await stripe.paymentMethods.list({ customer: customerId, type: "card", limit: 20 });
      for (const c of all.data) {
        if (c.metadata?.one_time !== "1" || Date.now() / 1000 - c.created < 3600) continue;
        const { count } = await admin.from("bookings").select("id", { count: "exact", head: true }).eq("customer_id", user.id).eq("payment_method_id", c.id);
        if (!count) await stripe.paymentMethods.detach(c.id);
      }
    } catch {}

    const list = async () => {
      const r = await stripe.paymentMethods.list({ customer: customerId, type: "card", limit: 20 });
      // Cards entered with "book without saving" are not saved cards: never list them or pick them as the default.
      return r.data.filter((c) => c.metadata?.one_time !== "1");
    };
    const setDefault = async (pm: Pm | null) => {
      await admin.from("stripe_accounts").update({
        default_payment_method_id: pm?.id ?? null,
        card_brand: pm?.card?.brand ?? null,
        card_last4: pm?.card?.last4 ?? null,
        updated_at: new Date().toISOString(),
      }).eq("user_id", user.id);
    };
    const out = async () => {
      const cards = await list();
      const { data: cur } = await admin.from("stripe_accounts").select("default_payment_method_id").eq("user_id", user.id).maybeSingle();
      // Keep the default valid: if it points at a card that no longer exists, fall back to the newest one.
      let def = cur?.default_payment_method_id ?? null;
      if (cards.length && !cards.some((c) => c.id === def)) { def = cards[0].id; await setDefault(cards[0]); }
      if (!cards.length && def) { def = null; await setDefault(null); }
      return Response.json({
        cards: cards.map((c) => ({ id: c.id, brand: c.card?.brand ?? "card", last4: c.card?.last4 ?? "", exp_month: c.card?.exp_month ?? 0, exp_year: c.card?.exp_year ?? 0, isDefault: c.id === def })),
      });
    };

    if (body.action === "make_default" || body.action === "remove") {
      const pm = await stripe.paymentMethods.retrieve(String(body.id ?? ""));
      const owner = typeof pm.customer === "string" ? pm.customer : pm.customer?.id;
      if (owner !== customerId) return Response.json({ error: "Card not found." }, { status: 404 });
      if (body.action === "make_default") await setDefault(pm);
      else {
        await stripe.paymentMethods.detach(pm.id);
        if (row?.default_payment_method_id === pm.id) {
          const rest = (await list())[0] ?? null;
          await setDefault(rest);
        }
      }
    }
    return await out();
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Could not load your cards. Please try again." }, { status: 500 });
  }
}
