import { getBooking, getUser } from "@/lib/server";
import { acceptBooking } from "@/lib/accept";

// Caregiver accepts: charge the customer's saved card, then confirm the booking.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const b = await getBooking(id);
  if (!b || b.provider_id !== user.id) return Response.json({ error: "Booking not found." }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as { caregiver_id?: string };
  const r = await acceptBooking(b, user.id, body.caregiver_id ?? null);
  return r.ok ? Response.json({ ok: true }) : Response.json({ error: r.error, ...(r.code ? { code: r.code } : {}) }, { status: r.status });
}
