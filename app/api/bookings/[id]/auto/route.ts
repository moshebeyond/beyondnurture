import { admin, getBooking, getUser } from "@/lib/server";
import { acceptBooking } from "@/lib/accept";
import { flushNotificationEmails } from "@/lib/notify";

// Called by the customer right after they send a request. If the caregiver has auto-accept on
// (for this listing, or by default), the request is accepted and the card is charged straight away.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const b = await getBooking(id);
  if (!b || b.customer_id !== user.id) return Response.json({ error: "Booking not found." }, { status: 404 });
  if (b.status !== "requested") return Response.json({ auto: false });

  const { data: prov } = await admin.from("provider_profiles").select("auto_accept, agency_id").eq("id", b.provider_id).maybeSingle();
  // Agencies must pick a caregiver for every booking, so nothing is auto-accepted for them.
  if (prov?.agency_id) return Response.json({ auto: false });
  let on = !!prov?.auto_accept;
  const listingId = (b as unknown as { listing_id?: string | null }).listing_id;
  if (listingId) {
    const { data: l } = await admin.from("provider_listings").select("auto_accept").eq("id", listingId).maybeSingle();
    if (l && l.auto_accept !== null && l.auto_accept !== undefined) on = !!l.auto_accept;
  }
  if (!on) return Response.json({ auto: false });

  const r = await acceptBooking(b, b.provider_id);
  await flushNotificationEmails();
  // If it could not be auto-accepted (for example the card failed), the request stays for the caregiver or the customer to handle.
  return Response.json({ auto: r.ok, ...(r.ok ? {} : { reason: r.error }) });
}
