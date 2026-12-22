import { admin, dropOneTimeCards, getBooking, getUser, releaseBooking, releaseTimeFor, settings } from "@/lib/server";
import { flushNotificationEmails } from "@/lib/notify";
import { chargeTip } from "@/lib/tip";

// Customer marks the job complete, and must leave a rating for the caregiver. The caregiver is paid (after the new-customer hold, if any).
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const b = await getBooking(id);
  if (!b || b.customer_id !== user.id) return Response.json({ error: "Booking not found." }, { status: 404 });
  if (b.status !== "confirmed" || b.payment_status !== "paid") return Response.json({ error: "This booking can't be completed." }, { status: 409 });
  if (Date.now() < new Date(b.starts_at).getTime()) return Response.json({ error: "You can mark a job complete after it starts." }, { status: 409 });

  const body = (await req.json().catch(() => ({}))) as { rating?: number; comment?: string; tip_cents?: number };
  const rating = Math.round(Number(body.rating));
  if (!(rating >= 1 && rating <= 5)) return Response.json({ error: "Please rate your caregiver (1 to 5 stars) to complete the job." }, { status: 400 });
  const comment = String(body.comment ?? "").trim().slice(0, 1000) || null;

  const { count } = await admin.from("reviews").select("id", { count: "exact", head: true }).eq("booking_id", b.id);
  if (!count) {
    const { error } = await admin.from("reviews").insert({ booking_id: b.id, provider_id: b.provider_id, customer_id: b.customer_id, rating, comment });
    if (error) return Response.json({ error: "Could not save your rating. Please try again." }, { status: 500 });
  }

  const st = await settings();
  const release_after = await releaseTimeFor(b.customer_id, st.holdHours);
  await admin.from("bookings").update({ status: "completed", release_after }).eq("id", b.id);
  const fresh = await getBooking(b.id);

  // Optional tip, charged before a one-time card is removed.
  let tip: string | null = null;
  const tipCents = Math.round(Number(body.tip_cents ?? 0));
  if (tipCents > 0 && fresh) { const t = await chargeTip(fresh, tipCents); if (!t.ok) tip = t.error; }

  const result = fresh ? await releaseBooking(fresh) : "skipped";
  await dropOneTimeCards(b.customer_id);
  await admin.rpc("notify_user", { p_user: b.provider_id, p_kind: "job_complete", p_title: "Job complete: how was it?", p_body: "The customer marked your job complete. Please leave them a review.", p_link: "/dashboard?view=caregiver&tab=requests", p_email: true });
  await flushNotificationEmails();
  return Response.json({ ok: true, payout: result, tipError: tip });
}
