"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { callApi } from "@/lib/api";
import { supabase, SERVICES, LAUNCH_SERVICES, type Service } from "@/lib/supabase";
import { loginHref } from "@/lib/redirect";

type Profile = { full_name: string; city: string | null };
type Provider = {
  display_name: string;
  service: Service;
  hourly_rate: number;
  status: string;
  bio: string | null;
  photo_url: string | null;
  travel_radius_miles: number;
  id_verified?: boolean;
  lat?: number | null;
};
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
  fee_cents: number | null;
  payment_status: string | null;
  customer: { full_name: string } | null;
  provider: { display_name: string; hourly_rate: number } | null;
  hourly_rate?: number | null;
};

const STATUS_LABEL: Record<Booking["status"], string> = {
  requested: "Waiting for caregiver",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
};

const btnMain = "rounded-full bg-[#107C65] px-4 py-2 font-semibold text-white";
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
  const [listings, setListings] = useState<{ id: string; service: Service; hourly_rate: number; bio: string | null }[]>([]);
  const [lsvc, setLsvc] = useState<Service | "">("");
  const [lrate, setLrate] = useState("");
  const [lbio, setLbio] = useState("");
  const [lbusy, setLbusy] = useState(false);
  const [zip, setZip] = useState("");
  const [lmsg, setLmsg] = useState("");
  const [idStatus, setIdStatus] = useState<string>("");
  const [error, setError] = useState("");
  const [view, setView] = useState<"seeker" | "caregiver">("seeker");
  const load = useCallback(async (userId: string) => {
    const { data, error: err } = await supabase
      .from("bookings")
      .select(
        "id, customer_id, provider_id, starts_at, hours, notes, cancel_hours, status, amount_cents, fee_cents, payment_status, hourly_rate, customer:profiles!customer_id(full_name), provider:provider_profiles!provider_id(display_name, hourly_rate)"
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

  const loadListings = useCallback(async (id: string) => {
    const { data } = await supabase.from("provider_listings").select("id, service, hourly_rate, bio").eq("provider_id", id).order("created_at");
    setListings((data ?? []) as { id: string; service: Service; hourly_rate: number; bio: string | null }[]);
  }, []);

  async function addListing() {
    setLmsg("");
    const rate = Number(lrate);
    if (!lsvc) return setLmsg("Choose a service.");
    if (!(rate >= 5 && rate <= 500)) return setLmsg("Enter an hourly rate between $5 and $500.");
    setLbusy(true);
    const { error: e } = await supabase.rpc("add_listing", { p_service: lsvc, p_rate: rate, p_bio: lbio.trim() || null });
    setLbusy(false);
    if (e) return setLmsg(e.message.includes("already") ? "You already offer that service." : "Could not add the listing. Please try again.");
    setLsvc(""); setLrate(""); setLbio("");
    await loadListings(uid);
  }

  async function saveListing(id: string, rate: number, bio: string) {
    setLmsg("");
    if (!(rate >= 5 && rate <= 500)) return setLmsg("Enter an hourly rate between $5 and $500.");
    const { error: e } = await supabase.from("provider_listings").update({ hourly_rate: rate, bio: bio.trim() || null }).eq("id", id);
    setLmsg(e ? "Could not save. Please try again." : "Saved.");
    if (!e) await loadListings(uid);
  }

  async function saveZip() {
    setLmsg("");
    const r = await callApi<{ zip: string; city: string }>("/api/provider/zip", { zip });
    setLmsg(r.ok ? `Saved. You'll show up for customers near ${r.data.city}.` : (r.data as { error?: string }).error ?? "Could not save your ZIP code.");
  }

  async function removeListing(id: string) {
    setLmsg("");
    const { error: e } = await supabase.rpc("remove_listing", { p_listing: id });
    if (e) return setLmsg(e.message.includes("last") || e.message.includes("only") ? "You need at least one service listed." : "Could not remove it. Please try again.");
    await loadListings(uid);
  }

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const user = s.session?.user;
      if (!user) {
        router.replace(loginHref());
        return;
      }
      setUid(user.id);
      if (new URLSearchParams(window.location.search).get("view") === "caregiver") setView("caregiver");
      const { data: p } = await supabase.from("profiles").select("full_name, city").eq("id", user.id).maybeSingle();
      setProfile(p as Profile | null);
      const { data: pp } = await supabase
        .from("provider_profiles")
        .select("display_name, service, hourly_rate, status, bio, photo_url, travel_radius_miles, id_verified, lat")
        .eq("id", user.id)
        .maybeSingle();
      setProvider(pp as Provider | null);
      if (pp) await loadListings(user.id);
      if (pp && pp.lat == null) {
        const zr = await callApi<{ zip: string }>("/api/provider/zip", {});
        if (zr.ok) setZip(zr.data.zip);
      } else if (pp) {
        const { data: up } = await supabase.from("user_private").select("zip").eq("id", user.id).maybeSingle();
        setZip(String(up?.zip ?? "").slice(0, 5));
      }
      if (!pp && new URLSearchParams(window.location.search).get("view") === "caregiver") {
        router.replace("/become-caregiver");
        return;
      }
      if (p) await load(user.id);
      const sid = new URLSearchParams(window.location.search).get("session_id");
      const r = await callApi<NonNullable<typeof pay>>("/api/stripe/sync", sid ? { session_id: sid } : {});
      if (r.ok) setPay(r.data as NonNullable<typeof pay>);
      if (pp) {
        const idr = await callApi<{ status: string }>("/api/stripe/identity/sync", {});
        if (idr.ok) setIdStatus(idr.data.status);
      }
      if (window.location.search) window.history.replaceState(null, "", "/dashboard");
      setLoading(false);
    })();
  }, [router, load, loadListings]);

  const isProvider = !!provider;
  const mine = bookings.filter((b) => b.provider_id === uid);
  const earnedCents = mine
    .filter((b) => b.status === "completed" && b.payment_status === "released")
    .reduce((sum, b) => sum + Math.max(0, (b.amount_cents ?? 0) - (b.fee_cents ?? 0)), 0);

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

  async function openStripe(path: "/api/stripe/connect" | "/api/stripe/card" | "/api/stripe/identity") {
    setError("");
    setPayBusy(true);
    const r = await callApi<{ url?: string }>(path);
    if (r.ok && r.data.url) window.location.href = r.data.url;
    else {
      setError(r.data.error ?? "Could not open the secure payment page. Please try again.");
      setPayBusy(false);
    }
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
    <main className={`min-h-screen text-[#26332B] ${view === "caregiver" ? "bg-[#E6F0EA]" : "bg-[#FBF8F2]"}`}>
      <SiteNav variant={view === "caregiver" ? "caregiver" : undefined} />
      {view === "caregiver" && isProvider && provider && (
        <div className="bg-[#0B4F40] text-white">
          <div className="mx-auto max-w-3xl px-6 pb-8 pt-4">
            <p className="text-sm font-semibold uppercase tracking-widest text-[#F2A641]">Caregiver mode</p>
            <h1 className="mt-1 text-3xl font-extrabold sm:text-4xl">Your caregiver dashboard</h1>
            <p className="mt-1 text-white/75">Welcome back, {provider.display_name}. Here is how your work is going.</p>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {([
                ["New requests", String(mine.filter((b) => b.status === "requested").length)],
                ["Upcoming jobs", String(mine.filter((b) => b.status === "confirmed").length)],
                ["Jobs done", String(mine.filter((b) => b.status === "completed").length)],
                ["Paid out", `$${(earnedCents / 100).toFixed(2)}`],
              ] as const).map(([label, value]) => (
                <div key={label} className="rounded-2xl bg-white/10 px-4 py-3">
                  <div className="text-2xl font-extrabold">{value}</div>
                  <div className="text-sm text-white/75">{label}</div>
                </div>
              ))}
            </div>
            <Link href="/dashboard" className="mt-4 inline-block text-sm font-semibold text-white/80 underline">Switch to booking care</Link>
          </div>
        </div>
      )}
      <section className="mx-auto max-w-3xl px-6 py-10">
        {loading ? (
          <p className="text-[#5B6B5F]">Loading your account...</p>
        ) : !profile ? (
          <p>We couldn&apos;t find your profile. Please log out and sign up again.</p>
        ) : (
          <>
            {view !== "caregiver" && <h1 className="text-4xl font-extrabold">{`Welcome, ${profile.full_name}`}</h1>}
            <p className={`mt-1 text-[#5B6B5F] ${view === "caregiver" ? "hidden" : ""}`}>
              Your account
              {profile.city ? ` · ${profile.city}` : ""}
            </p>

            {view === "caregiver" && isProvider && provider && (
              <div className="mt-6 rounded-2xl border border-[#D9DFCB] bg-white p-6">
                <h2 className="text-xl font-bold">Your listings</h2>
                <p className="mt-1 text-sm text-[#5B6B5F]">One listing per service, each with its own rate and description. Travels up to {provider.travel_radius_miles} mi.</p>
                <div className="mt-4 flex flex-wrap items-end gap-2">
                  <label className="grid gap-1 text-sm font-semibold">Your ZIP code
                    <input className="w-32 rounded-xl border border-[#D9DFCB] px-3 py-2.5 font-normal" inputMode="numeric" maxLength={5} value={zip} onChange={(e) => setZip(e.target.value.replace(/\D/g, "").slice(0, 5))} />
                  </label>
                  <button type="button" onClick={saveZip} className="rounded-full border border-[#107C65] px-4 py-2.5 text-sm font-semibold text-[#107C65]">Save ZIP</button>
                  <p className="text-sm text-[#5B6B5F]">Customers within {provider.travel_radius_miles} miles of this ZIP will see you.</p>
                </div>
                <div className="mt-4 grid gap-3">
                  {listings.map((l) => <ListingRow key={l.id + l.hourly_rate + (l.bio ?? "")} l={l} onSave={saveListing} onRemove={removeListing} canRemove={listings.length > 1} />)}
                </div>
                {LAUNCH_SERVICES.some((x) => !listings.some((l) => l.service === x)) && (
                  <div className="mt-4 rounded-xl border border-dashed border-[#107C65] p-4">
                    <p className="font-semibold">Add another service</p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_8rem]">
                      <select className="rounded-xl border border-[#D9DFCB] px-3 py-2.5" value={lsvc} onChange={(e) => setLsvc(e.target.value as Service | "")}>
                        <option value="">Service</option>
                        {LAUNCH_SERVICES.filter((x) => !listings.some((l) => l.service === x)).map((x) => <option key={x} value={x}>{SERVICES[x]}</option>)}
                      </select>
                      <input className="rounded-xl border border-[#D9DFCB] px-3 py-2.5" inputMode="decimal" placeholder="$ per hour" value={lrate} onChange={(e) => setLrate(e.target.value)} />
                    </div>
                    <textarea className="mt-2 w-full rounded-xl border border-[#D9DFCB] px-3 py-2.5" rows={2} placeholder="Describe this service (optional)" value={lbio} onChange={(e) => setLbio(e.target.value)} />
                    <button type="button" disabled={lbusy} onClick={addListing} className="mt-2 rounded-full bg-[#107C65] px-5 py-2 font-semibold text-white disabled:opacity-60">{lbusy ? "Adding..." : "Add listing"}</button>
                  </div>
                )}
                {lmsg && <p role="status" className="mt-3 text-sm font-semibold text-[#107C65]">{lmsg}</p>}
                <p className="mt-3 rounded-lg bg-[#F6E3D8] px-3 py-2 text-sm font-semibold">
                  {provider.status === "approved"
                    ? "Approved: your listing is visible to customers."
                    : provider.status === "suspended"
                    ? "Suspended: please contact support."
                    : "Pending review: we'll check your details before your listing goes live."}
                </p>
                {provider.status === "approved" && (
                  <Link href="/dashboard/profile" className="mt-4 inline-block rounded-full bg-[#107C65] px-5 py-2 font-semibold text-white">
                    Edit profile, photo and availability
                  </Link>
                )}
                {provider.status === "approved" && (
                  <Link href="/dashboard/affiliate" className="ml-2 mt-4 inline-block rounded-full border border-[#107C65] px-5 py-2 font-semibold text-[#107C65]">
                    Referrals and bumper sticker
                  </Link>
                )}
              </div>
            )}

            {view === "caregiver" && isProvider && (
              <Link href="/messages?as=caregiver" className="mt-6 inline-block rounded-full border border-[#107C65] px-5 py-2 font-semibold text-[#107C65]">
                Customer messages
              </Link>
            )}

            {view === "caregiver" && isProvider && (
              <div className="mt-6 rounded-2xl border border-[#D9DFCB] bg-white p-6">
                <h2 className="text-xl font-bold">ID verification</h2>
                {idStatus === "verified" || provider?.id_verified ? (
                  <p className="mt-2 font-semibold text-[#107C65]">Your ID is verified. Customers see a verified badge.</p>
                ) : idStatus === "processing" ? (
                  <p className="mt-2 text-[#5B6B5F]">Thanks! We are checking your ID. This usually takes a few minutes. Refresh this page to see the result.</p>
                ) : (
                  <>
                    <p className="mt-2 text-[#5B6B5F]">
                      {idStatus === "requires_input"
                        ? "Your ID check isn't finished yet. Please try again with your driver's license or passport and a clear selfie."
                        : "Before your listing can go live, we need to confirm who you are. You will scan a photo ID and take a selfie. It takes about 2 minutes."}
                    </p>
                    <button disabled={payBusy} onClick={() => openStripe("/api/stripe/identity")} className={`mt-3 ${btnMain}`}>
                      {idStatus === "requires_input" ? "Try again" : "Verify my ID"}
                    </button>
                  </>
                )}
              </div>
            )}

            {view === "caregiver" && pay && isProvider && (
              <div className="mt-6 rounded-2xl border border-[#D9DFCB] bg-white p-6">
                <h2 className="text-xl font-bold">Payouts</h2>
                {pay.payoutsEnabled ? (
                  <p className="mt-2 font-semibold text-[#107C65]">Payouts are set up. You are paid after each completed job.</p>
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
                    <p className="mt-2 font-semibold text-[#107C65]">Saved: {pay.card.brand} ending {pay.card.last4}</p>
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
                  const rate = b.hourly_rate ?? b.provider?.hourly_rate ?? null;
                  const total = rate != null ? (rate * b.hours).toFixed(2) : null;
                  const start = new Date(b.starts_at).getTime();
                  const cancelOpen = start - Date.now() > (b.cancel_hours ?? 5) * 3600_000;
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
                        <p className="mt-1 text-sm font-semibold text-[#107C65]">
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
                              !started && <span className="text-sm text-[#5B6B5F]">Cancellation closed: less than {b.cancel_hours ?? 5} hours to go.</span>
                            )}
                          </>
                        )}
                        {b.status === "completed" && !reviewed.has(b.id) && reviewing !== b.id && (
                          <button onClick={() => setReviewing(b.id)} className={btnMain}>
                            {asProv ? "Review this customer" : "Leave a review"}
                          </button>
                        )}
                        {b.status === "completed" && reviewed.has(b.id) && (
                          <span className="text-sm font-semibold text-[#107C65]">Review sent. Thank you.</span>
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

function ListingRow({ l, onSave, onRemove, canRemove }: {
  l: { id: string; service: Service; hourly_rate: number; bio: string | null };
  onSave: (id: string, rate: number, bio: string) => void;
  onRemove: (id: string) => void;
  canRemove: boolean;
}) {
  const [rate, setRate] = useState(String(l.hourly_rate));
  const [bio, setBio] = useState(l.bio ?? "");
  return (
    <div className="rounded-xl border border-[#D9DFCB] p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="font-bold">{SERVICES[l.service]}</p>
        <label className="flex items-center gap-1 text-sm font-semibold">$
          <input className="w-20 rounded-lg border border-[#D9DFCB] px-2 py-1.5 font-normal" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />/hr
        </label>
      </div>
      <textarea className="mt-2 w-full rounded-xl border border-[#D9DFCB] px-3 py-2" rows={2} placeholder="Describe this service" value={bio} onChange={(e) => setBio(e.target.value)} />
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={() => onSave(l.id, Number(rate), bio)} className="rounded-full bg-[#107C65] px-4 py-1.5 text-sm font-semibold text-white">Save</button>
        {canRemove && <button type="button" onClick={() => onRemove(l.id)} className="rounded-full border border-[#D9DFCB] px-4 py-1.5 text-sm font-semibold">Remove</button>}
      </div>
    </div>
  );
}
