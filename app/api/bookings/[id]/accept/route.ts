import { admin, getBooking, getUser, money, settings, stripe } from "@/lib/server";
import { flushNotificationEmails } from "@/lib/notify";

// Caregiver accepts: charge the customer's saved card, then confirm the booking.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const b = await getBooking(id);
  if (!b || b.provider_id !== user.id) return Response.json({ error: "Booking not found." }, { status: 404 });
  if (b.status !== "requested") return Response.json({ error: "This request was already handled." }, { status: 409 });
  if (new Date(b.starts_at).getTime() < Date.now()) return Response.json({ error: "This booking time has already passed." }, { status: 409 });

  const { data: mine } = await admin.from("stripe_accounts").select("payouts_enabled").eq("user_id", user.id).maybeSingle();
  if (!mine?.payouts_enabled) return Response.json({ error: "Set up your payouts before accepting bookings." }, { status: 402 });

  const { data: overlap } = await admin
    .from("bookings").select("id, starts_at, hours")
    .eq("provider_id", b.provider_id).eq("status", "confirmed").neq("id", b.id);
  const s0 = new Date(b.starts_at).getTime(), e0 = s0 + b.hours * 3600_000;
  if ((overlap ?? []).some((o) => new Date(o.starts_at).getTime() < e0 && new Date(o.starts_at).getTime() + o.hours * 3600_000 > s0))
    return Response.json({ error: "You already have a confirmed booking at that time." }, { status: 409 });

  const { data: cust } = await admin.from("stripe_accounts").select("stripe_customer_id, default_payment_method_id").eq("user_id", b.customer_id).maybeSingle();
  if (!cust?.stripe_customer_id || !(b.payment_method_id || cust.default_payment_method_id))
    return Response.json({ error: "The customer has no saved card yet." }, { status: 402 });
  // Use the card the customer chose for this booking (saved or one-time); older bookings use their default card.
  let payWith = cust.default_payment_method_id as string;
  if (b.payment_method_id) {
    try {
      const pm = await stripe.paymentMethods.retrieve(b.payment_method_id);
      const owner = typeof pm.customer === "string" ? pm.customer : pm.customer?.id;
      if (owner !== cust.stripe_customer_id) throw new Error("card gone");
      payWith = pm.id;
    } catch {
      return Response.json({ error: "The customer's card is no longer available. Ask them to book again." }, { status: 402 });
    }
  }

  // The rate is the one shown when the customer booked (frozen on the booking), not today's listing price.
  const { data: bk } = await admin.from("bookings").select("hourly_rate, extra_rate, head_count, included_count").eq("id", b.id).single();
  let rate = Number(bk?.hourly_rate ?? 0);
  if (!(rate > 0)) {
    const { data: pp } = await admin.from("provider_profiles").select("hourly_rate").eq("id", b.provider_id).single();
    rate = Number(pp!.hourly_rate);
  }
  // Base rate covers the included number; each one beyond that adds the extra hourly charge frozen on the booking.
  rate += Math.max(0, Number(bk?.head_count ?? 1) - Number(bk?.included_count ?? 1)) * Number(bk?.extra_rate ?? 0);
  const st = await settings();
  const m = money(rate, Number(b.hours), st.feePct, st.taxPct);

  let pi;
  try {
    pi = await stripe.paymentIntents.create(
      {
        amount: m.amount + m.tax,
        currency: "usd",
        customer: cust.stripe_customer_id,
        payment_method: payWith,
        off_session: true,
        confirm: true,
        transfer_group: b.id,
        description: `Nurtche booking ${b.id}`,
        metadata: { booking_id: b.id },
      },
      { idempotencyKey: `charge-${b.id}` },
    );
  } catch {
    await admin.from("bookings").update({ payment_status: "failed" }).eq("id", b.id);
    return Response.json({ error: "The customer's card could not be charged. Ask them to update it." }, { status: 402 });
  }
  if (pi.status !== "succeeded") {
    await admin.from("bookings").update({ payment_status: "failed" }).eq("id", b.id);
    return Response.json({ error: "The customer's card could not be charged. Ask them to update it." }, { status: 402 });
  }

  const { error } = await admin.from("bookings").update({
    status: "confirmed", payment_status: "paid", payment_intent_id: pi.id,
    amount_cents: m.amount, fee_cents: m.fee, tax_cents: m.tax, paid_at: new Date().toISOString(),
  }).eq("id", b.id).eq("status", "requested");
  if (error) {
    await stripe.refunds.create({ payment_intent: pi.id });
    return Response.json({ error: "Could not confirm the booking. The customer was not charged." }, { status: 409 });
  }
  await flushNotificationEmails();
  return Response.json({ ok: true });
}
