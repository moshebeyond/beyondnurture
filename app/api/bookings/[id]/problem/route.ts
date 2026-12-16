import { flushNotificationEmails } from "@/lib/notify";
import { admin, getUser } from "@/lib/server";
import { notifyAdmins } from "@/lib/mail";

const REASONS = ["The caregiver didn't show up", "Left early or arrived very late", "Damage or theft", "I felt unsafe", "Not what we agreed", "Other"];

// The customer says something went wrong. The caregiver's payout is frozen until an admin decides.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const { id } = await ctx.params;
  const b = (await req.json().catch(() => ({}))) as { reason?: string; details?: string };
  const reason = String(b.reason ?? "");
  const details = String(b.details ?? "").trim().slice(0, 2000);
  if (!REASONS.includes(reason)) return Response.json({ error: "Please choose what went wrong." }, { status: 400 });

  const { data: bk } = await admin.from("bookings").select("id, customer_id, provider_id, starts_at, status, payment_status, payout_hold").eq("id", id).maybeSingle();
  if (!bk || bk.customer_id !== user.id) return Response.json({ error: "Booking not found." }, { status: 404 });
  if (bk.payment_status !== "paid") return Response.json({ error: "This booking's payment has already been settled. Please email hello@nurtche.com." }, { status: 409 });
  if (!["confirmed", "completed"].includes(bk.status)) return Response.json({ error: "Only a booked job can be reported." }, { status: 409 });
  if (new Date(bk.starts_at).getTime() > Date.now()) return Response.json({ error: "You can report a problem once the job has started." }, { status: 409 });
  if (bk.payout_hold) return Response.json({ ok: true }); // already reported

  await admin.from("bookings").update({ payout_hold: true, problem_at: new Date().toISOString() }).eq("id", id);
  await admin.from("reports").insert({ reporter_id: user.id, reported_id: bk.provider_id, booking_id: id, reason: `Booking problem: ${reason}`, details: details || null });
  await notifyAdmins(`Booking problem: ${reason}`, `A customer reported a problem on a booking. The caregiver's payout is on hold.\n\n${details || "No details."}\n\nDecide in the admin portal, Reports tab: https://nurtche.com/admin?tab=reports`).catch(() => {});
  await flushNotificationEmails();
  return Response.json({ ok: true });
}
