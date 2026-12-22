import { admin, getUser } from "@/lib/server";

// A caregiver can open a conversation with a seeker who has sent them a booking request (or booked them).
// Seekers start conversations themselves; this is the caregiver's side.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { booking_id?: string };
  const { data: bk } = await admin.from("bookings").select("id, customer_id, provider_id, status").eq("id", String(b.booking_id ?? "")).maybeSingle();
  if (!bk || bk.provider_id !== user.id) return Response.json({ error: "Booking not found." }, { status: 404 });
  if (!["requested", "confirmed", "completed"].includes(bk.status)) return Response.json({ error: "You can only message about an open or past booking." }, { status: 409 });
  const { data: existing } = await admin.from("conversations").select("id").eq("customer_id", bk.customer_id).eq("provider_id", user.id).maybeSingle();
  if (existing) return Response.json({ id: existing.id });
  const { data: created, error } = await admin.from("conversations").insert({ customer_id: bk.customer_id, provider_id: user.id }).select("id").single();
  if (error || !created) return Response.json({ error: error?.message?.startsWith("blocked") ? "You can't message this person." : "Could not start the conversation." }, { status: 400 });
  return Response.json({ id: created.id });
}
