"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { callApi } from "@/lib/api";
import { supabase, SERVICES, type Service } from "@/lib/supabase";

type Profile = { full_name: string; city: string | null };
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
const btnMain = "rounded-full bg-[#2F4F43] px-4 py-2 font-semibold text-white";
const btnLine = "rounded-full border border-[#D9DFCB] px-4 py-2 font-semibold";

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
  const [pay, setPay] = useState<{ card: { brand: string; last4: string } | null; payoutsEnabled: boolean; detailsSubmitted: boolean; hasConnect: boolean } | null>(null);
  const [payBusy, setPayBusy] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<"seeker" | "caregiver">("seeker");
  const [joining, setJoining] = useState(false);
  const [cgService, setCgService] = useState<Service>("pet");
  const [cgRate, setCgRate] = useState("25");
  const [cgBio, setCgBio] = useState("");

  const load = useCallback(async (userId: string) => {
    const { data, error: err } = await supabase
      .from("bookings")
      .select(
        "id, customer_id, provider_id, starts_at, hours, notes, status, customer:profiles!customer_id(full_name), provider:provider_profiles!provider_id(display_name, hourly_rate)"
      )
      .order("starts_at", { ascending: false });
    if (err) setError("We couldn't load your bookings.");
    else setBookings((data ?? []) as unknown as Booking[]);

    const done = new Set<string>();
    const { data: sr } = await supabase.from("seeker_reviews").select("booking_id, provider_id, customer_id, rating");
    const agg: Record<string, { sum: number; count: number }> = {};
    (sr ?? []).forEach((r) => {
      if (r.provider_id === userId) done.add(r.booking_id);
      (agg[r.customer_id] ||= { sum: 0, count: 0 });
      agg[r.customer_id].sum += r.rating;
      agg[r.customer_id].count += 1;
    });
    const out: Record<string, { avg: number; count: number }> = {};
    Object.entries(agg).forEach(([k, v]) => { out[k] = { avg: Math.round((v.sum / v.count) * 10) / 10, count: v.count }; });
    setSeekerStats(out);
    const { data: rv } = await supabase.from("reviews").select("booking_id").eq("customer_id", userId);
    (rv ?? []).forEach((r) => done.add(r.booking_id));
    setReviewed(done);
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
      if (new URLSearchParams(window.location.search).get("view") === "caregiver") setView("caregiver");
      const { data: p } = await supabase.from("profiles").select("full_name, city").eq("id", user.id).maybeSingle();
      setProfile(p as Profile | null);
      const { data: pp } = await supabase
        .from("provider_profiles")
        .select("display_name, service, hourly_rate, status, bio, photo_url, travel_radius_miles")
        .eq("id", user.id)
        .maybeSingle();
      setProvider(pp as Provider | null);
      if (p) await load(user.id);
      const sid = new URLSearchParams(window.location.search).get("session_id");
      const r = await callApi<NonNullable<typeof pay>>("/api/stripe/sync", sid ? { session_id: sid } : {});
      if (r.ok) setPay(r.data as NonNullable<typeof pay>);
      if (window.location.search) window.history.replaceState(null, "", "/dashboard");
      setLoading(false);
    })();
  }, [router, load]);

  const isProvider = !!provider;

  async function setStatus(id: string, status: Booking["status"]) {
    setError("");
    const { error: err } = await supabase.from("bookings").update({ status }).eq("id", id);
    if (err) setError(err.message.length < 120 ? err.message : "That change isn't allowed or didn't save.");
    if (profile) await load(uid);
  }

  // Accept, cancel-after-confirm and complete go through the payment system.
  async function payAction(id: string, action: "accept" | "cancel" | "complete") {
    setError("");
    const r = await callApi(`/api/bookings/${id}/${action}`);
    if (!r.ok) setError(r.data.error ?? "That didn't work. Please try again.");
    if (profile) await load(uid);
  }

  async function openStripe(path: "/api/stripe/connect" | "/api/stripe/card") {
    setError("");
    setPayBusy(true);
    const r = await callApi<{ url?: string }>(path);
    if (r.ok && r.data.url) window.location.href = r.data.url;
    else {
      setError(r.data.error ?? "Could not open the secure payment page. Please try again.");
      setPayBusy(false);
    }
  }

  async function becomeCaregiver(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!(Number(cgRate) >= 5)) return setError("Hourly rate must be at least $5.");
    const { error: err } = await supabase.rpc("become_caregiver", { p_service: cgService, p_rate: Number(cgRate), p_bio: cgBio.trim() });
    if (err) return setError("We couldn't add your caregiver listing. Please try again.");
    window.location.reload();
  }

  async function submitReview(b: Booking) {
    setError("");
    const body = { booking_id: b.id, provider_id: b.provider_id, customer_id: b.customer_id, rating: Number(rating), comment: comment.trim() || null };
    const { error: err } = b.provider_id === uid
      ? await supabase.from("seeker_reviews").insert(body)
      : await supabase.from("reviews").insert(body);
    if (err) setError("Your review didn't save. Please try again.");
    setReviewing(null);
    setComment("");
    setRating("5");
    if (profile) await load(uid);
  }

  return (
    <main className="min-h-screen bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-3xl px-6 py-10">
        {loading ? (
          <p className="text-[#5B6B5F]">Loading your account...</p>
        ) : !profile ? (
          <p>We couldn&apos;t find your profile. Please log out and sign up again.</p>
        ) : (
          <>
            <h1 className="text-4xl font-extrabold">Welcome, {profile.full_name}</h1>
            <p className="mt-1 text-[#5B6B5F]">
              Your account
              {profile.city ? ` · ${profile.city}` : ""}
            </p>

            <div className="mt-6 flex rounded-full border border-[#D9DFCB] bg-white p-1" role="tablist">
              {([
                ["seeker", "Find care"],
                ["caregiver", "Caregiver dashboard"],
              ] as const).map(([k, label]) => (
                <button
                  key={k}
                  role="tab"
                  aria-selected={view === k}
                  onClick={() => setView(k)}
                  className={`flex-1 rounded-full py-2 font-semibold ${view === k ? "bg-[#2F4F43] text-white" : "text-[#5B6B5F]"}`}
                >
                  {label}
                  {k === "caregiver" && bookings.some((b) => b.provider_id === uid && b.status === "requested") && (
                    <span className="ml-2 inline-block h-2.5 w-2.5 rounded-full bg-[#B85530]" aria-label="New requests" />
                  )}
                </button>
              ))}
            </div>

            {view === "caregiver" && isProvider && provider && (
              <div className="mt-6 rounded-2xl border border-[#D9DFCB] bg-white p-6">
                <h2 className="text-xl font-bold">Your listing</h2>
                <p className="mt-2">
                  {SERVICES[provider.service]} · ${provider.hourly_rate}/hr · travels up to {provider.travel_radius_miles} mi
                </p>
                {provider.bio && <p className="mt-1 text-[#5B6B5F]">{provider.bio}</p>}
                <p className="mt-3 rounded-lg bg-[#F6E3D8] px-3 py-2 text-sm font-semibold">
                  {provider.status === "approved"
                    ? "Approved: your listing is visible to customers."
                    : provider.status === "suspended"
                    ? "Suspended: please contact support."
                    : "Pending review: we'll check your details before your listing goes live."}
                </p>
                {provider.status === "approved" && (
                  <Link href="/dashboard/profile" className="mt-4 inline-block rounded-full bg-[#2F4F43] px-5 py-2 font-semibold text-white">
                    Edit profile, photo and availability
                  </Link>
                )}
                {provider.status === "approved" && (
                  <Link href="/dashboard/affiliate" className="ml-2 mt-4 inline-block rounded-full border border-[#2F4F43] px-5 py-2 font-semibold text-[#2F4F43]">
                    Referrals and bumper sticker
                  </Link>
                )}
              </div>
            )}

            {view === "seeker" && (
              <div className="mt-6">
                <h2 className="text-xl font-bold">What care do you need?</h2>
                <div className="mt-3 grid grid-cols-2 gap-4">
                  {([
                    ["pet", "Pet care", "pet"],
                    ["house", "House care", "house"],
                    ["child", "Child care", "child"],
                    ["senior", "Elderly care", "elderly"],
                  ] as const).map(([svc, name, photo]) => (
                    <Link
                      key={svc}
                      href={`/providers?service=${svc}`}
                      className="group overflow-hidden rounded-2xl border border-[#D9DFCB] bg-white transition hover:-translate-y-1 hover:shadow-lg"
                    >
                      <div className="h-28 sm:h-36" style={{ background: `url(/photos/${photo}.jpg) center/cover` }} />
                      <div className="flex items-center justify-between px-4 py-3">
                        <span className="text-lg font-bold">{name}</span>
                        <span className="font-semibold text-[#B85530]">Find →</span>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {view === "caregiver" && !isProvider && (
              <div className="mt-6 rounded-2xl border border-[#D9DFCB] bg-white p-6">
                {joining ? (
                  <form onSubmit={becomeCaregiver} className="grid gap-3">
                    <h2 className="text-xl font-bold">Become a caregiver</h2>
                    <p className="text-sm text-[#5B6B5F]">Use the same account to earn money giving care. We review every new listing before it goes live.</p>
                    <label className="grid gap-1 font-semibold">Service
                      <select value={cgService} onChange={(e) => setCgService(e.target.value as Service)} className="rounded-xl border border-[#D9DFCB] bg-white px-4 py-3">
                        {(Object.keys(SERVICES) as Service[]).map((k) => (<option key={k} value={k}>{SERVICES[k]}</option>))}
                      </select>
                    </label>
                    <label className="grid gap-1 font-semibold">Hourly rate ($)
                      <input type="number" min={5} value={cgRate} onChange={(e) => setCgRate(e.target.value)} className="rounded-xl border border-[#D9DFCB] bg-white px-4 py-3" />
                    </label>
                    <label className="grid gap-1 font-semibold">About you
                      <textarea rows={3} maxLength={1000} value={cgBio} onChange={(e) => setCgBio(e.target.value)} className="rounded-xl border border-[#D9DFCB] bg-white px-4 py-3" />
                    </label>
                    <div className="flex gap-2">
                      <button type="submit" className={btnMain}>Create my listing</button>
                      <button type="button" onClick={() => setJoining(false)} className={btnLine}>Cancel</button>
                    </div>
                  </form>
                ) : (
                  <>
                    <h2 className="text-xl font-bold">Want to earn by giving care?</h2>
                    <p className="mt-1 text-[#5B6B5F]">You can book care and give care with this same account.</p>
                    <button onClick={() => setJoining(true)} className={`mt-3 ${btnMain}`}>Become a caregiver</button>
                  </>
                )}
              </div>
            )}

            {view === "caregiver" && pay && isProvider && (
              <div className="mt-6 rounded-2xl border border-[#D9DFCB] bg-white p-6">
                <h2 className="text-xl font-bold">Payouts</h2>
                {pay.payoutsEnabled ? (
                  <p className="mt-2 font-semibold text-[#2F4F43]">Payouts are set up. You are paid after each completed job.</p>
                ) : (
                  <>
                    <p className="mt-2 text-[#5B6B5F]">
                      {pay.hasConnect ? "Finish your bank details to start accepting bookings." : "Add your bank account so we can pay you. This takes about 5 minutes."}
                    </p>
                    <button disabled={payBusy} onClick={() => openStripe("/api/stripe/connect")} className={`mt-3 ${btnMain}`}>
                      {pay.hasConnect ? "Continue payout setup" : "Set up payouts"}
                    </button>
                  </>
                )}
              </div>
            )}

            {view === "seeker" && pay && (
              <div className="mt-6 rounded-2xl border border-[#D9DFCB] bg-white p-6">
                <h2 className="text-xl font-bold">Payment card</h2>
                {pay.card ? (
                  <>
                    <p className="mt-2 font-semibold text-[#2F4F43]">Saved: {pay.card.brand} ending {pay.card.last4}</p>
                    <p className="mt-1 text-sm text-[#5B6B5F]">You are charged only when a caregiver accepts.</p>
                    <button disabled={payBusy} onClick={() => openStripe("/api/stripe/card")} className={`mt-3 ${btnLine}`}>Change card</button>
                  </>
                ) : (
                  <>
                    <p className="mt-2 text-[#5B6B5F]">Add a card to send booking requests. You are charged only when a caregiver accepts.</p>
                    <button disabled={payBusy} onClick={() => openStripe("/api/stripe/card")} className={`mt-3 ${btnMain}`}>Add a card</button>
                  </>
                )}
              </div>
            )}

            {error && <p role="alert" className="mt-6 text-red-700">{error}</p>}
            {([
              { asProv: true, title: "Booking requests", empty: "No requests yet. Customers will appear here once your listing is approved." },
              { asProv: false, title: "Your bookings", empty: "No bookings yet. Find a caregiver and send your first request." },
            ]).filter((sec) => sec.asProv === (view === "caregiver") && (!sec.asProv || isProvider)).map((sec) => {
              const list = bookings.filter((b) => (b.provider_id === uid) === sec.asProv);
              return (
              <div key={sec.title}>
            <h2 className="mt-10 text-2xl font-extrabold">{sec.title}</h2>
            {list.length === 0 ? (
              <p className="mt-3 rounded-2xl border border-dashed border-[#D9DFCB] p-6 text-[#5B6B5F]">
                {sec.empty}
              </p>
            ) : (
              <div className="mt-4 grid gap-3">
                {list.map((b) => {
                  const asProv = sec.asProv;
                  const who = asProv ? b.customer?.full_name ?? "Customer" : b.provider?.display_name ?? "Caregiver";
                  const total = b.provider ? (b.provider.hourly_rate * b.hours).toFixed(2) : null;
                  const start = new Date(b.starts_at).getTime();
                  const cancelOpen = start - Date.now() > FIVE_HOURS;
                  const started = start <= Date.now();
                  const ss = seekerStats[b.customer_id];
                  return (
                    <article key={b.id} className="rounded-2xl border border-[#D9DFCB] bg-white p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-lg font-bold">{who}</h3>
                        <span className="rounded-full bg-[#FBF8F2] px-3 py-1 text-sm font-semibold">{STATUS_LABEL[b.status]}</span>
                      </div>
                      <p className="mt-1 text-[#5B6B5F]">
                        {new Date(b.starts_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} · {b.hours} hr
                        {total ? ` · $${total}` : ""}
                      </p>
                      {asProv && (
                        <p className="mt-1 text-sm font-semibold text-[#2F4F43]">
                          {ss ? `Customer rating: ★ ${ss.avg} (${ss.count})` : "New customer: no reviews yet"}
                        </p>
                      )}
                      {b.notes && <p className="mt-2">{b.notes}</p>}

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {asProv && b.status === "requested" && (
                          <>
                            <button onClick={() => payAction(b.id, "accept")} className={btnMain}>Accept</button>
                            <button onClick={() => setStatus(b.id, "cancelled")} className={btnLine}>Decline</button>
                          </>
                        )}
                        {asProv && b.status === "confirmed" && (
                          <button onClick={() => payAction(b.id, "cancel")} className={btnLine}>Cancel</button>
                        )}
                        {!asProv && b.status === "requested" && (
                          <button onClick={() => setStatus(b.id, "cancelled")} className={btnLine}>Cancel request</button>
                        )}
                        {!asProv && b.status === "confirmed" && (
                          <>
                            {started && <button onClick={() => payAction(b.id, "complete")} className={btnMain}>Mark job complete</button>}
                            {cancelOpen ? (
                              <button onClick={() => payAction(b.id, "cancel")} className={btnLine}>Cancel booking</button>
                            ) : (
                              !started && <span className="text-sm text-[#5B6B5F]">Cancellation closed: less than 5 hours to go.</span>
                            )}
                          </>
                        )}
                        {b.status === "completed" && !reviewed.has(b.id) && reviewing !== b.id && (
                          <button onClick={() => setReviewing(b.id)} className={btnMain}>
                            {asProv ? "Review this customer" : "Leave a review"}
                          </button>
                        )}
                        {b.status === "completed" && reviewed.has(b.id) && (
                          <span className="text-sm font-semibold text-[#2F4F43]">Review sent. Thank you.</span>
                        )}
                      </div>

                      {reviewing === b.id && (
                        <div className="mt-3 grid gap-2 rounded-xl bg-[#FBF8F2] p-3">
                          <label className="grid gap-1 text-sm font-semibold">Rating
                            <select value={rating} onChange={(e) => setRating(e.target.value)} className="rounded-lg border border-[#D9DFCB] bg-white px-3 py-2">
                              {[5, 4, 3, 2, 1].map((n) => (<option key={n} value={n}>{"★".repeat(n)} ({n})</option>))}
                            </select>
                          </label>
                          <textarea
                            value={comment}
                            onChange={(e) => setComment(e.target.value)}
                            rows={3}
                            maxLength={1000}
                            placeholder="Write a few words (optional)"
                            className="rounded-lg border border-[#D9DFCB] bg-white px-3 py-2"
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
              </div>
              );
            })}
          </>
        )}
      </section>
    </main>
  );
}
