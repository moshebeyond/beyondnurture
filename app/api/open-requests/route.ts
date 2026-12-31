import { admin, getUser } from "@/lib/server";
import { acceptBooking } from "@/lib/accept";
import { flushNotificationEmails } from "@/lib/notify";
import { matchCaregivers, type OpenReq } from "@/lib/openRequests";
import { LANGUAGES } from "@/lib/languages";

const str = (v: unknown) => (typeof v === "string" ? v : "");
const SERVICES = ["pet", "house", "child", "senior"];
const bad = (m: string, s = 400, extra: Record<string, unknown> = {}) => Response.json({ error: m, ...extra }, { status: s });

// Open requests: a seeker posts what they need once and matching caregivers who opted in can take it. First to accept wins.
export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return bad("Please log in.", 401);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = str(b.action);
  const now = Date.now();

  if (action === "create") {
    const mode = b.mode === "ask" ? "ask" : "book";
    const service = str(b.service);
    if (!SERVICES.includes(service)) return bad("Choose a service.");
    const startsAt = new Date(str(b.starts_at));
    if (!(startsAt.getTime() > now + 2 * 3600_000)) return bad("Choose a time at least 2 hours from now.");
    const hours = Number(b.hours), heads = Math.round(Number(b.head_count) || 1);
    if (!(hours >= 0.5 && hours <= 12)) return bad("Hours must be between 0.5 and 12.");
    if (!(heads >= 1 && heads <= 10)) return bad("Choose how many people or pets.");
    const addrId = str(b.address_id);
    const { data: addr } = await admin.from("seeker_addresses").select("id, zip").eq("id", addrId).eq("user_id", user.id).maybeSingle();
    if (!addr) return bad("Choose where you need care.");
    let pm: string | null = null;
    if (mode === "book") {
      const { data: cust } = await admin.from("stripe_accounts").select("default_payment_method_id").eq("user_id", user.id).maybeSingle();
      pm = (cust?.default_payment_method_id as string | null) ?? null;
      if (!pm) return bad("Please add a card first (Settings, Payment).", 402, { needCard: true });
    }
    const { count } = await admin.from("open_requests").select("id", { count: "exact", head: true }).eq("seeker_id", user.id).eq("status", "open");
    if ((count ?? 0) >= 5) return bad("You already have 5 open requests. Close one first.", 429);
    const maxRate = b.max_rate === "" || b.max_rate == null ? null : Number(b.max_rate);
    const minRating = b.min_rating === "" || b.min_rating == null ? null : Number(b.min_rating);
    const lang = str(b.language);
    const row = {
      seeker_id: user.id, mode, service, starts_at: startsAt.toISOString(), hours, head_count: heads, notes: str(b.notes).trim().slice(0, 600) || null,
      address_id: addr.id, payment_method_id: pm, zip: addr.zip, radius_miles: Math.min(50, Math.max(1, Math.round(Number(b.radius_miles) || 10))),
      max_rate: maxRate != null && maxRate > 0 ? maxRate : null, min_rating: minRating != null && minRating > 0 && minRating <= 5 ? minRating : null,
      language: lang && (LANGUAGES as readonly string[]).includes(lang) ? lang : null,
      expires_at: new Date(Math.min(startsAt.getTime(), now + 3 * 86400_000)).toISOString(),
    };
    const { data: r, error } = await admin.from("open_requests").insert(row).select("*").single();
    if (error || !r) return bad("Could not post your request.", 500);
    const matches = await matchCaregivers(r as OpenReq);
    await admin.from("open_requests").update({ matched_count: matches.length }).eq("id", r.id);
    const when = startsAt.toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    await Promise.all(matches.map((m) => admin.rpc("notify_user", { p_user: m.providerId, p_kind: "open_request", p_title: mode === "book" ? "New open request: first to accept gets it" : "A family is asking for help", p_body: `${when}, ${hours} hr. About $${m.total.toFixed(2)} at your rate.`, p_link: "/dashboard?view=caregiver&tab=open", p_email: true })));
    await flushNotificationEmails();
    return Response.json({ ok: true, id: r.id, matched: matches.length });
  }

  if (action === "mine") {
    await admin.from("open_requests").update({ status: "expired" }).eq("seeker_id", user.id).eq("status", "open").lt("expires_at", new Date().toISOString());
    const { data } = await admin.from("open_requests").select("*").eq("seeker_id", user.id).order("created_at", { ascending: false }).limit(20);
    const ids = (data ?? []).map((x) => x.id as string);
    const { data: reps } = ids.length ? await admin.from("open_request_replies").select("request_id, conversation_id").in("request_id", ids) : { data: [] as { request_id: string; conversation_id: string | null }[] };
    const names = new Map<string, string>();
    const fillers = [...new Set((data ?? []).map((x) => x.filled_by as string | null).filter(Boolean))] as string[];
    if (fillers.length) (await admin.from("provider_profiles").select("id, display_name").in("id", fillers)).data?.forEach((p) => names.set(p.id as string, (p.display_name as string) ?? "A caregiver"));
    return Response.json({ requests: (data ?? []).map((x) => ({ ...x, replies: (reps ?? []).filter((r) => r.request_id === x.id).length, filled_name: x.filled_by ? names.get(x.filled_by as string) ?? "A caregiver" : null })) });
  }

  if (action === "cancel") {
    await admin.from("open_requests").update({ status: "cancelled" }).eq("id", str(b.id)).eq("seeker_id", user.id).eq("status", "open");
    return Response.json({ ok: true });
  }
  if (action === "close") {
    await admin.from("open_requests").update({ status: "closed" }).eq("id", str(b.id)).eq("seeker_id", user.id).eq("status", "open");
    return Response.json({ ok: true });
  }

  const { data: prov } = await admin.from("provider_profiles").select("id, status, open_optin").eq("id", user.id).maybeSingle();
  if (!prov) return bad("Only caregivers can do this.", 403);

  if (action === "optin") {
    await admin.from("provider_profiles").update({ open_optin: b.on === true }).eq("id", user.id);
    return Response.json({ ok: true, on: b.on === true });
  }

  if (action === "inbox") {
    if (!prov.open_optin || prov.status !== "approved") return Response.json({ optin: !!prov.open_optin, requests: [] });
    const { data: rs } = await admin.from("open_requests").select("*").eq("status", "open").gt("expires_at", new Date().toISOString()).order("starts_at").limit(50);
    const { data: done } = await admin.from("open_request_replies").select("request_id").eq("provider_id", user.id);
    const replied = new Set((done ?? []).map((d) => d.request_id as string));
    const out = [];
    for (const r of (rs ?? []) as OpenReq[]) {
      const m = (await matchCaregivers(r, user.id))[0];
      if (!m) continue;
      out.push({ id: r.id, mode: r.mode, service: r.service, starts_at: r.starts_at, hours: r.hours, head_count: r.head_count, notes: r.notes, zip: r.zip, rate: m.rate, total: m.total, miles: m.miles, replied: replied.has(r.id) });
    }
    return Response.json({ optin: true, requests: out });
  }

  if (action === "accept" || action === "reply") {
    if (!prov.open_optin || prov.status !== "approved") return bad("Turn on open requests first.", 403);
    const { data: r } = await admin.from("open_requests").select("*").eq("id", str(b.id)).maybeSingle();
    if (!r || r.status !== "open" || new Date(r.expires_at).getTime() < now) return bad("This request is no longer open.", 409);
    const m = (await matchCaregivers(r as OpenReq, user.id))[0];
    if (!m) return bad("This request doesn't match your listing anymore.", 409);

    if (action === "reply") {
      if (r.mode !== "ask") return bad("This request is for booking. Tap Accept.", 400);
      const text = str(b.body).trim().slice(0, 1000);
      if (!text) return bad("Write a short message.");
      const { error: dup } = await admin.from("open_request_replies").insert({ request_id: r.id, provider_id: user.id });
      if (dup) return bad("You already replied to this request.", 409);
      let convId: string | null = null;
      const { data: ex } = await admin.from("conversations").select("id").eq("customer_id", r.seeker_id).eq("provider_id", user.id).maybeSingle();
      convId = ex?.id ?? null;
      if (!convId) {
        const { data: c, error } = await admin.from("conversations").insert({ customer_id: r.seeker_id, provider_id: user.id }).select("id").single();
        if (error || !c) { await admin.from("open_request_replies").delete().eq("request_id", r.id).eq("provider_id", user.id); return bad("You can't message this person.", 403); }
        convId = c.id as string;
      }
      await admin.from("messages").insert({ conversation_id: convId, sender_id: user.id, body: text });
      await admin.from("open_request_replies").update({ conversation_id: convId }).eq("request_id", r.id).eq("provider_id", user.id);
      await flushNotificationEmails();
      return Response.json({ ok: true, conversation_id: convId });
    }

    // accept: whoever claims it first gets it
    if (r.mode !== "book") return bad("This request is asking a question. Tap Reply.", 400);
    const { data: claimed } = await admin.from("open_requests").update({ status: "filled", filled_by: user.id }).eq("id", r.id).eq("status", "open").select("id");
    if (!claimed?.length) return bad("Sorry, another caregiver just took this one.", 409);
    const undo = () => admin.from("open_requests").update({ status: "open", filled_by: null, booking_id: null }).eq("id", r.id);
    const { data: bk, error } = await admin.from("bookings").insert({
      customer_id: r.seeker_id, provider_id: user.id, listing_id: m.listingId, starts_at: r.starts_at, hours: r.hours, address_id: r.address_id,
      notes: r.notes, head_count: r.head_count, payment_method_id: r.payment_method_id, one_time_card: false,
    }).select("*").single();
    if (error || !bk) { await undo(); return bad(error?.message.includes("not available") ? "You already have a booking at that time." : "Could not create the booking.", 409); }
    const res = await acceptBooking(bk, user.id);
    if (!res.ok) {
      await admin.from("bookings").update({ status: "cancelled" }).eq("id", bk.id);
      await undo();
      return bad(res.error, res.status, res.code ? { code: res.code } : {});
    }
    await admin.from("open_requests").update({ booking_id: bk.id }).eq("id", r.id);
    await flushNotificationEmails();
    return Response.json({ ok: true, booking_id: bk.id });
  }
  return bad("Unknown action.");
}
