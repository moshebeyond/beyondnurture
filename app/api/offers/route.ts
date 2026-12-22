import { admin, getUser } from "@/lib/server";
import { acceptBooking } from "@/lib/accept";
import { flushNotificationEmails } from "@/lib/notify";

const str = (v: unknown) => (typeof v === "string" ? v : "");

// Private offers: a caregiver sets a custom price and time for one customer. It ignores the caregiver's
// usual calendar (they chose it), and when the customer accepts, the booking is confirmed and charged straight away.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = str(body.action);

  if (action === "create") {
    const { data: prov } = await admin.from("provider_profiles").select("id, display_name, status").eq("id", user.id).maybeSingle();
    if (!prov || prov.status !== "approved") return Response.json({ error: "Only approved caregivers can make offers." }, { status: 403 });
    const customer = str(body.customer_id);
    const listing = str(body.listing_id);
    const startsAt = new Date(str(body.starts_at));
    const hours = Number(body.hours), rate = Number(body.hourly_rate);
    if (!customer || customer === user.id) return Response.json({ error: "Choose a customer." }, { status: 400 });
    if (!(startsAt.getTime() > Date.now())) return Response.json({ error: "Choose a time in the future." }, { status: 400 });
    if (!(hours > 0 && hours <= 12)) return Response.json({ error: "Hours must be between 0.5 and 12." }, { status: 400 });
    if (!(rate >= 1 && rate <= 1000)) return Response.json({ error: "Enter an hourly price between $1 and $1000." }, { status: 400 });
    const { data: l } = await admin.from("provider_listings").select("id").eq("id", listing).eq("provider_id", user.id).maybeSingle();
    if (!l) return Response.json({ error: "Choose one of your services." }, { status: 400 });
    // Only for people you have already dealt with, so offers can't be used to spam strangers.
    const [{ count: c1 }, { count: c2 }] = await Promise.all([
      admin.from("bookings").select("id", { count: "exact", head: true }).eq("customer_id", customer).eq("provider_id", user.id),
      admin.from("conversations").select("id", { count: "exact", head: true }).eq("customer_id", customer).eq("provider_id", user.id),
    ]);
    if (!(c1 || c2)) return Response.json({ error: "You can send offers to customers who booked or messaged you." }, { status: 403 });
    const { data: o, error } = await admin.from("private_offers").insert({
      provider_id: user.id, customer_id: customer, listing_id: listing, starts_at: startsAt.toISOString(), hours, hourly_rate: rate,
      notes: str(body.notes).trim().slice(0, 500) || null, expires_at: new Date(Math.min(startsAt.getTime(), Date.now() + 7 * 86400e3)).toISOString(),
    }).select("id").single();
    if (error || !o) return Response.json({ error: "Could not save the offer." }, { status: 500 });
    await admin.rpc("notify_user", { p_user: customer, p_kind: "private_offer", p_title: "You have a private offer", p_body: `${prov.display_name} sent you a private offer: $${rate}/hr for ${hours} hr. Open My bookings to accept.`, p_link: "/settings/bookings", p_email: true });
    await flushNotificationEmails();
    return Response.json({ ok: true, id: o.id });
  }

  const id = str(body.id);
  const { data: o } = await admin.from("private_offers").select("*").eq("id", id).maybeSingle();
  if (!o) return Response.json({ error: "Offer not found." }, { status: 404 });

  if (action === "withdraw") {
    if (o.provider_id !== user.id) return Response.json({ error: "Offer not found." }, { status: 404 });
    await admin.from("private_offers").update({ status: "withdrawn" }).eq("id", id).eq("status", "offered");
    return Response.json({ ok: true });
  }
  if (o.customer_id !== user.id) return Response.json({ error: "Offer not found." }, { status: 404 });
  if (o.status !== "offered") return Response.json({ error: "This offer is no longer open." }, { status: 409 });
  if (o.expires_at && new Date(o.expires_at).getTime() < Date.now()) {
    await admin.from("private_offers").update({ status: "expired" }).eq("id", id);
    return Response.json({ error: "This offer has expired." }, { status: 409 });
  }

  if (action === "decline") {
    await admin.from("private_offers").update({ status: "declined" }).eq("id", id);
    await admin.rpc("notify_user", { p_user: o.provider_id, p_kind: "private_offer", p_title: "Offer declined", p_body: "A customer declined your private offer.", p_link: "/dashboard?view=caregiver&tab=requests", p_email: false });
    return Response.json({ ok: true });
  }

  if (action === "accept") {
    const addr = str(body.address_id);
    if (!addr) return Response.json({ error: "Choose where you need care." }, { status: 400 });
    const { data: cust } = await admin.from("stripe_accounts").select("default_payment_method_id").eq("user_id", user.id).maybeSingle();
    if (!cust?.default_payment_method_id) return Response.json({ error: "Please add a card first (Settings, Payment).", needCard: true }, { status: 402 });
    const { data: bk, error } = await admin.from("bookings").insert({
      customer_id: user.id, provider_id: o.provider_id, listing_id: o.listing_id, starts_at: o.starts_at, hours: o.hours, address_id: addr,
      notes: o.notes, offer_id: o.id, head_count: 1, payment_method_id: cust.default_payment_method_id, one_time_card: false,
    }).select("*").single();
    if (error || !bk) return Response.json({ error: error?.message.includes("not available") ? "The caregiver already has a confirmed booking at that time." : "Could not create the booking." }, { status: 409 });
    await admin.from("private_offers").update({ status: "accepted", booking_id: bk.id }).eq("id", id);
    const r = await acceptBooking(bk, o.provider_id);
    await flushNotificationEmails();
    if (!r.ok) {
      await admin.from("bookings").update({ status: "cancelled" }).eq("id", bk.id);
      await admin.from("private_offers").update({ status: "offered", booking_id: null }).eq("id", id);
      return Response.json({ error: r.error }, { status: r.status });
    }
    return Response.json({ ok: true, booking_id: bk.id });
  }
  return Response.json({ error: "Unknown action." }, { status: 400 });
}
