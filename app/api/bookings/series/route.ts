import { admin, getBooking, getUser } from "@/lib/server";
import { acceptBooking } from "@/lib/accept";
import { bgBlock } from "@/lib/bgGate";
import { flushNotificationEmails } from "@/lib/notify";

// A multi-date request is ONE request for the caregiver. Under the hood each date is its own booking (so it can be cancelled, paid and reviewed on its own).
// Caregiver: accept all, decline all, or offer only some dates. A partial offer is not final until the customer confirms it.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { series_id?: string; action?: string; caregiver_id?: string; ids?: string[] };
  if (!b.series_id) return Response.json({ error: "Bad request." }, { status: 400 });

  // ---- Customer answers a partial offer ----
  if (b.action === "confirm_offer" || b.action === "reject_offer") {
    const { data: rows } = await admin.from("bookings").select("id, provider_id, offer_caregiver_id").eq("series_id", b.series_id).eq("customer_id", user.id).eq("status", "requested").eq("partial_offer", true).order("starts_at");
    if (!rows?.length) return Response.json({ error: "This offer was already handled.", }, { status: 404 });
    if (b.action === "reject_offer") {
      await admin.from("bookings").update({ status: "cancelled", partial_offer: false }).in("id", rows.map((r) => r.id)).eq("status", "requested");
      await admin.rpc("notify_user", { p_user: rows[0].provider_id, p_kind: "booking_cancelled", p_title: "Offer declined", p_body: "The customer did not accept the partial dates. Those requests are closed.", p_link: "/dashboard?view=caregiver&tab=requests" });
      return Response.json({ ok: true });
    }
    let done = 0, failed = 0, firstError = "";
    for (const r of rows) {
      const bk = await getBooking(r.id);
      if (!bk) { failed++; continue; }
      const res = await acceptBooking(bk, bk.provider_id, r.offer_caregiver_id);
      if (res.ok) done++; else { failed++; firstError ||= res.error; }
    }
    if (!done) return Response.json({ error: firstError || "Could not confirm. Please check your card." }, { status: 400 });
    return Response.json({ ok: true, done, failed });
  }

  // ---- Caregiver side ----
  if (b.action !== "accept" && b.action !== "decline" && b.action !== "offer") return Response.json({ error: "Bad request." }, { status: 400 });
  const { data: rows } = await admin.from("bookings").select("id, customer_id, caregiver_id").eq("series_id", b.series_id).eq("provider_id", user.id).eq("status", "requested").eq("partial_offer", false).order("starts_at");
  if (!rows?.length) return Response.json({ error: "Nothing to do. These requests were already handled." }, { status: 404 });

  if (b.action === "decline") {
    await admin.from("bookings").update({ status: "cancelled" }).in("id", rows.map((r) => r.id)).eq("status", "requested");
    return Response.json({ ok: true });
  }

  if (b.action === "offer") {
    const keep = rows.filter((r) => (b.ids ?? []).includes(r.id));
    if (!keep.length) return Response.json({ error: "Choose at least one date." }, { status: 400 });
    if (keep.length === rows.length) return Response.json({ error: "Use accept all for every date." }, { status: 400 });
    const blocked = await bgBlock(user.id);
    if (blocked) return Response.json({ error: blocked.error, code: blocked.code }, { status: 403 });
    const { data: prof } = await admin.from("provider_profiles").select("agency_id, display_name").eq("id", user.id).maybeSingle();
    const cgPick = b.caregiver_id || rows[0].caregiver_id || null;
    if (prof?.agency_id && !cgPick) return Response.json({ error: "Choose which caregiver is going." }, { status: 400 });
    const keepIds = keep.map((r) => r.id);
    await admin.from("bookings").update({ partial_offer: true, offer_caregiver_id: cgPick }).in("id", keepIds).eq("status", "requested");
    await admin.from("bookings").update({ status: "cancelled" }).in("id", rows.filter((r) => !keepIds.includes(r.id)).map((r) => r.id)).eq("status", "requested");
    await admin.rpc("notify_user", {
      p_user: rows[0].customer_id, p_kind: "booking_offer", p_title: "Please confirm the dates",
      p_body: `${prof?.display_name ?? "Your caregiver"} can do ${keep.length} of the ${rows.length} dates you asked for. Open it to confirm or decline. You are not charged until you confirm.`,
      p_link: "/settings/bookings", p_email: true,
    });
    await flushNotificationEmails();
    return Response.json({ ok: true, offered: keep.length });
  }

  let done = 0, failed = 0, firstError = "", code: string | undefined;
  for (const r of rows) {
    const bk = await getBooking(r.id);
    if (!bk) { failed++; continue; }
    const res = await acceptBooking(bk, user.id, b.caregiver_id || null);
    if (res.ok) done++;
    else { failed++; firstError ||= res.error; code ||= res.code; if (res.status === 403 || res.status === 400) break; }
  }
  if (!done) return Response.json({ error: firstError || "Could not confirm.", ...(code ? { code } : {}) }, { status: 400 });
  return Response.json({ ok: true, done, failed });
}
