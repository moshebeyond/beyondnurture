"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { supabase, SERVICES, type Service } from "@/lib/supabase";

type Profile = { role: "customer" | "provider"; full_name: string; city: string | null };
type Provider = {
  display_name: string;
  service: Service;
  hourly_rate: number;
  status: string;
  bio: string | null;
  photo_url: string | null;
  travel_radius_miles: number;
};
type Booking = {
  id: string;
  customer_id: string;
  provider_id: string;
  starts_at: string;
  hours: number;
  notes: string | null;
  status: "requested" | "confirmed" | "completed" | "cancelled";
  customer: { full_name: string } | null;
  provider: { display_name: string; hourly_rate: number } | null;
};

const STATUS_LABEL: Record<Booking["status"], string> = {
  requested: "Waiting for caregiver",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
};

const FIVE_HOURS = 5 * 60 * 60 * 1000;
const btnMain = "rounded-full bg-[#0B7A48] px-4 py-2 font-semibold text-white";
const btnLine = "rounded-full border border-[#CDE8D7] px-4 py-2 font-semibold";

export default function Dashboard() {
  const router = useRouter();
  const [uid, setUid] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [provider, setProvider] = useState<Provider | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [reviewed, setReviewed] = useState<Set<string>>(new Set());
  const [seekerStats, setSeekerStats] = useState<Record<string, { avg: number; count: number }>>({});
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [rating, setRating] = useState("5");
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (userId: string, role: "customer" | "provider") => {
    const { data, error: err } = await supabase
      .from("bookings")
      .select(
        "id, customer_id, provider_id, starts_at, hours, notes, status, customer:profiles!customer_id(full_name), provider:provider_profiles!provider_id(display_name, hourly_rate)"
      )
      .order("starts_at", { ascending: false });
    if (err) setError("We couldn't load your bookings.");
    else setBookings((data ?? []) as unknown as Booking[]);

    if (role === "provider") {
      const { data: sr } = await supabase.from("seeker_reviews").select("booking_id, provider_id, customer_id, rating");
      const done = new Set<string>();
      const agg: Record<string, { sum: number; count: number }> = {};
      (sr ?? []).forEach((r) => {
        if (r.provider_id === userId) done.add(r.booking_id);
        (agg[r.customer_id] ||= { sum: 0, count: 0 });
        agg[r.customer_id].sum += r.rating;
        agg[r.customer_id].count += 1;
      });
      setReviewed(done);
      const out: Record<string, { avg: number; count: number }> = {};
      Object.entries(agg).forEach(([k, v]) => { out[k] = { avg: Math.round((v.sum / v.count) * 10) / 10, count: v.count }; });
      setSeekerStats(out);
    } else {
      const { data: rv } = await supabase.from("reviews").select("booking_id").eq("customer_id", userId);
      setReviewed(new Set((rv ?? []).map((r) => r.booking_id)));
    }
  }, []);

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const user = s.session?.user;
      if (!user) {
        router.replace("/login");
        return;
      }
      setUid(user.id);
      const { data: p } = await supabase.from("profiles").select("role, full_name, city").eq("id", user.id).maybeSingle();
      setProfile(p as Profile | null);
      if (p?.role === "provider") {
        const { data: pp } = await supabase
          .from("provider_profiles")
          .select("display_name, service, hourly_rate, status, bio, photo_url, travel_radius_miles")
          .eq("id", user.id)
          .maybeSingle();
        setProvider(pp as Provider | null);
      }
      if (p) await load(user.id, p.role);
      setLoading(false);
    })();
  }, [router, load]);

  const isProvider = profile?.role === "provider";

  async function setStatus(id: string, status: Booking["status"]) {
    setError("");
    const { error: err } = await supabase.from("bookings").update({ status }).eq("id", id);
    if (err) setError(err.message.length < 120 ? err.message : "That change isn't allowed or didn't save.");
    if (profile) await load(uid, profile.role);
  }

  async function submitReview(b: Booking) {
    setError("");
    const body = { booking_id: b.id, provider_id: b.provider_id, customer_id: b.customer_id, rating: Number(rating), comment: comment.trim() || null };
    const { error: err } = isProvider
      ? await supabase.from("seeker_reviews").insert(body)
      : await supabase.from("reviews").insert(body);
    if (err) setError("Your review didn't save. Please try again.");
    setReviewing(null);
    setComment("");
    setRating("5");
    if (profile) await load(uid, profile.role);
  }

  return (
    <main className="min-h-screen bg-[#E9F6EE] text-[#10331F]">
      <SiteNav />
      <section className="mx-auto max-w-3xl px-6 py-10">
        {loading ? (
          <p className="text-[#4F6B58]">Loading your account...</p>
        ) : !profile ? (
          <p>We couldn&apos;t find your profile. Please log out and sign up again.</p>
        ) : (
          <>
            <h1 className="text-4xl font-extrabold">Welcome, {profile.full_name}</h1>
            <p className="mt-1 text-[#4F6B58]">
              {isProvider ? "Caregiver account" : "Customer account"}
              {profile.city ? ` · ${profile.city}` : ""}
            </p>

            {isProvider && provider && (
              <div className="mt-6 rounded-2xl border border-[#CDE8D7] bg-white p-6">
                <h2 className="text-xl font-bold">Your listing</h2>
                <p className="mt-2">
                  {SERVICES[provider.service]} · ${provider.hourly_rate}/hr · travels up to {provider.travel_radius_miles} mi
                </p>
                {provider.bio && <p className="mt-1 text-[#4F6B58]">{provider.bio}</p>}
                <p className="mt-3 rounded-lg bg-[#FCE9B8] px-3 py-2 text-sm font-semibold">
                  {provider.status === "approved"
                    ? "Approved: your listing is visible to customers."
                    : provider.status === "suspended"
                    ? "Suspended: please contact support."
                    : "Pending review: we'll check your details before your listing goes live."}
                </p>
                {provider.status === "approved" && (
                  <Link href="/dashboard/profile" className="mt-4 inline-block rounded-full bg-[#0B7A48] px-5 py-2 font-semibold text-white">
                    Edit profile, photo and availability
                  </Link>
                )}
                {provider.status === "approved" && (
                  <Link href="/dashboard/affiliate" className="ml-2 mt-4 inline-block rounded-full border border-[#0B7A48] px-5 py-2 font-semibold text-[#0B7A48]">
                    Referrals and bumper sticker
                  </Link>
                )}
              </div>
            )}

            {!isProvider && (
              <Link href="/providers" className="mt-6 inline-block rounded-full bg-[#0B7A48] px-6 py-2 font-semibold text-white">
                Find care
              </Link>
            )}

            <h2 className="mt-10 text-2xl font-extrabold">{isProvider ? "Booking requests" : "Your bookings"}</h2>
            {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
            {bookings.length === 0 ? (
              <p className="mt-3 rounded-2xl border border-dashed border-[#CDE8D7] p-6 text-[#4F6B58]">
                {isProvider
                  ? "No requests yet. Customers will appear here once your listing is approved."
                  : "No bookings yet. Find a caregiver and send your first request."}
              </p>
            ) : (
              <div className="mt-4 grid gap-3">
                {bookings.map((b) => {
                  const who = isProvider ? b.customer?.full_name ?? "Customer" : b.provider?.display_name ?? "Caregiver";
                  const total = b.provider ? (b.provider.hourly_rate * b.hours).toFixed(2) : null;
                  const start = new Date(b.starts_at).getTime();
                  const cancelOpen = start - Date.now() > FIVE_HOURS;
                  const started = start <= Date.now();
                  const ss = seekerStats[b.customer_id];
                  return (
                    <article key={b.id} className="rounded-2xl border border-[#CDE8D7] bg-white p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-lg font-bold">{who}</h3>
                        <span className="rounded-full bg-[#E9F6EE] px-3 py-1 text-sm font-semibold">{STATUS_LABEL[b.status]}</span>
                      </div>
                      <p className="mt-1 text-[#4F6B58]">
                        {new Date(b.starts_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} · {b.hours} hr
                        {total ? ` · $${total}` : ""}
                      </p>
                      {isProvider && (
                        <p className="mt-1 text-sm font-semibold text-[#0B7A48]">
                          {ss ? `Customer rating: ★ ${ss.avg} (${ss.count})` : "New customer: no reviews yet"}
                        </p>
                      )}
                      {b.notes && <p className="mt-2">{b.notes}</p>}

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {isProvider && b.status === "requested" && (
                          <>
                            <button onClick={() => setStatus(b.id, "confirmed")} className={btnMain}>Accept</button>
                            <button onClick={() => setStatus(b.id, "cancelled")} className={btnLine}>Decline</button>
                          </>
                        )}
                        {isProvider && b.status === "confirmed" && (
                          <button onClick={() => setStatus(b.id, "cancelled")} className={btnLine}>Cancel</button>
                        )}
                        {!isProvider && b.status === "requested" && (
                          <button onClick={() => setStatus(b.id, "cancelled")} className={btnLine}>Cancel request</button>
                        )}
                        {!isProvider && b.status === "confirmed" && (
                          <>
                            {started && <button onClick={() => setStatus(b.id, "completed")} className={btnMain}>Mark job complete</button>}
                            {cancelOpen ? (
                              <button onClick={() => setStatus(b.id, "cancelled")} className={btnLine}>Cancel booking</button>
                            ) : (
                              !started && <span className="text-sm text-[#4F6B58]">Cancellation closed: less than 5 hours to go.</span>
                            )}
                          </>
                        )}
                        {b.status === "completed" && !reviewed.has(b.id) && reviewing !== b.id && (
                          <button onClick={() => setReviewing(b.id)} className={btnMain}>
                            {isProvider ? "Review this customer" : "Leave a review"}
                          </button>
                        )}
                        {b.status === "completed" && reviewed.has(b.id) && (
                          <span className="text-sm font-semibold text-[#0B7A48]">Review sent. Thank you.</span>
                        )}
                      </div>

                      {reviewing === b.id && (
                        <div className="mt-3 grid gap-2 rounded-xl bg-[#E9F6EE] p-3">
                          <label className="grid gap-1 text-sm font-semibold">Rating
                            <select value={rating} onChange={(e) => setRating(e.target.value)} className="rounded-lg border border-[#CDE8D7] bg-white px-3 py-2">
                              {[5, 4, 3, 2, 1].map((n) => (<option key={n} value={n}>{"★".repeat(n)} ({n})</option>))}
                            </select>
                          </label>
                          <textarea
                            value={comment}
                            onChange={(e) => setComment(e.target.value)}
                            rows={3}
                            maxLength={1000}
                            placeholder="Write a few words (optional)"
                            className="rounded-lg border border-[#CDE8D7] bg-white px-3 py-2"
                          />
                          <div className="flex gap-2">
                            <button onClick={() => submitReview(b)} className={btnMain}>Send review</button>
                            <button onClick={() => setReviewing(null)} className={btnLine}>Cancel</button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
