import { sendMail, fetchSentNotIn } from "@/lib/mail";
import { checkrConfigured, listNodesAndPackages, startCheck, defaultPackage } from "@/lib/checkr";
import { randomBytes } from "crypto";
import { admin, getUser, getBooking, releaseBooking, stripe, settings } from "@/lib/server";

type P = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const SAMPLE = "00000000-0000-4000-8000-";
const isSample = (id: string) => id.startsWith(SAMPLE);

async function authUsers() {
  const out = new Map<string, { email: string; created: string; last: string | null; banned: boolean }>();
  for (let page = 1; page <= 10; page++) {
    const { data } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    const us = data?.users ?? [];
    us.forEach((u) => out.set(u.id, { email: u.email ?? "", created: u.created_at, last: u.last_sign_in_at ?? null, banned: !!u.banned_until && new Date(u.banned_until) > new Date() }));
    if (us.length < 1000) break;
  }
  return out;
}

export async function POST(req: Request) {
  try {
    const user = await getUser(req);
    if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
    const { data: me } = await admin.from("admins").select("user_id").eq("user_id", user.id).maybeSingle();
    if (!me) return Response.json({ error: "Not allowed." }, { status: 403 });
    const body = (await req.json().catch(() => ({}))) as P;
    const action = str(body.action);
    const log = (a: string, target: string, detail?: unknown) => admin.from("admin_audit").insert({ admin_id: user.id, admin_email: user.email, action: a, target, detail: detail ?? null });
    const ok = (extra: P = {}) => Response.json({ ok: true, ...extra });
    const fail = (m: string, s = 400) => Response.json({ error: m }, { status: s });
    const sample = (v: unknown) => (body.hideSamples ? !isSample(str(v)) : true);

    switch (action) {
      case "whoami":
        return ok({ email: user.email });

      case "overview": {
        const [users, profs, provs, books, revs, listings, stickers, contacts, wait] = await Promise.all([
          authUsers(),
          admin.from("profiles").select("id, full_name, created_at"),
          admin.from("provider_profiles").select("id, display_name, status, id_verified, created_at"),
          admin.from("bookings").select("id, status, payment_status, amount_cents, fee_cents, created_at, starts_at, customer_id, provider_id, hours, service"),
          admin.from("reviews").select("rating"),
          admin.from("provider_listings").select("id, service"),
          admin.from("sticker_orders").select("id, status"),
          admin.from("contact_messages").select("id"),
          admin.from("waitlist").select("id"),
        ]);
        const hide = !!body.hideSamples;
        const P2 = (provs.data ?? []).filter((p) => !(hide && isSample(p.id)));
        const B = (books.data ?? []).filter((b) => !(hide && (isSample(b.provider_id) || isSample(b.customer_id))));
        const paid = B.filter((b) => ["paid", "released"].includes(b.payment_status));
        const days: Record<string, { bookings: number; gmv: number }> = {};
        for (let i = 29; i >= 0; i--) days[new Date(Date.now() - i * 864e5).toISOString().slice(0, 10)] = { bookings: 0, gmv: 0 };
        B.forEach((b) => { const k = b.created_at.slice(0, 10); if (days[k]) { days[k].bookings++; if (["paid", "released"].includes(b.payment_status)) days[k].gmv += (b.amount_cents ?? 0) / 100; } });
        const byStatus = (list: { status: string }[]) => list.reduce<Record<string, number>>((m, x) => ((m[x.status] = (m[x.status] ?? 0) + 1), m), {});
        const names = new Map((profs.data ?? []).map((p) => [p.id, p.full_name]));
        const svc = (listings.data ?? []).reduce<Record<string, number>>((m, l) => ((m[l.service] = (m[l.service] ?? 0) + 1), m), {});
        const ratings = revs.data ?? [];
        return ok({
          totals: {
            users: users.size, customers: (profs.data ?? []).filter((p) => !(hide && isSample(p.id))).length, caregivers: P2.length,
            pendingCaregivers: P2.filter((p) => p.status === "pending").length, approvedCaregivers: P2.filter((p) => p.status === "approved").length, suspendedCaregivers: P2.filter((p) => p.status === "suspended").length,
            unverifiedCaregivers: P2.filter((p) => !p.id_verified).length,
            bookings: B.length, gmv: paid.reduce((t, b) => t + (b.amount_cents ?? 0), 0) / 100, fees: paid.reduce((t, b) => t + (b.fee_cents ?? 0), 0) / 100,
            avgRating: ratings.length ? Math.round((ratings.reduce((t, r) => t + r.rating, 0) / ratings.length) * 10) / 10 : null, reviews: ratings.length,
            listings: (listings.data ?? []).length, stickersPending: (stickers.data ?? []).filter((s) => s.status === "new" || s.status === "pending").length,
            contact: (contacts.data ?? []).length, waitlist: (wait.data ?? []).length,
          },
          bookingsByStatus: byStatus(B), listingsByService: svc,
          series: Object.entries(days).map(([date, v]) => ({ date, ...v })),
          recentBookings: [...B].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8).map((b) => ({ ...b, customer: names.get(b.customer_id), provider: P2.find((p) => p.id === b.provider_id)?.display_name })),
          newSignups: [...(profs.data ?? [])].filter((p) => !(hide && isSample(p.id))).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8).map((p) => ({ ...p, email: users.get(p.id)?.email })),
        });
      }

      case "agencies": {
        const { data: ags } = await admin.from("agencies").select("id, name, fee_pct, status, attested_at, attested_by, created_at").order("created_at", { ascending: false });
        const { data: inv } = await admin.from("agency_invites").select("token, agency_name, email, fee_pct, expires_at, used_at, created_at").eq("kind", "agency").order("created_at", { ascending: false }).limit(50);
        const { data: pp } = await admin.from("agency_caregivers").select("agency_id").eq("active", true);
        const counts: Record<string, number> = {};
        (pp ?? []).forEach((r) => { counts[r.agency_id as string] = (counts[r.agency_id as string] ?? 0) + 1; });
        return ok({ agencies: (ags ?? []).map((a) => ({ ...a, agents: counts[a.id] ?? 0 })), invites: inv ?? [] });
      }
      case "agency_invite": {
        const name = str(body.name).trim();
        if (!name) return fail("Enter the agency name.");
        const fee = body.fee_pct === "" || body.fee_pct == null ? null : num(body.fee_pct, -1);
        if (fee !== null && (fee < 0 || fee > 100)) return fail("Fee must be between 0 and 100.");
        const token = randomBytes(24).toString("base64url");
        await admin.from("agency_invites").insert({ token, kind: "agency", agency_name: name, email: str(body.email).trim() || null, fee_pct: fee, expires_at: new Date(Date.now() + 14 * 864e5).toISOString(), created_by: user.id });
        await log("agency_invite", name, { fee });
        return ok({ link: `https://nurtche.com/agency/join?token=${token}` });
      }
      case "agency_set": {
        const id = str(body.id);
        const patch: Record<string, unknown> = {};
        if ("fee_pct" in body) { const f = body.fee_pct === "" || body.fee_pct == null ? null : num(body.fee_pct, -1); if (f !== null && (f < 0 || f > 100)) return fail("Fee must be between 0 and 100."); patch.fee_pct = f; }
        if (str(body.status) === "active" || str(body.status) === "suspended") patch.status = str(body.status);
        await admin.from("agencies").update(patch).eq("id", id);
        await log("agency_set", id, patch);
        return ok();
      }
      case "caregivers": {
        const users = await authUsers();
        const [p, l, pr, acc, st] = await Promise.all([
          admin.from("provider_profiles").select("id, display_name, city, status, id_verified, background_status, photo_url, created_at, lat, lng, zip, cancel_hours"),
          admin.from("provider_listings").select("provider_id, service, hourly_rate"),
          admin.from("profiles").select("id, full_name"),
          admin.from("stripe_accounts").select("user_id, payouts_enabled, card_last4"),
          admin.from("provider_stats").select("provider_id, review_count, avg_rating"),
        ]);
        const rows = (p.data ?? []).filter((x) => sample(x.id)).map((x) => ({
          ...x, email: users.get(x.id)?.email ?? "", banned: users.get(x.id)?.banned ?? false, last_sign_in: users.get(x.id)?.last ?? null,
          listings: (l.data ?? []).filter((y) => y.provider_id === x.id), account_name: (pr.data ?? []).find((y) => y.id === x.id)?.full_name,
          payouts: !!acc.data?.find((a) => a.user_id === x.id)?.payouts_enabled, reviews: st.data?.find((s) => s.provider_id === x.id)?.review_count ?? 0, rating: st.data?.find((s) => s.provider_id === x.id)?.avg_rating ?? null,
          sample: isSample(x.id),
        }));
        return ok({ rows });
      }

      case "caregiver_detail": {
        const id = str(body.id);
        const users = await authUsers();
        const [p, l, av, b, r, n, priv, acc, aff] = await Promise.all([
          admin.from("provider_profiles").select("*").eq("id", id).maybeSingle(),
          admin.from("provider_listings").select("*").eq("provider_id", id).order("created_at"),
          admin.from("provider_availability").select("*").eq("provider_id", id).order("weekday"),
          admin.from("bookings").select("id, starts_at, hours, status, payment_status, amount_cents, service, customer_id").eq("provider_id", id).order("starts_at", { ascending: false }).limit(50),
          admin.from("reviews").select("id, rating, comment, created_at, customer_id").eq("provider_id", id).order("created_at", { ascending: false }),
          admin.from("admin_notes").select("*").eq("subject_id", id).order("created_at", { ascending: false }),
          admin.from("user_private").select("phone, street, city, state, zip").eq("id", id).maybeSingle(),
          admin.from("stripe_accounts").select("card_last4, payouts_enabled, details_submitted, connect_account_id, stripe_customer_id").eq("user_id", id).maybeSingle(),
          admin.from("affiliates").select("code").eq("provider_id", id).maybeSingle(),
        ]);
        const u = users.get(id);
        return ok({ profile: p.data, listings: l.data, availability: av.data, bookings: b.data, reviews: r.data, notes: n.data, private: priv.data, stripe: acc.data, affiliate: aff.data, email: u?.email, banned: u?.banned, last_sign_in: u?.last, created: u?.created });
      }

      case "checkr_options": {
        if (!checkrConfigured()) return ok({ configured: false, nodes: [], packages: [], defaultPackage: "" });
        const o = await listNodesAndPackages();
        return ok({ configured: true, nodes: o.nodes, packages: o.packages, defaultPackage: await defaultPackage() });
      }
      case "checkr_checks": {
        const { data } = await admin.from("background_checks").select("id, package, node, work_state, status, result, assessment, adjudication, includes_canceled, report_status, invitation_url, report_url, eta, created_at, updated_at").eq("provider_id", str(body.id)).order("created_at", { ascending: false });
        return ok({ checks: data ?? [] });
      }
      case "checkr_start": {
        if (!checkrConfigured()) return fail("Checkr is not configured.");
        const id = str(body.id);
        const state = str(body.state).toUpperCase();
        if (!/^[A-Z]{2}$/.test(state)) return fail("Choose a work state.");
        const pkg = str(body.package) || (await defaultPackage());
        if (!pkg) return fail("Choose a package.");
        const users = await authUsers();
        const email = users.get(id)?.email;
        const { data: p } = await admin.from("provider_profiles").select("display_name, city").eq("id", id).maybeSingle();
        const { data: prof } = await admin.from("profiles").select("full_name").eq("id", id).maybeSingle();
        if (!email || !p) return fail("Caregiver not found.", 404);
        const [first, ...rest] = (prof?.full_name || p.display_name || "").trim().split(/\s+/);
        if (!first || !rest.length) return fail("This caregiver needs a first and last name first.");
        const r = await startCheck({ custom_id: id, first_name: first, last_name: rest.join(" "), email, package: pkg, state, city: str(body.city) || p.city || undefined, node: str(body.node) || undefined });
        if (!r.ok) return fail(r.error);
        await admin.from("background_checks").insert({ provider_id: id, candidate_id: r.candidate_id, invitation_id: r.invitation_id, invitation_url: r.invitation_url, package: pkg, node: str(body.node) || null, work_state: state, work_city: str(body.city) || p.city, status: "invitation_sent", started_by: user.id });
        await admin.from("provider_profiles").update({ background_status: "invitation_sent", background_cleared: false }).eq("id", id);
        await log("checkr_start", id, { package: pkg, state });
        return ok();
      }

      case "set_caregiver": {
        const id = str(body.id);
        const patch: P = {};
        if (["pending", "approved", "suspended"].includes(str(body.status))) patch.status = body.status;
        if (typeof body.id_verified === "boolean") { patch.id_verified = body.id_verified; patch.id_verified_at = body.id_verified ? new Date().toISOString() : null; }
        if (["not_started", "invitation_sent", "pending", "clear", "review", "not_eligible"].includes(str(body.background_status))) { patch.background_status = body.background_status; patch.background_cleared = body.background_status === "clear"; }
        if (typeof body.display_name === "string" && body.display_name.trim()) patch.display_name = body.display_name.trim();
        if (typeof body.city === "string") patch.city = body.city.trim() || null;
        if (typeof body.cancel_hours === "number") patch.cancel_hours = body.cancel_hours;
        if (typeof body.bg_fee_waived === "boolean") {
          patch.bg_fee_waived = body.bg_fee_waived;
          if (body.bg_fee_waived) {
            // If they already have the $3.99 monthly, stop it so they are not charged again.
            const { data: cur } = await admin.from("provider_profiles").select("bg_sub_id").eq("id", id).maybeSingle();
            if (cur?.bg_sub_id) { try { await stripe.subscriptions.cancel(cur.bg_sub_id as string); patch.bg_sub_id = null; } catch { /* leave it if Stripe refuses */ } }
          }
        }
        if (!Object.keys(patch).length) return fail("Nothing to change.");
        if (patch.status === "approved" && !isSample(id)) {
          const { data: ph } = await admin.from("provider_profiles").select("photo_url").eq("id", id).maybeSingle();
          if (!ph?.photo_url) return fail("This caregiver needs a profile photo before they can be approved.");
        }
        const { error } = await admin.from("provider_profiles").update(patch).eq("id", id);
        if (error) return fail(error.message);
        await log("set_caregiver", id, patch);
        return ok();
      }

      case "set_listing": {
        const id = str(body.id);
        const patch: P = {};
        if (body.hourly_rate !== undefined) { const v = num(body.hourly_rate); if (v < 5 || v > 500) return fail("Rate must be $5 to $500."); patch.hourly_rate = v; }
        if (body.min_hours !== undefined) patch.min_hours = num(body.min_hours, 1);
        if (body.travel_radius_miles !== undefined) patch.travel_radius_miles = num(body.travel_radius_miles, 10);
        if (typeof body.bio === "string") patch.bio = body.bio.trim() || null;
        const { error } = await admin.from("provider_listings").update(patch).eq("id", id);
        if (error) return fail(error.message);
        await log("set_listing", id, patch);
        return ok();
      }
      case "delete_listing": {
        const { error } = await admin.from("provider_listings").delete().eq("id", str(body.id));
        if (error) return fail(error.message);
        await log("delete_listing", str(body.id));
        return ok();
      }

      case "customers": {
        const users = await authUsers();
        const [p, b, acc, prov] = await Promise.all([
          admin.from("profiles").select("id, full_name, city, created_at"),
          admin.from("bookings").select("customer_id, status, amount_cents, payment_status"),
          admin.from("stripe_accounts").select("user_id, card_last4, card_brand"),
          admin.from("provider_profiles").select("id"),
        ]);
        const rows = (p.data ?? []).filter((x) => sample(x.id)).map((x) => {
          const mine = (b.data ?? []).filter((y) => y.customer_id === x.id);
          return { ...x, email: users.get(x.id)?.email ?? "", banned: users.get(x.id)?.banned ?? false, last_sign_in: users.get(x.id)?.last ?? null, bookings: mine.length, spent: mine.filter((y) => ["paid", "released"].includes(y.payment_status)).reduce((t, y) => t + (y.amount_cents ?? 0), 0) / 100, card: acc.data?.find((a) => a.user_id === x.id)?.card_last4 ?? null, caregiver: !!prov.data?.find((y) => y.id === x.id), sample: isSample(x.id) };
        });
        return ok({ rows });
      }

      case "customer_detail": {
        const id = str(body.id);
        const users = await authUsers();
        const [p, priv, b, r, n, acc, sr] = await Promise.all([
          admin.from("profiles").select("*").eq("id", id).maybeSingle(),
          admin.from("user_private").select("*").eq("id", id).maybeSingle(),
          admin.from("bookings").select("id, starts_at, hours, status, payment_status, amount_cents, service, provider_id").eq("customer_id", id).order("starts_at", { ascending: false }).limit(50),
          admin.from("reviews").select("id, rating, comment, created_at, provider_id").eq("customer_id", id),
          admin.from("admin_notes").select("*").eq("subject_id", id).order("created_at", { ascending: false }),
          admin.from("stripe_accounts").select("card_brand, card_last4, stripe_customer_id").eq("user_id", id).maybeSingle(),
          admin.from("seeker_reviews").select("id, rating, comment, created_at, provider_id").eq("customer_id", id),
        ]);
        const u = users.get(id);
        return ok({ profile: p.data, private: priv.data, bookings: b.data, reviews: r.data, seekerReviews: sr.data, notes: n.data, stripe: acc.data, email: u?.email, banned: u?.banned, last_sign_in: u?.last, created: u?.created });
      }

      case "ban_user": {
        const id = str(body.id);
        if (id === user.id) return fail("You can't block yourself.");
        const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: body.banned ? "87600h" : "none" });
        if (error) return fail(error.message);
        await log(body.banned ? "block_user" : "unblock_user", id);
        return ok();
      }

      case "add_note": {
        const note = str(body.note).trim();
        if (!note) return fail("Write a note first.");
        await admin.from("admin_notes").insert({ subject_id: str(body.id), note, admin_email: user.email });
        return ok();
      }
      case "delete_note": {
        await admin.from("admin_notes").delete().eq("id", str(body.id));
        return ok();
      }

      case "bookings": {
        const users = await authUsers();
        const [b, p, pp] = await Promise.all([
          admin.from("bookings").select("*").order("created_at", { ascending: false }).limit(1000),
          admin.from("profiles").select("id, full_name"),
          admin.from("provider_profiles").select("id, display_name"),
        ]);
        const cn = new Map((p.data ?? []).map((x) => [x.id, x.full_name]));
        const pn = new Map((pp.data ?? []).map((x) => [x.id, x.display_name]));
        const rows = (b.data ?? []).filter((x) => sample(x.provider_id) && sample(x.customer_id)).map((x) => ({ ...x, customer: cn.get(x.customer_id), customer_email: users.get(x.customer_id)?.email, provider: pn.get(x.provider_id) }));
        return ok({ rows });
      }

      case "booking_action": {
        const b = await getBooking(str(body.id));
        if (!b) return fail("Booking not found.", 404);
        const what = str(body.what);
        if (what === "cancel" || what === "refund") {
          if (b.payment_intent_id && b.payment_status === "paid") {
            await stripe.refunds.create({ payment_intent: b.payment_intent_id, reason: "requested_by_customer" }, { idempotencyKey: `admin-refund-${b.id}` });
            await admin.from("bookings").update({ status: "cancelled", payment_status: "refunded" }).eq("id", b.id);
          } else if (what === "refund") {
            return fail(b.payment_status === "released" ? "The caregiver was already paid out. Refund it from the Stripe dashboard." : "Nothing to refund on this booking.");
          } else {
            await admin.from("bookings").update({ status: "cancelled" }).eq("id", b.id);
          }
        } else if (what === "complete") {
          await admin.from("bookings").update({ status: "completed", release_after: new Date().toISOString() }).eq("id", b.id);
        } else if (what === "release") {
          await admin.from("bookings").update({ release_after: new Date().toISOString() }).eq("id", b.id);
          const fresh = await getBooking(b.id);
          const r = fresh ? await releaseBooking(fresh) : "skipped";
          await log("booking_release", b.id, { r });
          return ok({ result: r });
        } else return fail("Unknown action.");
        await log(`booking_${what}`, b.id);
        return ok();
      }

      case "reviews": {
        const [r, s, p, pp] = await Promise.all([
          admin.from("reviews").select("*").order("created_at", { ascending: false }).limit(500),
          admin.from("seeker_reviews").select("*").order("created_at", { ascending: false }).limit(500),
          admin.from("profiles").select("id, full_name"),
          admin.from("provider_profiles").select("id, display_name"),
        ]);
        const cn = new Map((p.data ?? []).map((x) => [x.id, x.full_name]));
        const pn = new Map((pp.data ?? []).map((x) => [x.id, x.display_name]));
        const m = (rows: { customer_id: string; provider_id: string; created_at: string }[] | null, kind: string) => (rows ?? []).filter((x) => sample(x.provider_id) && sample(x.customer_id)).map((x) => ({ ...x, kind, customer: cn.get(x.customer_id), provider: pn.get(x.provider_id) }));
        return ok({ rows: [...m(r.data, "caregiver"), ...m(s.data, "customer")].sort((a, b) => b.created_at.localeCompare(a.created_at)) });
      }
      case "delete_review": {
        const t = str(body.kind) === "customer" ? "seeker_reviews" : "reviews";
        const { error } = await admin.from(t).delete().eq("id", str(body.id));
        if (error) return fail(error.message);
        await log("delete_review", str(body.id), { t });
        return ok();
      }

      case "conversations": {
        const [c, m, p, pp] = await Promise.all([
          admin.from("conversations").select("*").order("created_at", { ascending: false }).limit(300),
          admin.from("messages").select("conversation_id, body, created_at").order("created_at", { ascending: false }).limit(3000),
          admin.from("profiles").select("id, full_name"),
          admin.from("provider_profiles").select("id, display_name"),
        ]);
        const cn = new Map((p.data ?? []).map((x) => [x.id, x.full_name]));
        const pn = new Map((pp.data ?? []).map((x) => [x.id, x.display_name]));
        const rows = (c.data ?? []).filter((x) => sample(x.provider_id) && sample(x.customer_id)).map((x) => {
          const ms = (m.data ?? []).filter((y) => y.conversation_id === x.id);
          return { ...x, customer: cn.get(x.customer_id), provider: pn.get(x.provider_id), count: ms.length, last: ms[0]?.body ?? "", last_at: ms[0]?.created_at ?? x.created_at };
        }).sort((a, b) => b.last_at.localeCompare(a.last_at));
        return ok({ rows });
      }
      case "conversation": {
        const id = str(body.id);
        const { data } = await admin.from("messages").select("id, sender_id, body, created_at").eq("conversation_id", id).order("created_at");
        await log("view_conversation", id);
        return ok({ rows: data ?? [] });
      }
      case "delete_message": {
        await admin.from("messages").delete().eq("id", str(body.id));
        await log("delete_message", str(body.id));
        return ok();
      }

      case "badges": {
        const [m, r] = await Promise.all([
          admin.from("mailbox").select("id", { count: "exact", head: true }).eq("direction", "in").eq("is_read", false),
          admin.from("reports").select("id", { count: "exact", head: true }).eq("status", "open"),
        ]);
        return ok({ mailbox: m.count ?? 0, reports: r.count ?? 0 });
      }
      case "reports": {
        const { data } = await admin.from("reports").select("*").order("created_at", { ascending: false }).limit(300);
        const list = data ?? [];
        const ids = Array.from(new Set(list.flatMap((x) => [x.reporter_id, x.reported_id])));
        const names = new Map<string, string>();
        if (ids.length) {
          const [{ data: pr }, { data: pp }] = await Promise.all([
            admin.from("profiles").select("id, full_name").in("id", ids),
            admin.from("provider_profiles").select("id, display_name").in("id", ids),
          ]);
          (pr ?? []).forEach((x) => x.full_name && names.set(x.id, x.full_name));
          (pp ?? []).forEach((x) => names.set(x.id, x.display_name));
        }
        const emails = new Map<string, string>();
        await Promise.all(ids.map(async (id) => { const u = await admin.auth.admin.getUserById(id); if (u.data.user?.email) emails.set(id, u.data.user.email); }));
        const bids = Array.from(new Set(list.map((x) => x.booking_id).filter(Boolean)));
        const bmap = new Map<string, Record<string, unknown>>();
        if (bids.length) {
          const { data: bs } = await admin.from("bookings").select("id, amount_cents, fee_cents, tax_cents, status, payment_status, payout_hold, starts_at, hours, service").in("id", bids);
          (bs ?? []).forEach((x) => bmap.set(x.id, x));
        }
        return ok({ rows: list.map((x) => ({ ...x, booking: x.booking_id ? bmap.get(x.booking_id) ?? null : null, reporter: names.get(x.reporter_id) ?? "Unknown", reporter_email: emails.get(x.reporter_id) ?? "", reported: names.get(x.reported_id) ?? "Unknown", reported_email: emails.get(x.reported_id) ?? "" })) });
      }
      case "report_decide": {
        const { data: rep } = await admin.from("reports").select("*").eq("id", str(body.id)).maybeSingle();
        if (!rep || !rep.booking_id) return fail("Report not found.", 404);
        const b = await getBooking(rep.booking_id);
        if (!b) return fail("Booking not found.", 404);
        const decision = str(body.decision);
        const note = str(body.note).slice(0, 2000) || null;
        if (b.payment_status !== "paid" || !b.payment_intent_id) return fail("This booking's money has already been settled. Use the Stripe dashboard.");
        const amount = b.amount_cents ?? 0;
        let result = "";
        if (decision === "refund") {
          await stripe.refunds.create({ payment_intent: b.payment_intent_id, reason: "requested_by_customer" }, { idempotencyKey: `problem-refund-${b.id}` });
          await admin.from("bookings").update({ status: "cancelled", payment_status: "refunded", payout_hold: false }).eq("id", b.id);
          result = "Full refund sent.";
        } else if (decision === "partial") {
          const cents = Math.round(num(body.cents));
          if (!(cents > 0 && cents < amount)) return fail("Enter a refund between $0.01 and the job price.");
          await stripe.refunds.create({ payment_intent: b.payment_intent_id, amount: cents }, { idempotencyKey: `problem-partial-${b.id}-${cents}` });
          const newAmount = amount - cents;
          const newFee = Math.round(((b.fee_cents ?? 0) * newAmount) / amount);
          await admin.from("bookings").update({ amount_cents: newAmount, fee_cents: newFee, tax_cents: 0, status: "completed", release_after: new Date().toISOString(), payout_hold: false }).eq("id", b.id);
          const fresh = await getBooking(b.id);
          const r = fresh ? await releaseBooking(fresh) : "skipped";
          result = `Refunded ${(cents / 100).toFixed(2)} and the rest goes to the caregiver (${r}).`;
        } else if (decision === "release") {
          await admin.from("bookings").update({ status: "completed", release_after: new Date().toISOString(), payout_hold: false }).eq("id", b.id);
          const fresh = await getBooking(b.id);
          const r = fresh ? await releaseBooking(fresh) : "skipped";
          result = `Caregiver payout released (${r}).`;
        } else return fail("Unknown decision.");
        await admin.from("reports").update({ status: "resolved", admin_note: note ? `${note}\n[${result}]` : result, resolved_at: new Date().toISOString() }).eq("id", rep.id);
        await log("report_decide_" + decision, rep.booking_id, { report: rep.id });
        return ok({ result });
      }
      case "report_update": {
        const status = body.status === "open" ? "open" : "resolved";
        await admin.from("reports").update({ status, admin_note: str(body.note).slice(0, 2000) || null, resolved_at: status === "resolved" ? new Date().toISOString() : null }).eq("id", str(body.id));
        await log("report_" + status, str(body.id));
        return ok();
      }
      case "traffic": {
        const days = Math.min(90, Math.max(1, num(body.days, 7)));
        const since = new Date(Date.now() - days * 86400000).toISOString();
        const rows: { path: string; referrer: string | null; visitor: string; device: string | null; user_id: string | null; created_at: string }[] = [];
        for (let from = 0; from < 50000; from += 1000) {
          const { data } = await admin.from("page_views").select("path, referrer, visitor, device, user_id, created_at").gte("created_at", since).order("created_at").range(from, from + 999);
          rows.push(...(data ?? []));
          if ((data ?? []).length < 1000) break;
        }
        const tally = (f: (r: (typeof rows)[number]) => string | null, uniq = false) => {
          const m = new Map<string, Set<string> | number>();
          rows.forEach((r) => { const k = f(r); if (!k) return; if (uniq) { const s = (m.get(k) as Set<string>) ?? new Set<string>(); s.add(r.visitor); m.set(k, s); } else m.set(k, ((m.get(k) as number) ?? 0) + 1); });
          return [...m.entries()].map(([k, v]) => ({ key: k, count: typeof v === "number" ? v : v.size })).sort((a, b) => b.count - a.count).slice(0, 10);
        };
        const byDay = new Map<string, { views: number; v: Set<string> }>();
        rows.forEach((r) => { const d = r.created_at.slice(0, 10); const e = byDay.get(d) ?? { views: 0, v: new Set<string>() }; e.views++; e.v.add(r.visitor); byDay.set(d, e); });
        const daily = [] as { day: string; views: number; visitors: number }[];
        for (let i = days - 1; i >= 0; i--) { const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10); const e = byDay.get(d); daily.push({ day: d, views: e?.views ?? 0, visitors: e?.v.size ?? 0 }); }
        const { count: signups } = await admin.from("profiles").select("id", { count: "exact", head: true }).gte("created_at", since);
        return ok({
          views: rows.length, visitors: new Set(rows.map((r) => r.visitor)).size, signedIn: new Set(rows.filter((r) => r.user_id).map((r) => r.visitor)).size,
          mobile: rows.filter((r) => r.device === "mobile").length, signups: signups ?? 0, daily,
          pages: tally((r) => r.path), referrers: tally((r) => r.referrer, true),
        });
      }
      case "mailbox": {
        try {
          const { data: ex } = await admin.from("mailbox").select("external_id").eq("direction", "out").not("external_id", "is", null).limit(5000);
          const fresh = await fetchSentNotIn(new Set((ex ?? []).map((x) => x.external_id as string)));
          if (fresh.length) await admin.from("mailbox").upsert(fresh, { onConflict: "external_id", ignoreDuplicates: true });
        } catch { /* sent-mail sync is best effort */ }
        const { data } = await admin.from("mailbox").select("*").order("created_at", { ascending: false }).limit(1000);
        return ok({ mail: data ?? [], sendReady: !!process.env.RESEND_API_KEY, receiveReady: !!process.env.RESEND_WEBHOOK_SECRET });
      }
      case "mailbox_read": {
        await admin.from("mailbox").update({ is_read: body.read !== false }).eq("id", str(body.id));
        return ok();
      }
      case "mailbox_read_many": {
        const ids = (Array.isArray(body.ids) ? body.ids : []).map((x) => str(x)).filter(Boolean).slice(0, 200);
        if (ids.length) await admin.from("mailbox").update({ is_read: body.read !== false }).in("id", ids);
        return ok();
      }
      case "mailbox_delete_many": {
        const ids = (Array.isArray(body.ids) ? body.ids : []).map((x) => str(x)).filter(Boolean).slice(0, 200);
        if (ids.length) { await admin.from("mailbox").delete().in("id", ids); await log("mailbox_delete", ids.join(","), { count: ids.length }); }
        return ok();
      }
      case "mailbox_send": {
        const to = str(body.to).trim(), subject = str(body.subject).trim(), text = str(body.text).trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return fail("Enter a valid email address.");
        if (!subject || !text) return fail("Add a subject and a message.");
        const inReplyTo = str(body.in_reply_to) || null;
        const raw = Array.isArray(body.attachments) ? (body.attachments as unknown[]) : [];
        const attachments = raw.slice(0, 10).map((a) => {
          const o = (a ?? {}) as Record<string, unknown>;
          return { filename: str(o.filename).replace(/[\\/]/g, "_").slice(0, 150), content: str(o.content) };
        }).filter((a) => a.filename && /^[A-Za-z0-9+/=]+$/.test(a.content));
        if (attachments.reduce((n, a) => n + a.content.length, 0) > 4_000_000) return fail("Attachments are too big. Keep them under 3 MB total.");
        const r = await sendMail({ to, subject, text, inReplyTo, attachments });
        if (!r.ok) return fail(r.error);
        const saved = attachments.length ? `${text}\n\n[Attached: ${attachments.map((a) => a.filename).join(", ")}]` : text;
        await admin.from("mailbox").insert({ direction: "out", external_id: r.id || null, in_reply_to: inReplyTo, from_addr: "hello@nurtche.com", to_addr: to, subject, body_text: saved, is_read: true });
        await log("mailbox_send", to, { subject, files: attachments.length });
        return ok();
      }
      case "mailbox_delete": {
        await admin.from("mailbox").delete().eq("id", str(body.id));
        await log("mailbox_delete", str(body.id));
        return ok();
      }

      case "inbox": {
        const [c, w] = await Promise.all([
          admin.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(300),
          admin.from("waitlist").select("*").order("created_at", { ascending: false }).limit(1000),
        ]);
        return ok({ contact: c.data ?? [], waitlist: w.data ?? [] });
      }
      case "delete_inbox": {
        const t = str(body.table) === "waitlist" ? "waitlist" : "contact_messages";
        await admin.from(t).delete().eq("id", str(body.id));
        await log("delete_inbox", str(body.id), { t });
        return ok();
      }

      case "stickers": {
        const [s, p] = await Promise.all([admin.from("sticker_orders").select("*").order("created_at", { ascending: false }), admin.from("provider_profiles").select("id, display_name")]);
        const pn = new Map((p.data ?? []).map((x) => [x.id, x.display_name]));
        return ok({ rows: (s.data ?? []).map((x) => ({ ...x, name: pn.get(x.user_id) })) });
      }
      case "set_sticker": {
        const s = str(body.status);
        if (!["new", "pending", "printed", "shipped", "cancelled"].includes(s)) return fail("Unknown status.");
        const { error } = await admin.from("sticker_orders").update({ status: s }).eq("id", str(body.id));
        if (error) return fail(error.message);
        await log("set_sticker", str(body.id), { s });
        return ok();
      }

      case "affiliates": {
        const [a, r, c, p] = await Promise.all([
          admin.from("affiliates").select("*"),
          admin.from("referrals").select("referrer_id, referred_id, created_at"),
          admin.from("affiliate_commissions").select("*"),
          admin.from("provider_profiles").select("id, display_name"),
        ]);
        const rows = (a.data ?? []).filter((x) => sample(x.provider_id)).map((x) => {
          const cs = (c.data ?? []).filter((y) => y.referrer_id === x.provider_id);
          return { provider_id: x.provider_id, code: x.code, name: p.data?.find((y) => y.id === x.provider_id)?.display_name, referrals: (r.data ?? []).filter((y) => y.referrer_id === x.provider_id).length, earned: cs.reduce((t, y) => t + y.amount_cents, 0) / 100, unpaid: cs.filter((y) => y.status !== "paid").reduce((t, y) => t + y.amount_cents, 0) / 100 };
        });
        return ok({ rows, commissions: (c.data ?? []).slice(0, 200) });
      }
      case "pay_commissions": {
        const { error } = await admin.from("affiliate_commissions").update({ status: "paid" }).eq("referrer_id", str(body.id)).neq("status", "paid");
        if (error) return fail(error.message);
        await log("pay_commissions", str(body.id));
        return ok();
      }

      case "get_settings": {
        const st = await settings();
        return ok({ settings: { platform_fee_pct: st.feePct, tax_rate_pct: st.taxPct, new_seeker_hold_hours: st.holdHours, auto_release_hours: st.autoReleaseHours } });
      }
      case "save_settings": {
        const s = (body.settings ?? {}) as Record<string, unknown>;
        const keys = ["platform_fee_pct", "tax_rate_pct", "new_seeker_hold_hours", "auto_release_hours"];
        for (const k of keys) {
          if (s[k] === undefined) continue;
          const v = num(s[k], NaN);
          if (!(v >= 0 && v <= (k.includes("pct") ? 60 : 720))) return fail(`Invalid value for ${k}.`);
          await admin.from("app_settings").upsert({ key: k, value: v });
        }
        await log("save_settings", "app_settings", s);
        return ok();
      }

      case "admins": {
        const { data } = await admin.from("admins").select("*").order("created_at");
        return ok({ rows: data ?? [], me: user.id });
      }
      case "add_admin": {
        const email = str(body.email).trim().toLowerCase();
        const users = await authUsers();
        const found = [...users.entries()].find(([, u]) => u.email.toLowerCase() === email);
        if (!found) return fail("No account with that email. They need to sign up first.");
        await admin.from("admins").upsert({ user_id: found[0], email });
        await log("add_admin", email);
        return ok();
      }
      case "remove_admin": {
        const id = str(body.id);
        if (id === user.id) return fail("You can't remove yourself.");
        await admin.from("admins").delete().eq("user_id", id);
        await log("remove_admin", id);
        return ok();
      }

      case "media_queue": {
        const { data } = await admin.from("provider_media").select("id, provider_id, kind, badge_type, label, file_path, status, reject_reason, created_at, reviewed_at").order("created_at", { ascending: false }).limit(300);
        const ids = Array.from(new Set((data ?? []).map((m) => m.provider_id)));
        const { data: ps } = ids.length ? await admin.from("provider_profiles").select("id, display_name").in("id", ids) : { data: [] };
        const names = new Map((ps ?? []).map((p) => [p.id, p.display_name]));
        const rows = await Promise.all((data ?? []).map(async ({ file_path, ...m }) => {
          const { data: u } = await admin.storage.from("caregiver-media").createSignedUrl(file_path, 3600);
          return { ...m, caregiver: names.get(m.provider_id) ?? "Caregiver", url: u?.signedUrl ?? null, isPdf: file_path.endsWith(".pdf") };
        }));
        return ok({ rows });
      }

      case "review_media": {
        const id = str(body.id);
        const decision = str(body.decision);
        if (decision !== "approved" && decision !== "rejected") return fail("Pick approve or reject.");
        const { data: m } = await admin.from("provider_media").select("id, kind, badge_type").eq("id", id).maybeSingle();
        if (!m) return fail("Not found.", 404);
        const reason = str(body.reason).trim().slice(0, 200);
        await admin.from("provider_media").update({ status: decision, reject_reason: decision === "rejected" ? reason || "Not approved." : null, reviewed_at: new Date().toISOString(), reviewed_by: user.id }).eq("id", id);
        await log(`media_${decision}`, id, { kind: m.kind, badge: m.badge_type });
        return ok();
      }

      case "audit": {
        const { data } = await admin.from("admin_audit").select("*").order("created_at", { ascending: false }).limit(300);
        return ok({ rows: data ?? [] });
      }

      case "sample_count": {
        const { data } = await admin.from("provider_profiles").select("id").limit(1000);
        return ok({ count: (data ?? []).filter((x) => isSample(x.id)).length });
      }
      case "delete_samples": {
        if (body.confirm !== "DELETE SAMPLES") return fail("Type DELETE SAMPLES to confirm.");
        const { data, error } = await admin.rpc("admin_delete_samples");
        if (error) return fail(error.message);
        await log("delete_samples", "sample data", data);
        return ok({ result: data });
      }

      default:
        return fail("Unknown action.");
    }
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
