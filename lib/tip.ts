import { admin, stripe, payoutOwner, type BookingRow } from "@/lib/server";

export const TIP_MIN = 300, TIP_MAX = 50000; // cents
// Stripe charges about 2.9% + 30 cents on every card payment. The caregiver receives the tip minus that fee, so Nurtche pays nothing to process tips.
export const tipFee = (cents: number) => Math.round(cents * 0.029) + 30;

// Charge a tip to the card used for the booking (or the customer's default card) and send it to the caregiver minus the card processing fee.
export async function chargeTip(b: BookingRow, cents: number): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  if (b.status !== "completed" && b.status !== "confirmed") return { ok: false, error: "Tips can be added once the job is done.", status: 409 };
  if (!Number.isInteger(cents) || cents < TIP_MIN || cents > TIP_MAX) return { ok: false, error: "Tips can be between $3 and $500.", status: 400 };
  const { data: row } = await admin.from("bookings").select("tip_cents").eq("id", b.id).single();
  if (row?.tip_cents) return { ok: false, error: "You already tipped for this job. Thank you!", status: 409 };
  const [{ data: cust }, { data: prov }] = await Promise.all([
    admin.from("stripe_accounts").select("stripe_customer_id, default_payment_method_id").eq("user_id", b.customer_id).maybeSingle(),
    admin.from("stripe_accounts").select("connect_account_id, payouts_enabled").eq("user_id", await payoutOwner(b.provider_id)).maybeSingle(),
  ]);
  if (!prov?.connect_account_id || !prov.payouts_enabled) return { ok: false, error: "This caregiver can't receive tips yet.", status: 409 };
  if (!cust?.stripe_customer_id) return { ok: false, error: "No saved card on file.", status: 402 };
  const tryCards = [b.payment_method_id, cust.default_payment_method_id].filter((x, i, a): x is string => !!x && a.indexOf(x) === i);
  for (const pm of tryCards) {
    try {
      const pi = await stripe.paymentIntents.create(
        {
          amount: cents, currency: "usd", customer: cust.stripe_customer_id, payment_method: pm, off_session: true, confirm: true,
          transfer_data: { destination: prov.connect_account_id }, application_fee_amount: tipFee(cents), description: `Nurtche tip for booking ${b.id}`, metadata: { booking_id: b.id, kind: "tip" },
        },
        { idempotencyKey: `tip-${b.id}` },
      );
      if (pi.status !== "succeeded") continue;
      await admin.from("bookings").update({ tip_cents: cents, tip_payment_intent_id: pi.id }).eq("id", b.id);
      await admin.rpc("notify_user", { p_user: b.provider_id, p_kind: "tip", p_title: "You received a tip", p_body: `A customer added a $${(cents / 100).toFixed(2)} tip. After card processing ($${(tipFee(cents) / 100).toFixed(2)}) you receive $${((cents - tipFee(cents)) / 100).toFixed(2)}. Thank you for the great care!`, p_link: "/dashboard?view=caregiver", p_email: true });
      return { ok: true };
    } catch { /* try the next card */ }
  }
  return { ok: false, error: "The tip could not be charged. You were not charged.", status: 402 };
}
