"use client";

import { countLabel, countNoun, hasCount, ratePerHour, usdRate } from "@/lib/headcount";
import { Suspense } from "react";
import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../../SiteNav";
import { supabase, SERVICES, type Service } from "@/lib/supabase";
import { callApi } from "@/lib/api";
import Scheduler from "./Scheduler";
import { loginHref } from "@/lib/redirect";
import CardForm, { type ChosenCard } from "@/components/CardForm";
import { badgeName } from "@/lib/media";
import { reliability } from "@/lib/reliability";
import ReviewsModal from "@/components/ReviewsModal";
import { ReportButton } from "@/components/ReportButton";
import { CATEGORY_ASK, type ListingOption } from "@/lib/options";

type Provider = {
  id: string;
  display_name: string;
  city: string | null;
  cancel_hours: number;
  photo_url: string | null;
  travel_radius_miles: number;
  background_cleared?: boolean;
  agency_id?: string | null;
  min_notice_hours?: number | null;
  languages?: string[];
};
type Review = { rating: number; comment: string | null; created_at: string; reviewer: string };
type CgPub = { id: string; name: string; photo_url: string | null; bio: string | null; languages: string[] };
type Listing = { id: string; caregiver_id?: string | null; service: Service; hourly_rate: number; bio: string | null; min_hours: number; max_count: number | null; extra_rate: number; included_count: number; min_notice_hours?: number };

const field = "w-full rounded-xl border border-[#D9DFCB] bg-white px-4 py-3 text-[#26332B]";

