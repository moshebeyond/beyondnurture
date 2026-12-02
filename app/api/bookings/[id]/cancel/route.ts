import { admin, getBooking, getUser, stripe } from "@/lib/server";

// Cancel a confirmed booking and refund in full. Customers: up to 5 hours before start. Caregivers: any time.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const b = await getBooking(id);
  if (!b || (b.customer_id !== user.id && b.provider_id !== user.id)) return Response.json({ error: "Booking not found." }, { status: 404 });
  if (b.status !== "confirmed" || b.payment_status !== "paid") return Response.json({ error: "This booking can't be cancelled here." }, { status: 409 });
  if (b.customer_id === user.id && Date.now() > new Date(b.starts_at).getTime() - 5 * 3600_000)
    return Response.json({ error: "Bookings can only be cancelled up to 5 hours before they start." }, { status: 409 });

  await stripe.refunds.create({ payment_intent: b.payment_intent_id! }, { idempotencyKey: `refund-${b.id}` });
  await admin.from("bookings").update({ status: "cancelled", payment_status: "refunded" }).eq("id", b.id);
  return Response.json({ ok: true });
}
