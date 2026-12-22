import { getBooking, getUser } from "@/lib/server";
import { chargeTip } from "@/lib/tip";
import { flushNotificationEmails } from "@/lib/notify";

// After the job is done the customer can say thanks with a tip. All of it goes to the caregiver.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const b = await getBooking(id);
  if (!b || b.customer_id !== user.id) return Response.json({ error: "Booking not found." }, { status: 404 });
  if (b.status !== "completed") return Response.json({ error: "Tips can be added once the job is complete." }, { status: 409 });
  const body = (await req.json().catch(() => ({}))) as { cents?: number };
  const r = await chargeTip(b, Math.round(Number(body.cents)));
  if (!r.ok) return Response.json({ error: r.error }, { status: r.status });
  await flushNotificationEmails();
  return Response.json({ ok: true });
}