function BookInner() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [provider, setProvider] = useState<Provider | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [listingId, setListingId] = useState<string | null>(null);
  const [cgMap, setCgMap] = useState<Record<string, CgPub>>({});
  const [userId, setUserId] = useState<string | null>(null);
  const [isCustomer, setIsCustomer] = useState(true);
  const [loading, setLoading] = useState(true);
  const [guest, setGuest] = useState(false);
  const guestRef = useRef(false);
  const [tick, setTick] = useState(0);
  const [startIso, setStartIso] = useState<string | null>(null);
  const [h, setH] = useState(2);
  const [allAvail, setAllAvail] = useState<{ weekday: number; start_time: string; end_time: string; listing_id: string | null }[]>([]);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hasCard, setHasCard] = useState(true);
  const [addrs, setAddrs] = useState<{ id: string; label: string; street: string; city: string; state: string; zip: string; is_default: boolean }[]>([]);
  const [addrId, setAddrId] = useState("");
  const [count, setCount] = useState(1);
  const [cardBusy, setCardBusy] = useState(false);
  const [showCard, setShowCard] = useState(false);
  const [cards, setCards] = useState<{ id: string; brand: string; last4: string; exp_month: number; exp_year: number; isDefault: boolean }[]>([]);
  const [payPick, setPayPick] = useState<string>("");
  const [agencyReviews, setAgencyReviews] = useState<Review[]>([]);
  const [cgReviews, setCgReviews] = useState<Review[]>([]);
  const [rstats, setRstats] = useState<{ accepted_count: number; caregiver_cancels: number } | null>(null);
  const [badges, setBadges] = useState<{ id: string; badge_type: string | null; label: string | null }[]>([]);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ startIso: string; hours: number } | null>(null);
  const [showRev, setShowRev] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [opts, setOpts] = useState<ListingOption[]>([]);
  const [optSel, setOptSel] = useState<string[]>([]);
  const [recurring, setRecurring] = useState(false);
  const [recDays, setRecDays] = useState(7);
  const [recCount, setRecCount] = useState(4);
  const [multi, setMulti] = useState(false);
  const [extraDates, setExtraDates] = useState<string[]>([]);

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const user = s.session?.user;
      if (user) {
        guestRef.current = false;
        setGuest(false);
        setUserId(user.id);
        supabase.from("seeker_addresses").select("id, label, street, city, state, zip, is_default").eq("user_id", user.id).order("created_at").then(({ data }) => {
          const l = data ?? [];
          setAddrs(l);
          setAddrId((cur) => cur || (l.find((x) => x.is_default) ?? l[0])?.id || "");
        });
        setIsCustomer(user.id !== id);
        callApi<{ cards?: { id: string; brand: string; last4: string; exp_month: number; exp_year: number; isDefault: boolean }[] }>("/api/stripe/cards", {}).then((cr) => {
          const l = cr.ok ? cr.data.cards ?? [] : [];
          setCards(l);
          setPayPick((cur) => cur || (l.find((c) => c.isDefault) ?? l[0])?.id || "new");
        });
        const sid = new URLSearchParams(window.location.search).get("session_id");
        if (sid) {
          // Back from Stripe after saving a card: confirm it, then clean the address bar.
          const r = await callApi<{ card: { last4: string } | null }>("/api/stripe/sync", { session_id: sid });
          setHasCard(!!(r.ok && r.data.card));
          window.history.replaceState(null, "", window.location.pathname);
        } else {
          const { data: sa } = await supabase.from("stripe_accounts").select("card_last4").eq("user_id", user.id).maybeSingle();
          setHasCard(!!sa?.card_last4);
        }
      } else {
        guestRef.current = true;
        setGuest(true);
      }
      // Picked a time before signing up? Put it back.
      try {
        const raw = sessionStorage.getItem(`bn:book:${id}`);
        if (raw && user) {
          const v = JSON.parse(raw) as { startIso: string; hours: number; notes: string; at: number };
          if (Date.now() - v.at < 6 * 3600 * 1000 && Date.parse(v.startIso) > Date.now()) {
            setSaved({ startIso: v.startIso, hours: v.hours });
            setNotes(v.notes ?? "");
          }
          sessionStorage.removeItem(`bn:book:${id}`);
        }
      } catch {}
      const { data } = await supabase
        .from("provider_profiles")
        .select("id, display_name, city, cancel_hours, photo_url, travel_radius_miles, background_cleared, agency_id, min_notice_hours, languages")
        .eq("id", id)
        .eq("status", "approved")
        .maybeSingle();
      setProvider(data && ((data as Provider).photo_url || (data as Provider).agency_id || String(data.id).startsWith("00000000-0000-4000-8000-")) ? (data as Provider) : null);
      const { data: ls } = await supabase
        .from("provider_listings")
        .select("id, caregiver_id, service, hourly_rate, bio, min_hours, max_count, extra_rate, included_count, min_notice_hours")
        .eq("provider_id", id)
        .order("hourly_rate");
      const lst = (ls ?? []) as Listing[];
      setListings(lst);
      const cids = Array.from(new Set(lst.map((l) => l.caregiver_id).filter((x): x is string => !!x)));
      if (cids.length) {
        const { data: cp } = await supabase.from("agency_caregiver_public").select("id, name, photo_url, bio, languages").in("id", cids);
        setCgMap(Object.fromEntries(((cp ?? []) as CgPub[]).map((x) => [x.id, x])));
      }
      const want = new URLSearchParams(window.location.search).get("listing");
      setListingId(lst.find((l) => l.id === want)?.id ?? lst[0]?.id ?? null);
      const wc = Number(new URLSearchParams(window.location.search).get("count"));
      if (wc >= 1 && wc <= 20) setCount(Math.floor(wc));
      const { data: rv } = await supabase.rpc("provider_reviews", { p_provider: id });
      setAgencyReviews((rv ?? []) as Review[]);
      const { data: md } = await supabase.from("provider_media").select("id, kind, badge_type, label").eq("provider_id", id).eq("status", "approved");
      setBadges((md ?? []).filter((m) => m.kind === "badge"));
      const { data: rs } = await supabase.from("provider_stats").select("accepted_count, caregiver_cancels").eq("provider_id", id).maybeSingle();
      setRstats(rs as { accepted_count: number; caregiver_cancels: number } | null);
      if ((md ?? []).some((m) => m.kind === "video")) {
        const vr = await callApi<{ url: string | null }>("/api/provider/media", { action: "public_video", provider_id: id });
        setVideoUrl(vr.data.url ?? null);
      }
      const { data: av } = await supabase
        .from("provider_availability")
        .select("weekday, start_time, end_time, listing_id")
        .eq("provider_id", id)
        .order("weekday");
      setAllAvail((av ?? []) as { weekday: number; start_time: string; end_time: string; listing_id: string | null }[]);
      setLoading(false);
    })();
  }, [id, router, tick]);

  // If the login finishes restoring after the first check, load the page again instead of staying on the sign-in prompt.
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session && guestRef.current) {
        guestRef.current = false;
        setGuest(false);
        setLoading(true);
        setTick((t) => t + 1);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const chosen = listings.find((l) => l.id === listingId) ?? null;
  const cg = chosen?.caregiver_id ? cgMap[chosen.caregiver_id] ?? null : null;
  const cgId = chosen?.caregiver_id ?? null;
  useEffect(() => {
    if (!cgId) { setCgReviews([]); return; }
    supabase.rpc("caregiver_reviews", { p_caregiver: cgId }).then(({ data }) => setCgReviews((data ?? []) as Review[]));
  }, [cgId]);
  const reviews = cgId ? cgReviews : agencyReviews;
  const shownName = cg?.name ?? provider?.display_name ?? "";
  const shownPhoto = cg ? cg.photo_url : provider?.photo_url ?? null;
  const shownLangs = cg ? cg.languages : provider?.languages ?? [];
  const anon = !!provider?.agency_id && !cg;
  const own = allAvail.filter((a) => a.listing_id === listingId);
  const avail = own.length ? own : allAvail.filter((a) => !a.listing_id);
  const avg = reviews.length ? (reviews.reduce((t, x) => t + x.rating, 0) / reviews.length).toFixed(1) : null;
  const useCount = chosen && hasCount(chosen.service);
  const maxCount = useCount ? chosen!.max_count ?? (Number(chosen!.extra_rate) > 0 ? 10 : Math.max(1, Number(chosen!.included_count) || 1)) : 1;
  useEffect(() => {
    setOptSel([]);
    if (!listingId) { setOpts([]); return; }
    supabase.from("listing_options").select("id, listing_id, category, label, extra_hourly").eq("listing_id", listingId).order("created_at").then(({ data }) => setOpts(((data ?? []) as ListingOption[]).map((o) => ({ ...o, extra_hourly: Number(o.extra_hourly) }))));
  }, [listingId]);
  const optExtra = opts.filter((o) => optSel.includes(o.id)).reduce((a, o) => a + o.extra_hourly, 0);
  const n = useCount ? Math.min(Math.max(1, count), maxCount) : 1;
  const eff = chosen ? ratePerHour(chosen.hourly_rate, useCount ? chosen.extra_rate : 0, n, chosen.included_count) + optExtra : 0;
  const total = chosen && h > 0 ? (eff * h).toFixed(2) : null;
  const cleanExtra = Array.from(new Set(extraDates.filter(Boolean))).sort();
  const visits = recurring ? recCount : multi ? 1 + cleanExtra.length : 1;
  const isSeries = visits > 1;

  function signUpToBook(mode: "signup" | "login") {
    try {
      sessionStorage.setItem(`bn:book:${id}`, JSON.stringify({ startIso, hours: h, notes, at: Date.now() }));
    } catch {}
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    router.push(`/${mode}?next=${next}`);
  }

  async function addCard() {
    setError("");
    setCardBusy(true);
    const r = await callApi<{ url?: string }>("/api/stripe/card", { return_to: `/book/${id}${listingId ? `?listing=${listingId}` : ""}` });
    if (r.ok && r.data.url) window.location.href = r.data.url;
    else {
      setError(r.data.error ?? "Could not open the secure card page. Please try again.");
      setCardBusy(false);
    }
  }

  function openCheckout() {
    setError("");
    if (!startIso) return setError("Please choose a day and a start time.");
    if (!(new Date(startIso).getTime() > Date.now())) return setError("Please choose a time in the future.");
    if (!addrId) return setError("Please choose where you need care. Add an address in Settings first.");
    setCheckout(true);
  }

  async function submit(e: React.FormEvent | null, card?: { id: string; oneTime: boolean }) {
    e?.preventDefault();
    setError("");
    if (!provider || !userId) return;
    if (!startIso) return setError("Please choose a day and a start time.");
    const start = new Date(startIso);
    if (!(start.getTime() > Date.now())) return setError("Please choose a time in the future.");
    if (!addrId) return setError("Please choose where you need care. Add an address in Settings first.");
    const pick = card ?? (payPick && payPick !== "new" ? { id: payPick, oneTime: false } : null);
    if (!pick) return setError("Please choose or add a payment card first. You are only charged when the caregiver accepts.");
    setBusy(true);
    const seriesId = isSeries ? crypto.randomUUID() : null;
    const createdIds: string[] = [];
    const skipped: string[] = [];
    let err: { message: string } | null = null;
    for (let k = 0; k < visits; k++) {
      const at = new Date(start);
      if (recurring) at.setDate(at.getDate() + k * recDays);
      else if (k > 0) { const [yy, mm, dd] = cleanExtra[k - 1].split("-").map(Number); at.setFullYear(yy, mm - 1, dd); }
      const { data: row, error: e1 } = await supabase.from("bookings").insert({
        customer_id: userId,
        provider_id: provider.id,
        listing_id: listingId,
        starts_at: at.toISOString(),
        hours: h,
        notes: notes.trim() || null,
        address_id: addrId,
        head_count: n,
        payment_method_id: pick.id,
        one_time_card: pick.oneTime,
        ...(optSel.length ? { option_ids: optSel } : {}),
        ...(seriesId ? { series_id: seriesId, series_index: k + 1, series_total: visits } : {}),
      }).select("id").single();
      if (e1 || !row) {
        if (k === 0) { err = e1 ?? { message: "failed" }; break; }
        skipped.push(at.toLocaleDateString("en-US", { month: "short", day: "numeric" }));
      } else createdIds.push(row.id);
    }
    setBusy(false);
    if (err) {
      const m = (err as { message: string }).message;
      return setError(
        m.startsWith("blocked")
          ? "You can't book this caregiver."
          : m.startsWith("too soon")
          ? "This caregiver needs more notice for that time. Please choose a later time."
          : m.includes("not available")
          ? "That caregiver isn't available at that time. Please check their hours below."
          : "We couldn't send your request. Please try again.",
      );
    }
    callApi("/api/notifications/flush");
    // Caregivers with auto-accept on confirm right away; wait for that so the next page shows the final status.
    if (createdIds.length) {
      setBusy(true);
      for (const cid of createdIds) await callApi(`/api/bookings/${cid}/auto`);
      setBusy(false);
    }
    if (skipped.length) window.alert(`Your request was sent. These dates were skipped because the caregiver isn't available: ${skipped.join(", ")}.`);
    router.push("/settings/bookings");
  }

  return (
    <main className="flex-1 bg-[#FBF8F2] text-[#26332B]">
      <SiteNav />
      <section className="mx-auto max-w-5xl px-6 py-10">
        {loading ? (
          <p className="text-[#5B6B5F]">Loading...</p>
        ) : !provider ? (
          <p>
            This provider isn&apos;t available. <Link href="/providers" className="underline">Back to providers</Link>
          </p>
        ) : !isCustomer ? (
          <p>This is your own listing, so you can&apos;t book it. Browse other caregivers to book care.</p>
        ) : (
          <>
            <div className="grid gap-8 lg:grid-cols-[1fr_400px] lg:grid-rows-[auto_1fr]">
            <div className="grid content-start gap-6 lg:col-start-1 lg:row-start-1">
              <div className="rounded-3xl border border-[#D9DFCB] bg-white p-6">
                <div className="flex items-center gap-4">
                  {anon ? (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#107C65] text-3xl font-semibold text-white sm:h-24 sm:w-24 sm:text-4xl">✓</div>
                  ) : shownPhoto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={shownPhoto} alt="" className="h-16 w-16 shrink-0 rounded-full object-cover sm:h-24 sm:w-24" />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#E0662F] text-3xl font-semibold text-white sm:h-24 sm:w-24 sm:text-4xl">{shownName.charAt(0).toUpperCase()}</div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-3">
                      <h1 className="text-2xl font-extrabold sm:text-3xl">{shownName}</h1>
                      {avg != null ? (
                        <button type="button" onClick={() => setShowRev(true)} className="text-base font-semibold underline decoration-dotted underline-offset-2" aria-label={`${avg} stars from ${reviews.length} reviews. See recent reviews`}>
                          <span className="text-[#E0A21F]">★</span> {avg} <span className="font-normal text-[#5B6B5F]">({reviews.length} review{reviews.length === 1 ? "" : "s"})</span>
                        </button>
                      ) : <span className="text-base text-[#5B6B5F]">New caregiver</span>}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      {provider.agency_id ? <span className="inline-flex items-center gap-1 rounded-full bg-[#E6EEF7] px-2.5 py-0.5 text-[13px] font-semibold text-[#1F4F82]">✓ Agency verified</span> : provider.background_cleared && <span className="inline-flex items-center gap-1 rounded-full bg-[#E6EEF7] px-2.5 py-0.5 text-[13px] font-semibold text-[#1F4F82]">✓ Background checked</span>}
                      {badges.map((b) => <span key={b.id} className="inline-flex items-center gap-1 rounded-full bg-[#FCEBCB] px-2.5 py-0.5 text-[13px] font-semibold text-[#8A5A00]">★ {badgeName(b.badge_type, b.label)}</span>)}
                      
                    </div>
                    {(() => { const rel = reliability(rstats?.accepted_count, rstats?.caregiver_cancels); return rel ? <p className={`mt-2 inline-block rounded-full px-3 py-0.5 text-[13px] font-semibold ${rel.tone === "good" ? "bg-[#DDF1E6] text-[#0B5F4D]" : "bg-[#FCEBCB] text-[#8A5A00]"}`}>{rel.tone === "good" ? "✓ " : ""}{rel.text}</p> : null; })()}
                    <p className="mt-1 text-[#5B6B5F]">{provider.city ?? ""}{provider.city ? " · " : ""}travels up to {provider.travel_radius_miles} miles</p>
                  </div>
                </div>
                {chosen && (
                  <div className="mt-5 flex items-center justify-between rounded-2xl bg-[#F3EFE4] px-5 py-3">
                    <span className="text-lg font-bold">{SERVICES[chosen.service]}</span>
                    <span className="text-right"><span className="text-2xl font-extrabold text-[#107C65]">${chosen.hourly_rate}<span className="text-base font-semibold text-[#5B6B5F]">/hr</span></span><span className="block text-sm text-[#5B6B5F]">{Number(chosen.min_hours) > 1 ? `${Number(chosen.min_hours)} hour minimum` : "1 hour minimum"}</span></span>
                  </div>
                )}
              </div>
              <div className="rounded-3xl border border-[#D9DFCB] bg-white p-6">
                {shownLangs.length > 0 && <p className="mb-2 font-semibold text-[#107C65]">Speaks {shownLangs.join(", ")}</p>}
                <h2 className="text-xl font-extrabold">{anon ? "About this service" : `About ${shownName.split(" ")[0]}`}</h2>
                {videoUrl && <video src={videoUrl} controls controlsList="nodownload noremoteplayback" disablePictureInPicture disableRemotePlayback preload="metadata" playsInline onContextMenu={(e) => e.preventDefault()} className="mt-3 max-h-80 w-full rounded-2xl bg-black" />}
                <p className="mt-2 whitespace-pre-line text-[17px] leading-relaxed">{[cg?.bio, chosen?.bio].filter(Boolean).join("\n\n") || "No description yet."}</p>
                <p className="mt-3 text-xs text-[#5B6B5F]">Caregivers are independent and write their own profiles. Nurtche does not guarantee any caregiver&apos;s identity, qualifications or conduct.</p>
                <div className="mt-4 grid gap-2 text-[15px] sm:grid-cols-2">
                  <p className="rounded-xl bg-[#F3EFE4] px-3 py-2">✓ Free cancellation up to {provider.cancel_hours} hr before</p>
                  <p className="rounded-xl bg-[#F3EFE4] px-3 py-2">✓ Message before you book</p>
                </div>
                {userId && <div className="mt-3 text-right"><ReportButton reportedId={provider.id} name={provider.display_name} className="text-sm font-semibold text-[#5B6B5F] underline" /></div>}
              </div>
            </div>
            <aside className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
            <div className="rounded-3xl border border-[#D9DFCB] bg-white p-6">
            <h2 className="text-2xl font-extrabold">{anon ? "Request care" : `Book ${shownName.split(" ")[0]}`}</h2>
            <form onSubmit={submit} className="mt-6 grid gap-4">
              <Scheduler listingId={listingId ?? null} minHours={Number(chosen?.min_hours ?? 1)} noticeHours={Number(chosen?.min_notice_hours ?? provider.min_notice_hours ?? 1)} key={(listingId ?? "none") + (saved ? "s" : "")} initial={saved} providerId={provider.id} avail={avail} onChange={(iso, hh) => { setStartIso(iso); setH(hh); }} />
              {useCount && chosen && (
                <label className="grid gap-1 font-semibold">{countLabel(chosen.service)}
                  <select className={field} value={n} onChange={(e) => setCount(Number(e.target.value))}>
                    {Array.from({ length: maxCount }, (_, i) => i + 1).map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                  {useCount && <span className="text-sm font-normal text-[#5B6B5F]">{usdRate(Number(chosen.hourly_rate))}/hr includes {chosen.included_count} {countNoun(chosen.service, chosen.included_count)}.{Number(chosen.extra_rate) > 0 ? ` Then +${usdRate(Number(chosen.extra_rate))}/hr for each additional one.` : ""}</span>}
                  {chosen.max_count != null && <span className="text-sm font-normal text-[#5B6B5F]">This caregiver takes up to {chosen.max_count} {countNoun(chosen.service, chosen.max_count)} at a time.</span>}
                </label>
              )}
              {opts.length > 0 && (["pet_type", "pet_service", "care_type", "age_group"] as const).map((cat) => {
                const list = opts.filter((o) => o.category === cat);
                if (!list.length) return null;
                return (
                  <fieldset key={cat} className="grid gap-2">
                    <legend className="font-semibold">{CATEGORY_ASK[cat]}</legend>
                    {list.map((o) => (
                      <label key={o.id} className="flex items-center gap-3 rounded-xl border border-[#D9DFCB] p-3">
                        <input type="checkbox" className="h-5 w-5 accent-[#107C65]" checked={optSel.includes(o.id)} onChange={(e) => setOptSel((cur) => (e.target.checked ? [...cur, o.id] : cur.filter((x) => x !== o.id)))} />
                        <span className="flex-1">{o.label}</span>
                        <span className="text-sm text-[#5B6B5F]">{o.extra_hourly > 0 ? `+$${o.extra_hourly}/hr` : "included"}</span>
                      </label>
                    ))}
                  </fieldset>
                );
              })}
              <label className="grid gap-1 font-semibold">Where do you need care?
                {addrs.length === 0 ? (
                  <span className="rounded-xl border border-[#D9DFCB] bg-[#FBF8F2] p-3 text-sm font-normal text-[#5B6B5F]">You have no saved address yet. <a href="/settings" className="font-semibold text-[#107C65] underline">Add one in Settings</a>, then come back.</span>
                ) : (
                  <select className={field} value={addrId} onChange={(e) => setAddrId(e.target.value)} title={(() => { const a = addrs.find((x) => x.id === addrId); return a ? `${a.street}, ${a.city}, ${a.state} ${a.zip}` : ""; })()}>
                    {addrs.map((a) => <option key={a.id} value={a.id} title={`${a.street}, ${a.city}, ${a.state} ${a.zip}`}>{a.label}</option>)}
                  </select>
                )}
                <span className="text-sm font-normal text-[#5B6B5F]">Shared with the caregiver only after they accept. Hover over the address name to see the full address.</span>
              </label>
              <div className="rounded-xl border border-[#D9DFCB] p-3">
                <label className="flex items-center gap-3 font-semibold">
                  <input type="checkbox" className="h-5 w-5 accent-[#107C65]" checked={recurring} onChange={(e) => { setRecurring(e.target.checked); if (e.target.checked) setMulti(false); }} />
                  Make this a recurring booking
                </label>
                {recurring && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[15px] font-normal">
                    Repeat
                    <select className={field} value={recDays} onChange={(e) => setRecDays(Number(e.target.value))}><option value={7}>every week</option><option value={14}>every 2 weeks</option></select>
                    for
                    <select className={field} value={recCount} onChange={(e) => setRecCount(Number(e.target.value))}>{[2, 3, 4, 6, 8, 12].map((v) => <option key={v} value={v}>{v} visits</option>)}</select>
                    <p className="w-full text-sm text-[#5B6B5F]">Each visit is a separate request at the same day and time. The caregiver accepts them, and you are charged for each one only when it is accepted. You can cancel any visit on its own.</p>
                  </div>
                )}
              </div>
              {!recurring && (
                <div className="rounded-xl border border-[#D9DFCB] p-3">
                  <label className="flex items-center gap-3 font-semibold">
                    <input type="checkbox" className="h-5 w-5 accent-[#107C65]" checked={multi} onChange={(e) => { setMulti(e.target.checked); if (e.target.checked && !extraDates.length) setExtraDates([""]); }} />
                    Book more than one date
                  </label>
                  {multi && (
                    <div className="mt-3 grid gap-2 text-[15px] font-normal">
                      <p className="text-sm text-[#5B6B5F]">Your first date is above. Add other dates here. Each is booked at the same start time and is a separate request, and you can cancel any date on its own.</p>
                      {extraDates.map((d, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <input type="date" className={field} value={d} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setExtraDates((a) => a.map((x, j) => (j === i ? e.target.value : x)))} />
                          <button type="button" onClick={() => setExtraDates((a) => a.filter((_, j) => j !== i))} className="text-sm font-semibold text-[#B4421A] underline">Remove</button>
                        </div>
                      ))}
                      {extraDates.length < 11 && <button type="button" onClick={() => setExtraDates((a) => [...a, ""])} className="justify-self-start rounded-full border border-[#107C65] px-4 py-1.5 text-sm font-semibold text-[#107C65]">+ Add a date</button>}
                    </div>
                  )}
                </div>
              )}
              <label className="grid gap-1 font-semibold">Details for the provider
                <textarea className={field} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Pet or home details, anything they should know" />
              </label>
              {total && startIso && <p className="text-lg font-extrabold">Total hours: {h === 1 ? "1 hour" : h < 1 ? `${h * 60} min` : `${Math.round(h * 100) / 100} hours`}</p>}
              {total && <p className="-mt-2 font-semibold">{isSeries ? `Estimated total: $${(Number(total) * visits).toFixed(2)} for ${visits} visits ($${total} per visit)` : `Estimated total: $${total}`}{n > 1 ? ` (${usdRate(eff)}/hr for ${n} ${countNoun(chosen!.service, n)})` : ""}</p>}
                            {error && <p role="alert" className="text-red-700">{error}</p>}
              {guest ? (
                <>
                  <button type="button" disabled={!startIso} onClick={() => signUpToBook("signup")} className="rounded-full bg-[#E0662F] py-3 text-lg font-semibold text-white disabled:opacity-60">
                    {startIso ? "Book now" : "Choose a time to continue"}
                  </button>
                  {startIso && (
                    <p className="-mt-2 text-center text-sm text-[#5B6B5F]">
                      Already have an account?{" "}
                      <button type="button" onClick={() => signUpToBook("login")} className="font-semibold text-[#107C65] underline">Log in</button>
                    </p>
                  )}
                  <p className="-mt-2 text-center text-sm text-[#5B6B5F]">You only add a card at the last step, and you are charged only when the caregiver accepts.</p>
                </>
              ) : startIso ? (
                <button type="button" onClick={openCheckout} className="rounded-full bg-[#107C65] py-3 text-lg font-semibold text-white">Book now</button>
              ) : (
                <button disabled className="rounded-full bg-[#107C65] py-3 text-lg font-semibold text-white disabled:opacity-60">Choose a time to continue</button>
              )}
            </form>
            </div>
            </aside>
            <div className="lg:col-start-1 lg:row-start-2 lg:self-start">
              <div className="rounded-3xl border border-[#D9DFCB] bg-white p-6">
    <div className="flex items-baseline justify-between">
      <h2 className="text-xl font-extrabold">Reviews</h2>
      {avg != null && <span className="text-lg font-bold">★ {avg} · {reviews.length}</span>}
    </div>
    {reviews.length === 0 ? (
      <p className="mt-2 text-[#5B6B5F]">No reviews yet. Be the first to book.</p>
    ) : (
      <ul className="mt-3 grid gap-4">
        {reviews.map((rv, i) => (
          <li key={i} className="border-b border-[#EEF0E6] pb-4 last:border-0 last:pb-0">
            <div className="flex items-center justify-between">
              <span className="font-semibold">{rv.reviewer}</span>
              <span className="text-sm text-[#5B6B5F]">{new Date(rv.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
            </div>
            <p className="text-[#E0A21F]" aria-label={`${rv.rating} out of 5`}>{"★".repeat(rv.rating)}<span className="text-[#D9DFCB]">{"★".repeat(5 - rv.rating)}</span></p>
            {rv.comment && <p className="mt-1">{rv.comment}</p>}
          </li>
        ))}
      </ul>
    )}
  </div>
            </div>
            </div>
          </>
        )}
      </section>
      {checkout && provider && chosen && (
        <div role="dialog" aria-modal="true" aria-label="Checkout" onClick={() => !busy && setCheckout(false)} className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-6">
          <div onClick={(e) => e.stopPropagation()} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 text-[#26332B] sm:rounded-3xl">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-2xl font-extrabold">Checkout</h2>
              <button type="button" onClick={() => setCheckout(false)} disabled={busy} aria-label="Close" className="rounded-full border border-[#D9DFCB] px-3 py-1 text-lg font-semibold">×</button>
            </div>
            <div className="mt-4 rounded-2xl bg-[#F3EFE4] p-4 text-[15px]">
              <p className="font-bold">{SERVICES[chosen.service]} with {shownName}</p>
              {startIso && <p>{new Date(startIso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })} ET · {h === 1 ? "1 hour" : `${Math.round(h * 100) / 100} hours`}</p>}
              <p>{addrs.find((x) => x.id === addrId)?.label ?? ""}</p>
              {optSel.length > 0 && <p>{opts.filter((o) => optSel.includes(o.id)).map((o) => o.label).join(", ")}</p>}
              {recurring && <p>Repeats {recDays === 7 ? "weekly" : "every 2 weeks"}: {recCount} visits</p>}
              {!recurring && isSeries && <p>{visits} dates: {[startIso ? startIso.slice(0, 10) : "", ...cleanExtra].filter(Boolean).map((d) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })).join(", ")}</p>}
              {total && <p className="mt-1 text-lg font-extrabold">{isSeries ? `Estimated total: $${(Number(total) * visits).toFixed(2)} for ${visits} visits ($${total} per visit)` : `Estimated total: $${total}`}</p>}
            </div>
            <p className="mt-4 rounded-xl bg-[#E3F1EA] px-3 py-2 text-[15px] font-semibold text-[#0B5F4D]">You are charged only when the caregiver accepts your request.</p>
            <div className="mt-4">
                <div className="grid gap-3">
                  <p className="text-lg font-extrabold">Pay with</p>
                  <div className="grid gap-2">
                    {cards.map((c) => (
                      <label key={c.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${payPick === c.id ? "border-[#107C65] bg-[#E3F1EA]" : "border-[#D9DFCB] bg-white"}`}>
                        <input type="radio" name="pay" className="h-5 w-5 accent-[#107C65]" checked={payPick === c.id} onChange={() => setPayPick(c.id)} />
                        <span className="font-semibold capitalize">{c.brand} •••• {c.last4}</span>
                        <span className="text-sm text-[#5B6B5F]">expires {String(c.exp_month).padStart(2, "0")}/{String(c.exp_year).slice(-2)}{c.isDefault ? " · default" : ""}</span>
                      </label>
                    ))}
                    <label className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${payPick === "new" ? "border-[#107C65] bg-[#E3F1EA]" : "border-[#D9DFCB] bg-white"}`}>
                      <input type="radio" name="pay" className="h-5 w-5 accent-[#107C65]" checked={payPick === "new"} onChange={() => setPayPick("new")} />
                      <span className="font-semibold">{cards.length ? "Use a different card" : "Add a card"}</span>
                    </label>
                  </div>
                  {payPick === "new" ? (
                    <div className="rounded-2xl border border-[#D9DFCB] bg-[#FBF8F2] p-4">
                      <CardForm
                        label="Save card"
                        booking={{ busy, onPick: (c: ChosenCard, keep: boolean) => { if (keep) setCards((l) => [{ id: c.id, brand: c.brand, last4: c.last4, exp_month: 0, exp_year: 0, isDefault: true }, ...l.map((x) => ({ ...x, isDefault: false }))]); submit(null, { id: c.id, oneTime: !keep }); } }}
                      />
                    </div>
                  ) : (
                    <button type="button" onClick={() => submit(null)} disabled={busy || !payPick} className="rounded-full bg-[#107C65] py-3 text-lg font-semibold text-white disabled:opacity-60">
                      {busy ? "Sending..." : "Book now"}
                    </button>
                  )}
                </div>
            </div>
            {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}
          </div>
        </div>
      )}
      {showRev && provider && <ReviewsModal providerId={provider.id} caregiverId={cgId} name={shownName} onClose={() => setShowRev(false)} />}
    </main>
  );
}

export default function Book() {
  return (
    <Suspense fallback={null}>
      <BookInner />
    </Suspense>
  );
}
