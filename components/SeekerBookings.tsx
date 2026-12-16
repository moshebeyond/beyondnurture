"use client";

import { ProblemButton } from "@/components/ProblemButton";
import type { Service } from "@/lib/supabase";
import { countNoun } from "@/lib/headcount";
import { BlockButton } from "@/components/BlockButton";
import { ReportButton } from "@/components/ReportButton";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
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
  status: "requested" | "confirmed" | "completed" | "cancelled";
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
const LABEL: Record<Booking["status"], string> = { requested: "Waiting for caregiver", confirmed: "Confirmed", completed: "Completed", cancelled: "Cancelled" };
const TONE: Record<Booking["status"], string> = { requested: "bg-[#FCEBCB] text-[#8A5A00]", confirmed: "bg-[#DDF1E6] text-[#0B5F4D]", completed: "bg-[#EEF3EE] text-[#26332B]", cancelled: "bg-[#F1ECE6] text-[#5B6B5F]" };
const main = "rounded-full bg-[#107C65] px-4 py-2 text-sm font-semibold text-white";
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

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from("bookings")
      .select("id, customer_id, provider_id, starts_at, hours, notes, cancel_hours, status, amount_cents, hourly_rate, head_count, extra_rate, included_count, service, listing_id, payment_status, payout_hold, provider:provider_profiles!provider_id(display_name, hourly_rate)")
      .eq("customer_id", uid)
      .order("starts_at", { ascending: false });
    if (err) setError("We couldn't load your bookings.");
    else setRows((data ?? []) as unknown as Booking[]);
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
  async function sendReview(b: Booking) {
    setError("");
    const { error: err } = await supabase.from("reviews").insert({ booking_id: b.id, provider_id: b.provider_id, customer_id: b.customer_id, rating: Number(rating), comment: comment.trim() || null });
    if (err) setError("Your review didn't save. Please try again.");
    setReviewing(null); setComment(""); setRating("5");
    load();
  }

  async function addHours(id: string) {
    const v = window.prompt("How many extra hours? (1 to 8)", "1");
    if (!v) return;
    setError("");
    const r = await callApi(`/api/bookings/${id}/extend`, { hours: Number(v) });
    if (!r.ok) setError(r.data.error ?? "Could not add hours.");
    else window.alert("Request sent. The caregiver will confirm the extra hours and you are charged when they accept.");
    load();
  }

  const upcoming = rows.filter((b) => b.status === "requested" || b.status === "confirmed").sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const past = rows.filter((b) => b.status === "completed" || b.status === "cancelled");

  const card = (b: Booking) => {
    const rate = b.hourly_rate ?? b.provider?.hourly_rate ?? null;
    const hc = b.head_count ?? 1;
    const total = rate != null ? ((Number(rate) + Math.max(0, hc - Number(b.included_count ?? 1)) * Number(b.extra_rate ?? 0)) * b.hours).toFixed(2) : null;
    const start = new Date(b.starts_at).getTime();
    const started = start <= Date.now();
    const cancelOpen = start - Date.now() > (b.cancel_hours ?? 5) * 3600_000;
    return (
      <article key={b.id} className="rounded-2xl border border-[#E3E8D8] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold">{b.provider?.display_name ?? "Caregiver"}</h3>
          <span className={`rounded-full px-3 py-1 text-sm font-semibold ${TONE[b.status]}`}>{LABEL[b.status]}</span>
        </div>
        <p className="mt-1 text-[15px] text-[#5B6B5F]">{new Date(b.starts_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} · {b.hours} hr{hc > 1 && b.service ? ` · ${hc} ${countNoun(b.service, hc)}` : ""}{total ? ` · $${total}` : ""}</p>
        {b.notes && <p className="mt-2 text-[15px]">{b.notes}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {b.status === "requested" && <button onClick={() => cancelRequest(b.id)} className={line}>Cancel request</button>}
          {b.status === "confirmed" && (
            <>
              {started && <button onClick={() => payAction(b.id, "complete")} className={main}>Mark job complete</button>}
              {cancelOpen ? <button onClick={() => payAction(b.id, "cancel")} className={line}>Cancel booking</button> : !started && <span className="text-sm text-[#5B6B5F]">Cancellation closed: less than {b.cancel_hours ?? 5} hours to go.</span>}
            </>
          )}
          {b.status === "confirmed" && b.payment_status === "paid" && start + b.hours * 3600_000 > Date.now() && <button onClick={() => addHours(b.id)} className={line}>Add hours</button>}
          {(b.status === "completed" || b.status === "cancelled") && <Link href={`/book/${b.provider_id}${b.listing_id ? `?listing=${b.listing_id}` : ""}`} className={line}>Book again</Link>}
          {b.status === "completed" && !reviewed.has(b.id) && reviewing !== b.id && <button onClick={() => setReviewing(b.id)} className={main}>Leave a review</button>}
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
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#D9DFCB] p-6 text-[#5B6B5F]">No bookings yet. <Link href="/providers" className="font-semibold text-[#107C65] underline">Find a caregiver</Link> and send your first request.</p>
      ) : (
        <>
          <div className="grid gap-3"><h3 className="text-sm font-bold uppercase tracking-wider text-[#5B6B5F]">Upcoming</h3>{upcoming.length ? upcoming.map(card) : <p className="text-[15px] text-[#5B6B5F]">Nothing coming up.</p>}</div>
          {past.length > 0 && <div className="grid gap-3"><h3 className="text-sm font-bold uppercase tracking-wider text-[#5B6B5F]">Past</h3>{past.map(card)}</div>}
        </>
      )}
    </div>
  );
}
