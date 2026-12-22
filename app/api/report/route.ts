import { admin, getUser } from "@/lib/server";
import { notifyAdmins } from "@/lib/mail";

const REASONS = ["Felt unsafe", "Harassment or inappropriate messages", "No-show or unreliable", "Asked to pay or book outside the app", "Fake profile or false information", "Other"];

// Any logged-in person can report someone they have a booking or conversation with.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { reported_id?: string; booking_id?: string; conversation_id?: string; from_listing?: boolean; reason?: string; details?: string };
  const reported = String(b.reported_id ?? "");
  const reason = String(b.reason ?? "");
  const details = String(b.details ?? "").trim().slice(0, 2000);
  if (!reported || reported === user.id) return Response.json({ error: "Nobody to report." }, { status: 400 });
  if (!REASONS.includes(reason)) return Response.json({ error: "Please choose a reason." }, { status: 400 });

  // Only people who actually dealt with each other can report (stops drive-by spam).
  const [{ count: c1 }, { count: c2 }, { count: c3 }] = await Promise.all([
    admin.from("bookings").select("id", { count: "exact", head: true }).or(`and(customer_id.eq.${user.id},provider_id.eq.${reported}),and(customer_id.eq.${reported},provider_id.eq.${user.id})`),
    admin.from("conversations").select("id", { count: "exact", head: true }).or(`and(customer_id.eq.${user.id},provider_id.eq.${reported}),and(customer_id.eq.${reported},provider_id.eq.${user.id})`),
    admin.from("reports").select("id", { count: "exact", head: true }).eq("reporter_id", user.id).gte("created_at", new Date(Date.now() - 86400e3).toISOString()),
  ]);
  // A caregiver's public listing can be reported by any logged-in person (rate-limited below).
  let listingOk = false;
  if (b.from_listing) { const { data: pp } = await admin.from("provider_profiles").select("id").eq("id", reported).maybeSingle(); listingOk = !!pp; }
  if (!(c1 || c2 || listingOk)) return Response.json({ error: "You can only report someone you have messaged or booked." }, { status: 403 });
  if ((c3 ?? 0) >= 10) return Response.json({ error: "Too many reports today. Please email hello@nurtche.com." }, { status: 429 });

  const { error } = await admin.from("reports").insert({
    reporter_id: user.id, reported_id: reported, reason, details: details || null,
    booking_id: b.booking_id || null, conversation_id: b.conversation_id || null,
  });
  if (error) { console.error("report insert failed:", error.message); return Response.json({ error: "Could not send your report." }, { status: 500 }); }
  await notifyAdmins(`New report: ${reason}`, `A user filed a report (${reason}).\n\n${details || "No details."}\n\nOpen the admin portal, Reports tab: https://nurtche.com/admin?tab=reports`).catch(() => {});
  return Response.json({ ok: true });
}
