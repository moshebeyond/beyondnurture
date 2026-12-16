import { admin, getUser } from "@/lib/server";
import { flushNotificationEmails } from "@/lib/notify";

// Customer adds hours to a confirmed job: creates a follow-on request right after it, for the same caregiver.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { hours?: number };
  const hours = Math.round(Number(body.hours) * 2) / 2;
  if (!(hours >= 1 && hours <= 8)) return Response.json({ error: "Choose between 1 and 8 extra hours." }, { status: 400 });
  const { data: b } = await admin.from("bookings").select("*").eq("id", id).maybeSingle();
  if (!b || b.customer_id !== user.id) return Response.json({ error: "Booking not found." }, { status: 404 });
  if (b.status !== "confirmed" || b.payment_status !== "paid") return Response.json({ error: "You can add hours to a confirmed, paid booking." }, { status: 409 });
  const end = new Date(new Date(b.starts_at).getTime() + Number(b.hours) * 3600_000);
  if (end.getTime() < Date.now()) return Response.json({ error: "This job has already ended. Please book again instead." }, { status: 409 });
  const { error } = await admin.from("bookings").insert({
    customer_id: user.id, provider_id: b.provider_id, listing_id: b.listing_id, starts_at: end.toISOString(), hours,
    notes: `Extra hours added to the booking that ends at this time.${b.notes ? ` ${b.notes}` : ""}`.slice(0, 1000),
    address_id: b.address_id, head_count: b.head_count ?? 1,
    payment_method_id: b.payment_method_id ?? null, one_time_card: !!b.one_time_card,
  });
  if (error) {
    return Response.json({ error: error.message.includes("not available") ? "The caregiver isn't available for those extra hours." : error.message.startsWith("blocked") ? "You can't book this caregiver." : "We couldn't send the request." }, { status: 409 });
  }
  await flushNotificationEmails();
  return Response.json({ ok: true });
}
