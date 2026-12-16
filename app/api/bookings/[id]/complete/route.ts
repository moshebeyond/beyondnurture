import { admin, dropOneTimeCards, getBooking, getUser, releaseBooking, releaseTimeFor, settings } from "@/lib/server";
import { flushNotificationEmails } from "@/lib/notify";

// Customer marks the job complete: the caregiver is paid (after the new-customer hold, if any).
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const b = await getBooking(id);
  if (!b || b.customer_id !== user.id) return Response.json({ error: "Booking not found." }, { status: 404 });
  if (b.status !== "confirmed" || b.payment_status !== "paid") return Response.json({ error: "This booking can't be completed." }, { status: 409 });
  if (Date.now() < new Date(b.starts_at).getTime()) return Response.json({ error: "You can mark a job complete after it starts." }, { status: 409 });

  const st = await settings();
  const release_after = await releaseTimeFor(b.customer_id, st.holdHours);
  await admin.from("bookings").update({ status: "completed", release_after }).eq("id", b.id);
  const fresh = await getBooking(b.id);
  const result = fresh ? await releaseBooking(fresh) : "skipped";
  await dropOneTimeCards(b.customer_id);
  await flushNotificationEmails();
  return Response.json({ ok: true, payout: result });
}
