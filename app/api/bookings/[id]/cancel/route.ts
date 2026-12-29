import { admin, dropOneTimeCards, getBooking, getUser, stripe } from "@/lib/server";
import { flushNotificationEmails } from "@/lib/notify";

// Cancel a confirmed booking and refund in full. Both sides: only up to the cancellation window before start (default 5 hours).
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const b = await getBooking(id);
  if (!b || (b.customer_id !== user.id && b.provider_id !== user.id)) return Response.json({ error: "Booking not found." }, { status: 404 });
  if (b.status !== "confirmed" || b.payment_status !== "paid") return Response.json({ error: "This booking can't be cancelled here." }, { status: 409 });
  const windowHours = b.cancel_hours ?? 5;
  // The same cancellation window applies to both sides.
  if (Date.now() > new Date(b.starts_at).getTime() - windowHours * 3600_000)
    return Response.json({ error: `Cancellation closes ${windowHours} hour${windowHours === 1 ? "" : "s"} before the job starts, for both sides.` }, { status: 409 });

  await stripe.refunds.create({ payment_intent: b.payment_intent_id! }, { idempotencyKey: `refund-${b.id}` });
  await admin.from("bookings").update({ status: "cancelled", payment_status: "refunded", cancelled_by: user.id }).eq("id", b.id);
  await dropOneTimeCards(b.customer_id);
  await flushNotificationEmails();
  return Response.json({ ok: true });
}
