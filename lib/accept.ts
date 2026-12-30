import { admin, money, settings, stripe, payoutOwner, feePctFor, type BookingRow } from "@/lib/server";
import { flushNotificationEmails } from "@/lib/notify";
import { bgBlock } from "@/lib/bgGate";

export type AcceptResult = { ok: true } | { ok: false; error: string; status: number; code?: string };

// Charge the customer's card and confirm the booking. Used when a caregiver accepts and by auto-accept.
export async function acceptBooking(b: BookingRow, providerId: string, caregiverId?: string | null): Promise<AcceptResult> {
  const user = { id: providerId };
  if (b.status !== "requested") return { ok: false, error: "This request was already handled.", status: 409 };
  if (new Date(b.starts_at).getTime() < Date.now()) return { ok: false, error: "This booking time has already passed.", status: 409 };
  const blocked = await bgBlock(b.provider_id);
  if (blocked) return { ok: false, error: blocked.error, status: 403, code: blocked.code };
  const { data: mine } = await admin.from("stripe_accounts").select("payouts_enabled").eq("user_id", await payoutOwner(user.id)).maybeSingle();
  if (!mine?.payouts_enabled) return { ok: false, error: "Set up your payouts before accepting bookings.", status: 402 };

  // An agency runs many caregivers at once, so it must say who is going, and double-booking is checked per caregiver.
  const { data: prof } = await admin.from("provider_profiles").select("agency_id").eq("id", b.provider_id).maybeSingle();
  let cg: { id: string; name: string } | null = null;
  if (prof?.agency_id) {
    const want = (b as BookingRow & { caregiver_id?: string | null }).caregiver_id ?? caregiverId;
    if (!want) return { ok: false, error: "Choose which caregiver is going.", status: 400 };
    const { data: c } = await admin.from("agency_caregivers").select("id, name").eq("id", want).eq("agency_id", prof.agency_id).eq("active", true).maybeSingle();
    if (!c) return { ok: false, error: "Choose which caregiver is going.", status: 400 };
    cg = c;
  }
  let oq = admin.from("bookings").select("id, starts_at, hours").eq("provider_id", b.provider_id).eq("status", "confirmed").neq("id", b.id);
  if (cg) oq = oq.eq("caregiver_id", cg.id);
  const { data: overlap } = await oq;
  const s0 = new Date(b.starts_at).getTime(), e0 = s0 + b.hours * 3600_000;
  if ((overlap ?? []).some((o) => new Date(o.starts_at).getTime() < e0 && new Date(o.starts_at).getTime() + o.hours * 3600_000 > s0))
    return { ok: false, error: cg ? `${cg.name} already has a confirmed booking at that time.` : "You already have a confirmed booking at that time.", status: 409 };

  const { data: cust } = await admin.from("stripe_accounts").select("stripe_customer_id, default_payment_method_id").eq("user_id", b.customer_id).maybeSingle();
  if (!cust?.stripe_customer_id || !(b.payment_method_id || cust.default_payment_method_id))
    return { ok: false, error: "The customer has no saved card yet.", status: 402 };
  // Use the card the customer chose for this booking (saved or one-time); older bookings use their default card.
  let payWith = cust.default_payment_method_id as string;
  if (b.payment_method_id) {
    try {
      const pm = await stripe.paymentMethods.retrieve(b.payment_method_id);
      const owner = typeof pm.customer === "string" ? pm.customer : pm.customer?.id;
      if (owner !== cust.stripe_customer_id) throw new Error("card gone");
      payWith = pm.id;
    } catch {
      return { ok: false, error: "The customer's card is no longer available. Ask them to book again.", status: 402 };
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
  const m = money(rate, Number(b.hours), await feePctFor(b.provider_id, st.feePct), st.taxPct);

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
    return { ok: false, error: "The customer's card could not be charged. Ask them to update it.", status: 402 };
  }
  if (pi.status !== "succeeded") {
    await admin.from("bookings").update({ payment_status: "failed" }).eq("id", b.id);
    return { ok: false, error: "The customer's card could not be charged. Ask them to update it.", status: 402 };
  }

  const { error } = await admin.from("bookings").update({
    status: "confirmed", payment_status: "paid", payment_intent_id: pi.id,
    amount_cents: m.amount, fee_cents: m.fee, tax_cents: m.tax, paid_at: new Date().toISOString(),
    ...(cg ? { caregiver_id: cg.id, caregiver_name: cg.name } : {}),
  }).eq("id", b.id).eq("status", "requested");
  if (error) {
    await stripe.refunds.create({ payment_intent: pi.id });
    return { ok: false, error: "Could not confirm the booking. The customer was not charged.", status: 409 };
  }
  await flushNotificationEmails();
  return { ok: true };
}
