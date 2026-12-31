"use client";

import { ProblemButton } from "@/components/ProblemButton";
import type { Service } from "@/lib/supabase";
import { countNoun } from "@/lib/headcount";
import { BlockButton } from "@/components/BlockButton";
import { ReportButton } from "@/components/ReportButton";
import { useCallback, useEffect, useRef, useState } from "react";
import { useUnread, markRead, seenSet, saveSeen } from "@/lib/useUnread";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { callApi } from "@/lib/api";

type Booking = {
  id: string;
  customer_id: string;
  provider_id: string;
  starts_at: string;
  hours: number;
  notes: string | null;
  cancel_hours: number;
  status: "requested" | "confirmed" | "completed" | "cancelled" | "expired";
  tip_cents: number | null;
  options: { label: string }[] | null;
  series_id?: string | null;
  partial_offer?: boolean | null;
  series_index: number | null;
  series_total: number | null;
  amount_cents: number | null;
  hourly_rate: number | null;
  head_count: number | null;
  listing_id: string | null;
  payment_status: string | null;
  payout_hold: boolean | null;
  extra_rate: number | null;
  included_count: number | null;
  service: Service | null;
  provider: { display_name: string; hourly_rate: number } | null;
};
const LABEL: Record<Booking["status"], string> = { requested: "Waiting for caregiver", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled", expired: "Expired (no charge)" };
const TONE: Record<Booking["status"], string> = { requested: "bg-[#FCEBCB] text-[#8A5A00]", confirmed: "bg-[#DDF1E6] text-[#0B5F4D]", completed: "bg-[#EEF3EE] text-[#26332B]", cancelled: "bg-[#F1ECE6] text-[#5B6B5F]", expired: "bg-[#F1ECE6] text-[#5B6B5F]" };
const main = "rounded-full bg-[#107C65] px-4 py-2 text-sm font-semibold text-white";
import ConfirmDialog, { type Ask } from "@/components/ConfirmDialog";
import BookingToolbar, { applyView, isLive, type BFilter, type BSort } from "@/components/BookingToolbar";
import HoursSelect from "@/components/HoursSelect";
import CaregiverCalendar from "@/components/CaregiverCalendar";

const line = "rounded-full border border-[#C9D6CC] px-4 py-2 text-sm font-semibold";

// The booking requests a care finder has sent, with cancel, complete and review actions.
export default function SeekerBookings({ uid }: { uid: string }) {
  const [rows, setRows] = useState<Booking[]>([]);
  const [reviewed, setReviewed] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [rating, setRating] = useState("5");
  const [comment, setComment] = useState("");
  const [completing, setCompleting] = useState<Booking | null>(null);
  const [stars, setStars] = useState(0);
  const [tip, setTip] = useState("0");
  const [busy, setBusy] = useState(false);
  const [aboutMe, setAboutMe] = useState<{ rating: number; comment: string | null; created_at: string }[]>([]);
  useEffect(() => { supabase.from("seeker_reviews").select("rating, comment, created_at").eq("customer_id", uid).order("created_at", { ascending: false }).limit(20).then(({ data }) => setAboutMe((data ?? []) as { rating: number; comment: string | null; created_at: string }[])); }, [uid]);
  const router = useRouter();
  async function startChat(providerId: string) {
    setError("");
    const { data: ex } = await supabase.from("conversations").select("id").eq("customer_id", uid).eq("provider_id", providerId).maybeSingle();
    let id = ex?.id as string | undefined;
    if (!id) {
      const { data: c, error: err } = await supabase.from("conversations").insert({ customer_id: uid, provider_id: providerId }).select("id").single();
      if (err || !c) return setError(err?.message?.startsWith("blocked") ? "You can't message this caregiver." : "Couldn't open the chat. Try again.");
      id = c.id;
    }
    router.push(`/settings/messages/${id}`);
  }
  const un = useUnread();
  const seenSb = useRef<Set<string> | null | undefined>(undefined);
  if (seenSb.current === undefined && typeof window !== "undefined") seenSb.current = seenSet("seeker");
  const isNewB = (b: { id: string; status: string }) => !!seenSb.current && !seenSb.current.has(`${b.id}:${b.status}`);
  useEffect(() => {
    if (!rows.length) return;
    const t = setTimeout(() => { saveSeen("seeker", rows.map((b) => `${b.id}:${b.status}`)); markRead(un.bookings.map((n) => n.id)); }, 4000);
    return () => clearTimeout(t);
  }, [rows, un.bookings]);
  const [view, setView] = useState<"list" | "cal">("list");
  const [f, setF] = useState<BFilter>("all");
  const [sort, setSort] = useState<BSort>("soon");
  const [ask, setAsk] = useState<Ask>(null);
  const [extraFor, setExtraFor] = useState<Booking | null>(null);
  const [extraH, setExtraH] = useState(1);
  const [tipFor, setTipFor] = useState<Booking | null>(null);
  type Offer = { id: string; starts_at: string; hours: number; hourly_rate: number; notes: string | null; provider_id: string; expires_at: string | null; provider: { display_name: string } | null };
  const [offers, setOffers] = useState<Offer[]>([]);
  const [addrs, setAddrs] = useState<{ id: string; label: string | null; street: string; city: string }[]>([]);
  const [offerAddr, setOfferAddr] = useState("");

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from("bookings")
      .select("id, customer_id, provider_id, tip_cents, options, series_id, partial_offer, series_index, series_total, starts_at, hours, notes, cancel_hours, status, amount_cents, hourly_rate, head_count, extra_rate, included_count, service, listing_id, payment_status, payout_hold, provider:provider_profiles!provider_id(display_name, hourly_rate)")
      .eq("customer_id", uid)
      .order("starts_at", { ascending: false });
    if (err) setError("We couldn't load your bookings.");
    else setRows((data ?? []) as unknown as Booking[]);
    const { data: of } = await supabase.from("private_offers").select("id, starts_at, hours, hourly_rate, notes, provider_id, expires_at, provider:provider_profiles!provider_id(display_name)").eq("customer_id", uid).eq("status", "offered").gt("starts_at", new Date().toISOString()).order("starts_at");
    setOffers((of ?? []) as unknown as Offer[]);
    const { data: ad } = await supabase.from("seeker_addresses").select("id, label, street, city, is_default").eq("user_id", uid).order("created_at");
    setAddrs((ad ?? []) as { id: string; label: string | null; street: string; city: string }[]);
    setOfferAddr((cur) => cur || (ad ?? []).find((a) => (a as { is_default?: boolean }).is_default)?.id || ad?.[0]?.id || "");
    const { data: rv } = await supabase.from("reviews").select("booking_id").eq("customer_id", uid);
    setReviewed(new Set((rv ?? []).map((r) => r.booking_id)));
    setLoaded(true);
  }, [uid]);
  useEffect(() => { load(); }, [load]);

  async function cancelRequest(id: string) {
    setError("");
    const { error: err } = await supabase.from("bookings").update({ status: "cancelled" }).eq("id", id);
    if (err) setError("That change didn't save.");
    else callApi("/api/notifications/flush");
    load();
  }
  async function payAction(id: string, action: "cancel" | "complete") {
    setError("");
    const r = await callApi(`/api/bookings/${id}/${action}`);
    if (!r.ok) setError(r.data.error ?? "That didn't work. Please try again.");
    load();
  }
  async function offerAction(id: string, action: "accept" | "decline") {
    setError("");
    if (action === "accept" && !offerAddr) return setError("Add an address in Settings first, then accept the offer.");
    setBusy(true);
    const r = await callApi(`/api/offers`, { action, id, address_id: offerAddr });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "That didn't work.");
    load();
  }
  async function finishJob() {
    if (!completing) return;
    if (stars < 1) return setError("Please choose a star rating to complete the job.");
    setBusy(true); setError("");
    const r = await callApi(`/api/bookings/${completing.id}/complete`, { rating: stars, comment: comment.trim(), tip_cents: Math.round(Number(tip) * 100) || 0 });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "That didn't work. Please try again.");
    if (r.data.tipError) window.alert(`Your job is complete and your rating was saved. ${r.data.tipError}`);
    setCompleting(null); setStars(0); setComment(""); setTip("0");
    load();
  }
  async function sendTip() {
    if (!tipFor) return;
    setBusy(true); setError("");
    const r = await callApi(`/api/bookings/${tipFor.id}/tip`, { cents: Math.round(Number(tip) * 100) });
    setBusy(false);
    if (!r.ok) return setError(r.data.error ?? "The tip didn't go through.");
    setTipFor(null); setTip("0");
    load();
  }
  async function sendReview(b: Booking) {
    setError("");
    const { error: err } = await supabase.from("reviews").insert({ booking_id: b.id, provider_id: b.provider_id, customer_id: b.customer_id, rating: Number(rating), comment: comment.trim() || null });
    if (err) setError(err.message.startsWith("review:") ? err.message.slice(7).trim() : "Your review didn't save. Please try again.");
    setReviewing(null); setComment(""); setRating("5");
    load();
  }

  async function addHours(id: string, hours: number) {
    setError("");
    const r = await callApi(`/api/bookings/${id}/extend`, { hours });
    if (!r.ok) setError(r.data.error ?? "Could not add hours.");
    else window.alert("Request sent. The caregiver will confirm the extra hours and you are charged when they accept.");
    setExtraFor(null);
    load();
  }

  const stale = (b: Booking) => b.status === "requested" && new Date(b.starts_at).getTime() <= Date.now();
  const needsAction = (b: Booking) => (b.status === "confirmed" && new Date(b.starts_at).getTime() <= Date.now()) || (b.status === "completed" && !reviewed.has(b.id));
  const upcoming = applyView(rows.filter((b) => (b.status === "requested" && !stale(b)) || b.status === "confirmed"), "all", sort, needsAction);
  const past = applyView(rows.filter((b) => b.status === "completed" || b.status === "cancelled" || b.status === "expired" || stale(b)), "all", sort === "soon" ? "late" : sort, needsAction);
  const shown = f === "all" ? null : applyView(rows, f, sort, needsAction);
  const live = rows.filter(isLive);

  async function answerSeries(seriesId: string, action: "confirm_offer" | "reject_offer") {
    setError("");
    const r = await callApi("/api/bookings/series", { series_id: seriesId, action });
    if (!r.ok) setError((r.data as { error?: string }).error ?? "That didn't work. Please try again.");
    await load();
  }

  const card = (b: Booking) => {
    const offerRows = b.partial_offer && b.series_id ? rows.filter((x) => x.series_id === b.series_id && x.partial_offer && x.status === "requested").sort((x, y) => x.starts_at.localeCompare(y.starts_at)) : [];
    if (offerRows.length && offerRows[0].id !== b.id) return null;
    const rate = b.hourly_rate ?? b.provider?.hourly_rate ?? null;
    const hc = b.head_count ?? 1;
    const total = rate != null ? ((Number(rate) + Math.max(0, hc - Number(b.included_count ?? 1)) * Number(b.extra_rate ?? 0)) * b.hours).toFixed(2) : null;
    const start = new Date(b.starts_at).getTime();
    const started = start <= Date.now();
    const cancelOpen = start - Date.now() > (b.cancel_hours ?? 5) * 3600_000;
    return (
      <article key={b.id} className={`rounded-2xl border border-[#E3E8D8] border-l-[6px] p-5 ${isNewB(b) ? "bg-[#FFF8F0] ring-2 ring-[#E0662F]" : "bg-white"} ${b.status === "confirmed" ? "border-l-[#107C65]" : b.status === "requested" ? "border-l-[#E0A21A]" : "border-l-[#D9DFCB]"}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex flex-wrap items-center gap-2 text-lg font-bold">{b.provider?.display_name ?? "Caregiver"}{isNewB(b) && <span className="rounded-full bg-[#E0662F] px-2 py-0.5 text-xs font-bold text-white">NEW</span>}<button type="button" onClick={() => startChat(b.provider_id)} className="rounded-full border border-[#107C65] px-3 py-0.5 text-sm font-semibold text-[#107C65]">Message</button></h3>
          <span className={`rounded-full px-3 py-1 text-sm font-semibold ${b.status === "requested" && start <= Date.now() ? TONE.expired : TONE[b.status]}`}>{b.status === "requested" && start <= Date.now() ? LABEL.expired : LABEL[b.status]}</span>
        </div>
        <p className="mt-1 text-[15px] text-[#5B6B5F]">{new Date(b.starts_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} · {b.hours} hr{hc > 1 && b.service ? ` · ${hc} ${countNoun(b.service, hc)}` : ""}{total ? ` · $${total}` : ""}</p>
        {b.options && b.options.length > 0 && <p className="mt-1 text-[15px]">{b.options.map((o) => o.label).join(", ")}</p>}
        {b.series_total && b.series_total > 1 && <p className="mt-1 text-sm font-semibold text-[#107C65]">Recurring: visit {b.series_index} of {b.series_total}</p>}
        {b.notes && <p className="mt-2 text-[15px]">{b.notes}</p>}
        {offerRows.length > 0 && (
          <div className="mt-3 rounded-xl bg-[#FCEBCB] p-3 text-[15px]">
            <p className="font-bold text-[#8A5A00]">{b.provider?.display_name ?? "Your caregiver"} can only do some of your dates</p>
            <p>{offerRows.map((x) => new Date(x.starts_at).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })).join(" · ")}</p>
            <p className="text-sm text-[#5B6B5F]">Nothing is booked or charged until you confirm.</p>
            <div className="mt-2 flex gap-2">
              <button onClick={() => answerSeries(b.series_id!, "confirm_offer")} className={main}>Confirm these {offerRows.length} date{offerRows.length === 1 ? "" : "s"}</button>
              <button onClick={() => answerSeries(b.series_id!, "reject_offer")} className={line}>No thanks</button>
            </div>
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {b.status === "requested" && start > Date.now() && <button onClick={() => setAsk({ title: "Cancel this request?", body: "The caregiver will be told. You have not been charged.", confirm: "Yes, cancel request", run: () => cancelRequest(b.id) })} className={line}>Cancel request</button>}
          {b.status === "requested" && start <= Date.now() && <span className="text-sm text-[#5B6B5F]">The start time passed before the caregiver answered. This request has closed and you were not charged.</span>}
          {b.status === "confirmed" && (
            <>
              {started && <button onClick={() => { setCompleting(b); setStars(0); setComment(""); setTip("0"); }} className={main}>Mark job complete</button>}
              {cancelOpen ? <button onClick={() => setAsk({ title: "Cancel this booking?", body: `${new Date(b.starts_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}. You will be refunded in full. This can't be undone.`, confirm: "Yes, cancel booking", run: () => payAction(b.id, "cancel") })} className={line}>Cancel booking</button> : !started && <span className="text-sm text-[#5B6B5F]">Cancellation closed: less than {b.cancel_hours ?? 5} hours to go.</span>}
            </>
          )}
          {b.status === "confirmed" && b.payment_status === "paid" && start + b.hours * 3600_000 > Date.now() && <button onClick={() => { setExtraFor(b); setExtraH(1); }} className={line}>Add hours</button>}
          {b.status === "completed" && !b.tip_cents && b.payment_status !== "refunded" && <button onClick={() => { setTipFor(b); setTip("5"); }} className={line}>Add a tip</button>}
          {b.status === "completed" && !!b.tip_cents && <span className="text-sm font-semibold text-[#107C65]">Tip sent: ${(b.tip_cents / 100).toFixed(2)}</span>}
          {(b.status === "completed" || b.status === "cancelled" || b.status === "expired") && <Link href={`/book/${b.provider_id}${b.listing_id ? `?listing=${b.listing_id}${(b.head_count ?? 1) > 1 ? `&count=${b.head_count}` : ""}` : ""}`} className={line}>Book again</Link>}
          {b.status === "completed" && !reviewed.has(b.id) && reviewing !== b.id && (Date.now() < start + b.hours * 3600_000 + 7 * 86400_000 ? <button onClick={() => setReviewing(b.id)} className={main}>Leave a review</button> : <span className="text-sm text-[#5B6B5F]">Review window closed (7 days)</span>)}
          {b.payout_hold
            ? <span className="rounded-full bg-[#FCEBCB] px-3 py-1 text-sm font-semibold text-[#8A5A00]">Problem reported: payment paused while we review</span>
            : (b.status === "completed" || (b.status === "confirmed" && started)) && b.payment_status === "paid" && <ProblemButton bookingId={b.id} name={b.provider?.display_name ?? "the caregiver"} onDone={load} />}
          <ReportButton reportedId={b.provider_id} name={b.provider?.display_name ?? "this caregiver"} bookingId={b.id} />
          <BlockButton blockedId={b.provider_id} name={b.provider?.display_name ?? "this caregiver"} />
          {b.status === "completed" && reviewed.has(b.id) && <span className="text-sm font-semibold text-[#107C65]">Review sent. Thank you.</span>}
        </div>
        {reviewing === b.id && (
          <div className="mt-3 grid gap-2 rounded-xl bg-[#FBF8F2] p-3">
            <label className="grid gap-1 text-sm font-semibold">Rating
              <select value={rating} onChange={(e) => setRating(e.target.value)} className="rounded-lg border border-[#C9D6CC] bg-white px-3 py-2">
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)} ({n})</option>)}
              </select>
            </label>
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={1000} placeholder="Write a few words (optional)" className="rounded-lg border border-[#C9D6CC] bg-white px-3 py-2" />
            <div className="flex gap-2"><button onClick={() => sendReview(b)} className={main}>Send review</button><button onClick={() => setReviewing(null)} className={line}>Cancel</button></div>
          </div>
        )}
      </article>
    );
  };

  if (!loaded) return <p className="text-[#5B6B5F]">Loading...</p>;
  return (
    <div className="grid gap-5">
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {offers.length > 0 && (
        <div className="grid gap-3"><h3 className="text-sm font-bold uppercase tracking-wider text-[#5B6B5F]">Private offers for you</h3>
          {offers.map((o) => (
            <article key={o.id} className="rounded-2xl border-2 border-[#107C65] bg-[#F3FAF6] p-4">
              <h4 className="text-lg font-bold">{o.provider?.display_name ?? "Caregiver"} sent you an offer</h4>
              <p className="mt-1 text-[15px] text-[#5B6B5F]">{new Date(o.starts_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} · {o.hours} hr · ${Number(o.hourly_rate)}/hr · total ${(Number(o.hourly_rate) * Number(o.hours)).toFixed(2)}</p>
              {o.notes && <p className="mt-2 text-[15px]">{o.notes}</p>}
              <label className="mt-3 grid gap-1 text-sm font-semibold">Where do you need care?
                <select value={offerAddr} onChange={(e) => setOfferAddr(e.target.value)} className="rounded-lg border border-[#C9D6CC] bg-white px-3 py-2 font-normal">
                  {addrs.length === 0 && <option value="">No address saved</option>}
                  {addrs.map((a) => <option key={a.id} value={a.id}>{a.label ?? a.street}, {a.city}</option>)}
                </select>
              </label>
              <p className="mt-2 text-sm text-[#5B6B5F]">When you accept, the booking is confirmed and your saved card is charged.</p>
              <div className="mt-3 flex gap-2"><button disabled={busy} onClick={() => offerAction(o.id, "accept")} className={`${main} disabled:opacity-60`}>Accept and pay</button><button disabled={busy} onClick={() => offerAction(o.id, "decline")} className={line}>Decline</button></div>
            </article>
          ))}
        </div>
      )}
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#D9DFCB] p-6 text-[#5B6B5F]">No bookings yet. <Link href="/providers" className="font-semibold text-[#107C65] underline">Find a caregiver</Link> and send your first request.</p>
      ) : (
        <>
          {live.map((b) => (
            <div key={"live" + b.id} className="rounded-2xl bg-[#107C65] p-5 text-white shadow-lg" role="status">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-lg font-bold">In progress now</p><span className="rounded-full bg-white px-3 py-1 text-sm font-semibold text-[#107C65]">Ends {new Date(new Date(b.starts_at).getTime() + b.hours * 3600_000).toLocaleTimeString([], { timeStyle: "short" })}</span></div>
              <p className="mt-1 text-white/90">{b.provider?.display_name ?? "Your caregiver"}</p>
              {b.payment_status === "paid" && <div className="mt-3 flex flex-wrap items-center gap-2"><HoursSelect value={extraFor?.id === b.id ? extraH : 1} onChange={(v) => { setExtraFor(b); setExtraH(v); }} min={1} max={8} className="rounded-lg bg-white px-3 py-2 text-[#26332B]" label="Extra hours" /><button onClick={() => addHours(b.id, extraFor?.id === b.id ? extraH : 1)} className="rounded-full bg-white px-5 py-2 font-semibold text-[#107C65]">Add time</button></div>}
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="View">
            {([["list", "List"], ["cal", "Calendar"]] as const).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${view === id ? "bg-[#107C65] text-white" : "border border-[#C9D6CC] bg-white"}`}>{label}</button>
            ))}
          </div>
          <Link href="/request" className="text-sm font-bold text-[#107C65] underline">Post a request</Link>
          {view === "cal" && <CaregiverCalendar seeker items={rows.map((b) => ({ id: b.id, starts_at: b.starts_at, hours: b.hours, status: b.status, who: b.provider?.display_name ?? "Caregiver", sub: b.service ? b.service.replace(/_/g, " ") : null }))} />}
          {view === "list" && <BookingToolbar f={f} s={sort} setF={setF} setS={setSort} actionCount={rows.filter(needsAction).length} />}
          {view === "list" && (shown ? (
            <div className="grid gap-3">{shown.length ? shown.map(card) : <p className="text-[15px] text-[#5B6B5F]">Nothing matches this filter.</p>}</div>
          ) : (
            <>
              <div className="grid gap-3"><h3 className="text-sm font-bold uppercase tracking-wider text-[#5B6B5F]">Upcoming</h3>{upcoming.length ? upcoming.map(card) : <p className="text-[15px] text-[#5B6B5F]">Nothing coming up.</p>}</div>
              {past.length > 0 && <div className="grid gap-3"><h3 className="text-sm font-bold uppercase tracking-wider text-[#5B6B5F]">Past</h3>{past.map(card)}</div>}
            </>
          ))}
        </>
      )}

      <div id="reviews" className="scroll-mt-24">
        <h3 className="text-sm font-bold uppercase tracking-wider text-[#5B6B5F]">Reviews from caregivers</h3>
        {aboutMe.length === 0 ? <p className="mt-2 text-[15px] text-[#5B6B5F]">None yet. A review becomes public 7 days after the job ends.</p> : (
          <div className="mt-2 grid gap-2">{aboutMe.map((r, i) => <div key={i} className="rounded-xl border border-[#E3E8D8] p-3"><p className="font-semibold"><span className="text-[#E0A21A]">{"★".repeat(r.rating)}</span><span className="text-[#D9DFCB]">{"★".repeat(5 - r.rating)}</span> <span className="ml-1 text-sm font-normal text-[#5B6B5F]">{new Date(r.created_at).toLocaleDateString([], { dateStyle: "medium" })}</span></p>{r.comment && <p className="mt-1">{r.comment}</p>}</div>)}</div>
        )}
      </div>
      <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
      {extraFor && !live.some((x) => x.id === extraFor.id) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setExtraFor(null)}>
          <div role="dialog" aria-modal="true" className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display text-2xl">Add hours</h3>
            <p className="mt-1 text-[#5B6B5F]">The caregiver confirms the extra time, and you are charged when they accept.</p>
            <div className="mt-4"><HoursSelect value={extraH} onChange={setExtraH} min={1} max={8} className="w-full rounded-lg border border-[#C9D6CC] bg-white px-3 py-3" label="Extra hours" /></div>
            <div className="mt-5 flex gap-2"><button onClick={() => addHours(extraFor.id, extraH)} className={main}>Send request</button><button onClick={() => setExtraFor(null)} className={line}>Cancel</button></div>
          </div>
        </div>
      )}
      {(completing || tipFor) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => { setCompleting(null); setTipFor(null); }}>
          <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-display text-3xl">{completing ? "Complete the job" : "Add a tip"}</h3>
            <p className="mt-1 text-[#5B6B5F]">{completing ? `Please rate ${completing.provider?.display_name ?? "your caregiver"} to finish. Your caregiver is paid once you complete.` : `Say thanks to ${tipFor?.provider?.display_name ?? "your caregiver"}. They receive it minus card processing.`}</p>
            {completing && (
              <>
                <div className="mt-4 flex gap-1" role="radiogroup" aria-label="Rating">
                  {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setStars(n)} className={`text-4xl ${n <= stars ? "text-[#E0A21A]" : "text-[#D9DFCB]"}`}>★</button>)}
                </div>
                <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={1000} placeholder="Write a few words (optional)" className="mt-3 w-full rounded-lg border border-[#C9D6CC] bg-white px-3 py-2" />
              </>
            )}
            <p className="mt-4 font-semibold">{completing ? "Add a tip (optional)" : "Tip amount"}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {(completing ? ["0", "5", "10", "20"] : ["5", "10", "20", "50"]).map((v) => <button key={v} type="button" onClick={() => setTip(v)} className={`rounded-full border px-4 py-2 text-sm font-semibold ${tip === v ? "border-[#107C65] bg-[#E3F1EA] text-[#107C65]" : "border-[#C9D6CC]"}`}>{v === "0" ? "No tip" : `$${v}`}</button>)}
              <span className="flex items-center gap-1 text-sm">Other $<input inputMode="decimal" value={["0", "5", "10", "20", "50"].includes(tip) ? "" : tip} onChange={(e) => setTip(e.target.value.replace(/[^\d.]/g, "").slice(0, 6))} className="w-20 rounded-lg border border-[#C9D6CC] px-2 py-1" /></span>
            </div>
            {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
            <div className="mt-5 flex gap-2">
              <button type="button" disabled={busy} onClick={completing ? finishJob : sendTip} className={`${main} disabled:opacity-60`}>{busy ? "Working…" : completing ? "Complete job" : "Send tip"}</button>
              <button type="button" onClick={() => { setCompleting(null); setTipFor(null); }} className={line}>Cancel</button>
            </div>
            <p className="mt-3 text-xs text-[#5B6B5F]">Tips are charged to the card you booked with, are at least $3, and are not refundable by Nurtche.</p>
          </div>
        </div>
      )}
    </div>
  );
}
