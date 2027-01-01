"use client";

import { RewardsCard } from "@/components/RewardsCard";
import { countNoun, hasCount } from "@/lib/headcount";
import { BlockButton } from "@/components/BlockButton";
import { ReportButton } from "@/components/ReportButton";
import { PrivateOfferButton } from "@/components/PrivateOfferButton";
import { SentOffers } from "@/components/SentOffers";
import OptionPicker, { type OptDraft } from "@/components/OptionPicker";
import { SERVICE_CATEGORIES } from "@/lib/options";
import { hasLink, NO_LINKS_MSG } from "@/lib/links";
import ListingOptionsEditor from "@/components/ListingOptionsEditor";
import NotificationBell from "@/components/NotificationBell";
import MyReviews from "@/components/MyReviews";
import CaregiverCalendar from "@/components/CaregiverCalendar";
import SeekerReviewsModal from "@/components/SeekerReviewsModal";
import LanguagePicker from "@/components/LanguagePicker";
import ConfirmDialog, { type Ask } from "@/components/ConfirmDialog";
import BookingToolbar, { applyView, isLive, type BFilter, type BSort } from "@/components/BookingToolbar";
import { cgCache } from "@/lib/cgCache";
import TimeOffEditor from "@/components/TimeOffEditor";
import AvailabilityEditor, { checkWeek, emptyWeek, weekFromRows, weekRows, type Day } from "@/components/AvailabilityEditor";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDismiss } from "@/lib/useDismiss";
import { STAGES, net, stageOf, sumNet, usd } from "@/lib/money";
import { useRouter } from "next/navigation";
import Link from "next/link";
import SiteNav from "../SiteNav";
import { useUnread, markRead, seenSet, saveSeen } from "@/lib/useUnread";
import CountBadge from "@/components/CountBadge";
import OpenRequestsTab from "@/components/OpenRequestsTab";
import { callApi } from "@/lib/api";
import { supabase, SERVICES, LAUNCH_SERVICES, type Service } from "@/lib/supabase";
import { loginHref } from "@/lib/redirect";

type Profile = { full_name: string; city: string | null };
const US_STATES = ["AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY"];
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
  auto_accept?: boolean;
  min_notice_hours?: number;
  languages?: string[];
  background_status?: string;
  bg_fee_waived?: boolean;
  agency_id?: string | null;
};
type Booking = {
  id: string;
  customer_id: string;
  provider_id: string;
  starts_at: string;
  hours: number;
  notes: string | null;
  cancel_hours: number;
  status: "requested" | "confirmed" | "completed" | "cancelled" | "expired";
  amount_cents: number | null;
  fee_cents: number | null;
  payment_status: string | null;
  release_after?: string | null;
  customer: { full_name: string } | null;
  provider: { display_name: string; hourly_rate: number } | null;
  hourly_rate?: number | null;
  head_count?: number | null;
  payout_hold?: boolean | null;
  caregiver_name?: string | null;
  tip_cents?: number | null;
  options?: { label: string }[] | null;
  series_id?: string | null;
  partial_offer?: boolean | null;
  series_index?: number | null;
  series_total?: number | null;
  extra_rate?: number | null;
  included_count?: number | null;
  service?: Service | null;
};

const STATUS_LABEL: Record<Booking["status"], string> = {
  requested: "Waiting for caregiver",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
  expired: "Expired",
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
  const [payChecking, setPayChecking] = useState(true);
  const [listings, setListings] = useState<{ id: string; service: Service; hourly_rate: number; bio: string | null; travel_radius_miles: number | null; min_hours: number; max_count: number | null; extra_rate: number; included_count: number; min_notice_hours: number | null; auto_accept?: boolean | null }[]>([]);
  const [lsvc, setLsvc] = useState<Service | "">("");
  const [lrate, setLrate] = useState("");
  const [lbio, setLbio] = useState("");
  const [lbusy, setLbusy] = useState(false);
  const [zip, setZip] = useState("");
  const [lmsg, setLmsg] = useState("");
  const [bgState, setBgState] = useState("");
  const [bgConsent, setBgConsent] = useState(false);
  const [bgBusy, setBgBusy] = useState(false);
  const [bgMsg, setBgMsg] = useState("");
  const [bgModal, setBgModal] = useState<string | null>(null);
  const [bgNote, setBgNote] = useState("");
  async function payForCheck() {
    setBgMsg(""); setBgBusy(true);
    const r = await callApi<{ url?: string; waived?: boolean }>("/api/checkr/pay", { state: bgState, consent: bgConsent });
    if (r.ok && r.data.url) { window.location.href = r.data.url; return; }
    if (r.ok && r.data.waived) {
      setBgBusy(false); setBgModal(null);
      setBgNote("Your fee is waived. Checkr is emailing you a private link to start your background check.");
      setProvider((pv) => (pv ? { ...pv, background_status: "invitation_sent" } : pv));
      return;
    }
    setBgBusy(false);
    setBgMsg(r.data.error ?? "Could not open the payment page.");
  }
  async function openCheck() {
    setBgMsg(""); setBgBusy(true);
    const r = await callApi<{ url?: string }>("/api/checkr/link");
    setBgBusy(false);
    if (r.ok && r.data.url) { window.open(r.data.url, "_blank", "noopener"); return; }
    setBgMsg(r.data.error ?? "Could not open your check.");
  }
  async function fixBilling() {
    setBgMsg(""); setBgBusy(true);
    const r = await callApi<{ url?: string }>("/api/checkr/billing");
    if (r.ok && r.data.url) { window.location.href = r.data.url; return; }
    setBgBusy(false);
    setBgMsg(r.data.error ?? "Could not open the billing page.");
  }
  useEffect(() => {
    const sid = new URLSearchParams(window.location.search).get("bgpaid");
    if (!sid) return;
    window.history.replaceState(null, "", "/dashboard?view=caregiver&tab=requests");
    callApi<{ started?: boolean; error?: string }>("/api/checkr/complete", { session_id: sid }).then((r) => {
      setBgNote(r.ok ? (r.data.started === false ? "Payment received. We couldn't start your check yet. Please contact hello@nurtche.com." : "Payment received. Checkr is emailing you a private link to start your background check. You can accept bookings once it clears.") : (r.data.error ?? "We couldn't confirm your payment."));
      setProvider((pv) => (pv && r.ok && r.data.started !== false ? { ...pv, background_status: "invitation_sent" } : pv));
    });
  }, []);
  const [error, setError] = useState("");
  const [view, setView] = useState<"seeker" | "caregiver">("seeker");
  const [ready, setReady] = useState(false);
  // Read the address right away so the right header shows from the first paint.
  useEffect(() => {
    const qs = new URLSearchParams(window.location.search);
    if (qs.get("view") === "caregiver") setView("caregiver");
    const tq = qs.get("tab");
    if (tq === "requests" || tq === "listings" || tq === "settings" || tq === "open") setTab(tq);
    setReady(true);
  }, []);
  const [seekerFor, setSeekerFor] = useState<{ id: string; name: string } | null>(null);
  const [bf, setBf] = useState<BFilter>("all");
  const [bsort, setBsort] = useState<BSort>("soon");
  const [calView, setCalView] = useState(false);
  const [ask, setAsk] = useState<Ask>(null);
  const [zips, setZips] = useState<Record<string, string>>({});
  const [team, setTeam] = useState<{ id: string; name: string }[]>([]);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<"overview" | "requests" | "open" | "listings" | "settings">("overview");
  const [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  useDismiss(menu, closeMenu);
  const [wiz, setWiz] = useState<number | null>(null);
  const [lopts, setLopts] = useState<OptDraft>({});
  const hasOpts = !!lsvc && (SERVICE_CATEGORIES[lsvc] ?? []).length > 0;
  const [lmiles, setLmiles] = useState("10");
  const [lmin, setLmin] = useState("1");
  const [lnotice, setLnotice] = useState("");
  const load = useCallback(async (userId: string) => {
    const bookingsQ = supabase
      .from("bookings")
      .select(
        "id, customer_id, provider_id, starts_at, hours, notes, cancel_hours, status, amount_cents, fee_cents, payment_status, release_after, hourly_rate, head_count, extra_rate, included_count, service, payout_hold, caregiver_name, tip_cents, options, series_id, partial_offer, series_index, series_total, customer:profiles!customer_id(full_name), provider:provider_profiles!provider_id(display_name, hourly_rate)"
      )
      .order("starts_at", { ascending: false });
    const srQ = supabase.from("seeker_reviews").select("booking_id, provider_id, customer_id, rating");
    const rvQ = supabase.from("reviews").select("booking_id").eq("customer_id", userId);
    const [{ data, error: err }, { data: sr }, { data: rv }] = await Promise.all([bookingsQ, srQ, rvQ]);
    if (err) setError("We couldn't load your bookings.");
    else {
      const bk = (data ?? []) as unknown as Booking[];
      setBookings(bk);
      const mineIds = bk.filter((b) => b.provider_id === userId && ["requested", "confirmed"].includes(b.status)).map((b) => b.id);
      if (mineIds.length) callApi<{ zips?: Record<string, string> }>("/api/bookings/zips", { ids: mineIds }).then((r) => { if (r.ok) setZips(r.data.zips ?? {}); });
    }

    const done = new Set<string>();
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
    (rv ?? []).forEach((r) => done.add(r.booking_id));
    setReviewed(done);
  }, []);

  const loadListings = useCallback(async (id: string) => {
    const { data } = await supabase.from("provider_listings").select("id, service, hourly_rate, bio, travel_radius_miles, min_hours, max_count, extra_rate, included_count, min_notice_hours, auto_accept").eq("provider_id", id).order("created_at");
    setListings((data ?? []) as { id: string; service: Service; hourly_rate: number; bio: string | null; travel_radius_miles: number | null; min_hours: number; max_count: number | null; extra_rate: number; included_count: number; min_notice_hours: number | null; auto_accept?: boolean | null }[]);
  }, []);

  async function addListing() {
    setLmsg("");
    const rate = Number(lrate);
    if (!lsvc) return setLmsg("Choose a service.");
    if (!(rate >= 5 && rate <= 500)) return setLmsg("Enter an hourly rate between $5 and $500.");
    setLbusy(true);
    if (hasLink(lbio)) return setLmsg(NO_LINKS_MSG);
    const { error: e } = await supabase.rpc("add_listing", { p_service: lsvc, p_rate: rate, p_bio: lbio.trim() || null });
    setLbusy(false);
    if (e) return setLmsg(e.message.startsWith("senior_license:") ? e.message.slice(15).trim() : e.message.includes("already") ? "You already offer that service." : "Could not add the listing. Please try again.");
    const m = Number(lmiles);
    if (m >= 1 && m <= 100) await supabase.from("provider_listings").update({ travel_radius_miles: m, min_hours: Number(lmin) || 1, min_notice_hours: lnotice === "" ? null : Number(lnotice) }).eq("provider_id", uid).eq("service", lsvc);
    if (hasOpts) {
      const { data: nl } = await supabase.from("provider_listings").select("id").eq("provider_id", uid).eq("service", lsvc).maybeSingle();
      const rows = Object.entries(lopts).flatMap(([category, list]) => list.map((o) => ({ listing_id: nl?.id, category, label: o.label, extra_hourly: Math.max(0, Math.min(200, Number(o.extra) || 0)) })));
      if (nl?.id && rows.length) await supabase.from("listing_options").insert(rows);
    }
    setLopts({});
    setLsvc(""); setLrate(""); setLbio(""); setLmiles(String(provider?.travel_radius_miles ?? 10)); setLmin("1"); setLnotice(""); setWiz(null);
    setLmsg("Your listing is created.");
    await loadListings(uid);
  }

  async function saveListing(id: string, rate: number, bio: string, miles: number, minh: number, maxc: number | null, extra: number, included: number, notice: number | null) {
    setLmsg("");
    if (!(miles >= 1 && miles <= 100)) return setLmsg("Travel distance must be between 1 and 100 miles.");
    if (!(rate >= 5 && rate <= 500)) return setLmsg("Enter an hourly rate between $5 and $500.");
    if (maxc != null && !(maxc >= 1 && maxc <= 20)) return setLmsg("The most you can take at a time must be between 1 and 20.");
    if (!(included >= 1 && included <= 20)) return setLmsg("How many are included must be between 1 and 20.");
    if (maxc != null && maxc < included) return setLmsg("The most you can take can't be less than the number included in your price.");
    if (!(extra >= 0 && extra <= 200)) return setLmsg("The extra charge must be between $0 and $200 per hour.");
    if (hasLink(bio)) return setLmsg(NO_LINKS_MSG);
    const { error: e } = await supabase.from("provider_listings").update({ hourly_rate: rate, bio: bio.trim() || null, travel_radius_miles: miles, min_hours: minh, max_count: maxc, extra_rate: extra, included_count: included, min_notice_hours: notice }).eq("id", id);
    setLmsg(e ? (e.message.startsWith("senior_license:") ? e.message.slice(15).trim() : "Could not save. Please try again.") : "Saved.");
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
      const qs = new URLSearchParams(window.location.search);
      if (qs.get("view") !== "caregiver") {
        // Seekers' bookings live in Settings. Keep a Stripe return id so the card still saves.
        const sid0 = qs.get("session_id");
        router.replace(sid0 ? `/settings/payment?session_id=${encodeURIComponent(sid0)}` : "/settings/bookings");
        return;
      }
      setView("caregiver");
      const tq = qs.get("tab");
      if (tq === "requests" || tq === "listings" || tq === "settings" || tq === "open") setTab(tq);
      else if (qs.get("idv") || qs.get("connect")) setTab("settings");
      const [{ data: p }, { data: pp }] = await Promise.all([
        supabase.from("profiles").select("full_name, city").eq("id", user.id).maybeSingle(),
        supabase
          .from("provider_profiles")
          .select("display_name, service, hourly_rate, status, bio, photo_url, travel_radius_miles, id_verified, lat, auto_accept, min_notice_hours, languages, background_status, bg_fee_waived, agency_id")
          .eq("id", user.id)
          .maybeSingle(),
      ]);
      setProfile(p as Profile | null);
      setProvider(pp as Provider | null);
      if ((pp as { agency_id?: string | null } | null)?.agency_id === user.id) callApi<{ caregivers?: { id: string; name: string; active: boolean }[] }>("/api/agency/me").then((r) => setTeam((r.data.caregivers ?? []).filter((c) => c.active)));
      if (!pp && new URLSearchParams(window.location.search).get("view") === "caregiver") {
        router.replace("/become-caregiver");
        return;
      }
      const loadZip = async () => {
        if (!pp) return;
        if (pp.lat == null) {
          const zr = await callApi<{ zip: string }>("/api/provider/zip", {});
          if (zr.ok) setZip(zr.data.zip);
        } else {
          const { data: up } = await supabase.from("user_private").select("zip").eq("id", user.id).maybeSingle();
          setZip(String(up?.zip ?? "").slice(0, 5));
        }
      };
      await Promise.all([pp ? loadListings(user.id) : null, loadZip(), p ? load(user.id) : null]);
      // Stripe checks are slow: run them in the background instead of holding the page back.
      const sid = new URLSearchParams(window.location.search).get("session_id");
      callApi<NonNullable<typeof pay>>("/api/stripe/sync", sid ? { session_id: sid } : {}).then((r) => { if (r.ok) setPay({ ...(r.data as NonNullable<typeof pay>), payoutsEnabled: (r.data as NonNullable<typeof pay>).payoutsEnabled || (!!(pp as { agency_id?: string | null } | null)?.agency_id && (pp as { agency_id?: string | null }).agency_id !== user.id) }); }).finally(() => setPayChecking(false));
      if (window.location.search) window.history.replaceState(null, "", `/dashboard?view=caregiver${tq === "requests" || tq === "listings" || tq === "settings" || tq === "open" ? `&tab=${tq}` : qs.get("idv") || qs.get("connect") ? "&tab=settings" : ""}`);
      setLoading(false);
    })();
  }, [router, load, loadListings]);

  const isProvider = !!provider;
  const mine = bookings.filter((b) => b.provider_id === uid);
  async function setStatus(id: string, status: Booking["status"]) {
    setError("");
    const { error: err } = await supabase.from("bookings").update({ status }).eq("id", id);
    if (err) setError(err.message.length < 120 ? err.message : "That change isn't allowed or didn't save.");
    else callApi("/api/notifications/flush");
    if (profile) await load(uid);
  }

  // Accept, cancel-after-confirm and complete go through the payment system.
  async function payAction(id: string, action: "accept" | "cancel" | "complete") {
    setError("");
    const r = await callApi(`/api/bookings/${id}/${action}`, action === "accept" && provider?.agency_id ? { caregiver_id: pick[id] ?? "" } : undefined);
    const code = (r.data as { code?: string }).code;
    if (!r.ok && code && code.startsWith("bg_")) setBgModal(code);
    else if (!r.ok) setError(r.data.error ?? "That didn't work. Please try again.");
    if (profile) await load(uid);
  }

  const [dateSel, setDateSel] = useState<Record<string, string[]>>({});
  async function seriesAction(seriesId: string, action: "accept" | "decline" | "offer", caregiverId?: string, ids?: string[]) {
    setError("");
    const r = await callApi<{ failed?: number }>("/api/bookings/series", { series_id: seriesId, action, caregiver_id: caregiverId ?? "", ids });
    const code = (r.data as { code?: string }).code;
    if (!r.ok && code && code.startsWith("bg_")) setBgModal(code);
    else if (!r.ok) setError(r.data.error ?? "That didn't work. Please try again.");
    else if (r.data.failed) setError(`${r.data.failed} date${r.data.failed === 1 ? "" : "s"} could not be confirmed (for example the customer's card was declined). The rest were handled.`);
    if (profile) await load(uid);
  }

  async function messageSeeker(bookingId: string) {
    setError("");
    const r = await callApi<{ id?: string }>("/api/conversations/start", { booking_id: bookingId });
    if (r.ok && r.data.id) router.push(`/messages/${r.data.id}?as=caregiver`);
    else setError(r.data.error ?? "Could not open the conversation.");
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

  async function submitReview(b: Booking) {
    setError("");
    const body = { booking_id: b.id, provider_id: b.provider_id, customer_id: b.customer_id, rating: Number(rating), comment: comment.trim() || null };
    const { error: err } = b.provider_id === uid
      ? await supabase.from("seeker_reviews").insert(body)
      : await supabase.from("reviews").insert(body);
    if (err) setError(err.message.startsWith("review:") ? err.message.slice(7).trim() : "Your review didn't save. Please try again.");
    setReviewing(null);
    setComment("");
    setRating("5");
    if (profile) await load(uid);
  }

  const giver = view === "caregiver" && isProvider && !!provider;
  const cgFrame = view === "caregiver" && (loading || giver);
  if (provider) cgCache.me = { name: provider.display_name, photo: provider.photo_url ?? null };
  const meName = provider?.display_name ?? cgCache.me?.name ?? "";
  const mePhoto = provider ? provider.photo_url : cgCache.me?.photo ?? null;
  const pend = mine.filter((b) => b.status === "requested").length;
  const un = useUnread();
  const seenCg = useRef<Set<string> | null | undefined>(undefined);
  if (seenCg.current === undefined && typeof window !== "undefined") seenCg.current = seenSet("cg");
  const isNewB = (b: { id: string; status: string; starts_at: string }) => (b.status === "requested" && new Date(b.starts_at).getTime() > Date.now()) || (!!seenCg.current && !seenCg.current.has(`${b.id}:${b.status}`));
  useEffect(() => {
    if (tab !== "requests" || !mine.length) return;
    const t = setTimeout(() => { saveSeen("cg", mine.map((b) => `${b.id}:${b.status}`)); markRead(un.requests.map((n) => n.id)); }, 4000);
    return () => clearTimeout(t);
  }, [tab, mine, un.requests]);
  function go(t: typeof tab) { setTab(t); setWiz(null); setLmsg(""); window.history.replaceState(null, "", `/dashboard?view=caregiver&tab=${t}`); }
  const nav: [typeof tab, string, string][] = [["overview", "Overview", "M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9z"], ["requests", "Requests", "M4 5h16v12H8l-4 4V5z"], ["open", "Open requests", "M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2 8 12.7 4 8.8l5.5-.8L12 3z"], ["listings", "My listings", "M4 6h16M4 12h16M4 18h10"], ["settings", "Settings", "M12 8a4 4 0 100 8 4 4 0 000-8zm0-5v3m0 12v3M3 12h3m12 0h3"]];

  if (!ready) return <main className="flex-1 bg-[#EEF3EE]" />;
  return (
    <main className={`flex-1 text-[#26332B] ${cgFrame ? "bg-[#EEF3EE]" : "bg-[#FBF8F2]"}`}>
      {cgFrame ? (
        <div className="bg-[#0B4F40] text-white">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-3 sm:px-5">
            <Link href="/dashboard?view=caregiver" className="font-display flex min-w-0 items-center gap-2 text-lg sm:text-2xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="" className="h-8 w-8 shrink-0 rounded-lg bg-white p-0.5" />
              <span className="truncate">Nurtche <span className="text-[#FFB347]">Caregivers</span></span>
            </Link>
            <div className="flex items-center gap-2"><NotificationBell dark={true} />
            <div className="relative" data-profile-menu>
              <button onClick={() => setMenu((m) => !m)} aria-label="Profile menu" aria-expanded={menu} className="flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 text-sm font-semibold hover:bg-white/20">
                {mePhoto ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={mePhoto} alt="" className="h-9 w-9 rounded-full object-cover" />
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E0662F] text-lg">{(meName || "?").charAt(0).toUpperCase()}</span>
                )}
                <span className="hidden sm:inline">{meName.split(" ")[0]}</span> <span aria-hidden="true">▾</span>
              </button>
              {menu && (
                <div className="absolute right-0 top-12 z-20 w-56 overflow-hidden rounded-2xl bg-[#0B4F40] text-white shadow-xl ring-1 ring-white/20" onClick={() => setMenu(false)}>
                  <p className="px-4 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wider text-[#FFB347]">Caregiver account</p>
                  <Link href="/dashboard/profile" className="block px-4 py-3 font-semibold hover:bg-white/10">Profile</Link>
                  <button onClick={() => go("settings")} className="block w-full px-4 py-3 text-left font-semibold hover:bg-white/10">Settings</button>
                  <Link href="/dashboard/affiliate" className="block px-4 py-3 font-semibold hover:bg-white/10">Referrals</Link>
                  <a href="/" className="block border-t border-white/15 text-[#FFB347] px-4 py-3 font-semibold hover:bg-white/10">Switch to booking care</a>
                  <button onClick={async () => { await supabase.auth.signOut({ scope: "local" }); router.push("/"); }} className="block w-full px-4 py-3 text-left font-semibold text-[#FFB9A0] hover:bg-white/10">Log out</button>
                </div>
              )}
            </div>
            </div>
          </div>
        </div>
      ) : (
        <SiteNav />
      )}
      <section className={`mx-auto px-6 py-10 ${cgFrame ? "max-w-6xl" : "max-w-3xl"}`}>
        {loading ? (
          cgFrame ? (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[220px_minmax(0,1fr)] md:gap-8">
              <aside className="min-w-0 md:sticky md:top-6 md:self-start">
                <nav className="flex gap-2 overflow-x-auto md:grid md:gap-1">
                  {nav.map(([k, label, d]) => (
                    <button key={k} onClick={() => go(k)} className={`flex items-center gap-3 whitespace-nowrap rounded-xl px-4 py-3 text-left font-semibold transition ${tab === k ? "bg-[#0B4F40] text-white" : "text-[#26332B] hover:bg-white"}`}>
                      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>{label}{k === "requests" ? <CountBadge n={pend} /> : k === "open" ? <CountBadge n={un.items.filter((n) => n.kind === "open_request").length} /> : null}
                    </button>
                  ))}
                  <Link href="/messages?as=caregiver" className="flex items-center gap-3 whitespace-nowrap rounded-xl px-4 py-3 font-semibold hover:bg-white">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5h16v11H9l-5 4V5z" /></svg>Messages<CountBadge n={un.caregiverMessages.length} />
                  </Link>
                </nav>
              </aside>
              <p className="text-[#5B6B5F]">Loading...</p>
            </div>
          ) : <p className="text-[#5B6B5F]">Loading your account...</p>
        ) : !profile ? (
          <p>We couldn&apos;t find your profile. Please log out and sign up again.</p>
        ) : (
          <>
            <div className={giver ? "grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[220px_minmax(0,1fr)] md:gap-8" : ""}>
            {giver && (
                <aside className="min-w-0 md:sticky md:top-6 md:self-start">
                  <nav className="flex gap-2 overflow-x-auto md:grid md:gap-1">
                    {nav.map(([k, label, d]) => (
                      <button key={k} onClick={() => go(k)} className={`flex items-center gap-3 whitespace-nowrap rounded-xl px-4 py-3 text-left font-semibold transition ${tab === k ? "bg-[#0B4F40] text-white" : "text-[#26332B] hover:bg-white"}`}>
                        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>{label}{k === "requests" ? <CountBadge n={pend} /> : k === "open" ? <CountBadge n={un.items.filter((n) => n.kind === "open_request").length} /> : null}
                      </button>
                    ))}
                    <Link href="/messages?as=caregiver" className="flex items-center gap-3 whitespace-nowrap rounded-xl px-4 py-3 font-semibold hover:bg-white">
                      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5h16v11H9l-5 4V5z" /></svg>Messages<CountBadge n={un.caregiverMessages.length} />
                    </Link>
                  </nav>
                </aside>
            )}
            <div className="min-w-0">
            {view !== "caregiver" && <h1 className="text-4xl font-extrabold">{`Welcome, ${profile.full_name}`}</h1>}
            <p className={`mt-1 text-[#5B6B5F] ${view === "caregiver" ? "hidden" : ""}`}>
              Your account
              {profile.city ? ` · ${profile.city}` : ""}
            </p>

            {giver && tab === "open" && <OpenRequestsTab />}

            {giver && tab === "listings" && provider && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-4xl">My listings</h2>
                  {wiz === null && LAUNCH_SERVICES.some((x) => !listings.some((l) => l.service === x)) && (
                    <button onClick={() => { setWiz(0); setLmsg(""); setLmiles(String(provider?.travel_radius_miles ?? 10)); }} className="rounded-full bg-[#E0662F] px-6 py-3 font-semibold text-white">+ Create listing</button>
                  )}
                </div>
                {wiz !== null && (
                  <div className="mt-5 rounded-3xl border border-[#BFD3C7] bg-white p-6">
                    <p className="text-sm font-semibold uppercase tracking-widest text-[#107C65]">Step {wiz === 6 && !hasOpts ? 6 : wiz + 1} of {hasOpts ? 7 : 6}</p>
                    <div className="mt-2 h-1.5 rounded-full bg-[#E3EDE6]"><div className="h-1.5 rounded-full bg-[#107C65] transition-all" style={{ width: `${((wiz === 6 && !hasOpts ? 6 : wiz + 1) / (hasOpts ? 7 : 6)) * 100}%` }} /></div>
                    {wiz === 0 && (
                      <>
                        <h3 className="font-display mt-5 text-3xl">What service will you offer?</h3>
                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          {LAUNCH_SERVICES.filter((x) => !listings.some((l) => l.service === x)).map((x) => (
                            <button key={x} onClick={() => setLsvc(x)} className={`rounded-2xl border-2 p-4 text-left text-lg font-bold ${lsvc === x ? "border-[#107C65] bg-[#E3F1EA]" : "border-[#D9DFCB]"}`}>{SERVICES[x]}</button>
                          ))}
                        </div>
                      </>
                    )}
                    {wiz === 1 && (
                      <>
                        <h3 className="font-display mt-5 text-3xl">What is your hourly rate?</h3>
                        <label className="mt-4 flex items-center gap-2 text-2xl font-bold">$
                          <input autoFocus className="w-32 rounded-xl border border-[#D9DFCB] px-4 py-3 text-2xl" inputMode="decimal" value={lrate} onChange={(e) => setLrate(e.target.value.replace(/[^\d.]/g, ""))} /> / hour
                        </label>
                        <p className="mt-2 text-sm text-[#5B6B5F]">Between $5 and $500. Nurtche keeps a 20% fee from each job.</p>
                      </>
                    )}
                    {wiz === 2 && (
                      <>
                        <h3 className="font-display mt-5 text-3xl">What is the minimum booking?</h3>
                        <div className="mt-4 flex flex-wrap gap-2">
                          {["1", "1.5", "2", "3", "4", "5", "6"].map((h) => (
                            <button key={h} onClick={() => setLmin(h)} className={`rounded-full border-2 px-5 py-3 text-lg font-bold ${lmin === h ? "border-[#107C65] bg-[#E3F1EA]" : "border-[#D9DFCB]"}`}>{h} {h === "1" ? "hour" : "hours"}</button>
                          ))}
                        </div>
                        <p className="mt-2 text-sm text-[#5B6B5F]">Customers can&apos;t book you for less than this for this service.</p>
                        <h3 className="font-display mt-6 text-2xl">How far ahead must customers book?</h3>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button onClick={() => setLnotice("")} className={`rounded-full border-2 px-4 py-2 font-bold ${lnotice === "" ? "border-[#107C65] bg-[#E3F1EA]" : "border-[#D9DFCB]"}`}>My general setting</button>
                          {NOTICE_OPTIONS.map((h) => (
                            <button key={h} onClick={() => setLnotice(String(h))} className={`rounded-full border-2 px-4 py-2 font-bold ${lnotice === String(h) ? "border-[#107C65] bg-[#E3F1EA]" : "border-[#D9DFCB]"}`}>{noticeText(h)}</button>
                          ))}
                        </div>
                      </>
                    )}
                    {wiz === 3 && (
                      <>
                        <h3 className="font-display mt-5 text-3xl">Tell customers what you offer</h3>
                        {lsvc === "senior" && !provider?.agency_id ? <p className="mt-3 rounded-xl bg-[#FFF4E0] px-4 py-3 text-sm text-[#7A4B00]">In New York, hands-on personal care (bathing, dressing, toileting, feeding, medication or medical tasks) can only be provided by a licensed home care agency. As an individual you can offer companionship and non-hands-on help such as company, errands, meals and light housekeeping. Please keep your description to that.</p> : null}
                        <textarea autoFocus className="mt-4 w-full rounded-xl border border-[#D9DFCB] px-4 py-3" rows={5} placeholder="Your experience, what's included, anything that makes you a great choice (no links or web addresses)" value={lbio} onChange={(e) => setLbio(e.target.value)} />
                      </>
                    )}
                    {wiz === 4 && (
                      <>
                        <h3 className="font-display mt-5 text-3xl">How far will you travel?</h3>
                        <label className="mt-4 flex items-center gap-2 text-xl font-bold">Up to
                          <input autoFocus className="w-24 rounded-xl border border-[#D9DFCB] px-4 py-3 text-xl" inputMode="numeric" value={lmiles} onChange={(e) => setLmiles(e.target.value.replace(/\D/g, ""))} /> miles
                        </label>
                        <p className="mt-2 text-sm text-[#5B6B5F]">Measured from your ZIP code. You can change it any time.</p>
                      </>
                    )}
                    {wiz === 5 && hasOpts && (
                      <>
                        <h3 className="font-display mt-5 text-3xl">What do you offer?</h3>
                        <p className="mt-2 text-sm text-[#5B6B5F]">Tap to add. The amount is an extra charge per hour on top of your hourly rate ($0 means no extra charge). Customers pick from these when they book. You can change them any time.</p>
                        {lsvc && <OptionPicker service={lsvc} value={lopts} onChange={setLopts} />}
                      </>
                    )}
                    {wiz === 6 && (
                      <>
                        <h3 className="font-display mt-5 text-3xl">Looks good?</h3>
                        <div className="mt-4 rounded-2xl bg-[#F3EFE4] p-4">
                          <p className="text-lg font-bold">{lsvc ? SERVICES[lsvc] : ""} · ${lrate}/hr · {lmin} hr minimum · up to {lmiles} miles</p>
                          <p className="mt-1 whitespace-pre-line">{lbio || "No description yet."}</p>
                        </div>
                      </>
                    )}
                    {lmsg && <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{lmsg}</p>}
                    <div className="mt-6 flex gap-3">
                      <button onClick={() => { setLmsg(""); if (wiz === 0) setWiz(null); else setWiz(wiz === 6 && !hasOpts ? 4 : wiz - 1); }} className="rounded-full border border-[#107C65] px-6 py-3 font-semibold text-[#107C65]">{wiz === 0 ? "Cancel" : "Back"}</button>
                      {wiz < 6 ? (
                        <button onClick={() => {
                          setLmsg("");
                          if (wiz === 0 && !lsvc) return setLmsg("Choose a service to continue.");
                          if (wiz === 1 && !(Number(lrate) >= 5 && Number(lrate) <= 500)) return setLmsg("Enter an hourly rate between $5 and $500.");
                          if (wiz === 4 && !(Number(lmiles) >= 1 && Number(lmiles) <= 100)) return setLmsg("Enter a distance between 1 and 100 miles.");
                          setWiz(wiz === 4 && !hasOpts ? 6 : wiz + 1);
                        }} className="rounded-full bg-[#107C65] px-8 py-3 font-semibold text-white">Next</button>
                      ) : (
                        <button disabled={lbusy} onClick={addListing} className="rounded-full bg-[#E0662F] px-8 py-3 font-semibold text-white disabled:opacity-60">{lbusy ? "Creating..." : "Create listing"}</button>
                      )}
                    </div>
                  </div>
                )}
                {wiz === null && (
                  <>
                    <div className="mt-5 grid gap-5 sm:grid-cols-2">
                      {listings.map((l) => <ListingRow key={l.id + l.hourly_rate + (l.bio ?? "") + l.travel_radius_miles + l.min_hours + l.max_count + l.extra_rate + l.included_count + l.min_notice_hours + String(l.auto_accept)} l={l} onSave={saveListing} defaultMiles={provider.travel_radius_miles} onRemove={removeListing} canRemove={listings.length > 1} status={provider.status} providerId={uid} />)}
                    </div>
                    {lmsg && <p role="status" className="mt-3 text-sm font-semibold text-[#107C65]">{lmsg}</p>}
                    {provider.status !== "approved" && (
                      <p className="mt-4 rounded-lg bg-[#F6E3D8] px-3 py-2 text-sm font-semibold">
                        {provider.status === "suspended" ? "Suspended: please contact support." : "Pending review: we'll check your details before your listings go live."}
                      </p>
                    )}
                  </>
                )}
              </div>
            )}

            {giver && tab === "overview" && (
              <div>
                <h1 className="font-display text-4xl sm:text-5xl">Welcome back, {provider!.display_name.split(" ")[0]}</h1>
                <p className="mt-1 text-[#5B6B5F]">Here is how your work is going.</p>
                <div className="mt-6 grid grid-cols-3 gap-3">
                  {([
                    ["New requests", String(pend)],
                    ["Upcoming jobs", String(mine.filter((b) => b.status === "confirmed").length)],
                    ["Jobs done", String(mine.filter((b) => b.status === "completed").length)],
                  ] as const).map(([label, value]) => (
                    <div key={label} className="rounded-2xl border border-[#BFD3C7] bg-white px-5 py-4">
                      <div className="font-display text-4xl text-[#0B4F40]">{value}</div>
                      <div className="text-sm text-[#5B6B5F]">{label}</div>
                    </div>
                  ))}
                </div>
                <RewardsCard />
                {(() => {
                  const now = Date.now();
                  const by = (k: string) => mine.filter((b) => stageOf(b, now) === k);
                  const needsSetup = by("available").length > 0 && !pay?.payoutsEnabled && !payChecking;
                  const tiles = [
                    { key: "available", title: "Available", dot: STAGES.find((x) => x.key === "available")!.dot, list: by("available"), href: "available", note: needsSetup ? "Set up payouts to receive this." : "Job complete. Ready to be sent to your payout account." },
                    { key: "onHold", title: "On hold", dot: STAGES.find((x) => x.key === "onHold")!.dot, list: by("onHold"), href: "onHold", note: "Job complete. Waiting out the safety hold for new customers." },
                    { key: "upcoming", title: "Upcoming", dot: STAGES.find((x) => x.key === "upcoming")!.dot, list: [...by("upcoming"), ...by("started")], href: "upcoming,started", note: "Booked and paid, but the job isn't marked complete yet." },
                  ];
                  const total = mine.filter((b) => ["onHold", "available", "paidOut"].includes(stageOf(b, now) ?? "")).reduce((t, b) => t + net(b), 0);
                  return (
                    <div className="mt-6 overflow-hidden rounded-2xl border border-[#BFD3C7] bg-white">
                      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
                        <div><h2 className="font-display text-2xl">Your money</h2><p className="text-sm text-[#5B6B5F]">What you keep after our service fee.</p></div>
                        <Link href="/dashboard/money?stage=all" className="rounded-full border border-[#107C65] px-4 py-2 text-sm font-bold text-[#107C65] hover:bg-[#E3F1EA]">All transactions</Link>
                      </div>
                      <div className="divide-y divide-[#EEF0E6] border-t border-[#DCE6DE]">
                        {tiles.map((k) => (
                          <Link key={k.key} href={`/dashboard/money?stage=${k.href}`} className="flex items-center gap-3 px-5 py-4 hover:bg-[#F3F7F3]">
                            <span className={`h-3 w-3 shrink-0 rounded-full ${k.dot}`} />
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold">{k.title}</span>
                              <span className="block text-sm text-[#5B6B5F]">{k.note}</span>
                            </span>
                            <span className="text-right"><span className="block font-display text-2xl">{usd(sumNet(k.list))}</span><span className="block text-xs text-[#5B6B5F]">{k.list.length} job{k.list.length === 1 ? "" : "s"}</span></span>
                            <span aria-hidden="true" className="text-xl text-[#9AA59E]">›</span>
                          </Link>
                        ))}
                      </div>
                      <p className="border-t border-[#DCE6DE] px-5 py-3 text-sm text-[#5B6B5F]">Total earned so far: <b className="text-[#26332B]">{usd(total)}</b></p>
                      {(() => { const tips = mine.filter((b) => (b.tip_cents ?? 0) > 0); const sum = tips.reduce((t, b) => t + (b.tip_cents ?? 0), 0) / 100; return <p className="border-t border-[#DCE6DE] px-5 py-3 text-sm text-[#5B6B5F]">Tips received: <b className="text-[#26332B]">{usd(sum)}</b> from {tips.length} job{tips.length === 1 ? "" : "s"}. Tips are paid to you minus card processing (about 2.9% + 30¢).</p>; })()}
                    </div>
                  );
                })()}
                <MyReviews providerId={uid} />
                {seekerFor && <SeekerReviewsModal customerId={seekerFor.id} name={seekerFor.name} onClose={() => setSeekerFor(null)} />}
                {!provider!.photo_url && !provider!.agency_id && <Link href="/dashboard/profile" className="mt-5 block rounded-2xl border-2 border-[#E0662F] bg-[#FFF4EC] px-5 py-4 font-semibold text-[#8A3A12]">A profile photo is required. Customers can&apos;t see or book you until you add one. Add your photo →</Link>}
                <div className="mt-6 rounded-2xl border border-[#BFD3C7] bg-white p-5">
                  <h2 className="font-display text-2xl">Getting set up</h2>
                  <ul className="mt-3 grid gap-2">
                    {([
                      [!!provider!.photo_url || !!provider!.agency_id, "Add a profile photo (required)", "settings"],
                      [provider!.lat != null, "Set your ZIP code (customers only see caregivers near them)", "settings"],
                      [listings.length > 0, "Create a listing", "listings"],
                      [!!pay?.payoutsEnabled, "Set up payouts", "settings"],
                      [provider!.status === "approved", "Your profile is approved", "overview"],
                      [provider!.status === "approved" && (!!provider!.photo_url || !!provider!.agency_id) && provider!.lat != null && listings.length > 0, "Visible to customers now", "overview"],
                    ] as [boolean, string, typeof tab][]).map(([done, label, t]) => (
                      <li key={label}>
                        <button onClick={() => go(t)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-[#F3F7F3]">
                          <span className={`flex h-6 w-6 items-center justify-center rounded-full text-sm font-bold ${done ? "bg-[#107C65] text-white" : "border-2 border-[#BFD3C7]"}`}>{done ? "✓" : ""}</span>
                          <span className={done ? "text-[#5B6B5F] line-through" : "font-semibold"}>{label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {giver && tab === "settings" && (
              <div>
                <h2 className="font-display text-4xl">Settings</h2>
                <p className="mt-1 text-[#5B6B5F]">Manage your caregiver account.</p>

                <p className="mt-8 text-xs font-bold uppercase tracking-wider text-[#5B6B5F]">Account</p>
                <div className="mt-3 divide-y divide-[#DCE6DE] rounded-2xl border border-[#D9DFCB] bg-white px-5 shadow-[0_8px_20px_-16px_rgba(18,65,63,.4)]">
                  <div className="grid gap-3 py-5 sm:grid-cols-[260px_1fr]">
                    <div><p className="font-semibold">ZIP code</p><p className="mt-0.5 text-sm text-[#5B6B5F]">Customers are matched by distance from this ZIP.</p></div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input className="w-32 rounded-lg border border-[#C9D6CC] bg-white px-3 py-2" inputMode="numeric" maxLength={5} value={zip} onChange={(e) => setZip(e.target.value.replace(/\D/g, "").slice(0, 5))} />
                        <button type="button" onClick={saveZip} className="rounded-lg border border-[#107C65] px-4 py-2 text-sm font-semibold text-[#107C65]">Save</button>
                      </div>
                      {lmsg && <p role="status" className="mt-2 text-sm font-semibold text-[#107C65]">{lmsg}</p>}
                    </div>
                  </div>
                  <div className="grid items-center gap-3 py-5 sm:grid-cols-[260px_1fr]">
                    <div><p className="font-semibold">How far you will travel</p><p className="mt-0.5 text-sm text-[#5B6B5F]">Your default distance. New services start with this; you can change it for each service.</p></div>
                    <span className="flex items-center gap-2">Up to
                      <input className="w-20 rounded-lg border border-[#C9D6CC] bg-white px-3 py-2" inputMode="numeric" defaultValue={provider?.travel_radius_miles ?? 10} onBlur={async (e) => {
                        const v = Math.round(Number(e.target.value));
                        if (!(v >= 1 && v <= 100)) { e.target.value = String(provider?.travel_radius_miles ?? 10); return; }
                        setProvider((p) => (p ? { ...p, travel_radius_miles: v } : p));
                        await supabase.from("provider_profiles").update({ travel_radius_miles: v }).eq("id", uid);
                        setLmsg("Default travel distance saved.");
                      }} /> miles</span>
                  </div>
                  <div className="grid items-start gap-3 py-5 sm:grid-cols-[260px_1fr]">
                    <div><p className="font-semibold">Languages I speak</p><p className="mt-0.5 text-sm text-[#5B6B5F]">Families can search by language.</p></div>
                    <LanguagePicker value={provider?.languages ?? []} onChange={async (v) => {
                      setProvider((p) => (p ? { ...p, languages: v } : p));
                      await supabase.from("provider_profiles").update({ languages: v }).eq("id", uid);
                    }} />
                  </div>
                  <div className="grid items-center gap-3 py-5 sm:grid-cols-[260px_1fr]">
                    <div><p className="font-semibold">Booking notice</p><p className="mt-0.5 text-sm text-[#5B6B5F]">How far ahead customers must book. You can set a different notice on each listing.</p></div>
                    <select aria-label="Booking notice" className="w-52 rounded-xl border border-[#D9DFCB] bg-white px-3 py-2" value={String(provider?.min_notice_hours ?? 1)} onChange={async (e) => {
                      const v = Number(e.target.value);
                      setProvider((p) => (p ? { ...p, min_notice_hours: v } : p));
                      await supabase.from("provider_profiles").update({ min_notice_hours: v }).eq("id", uid);
                    }}>
                      {NOTICE_OPTIONS.map((h) => <option key={h} value={h}>{noticeText(h)}{h === 0 ? "" : " before"}</option>)}
                    </select>
                  </div>
                  <div className="grid items-center gap-3 py-5 sm:grid-cols-[260px_1fr]">
                    <div><p className="font-semibold">Auto-accept bookings</p><p className="mt-0.5 text-sm text-[#5B6B5F]">Confirm requests instantly, with no tapping Accept. You can override this for each service in My listings.</p></div>
                    <label className="flex items-center gap-3 font-semibold">
                      <input type="checkbox" className="h-5 w-5 accent-[#107C65]" checked={!!provider?.auto_accept} onChange={async (e) => {
                        const v = e.target.checked;
                        setProvider((p) => (p ? { ...p, auto_accept: v } : p));
                        await supabase.from("provider_profiles").update({ auto_accept: v }).eq("id", uid);
                      }} />
                      {provider?.auto_accept ? "On for all my services (unless a service says otherwise)" : "Off"}
                    </label>
                  </div>
                  <Link href="/dashboard/profile" className="group grid items-center gap-3 py-5 sm:grid-cols-[260px_1fr_auto]">
                    <div><p className="font-semibold">Profile and availability</p><p className="mt-0.5 text-sm text-[#5B6B5F]">Photo, intro video, badges, name, cancellation window and hours.</p></div>
                    <span className="hidden sm:block" /><span className="text-sm font-semibold text-[#107C65] group-hover:underline">Edit →</span>
                  </Link>
                  <Link href="/dashboard/affiliate" className="group grid items-center gap-3 py-5 sm:grid-cols-[260px_1fr_auto]">
                    <div><p className="font-semibold">Referrals and bumper sticker</p><p className="mt-0.5 text-sm text-[#5B6B5F]">Your referral link, commissions and sticker orders.</p></div>
                    <span className="hidden sm:block" /><span className="text-sm font-semibold text-[#107C65] group-hover:underline">Open →</span>
                  </Link>
                </div>

                {provider?.agency_id && provider.agency_id !== uid ? (
              <>
                <p className="mt-8 text-xs font-bold uppercase tracking-wider text-[#5B6B5F]">Trust and payments</p>
                <div className="mt-3 rounded-2xl border border-[#D9DFCB] bg-white px-5 py-5 shadow-[0_8px_20px_-16px_rgba(18,65,63,.4)]">
                  <p className="font-semibold">Verified by your agency</p>
                  <p className="mt-0.5 text-sm text-[#5B6B5F]">Your agency has confirmed your background check, so you don&apos;t need to do one here. Families see a &ldquo;Agency verified&rdquo; badge. Your earnings are paid to your agency.</p>
                </div>

                </>
            ) : (
              <>
                <p className="mt-8 text-xs font-bold uppercase tracking-wider text-[#5B6B5F]">Trust</p>
                <div className="mt-3 rounded-2xl border border-[#D9DFCB] bg-white px-5 py-5 shadow-[0_8px_20px_-16px_rgba(18,65,63,.4)]">
                  <div className="grid gap-3 sm:grid-cols-[260px_1fr]">
                    <div><p className="font-semibold">Background check</p><p className="mt-0.5 text-sm text-[#5B6B5F]">Families see a &ldquo;Background checked&rdquo; badge on your profile once you clear.</p></div>
                    <div>
                      {(!provider?.background_status || provider.background_status === "not_started") && (
                        <div className="grid gap-3">
                          <label className="grid gap-1 text-sm font-semibold">State where you will work
                            <select className="w-40 rounded-lg border border-[#C9D6CC] bg-white px-3 py-2 font-normal" value={bgState} onChange={(e) => setBgState(e.target.value)}>
                              <option value="">Choose…</option>
                              {US_STATES.map((st) => <option key={st} value={st}>{st}</option>)}
                            </select>
                          </label>
                          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-[#107C65]" checked={bgConsent} onChange={(e) => setBgConsent(e.target.checked)} />
                            <span>I agree that Nurtche may order a background check through Checkr. Checkr will email me a private link to enter my details and give my consent. Nurtche never sees my Social Security number.</span></label>
                          <div><button type="button" disabled={bgBusy} onClick={async () => {
                            setBgMsg(""); setBgBusy(true);
                            setBgBusy(false);
                            await payForCheck();
                          }} className="rounded-lg bg-[#107C65] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{bgBusy ? "Opening…" : provider?.bg_fee_waived ? "Start my free check" : "Pay $19.99 and start my check"}</button><p className="mt-1 text-xs text-[#5B6B5F]">{provider?.bg_fee_waived ? "Your fee is waived. You can accept bookings once your check clears." : "Then $3.99 a month, starting one month later. You can accept bookings once your check clears."}</p></div>
                          {bgMsg && <p role="alert" className="text-sm font-semibold text-red-700">{bgMsg}</p>}
                        </div>
                      )}
                      {provider?.background_status === "invitation_sent" && <div className="grid gap-2"><p className="font-semibold text-[#8A5A00]">One step left. Finish Checkr's short form to start your check. We also emailed you the link.</p><div><button type="button" disabled={bgBusy} onClick={openCheck} className="rounded-lg bg-[#107C65] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{bgBusy ? "Opening…" : "Continue my background check"}</button></div>{bgMsg && <p role="alert" className="text-sm font-semibold text-red-700">{bgMsg}</p>}</div>}
                      {provider?.background_status === "pending" && <p className="font-semibold text-[#8A5A00]">In progress. Checkr is working on your report. We will update this when it is done.</p>}
                      {provider?.background_status === "review" && <p className="font-semibold text-[#8A5A00]">Under review. Our team will contact you if we need anything.</p>}
                      {provider?.background_status === "not_eligible" && <p className="font-semibold text-[#8A5A00]">We could not add the Background checked badge to your profile. Please check your email from Checkr for details.</p>}
                      {provider?.background_status === "clear" && <p className="font-semibold text-[#107C65]">✓ Cleared. Your profile shows the Background checked badge.</p>}
                    </div>
                  </div>
                </div>

                <p className="mt-8 text-xs font-bold uppercase tracking-wider text-[#5B6B5F]">Payments</p>
                <div className="mt-3 divide-y divide-[#DCE6DE] rounded-2xl border border-[#D9DFCB] bg-white px-5 shadow-[0_8px_20px_-16px_rgba(18,65,63,.4)]">
                  <div className="grid items-center gap-3 py-5 sm:grid-cols-[260px_1fr_auto]">
                    <div><p className="font-semibold">Payouts</p><p className="mt-0.5 text-sm text-[#5B6B5F]">Where we send your earnings.</p></div>
                    {payChecking ? (
                      <><p className="text-sm text-[#5B6B5F]">Checking...</p><span /></>
                    ) : pay?.payoutsEnabled ? (
                      <><p className="text-sm font-semibold text-[#107C65]">Set up. You are paid after each completed job.</p><span /></>
                    ) : (
                      <><p className="text-sm text-[#5B6B5F]">{pay?.hasConnect ? "Finish your bank details to start accepting bookings." : "Add your bank account. About 5 minutes."}</p><button disabled={payBusy} onClick={() => router.push("/payouts/setup")} className="rounded-lg bg-[#107C65] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{pay?.hasConnect ? "Continue" : "Set up payouts"}</button></>
                    )}
                  </div>
                </div>

                </>
            )}
              </div>
            )}

            <ConfirmDialog ask={ask} onClose={() => setAsk(null)} />
            {error && <p role="alert" className="mt-6 text-red-700">{error}</p>}
            {bgNote && <p role="status" className="mt-6 rounded-2xl bg-[#E3F1EA] px-5 py-4 font-semibold text-[#0B5F4D]">{bgNote}</p>}
            {bgModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="bgm-title">
                <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
                  <h2 id="bgm-title" className="font-display text-2xl">{bgModal === "bg_required" ? "Background check needed" : bgModal === "bg_lapsed" ? "Monthly payment needed" : bgModal === "bg_failed" ? "Check not approved" : "Check in progress"}</h2>
                  {bgModal === "bg_required" && (
                    <div className="mt-3 grid gap-3">
                      <p className="text-[#26332B]">To accept this booking you need a cleared background check. {provider?.bg_fee_waived ? <>Your fee is <b>waived</b>.</> : <>It costs <b>$19.99</b>, then <b>$3.99 a month</b> starting one month later.</>} Your request stays here while you do it.</p>
                      <label className="grid gap-1 text-sm font-semibold">State where you will work
                        <select className="w-40 rounded-lg border border-[#C9D6CC] bg-white px-3 py-2 font-normal" value={bgState} onChange={(e) => setBgState(e.target.value)}>
                          <option value="">Choose…</option>
                          {US_STATES.map((st) => <option key={st} value={st}>{st}</option>)}
                        </select>
                      </label>
                      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-[#107C65]" checked={bgConsent} onChange={(e) => setBgConsent(e.target.checked)} />
                        <span>I agree that Nurtche may order a background check through Checkr. Checkr will email me a private link to enter my details. Nurtche never sees my Social Security number.</span></label>
                    </div>
                  )}
                  {bgModal === "bg_pending" && <p className="mt-3 text-[#26332B]">Your background check is still in progress. You can accept this booking as soon as it clears. We&apos;ll email you.</p>}
                  {bgModal === "bg_failed" && <p className="mt-3 text-[#26332B]">We couldn&apos;t approve your background check, so you can&apos;t accept bookings. Please check your email from Checkr, or contact hello@nurtche.com.</p>}
                  {bgModal === "bg_lapsed" && <p className="mt-3 text-[#26332B]">Your $3.99 monthly payment didn&apos;t go through. Update your card to keep accepting bookings.</p>}
                  {bgMsg && <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{bgMsg}</p>}
                  <div className="mt-5 flex flex-wrap justify-end gap-2">
                    <button onClick={() => { setBgModal(null); setBgMsg(""); }} className="rounded-full border border-[#C9D6CC] px-5 py-2.5 font-semibold">{bgModal === "bg_required" || bgModal === "bg_lapsed" ? "Not now" : "Close"}</button>
                    {bgModal === "bg_required" && <button disabled={bgBusy || !bgState || !bgConsent} onClick={payForCheck} className="rounded-full bg-[#107C65] px-5 py-2.5 font-semibold text-white disabled:opacity-60">{bgBusy ? "Opening…" : provider?.bg_fee_waived ? "Start my check" : "Pay $19.99 and start"}</button>}
                    {bgModal === "bg_lapsed" && <button disabled={bgBusy} onClick={fixBilling} className="rounded-full bg-[#107C65] px-5 py-2.5 font-semibold text-white disabled:opacity-60">{bgBusy ? "Opening…" : "Update payment"}</button>}
                  </div>
                </div>
              </div>
            )}
            {view === "caregiver" && isProvider && (!giver || tab === "requests") && uid ? <SentOffers uid={uid} /> : null}
            {([
              { asProv: true, title: "Booking requests", empty: "No requests yet. Customers will appear here once your listing is approved." },
              { asProv: false, title: "Your bookings", empty: "No bookings yet. Find a caregiver and send your first request." },
            ]).filter((sec) => sec.asProv === (view === "caregiver") && (!sec.asProv || isProvider) && (!sec.asProv || !giver || tab === "requests")).map((sec) => {
              const mine = bookings.filter((b) => (b.provider_id === uid) === sec.asProv);
              const needs = (b: Booking) => sec.asProv ? (b.status === "requested" && new Date(b.starts_at).getTime() > Date.now()) || (b.status === "completed" && !reviewed.has(b.id)) : (b.status === "confirmed" && new Date(b.starts_at).getTime() <= Date.now());
              const list = applyView(mine, bf, bsort, needs);
              const liveNow = mine.filter(isLive);
              return (
              <div key={sec.title}>
            <h2 className={`mt-10 ${view === "caregiver" ? "font-display text-3xl" : "text-2xl font-extrabold"}`}>{sec.title}</h2>
            {liveNow.map((b) => (
              <div key={"live" + b.id} className="mt-4 rounded-2xl bg-[#107C65] p-5 text-white shadow-lg" role="status">
                <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-lg font-bold">In progress now</p><span className="rounded-full bg-white px-3 py-1 text-sm font-semibold text-[#107C65]">Ends {new Date(new Date(b.starts_at).getTime() + b.hours * 3600_000).toLocaleTimeString([], { timeStyle: "short" })}</span></div>
                <p className="mt-1 text-white/90">{sec.asProv ? b.customer?.full_name ?? "Customer" : b.provider?.display_name ?? "Caregiver"}{zips[b.id] ? ` · ZIP ${zips[b.id]}` : ""}</p>
              </div>
            ))}
            {sec.asProv && mine.length > 0 && (
              <div className="mt-4 inline-flex rounded-full border border-[#C9D6CC] bg-white p-1 text-sm font-semibold" role="group" aria-label="View">
                <button type="button" aria-pressed={!calView} onClick={() => setCalView(false)} className={`rounded-full px-4 py-1.5 ${!calView ? "bg-[#107C65] text-white" : "text-[#26332B]"}`}>List</button>
                <button type="button" aria-pressed={calView} onClick={() => setCalView(true)} className={`rounded-full px-4 py-1.5 ${calView ? "bg-[#107C65] text-white" : "text-[#26332B]"}`}>Calendar</button>
              </div>
            )}
            {sec.asProv && calView && <div className="mt-4"><CaregiverCalendar items={mine.map((b) => ({ id: b.id, starts_at: b.starts_at, hours: b.hours, status: b.status, who: (b.customer?.full_name ?? "Customer").split(" ")[0], sub: b.caregiver_name ?? null }))} /></div>}
            {!(sec.asProv && calView) && mine.length > 0 && <div className="mt-4"><BookingToolbar f={bf} s={bsort} setF={setBf} setS={setBsort} actionCount={mine.filter(needs).length} /></div>}
            {sec.asProv && calView ? null : list.length === 0 ? (
              <p className="mt-3 rounded-2xl border border-dashed border-[#D9DFCB] p-6 text-[#5B6B5F]">
                {mine.length ? "Nothing matches this filter." : sec.empty}
              </p>
            ) : (
              <div className="mt-4 grid gap-3">
                {list.map((b) => {
                  const asProv = sec.asProv;
                  // A multi-date request is one request for the caregiver: show it once, with every date, and accept or decline all together.
                  const pend = asProv && b.status === "requested" && !b.partial_offer && b.series_id ? list.filter((x) => x.series_id === b.series_id && x.status === "requested" && !x.partial_offer).sort((x, y) => x.starts_at.localeCompare(y.starts_at)) : [];
                  if (pend.length > 1 && pend[0].id !== b.id) return null;
                  const who = asProv ? b.customer?.full_name ?? "Customer" : b.provider?.display_name ?? "Caregiver";
                  const rate = b.hourly_rate ?? b.provider?.hourly_rate ?? null;
                  const hc = b.head_count ?? 1;
                  const total = rate != null ? ((Number(rate) + Math.max(0, hc - Number(b.included_count ?? 1)) * Number(b.extra_rate ?? 0)) * b.hours).toFixed(2) : null;
                  const start = new Date(b.starts_at).getTime();
                  const cancelOpen = start - Date.now() > (b.cancel_hours ?? 5) * 3600_000;
                  const started = start <= Date.now();
                  const ss = seekerStats[b.customer_id];
                  return (
                    <article key={b.id} className={`rounded-2xl border border-[#D9DFCB] border-l-[6px] p-5 ${isNewB(b) ? "bg-[#FFF8F0] ring-2 ring-[#E0662F]" : "bg-white"} ${b.status === "confirmed" ? "border-l-[#107C65]" : b.status === "requested" ? "border-l-[#E0A21A]" : "border-l-[#D9DFCB]"}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-lg font-bold">{who}{isNewB(b) && <span className="ml-2 rounded-full bg-[#E0662F] px-2 py-0.5 align-middle text-xs font-bold text-white">NEW</span>}</h3>
                        <span className="rounded-full bg-[#FBF8F2] px-3 py-1 text-sm font-semibold">{b.status === "requested" && started ? "Expired (no response in time)" : STATUS_LABEL[b.status]}</span>
                      </div>
                      <p className="mt-1 text-[#5B6B5F]">
                        {new Date(b.starts_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} · {b.hours} hr{hc > 1 && b.service ? ` · ${hc} ${countNoun(b.service, hc)}` : ""}
                        {total ? ` · $${total}` : ""}
                      </p>
                      {pend.length > 1 && (
                        <div className="mt-2 rounded-xl bg-[#F3F8F4] p-3">
                          <p className="font-semibold text-[#107C65]">{pend.length} dates in this request{total ? ` · $${(Number(total) * pend.length).toFixed(2)} total` : ""}</p>
                          <p className="text-sm text-[#5B6B5F]">Untick any dates you can&apos;t do. If you offer only some, the customer has to confirm before they are booked.</p>
                          {pend.map((x) => {
                            const sel = dateSel[b.series_id!] ?? pend.map((y) => y.id);
                            return (
                              <label key={x.id} className="mt-1 flex items-center gap-2">
                                <input type="checkbox" className="h-4 w-4 accent-[#107C65]" checked={sel.includes(x.id)} onChange={(e) => setDateSel((m) => ({ ...m, [b.series_id!]: e.target.checked ? [...sel, x.id] : sel.filter((i) => i !== x.id) }))} />
                                {new Date(x.starts_at).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                              </label>
                            );
                          })}
                        </div>
                      )}
                      {asProv && b.status === "requested" && b.partial_offer && <p className="mt-2 rounded-xl bg-[#FCEBCB] px-3 py-2 text-sm font-semibold text-[#8A5A00]">Waiting for the customer to confirm these dates.</p>}
                      {asProv && zips[b.id] && <p className="mt-1 text-sm font-semibold">Job site ZIP: {zips[b.id]}</p>}
                      {asProv && (
                        ss ? (
                          <button type="button" onClick={() => setSeekerFor({ id: b.customer_id, name: b.customer?.full_name ?? "this customer" })} className="mt-1 text-left text-sm font-semibold text-[#107C65] underline decoration-dotted underline-offset-2">{`Customer rating: ★ ${ss.avg} (${ss.count}). See reviews`}</button>
                        ) : (
                          <p className="mt-1 text-sm font-semibold text-[#107C65]">New customer: no reviews yet</p>
                        )
                      )}
                      {b.options && b.options.length > 0 && <p className="mt-1 font-semibold">{b.options.map((o) => o.label).join(", ")}</p>}
                      {b.series_total && b.series_total > 1 && <p className="mt-1 text-sm font-semibold text-[#107C65]">Recurring: visit {b.series_index} of {b.series_total}</p>}
                      {b.notes && <p className="mt-2">{b.notes}</p>}
                      {asProv && b.payout_hold && <p className="mt-2 rounded-xl bg-[#FCEBCB] px-3 py-2 text-sm font-semibold text-[#8A5A00]">The customer reported a problem. Your payment for this job is paused while we review it. We will email you.</p>}
                      {asProv && b.caregiver_name && <p className="mt-2 font-semibold text-[#107C65]">Going: {b.caregiver_name}</p>}
                      {asProv && b.status === "confirmed" && b.payment_status === "paid" && <JobAddress bookingId={b.id} />}

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {asProv && b.status === "requested" && !started && !b.partial_offer && (
                          <>
                            {provider?.agency_id && !b.caregiver_name && (
                              <select value={pick[b.id] ?? ""} onChange={(e) => setPick((m) => ({ ...m, [b.id]: e.target.value }))} className="rounded-xl border border-[#D9DFCB] bg-white px-3 py-2" aria-label="Who is going">
                                <option value="">{team.length ? "Who is going?" : "Add caregivers first"}</option>
                                {team.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                              </select>
                            )}
                            <button onClick={() => {
                              if (pend.length <= 1) return payAction(b.id, "accept");
                              const sel = (dateSel[b.series_id!] ?? pend.map((y) => y.id)).filter((i) => pend.some((y) => y.id === i));
                              if (!sel.length) return setError("Choose at least one date, or decline.");
                              return seriesAction(b.series_id!, sel.length === pend.length ? "accept" : "offer", pick[b.id], sel);
                            }} className={btnMain}>{(() => { const n = pend.length > 1 ? (dateSel[b.series_id!] ?? pend.map((y) => y.id)).filter((i) => pend.some((y) => y.id === i)).length : 0; const lead = provider?.agency_id ? "Confirm" : "Accept"; return pend.length <= 1 ? lead : n === pend.length ? `${lead} all ${n}` : `Offer ${n} of ${pend.length}`; })()}</button>
                            <button onClick={() => setAsk({ title: "Decline this request?", body: "The customer will be told and will not be charged.", confirm: "Yes, decline", keep: "Go back", run: () => (pend.length > 1 ? seriesAction(b.series_id!, "decline") : setStatus(b.id, "cancelled")) })} className={btnLine}>Decline{pend.length > 1 ? " all" : ""}</button>
                          </>
                        )}
                        {asProv && b.status === "confirmed" && (cancelOpen ? (
                          <button onClick={() => setAsk({ title: "Cancel this booking?", body: `${new Date(b.starts_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}. The customer is refunded in full and told. This can\'t be undone.`, confirm: "Yes, cancel booking", run: () => payAction(b.id, "cancel") })} className={btnLine}>Cancel booking</button>
                        ) : (
                          !started && <span className="text-sm text-[#5B6B5F]">Cancellation closed: less than {b.cancel_hours ?? 5} hours to go.</span>
                        ))}
                        {asProv && (b.status === "requested" || b.status === "confirmed" || b.status === "completed") && !(b.status === "requested" && started) && <button onClick={() => messageSeeker(b.id)} className={btnLine}>Message {b.customer?.full_name?.split(" ")[0] ?? "customer"}</button>}
                        {asProv && b.status !== "expired" && !(b.status === "requested" && started) && <PrivateOfferButton customerId={b.customer_id} customerName={b.customer?.full_name ?? "customer"} listings={listings} />}
                        {asProv && <ReportButton reportedId={b.customer_id} name={b.customer?.full_name ?? "this customer"} bookingId={b.id} />}
                        {asProv && <BlockButton blockedId={b.customer_id} name={b.customer?.full_name ?? "this customer"} />}
                        {!asProv && b.status === "requested" && !started && (
                          <button onClick={() => setAsk({ title: "Cancel this request?", body: "The caregiver will be told. You have not been charged.", confirm: "Yes, cancel request", run: () => setStatus(b.id, "cancelled") })} className={btnLine}>Cancel request</button>
                        )}
                        {!asProv && b.status === "confirmed" && (
                          <>
                            {started && <Link href="/settings/bookings" className={btnMain}>Mark job complete</Link>}
                            {cancelOpen ? (
                              <button onClick={() => setAsk({ title: "Cancel this booking?", body: "You will be refunded in full. This can\'t be undone.", confirm: "Yes, cancel booking", run: () => payAction(b.id, "cancel") })} className={btnLine}>Cancel booking</button>
                            ) : (
                              !started && <span className="text-sm text-[#5B6B5F]">Cancellation closed: less than {b.cancel_hours ?? 5} hours to go.</span>
                            )}
                          </>
                        )}
                        {b.status === "completed" && !reviewed.has(b.id) && reviewing !== b.id && (
                          Date.now() < new Date(b.starts_at).getTime() + b.hours * 3600_000 + 7 * 86400_000 ? (
                            <button onClick={() => setReviewing(b.id)} className={btnMain}>
                              {asProv ? "Review this customer" : "Leave a review"}
                            </button>
                          ) : <span className="text-sm text-[#5B6B5F]">Review window closed (7 days)</span>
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
            </div>
            </div>
          </>
        )}
      </section>
    </main>
  );
}

const ART: Record<string, string> = { pet: "pet", house: "house", child: "child", senior: "elderly" };

const NOTICE_OPTIONS = [0, 1, 2, 3, 6, 12, 24, 48, 72];
function noticeText(h: number) { return h === 0 ? "No notice needed" : h < 24 ? `${h} hour${h === 1 ? "" : "s"}` : `${h / 24} day${h === 24 ? "" : "s"}`; }

function ListingRow({ l, onSave, onRemove, canRemove, defaultMiles, status, providerId }: {
  defaultMiles: number;
  l: { id: string; service: Service; hourly_rate: number; bio: string | null; travel_radius_miles: number | null; min_hours: number; max_count: number | null; extra_rate: number; included_count: number; min_notice_hours: number | null; auto_accept?: boolean | null };
  onSave: (id: string, rate: number, bio: string, miles: number, minh: number, maxc: number | null, extra: number, included: number, notice: number | null) => void;
  onRemove: (id: string) => void;
  canRemove: boolean;
  status?: string;
  providerId: string;
}) {
  const [open, setOpen] = useState(false);
  const [rate, setRate] = useState(String(l.hourly_rate));
  const [bio, setBio] = useState(l.bio ?? "");
  const [miles, setMiles] = useState(String(l.travel_radius_miles ?? defaultMiles));
  const [minh, setMinh] = useState(String(Number(l.min_hours)));
  const [maxc, setMaxc] = useState(l.max_count ? String(l.max_count) : "");
  const [extra, setExtra] = useState(String(Number(l.extra_rate ?? 0)));
  const [incl, setIncl] = useState(String(l.included_count ?? 1));
  const [notice, setNotice] = useState(l.min_notice_hours == null ? "" : String(Number(l.min_notice_hours)));
  const [auto, setAuto] = useState(l.auto_accept === true ? "on" : l.auto_accept === false ? "off" : "default");
  const [own, setOwn] = useState(false);
  const [week, setWeek] = useState<Day[]>(emptyWeek());
  const [avErr, setAvErr] = useState("");
  const mi = l.travel_radius_miles ?? defaultMiles;
  // Load this service's own hours (or the general hours to start from) when the editor opens.
  useEffect(() => {
    if (!open) return;
    (async () => {
      const { data } = await supabase.from("provider_availability").select("weekday, start_time, end_time, listing_id").eq("provider_id", providerId);
      const mine = (data ?? []).filter((a) => a.listing_id === l.id);
      if (mine.length) { setOwn(true); setWeek(weekFromRows(mine)); }
      else { setOwn(false); setWeek(weekFromRows((data ?? []).filter((a) => a.listing_id === null))); }
    })();
  }, [open, providerId, l.id]);
  async function saveAll() {
    setAvErr("");
    if (own) {
      const bad = checkWeek(week);
      if (bad) return setAvErr(bad);
    }
    await supabase.from("provider_listings").update({ auto_accept: auto === "on" ? true : auto === "off" ? false : null }).eq("id", l.id);
    await supabase.from("provider_availability").delete().eq("provider_id", providerId).eq("listing_id", l.id);
    const rows = own ? weekRows(week, providerId, l.id) : [];
    if (rows.length) await supabase.from("provider_availability").insert(rows);
    onSave(l.id, Number(rate), bio, Number(miles), Number(minh), hasCount(l.service) && maxc.trim() ? Math.floor(Number(maxc)) : null, hasCount(l.service) ? Number(extra) || 0 : 0, hasCount(l.service) ? Math.floor(Number(incl)) || 1 : 1, notice === "" ? null : Number(notice));
    setOpen(false);
  }
  const inp = "rounded-xl border border-[#D9DFCB] bg-white px-3 py-2";
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="group overflow-hidden rounded-3xl border border-[#BFD3C7] bg-white text-left transition hover:-translate-y-0.5 hover:shadow-lg">
        <div className="flex h-40 items-center justify-center bg-[#F3EFE4] p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/photos/art-${ART[l.service] ?? "group"}.webp`} alt="" className="max-h-full max-w-full object-contain" />
        </div>
        <div className="p-5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-2xl">{SERVICES[l.service]}</h3>
            <span className="whitespace-nowrap rounded-full bg-[#E3F1EA] px-3 py-1 text-lg font-extrabold text-[#107C65]">${l.hourly_rate}<span className="text-sm font-semibold">/hr</span></span>
          </div>
          <p className="mt-2 line-clamp-2 min-h-[3rem] text-[#5B6B5F]">{l.bio || "No description yet. Click to add one."}</p>
          <div className="mt-3 flex flex-wrap gap-2 text-sm font-semibold">
            <span className="rounded-full bg-[#F3EFE4] px-3 py-1">Up to {mi} miles</span>
            <span className="rounded-full bg-[#F3EFE4] px-3 py-1">{Number(l.min_hours)} hr minimum</span>
            {l.min_notice_hours != null && <span className="rounded-full bg-[#F3EFE4] px-3 py-1">Book {noticeText(Number(l.min_notice_hours))} ahead</span>}
            {l.auto_accept === true && <span className="rounded-full bg-[#DDF1E6] px-3 py-1 text-[#0B5F4D]">Auto-accept on</span>}
            {l.auto_accept === false && <span className="rounded-full bg-[#F3EFE4] px-3 py-1">Auto-accept off</span>}
            {hasCount(l.service) && <span className="rounded-full bg-[#F3EFE4] px-3 py-1">{l.included_count ?? 1} {countNoun(l.service, l.included_count ?? 1)} included</span>}
            {hasCount(l.service) && Number(l.extra_rate) > 0 && <span className="rounded-full bg-[#F3EFE4] px-3 py-1">+${Number(l.extra_rate)}/hr each additional</span>}
            {hasCount(l.service) && l.max_count != null && <span className="rounded-full bg-[#F3EFE4] px-3 py-1">Max {l.max_count}</span>}
          </div>
          <div className="mt-3 flex items-center justify-between">
            {status === "approved" ? <span className="rounded-full bg-[#DDF1E6] px-3 py-1 text-sm font-semibold text-[#0B5F4D]">● Active</span> : <span className="rounded-full bg-[#FCEBCB] px-3 py-1 text-sm font-semibold text-[#8A5A00]">{status === "suspended" ? "Suspended" : "Pending review"}</span>}
            <span className="text-sm font-semibold text-[#107C65] group-hover:underline">Click to edit</span>
          </div>
        </div>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-3xl">{SERVICES[l.service]}</h3>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-full bg-[#EEF3EE] px-3 py-1 text-xl font-bold">×</button>
            </div>
            <label className="mt-4 grid gap-1 font-semibold">Hourly rate
              <span className="flex items-center gap-2 font-normal">$<input className={`${inp} w-28`} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />/hr</span>
            </label>
            <label className="mt-3 grid gap-1 font-semibold">What you offer
              <textarea className={`${inp} font-normal`} rows={4} placeholder="Describe this service (no links or web addresses)" value={bio} onChange={(e) => setBio(e.target.value)} />
            </label>
            <label className="mt-3 grid gap-1 font-semibold">How far you travel
              <span className="flex items-center gap-2 font-normal">Up to <input className={`${inp} w-20`} inputMode="numeric" value={miles} onChange={(e) => setMiles(e.target.value)} /> miles</span>
            </label>
            <label className="mt-3 grid gap-1 font-semibold">Minimum booking
              <select className={`${inp} w-44 font-normal`} value={minh} onChange={(e) => setMinh(e.target.value)}>
                {[0.5, 1, 1.5, 2, 3, 4, 5, 6, 8].map((h) => <option key={h} value={h}>{h} {h === 1 ? "hour" : "hours"}</option>)}
              </select>
            </label>
            <label className="mt-3 grid gap-1 font-semibold">How far ahead must customers book?
              <select className={`${inp} w-52 font-normal`} value={notice} onChange={(e) => setNotice(e.target.value)}>
                <option value="">Same as my general setting</option>
                {NOTICE_OPTIONS.map((h) => <option key={h} value={h}>{noticeText(h)}{h === 0 ? "" : " before"}</option>)}
              </select>
              <span className="text-sm font-normal text-[#5B6B5F]">Customers can&apos;t book a start time sooner than this.</span>
            </label>
            <label className="mt-3 grid gap-1 font-semibold">Auto-accept requests
              <select className={`${inp} w-64 font-normal`} value={auto} onChange={(e) => setAuto(e.target.value)}>
                <option value="default">Use my default (Settings)</option>
                <option value="on">Always auto-accept this service</option>
                <option value="off">Never auto-accept this service</option>
              </select>
              <span className="text-sm font-normal text-[#5B6B5F]">When on, requests that fit your hours are confirmed instantly and the customer&apos;s card is charged. Needs payouts set up.</span>
            </label>
            {hasCount(l.service) && (
              <div className="mt-3 rounded-2xl border border-[#D9DFCB] p-4">
                <p className="font-semibold">Pricing for more than one {countNoun(l.service, 1)}</p>
                <p className="mb-3 mt-0.5 text-sm text-[#5B6B5F]">Say how many {countNoun(l.service, 2)} your hourly rate includes, then what you charge for each additional one.</p>
                <label className="grid gap-1 font-semibold">{countNoun(l.service, 2)[0].toUpperCase() + countNoun(l.service, 2).slice(1)} included in your price
                  <input className={`${inp} w-28 font-normal`} inputMode="numeric" value={incl} onChange={(e) => setIncl(e.target.value.replace(/\D/g, "").slice(0, 2))} />
                </label>
                <label className="mt-3 grid gap-1 font-semibold">Extra charge for each additional {countNoun(l.service, 1)}
                  <span className="flex items-center gap-2 font-normal">$<input className={`${inp} w-24`} inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} />/hr</span>
                </label>
                <label className="mt-3 grid gap-1 font-semibold">Most you can take at once <span className="text-sm font-normal text-[#5B6B5F]">Optional</span>
                  <input className={`${inp} w-28 font-normal`} inputMode="numeric" placeholder={Number(extra) > 0 ? "Up to 10" : "Same as included"} value={maxc} onChange={(e) => setMaxc(e.target.value.replace(/\D/g, "").slice(0, 2))} />
                </label>
              </div>
            )}
            <ListingOptionsEditor listingId={l.id} service={l.service} />
            <div className="mt-4 rounded-2xl border border-[#D9DFCB] p-4">
              <p className="font-semibold">When are you available for this service?</p>
              <label className="mt-2 flex items-center gap-2 text-[15px]">
                <input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} />
                Use different hours for {SERVICES[l.service]}
              </label>
              {own ? <div className="mt-3"><AvailabilityEditor week={week} onChange={setWeek} /></div> : <p className="mt-2 text-sm text-[#5B6B5F]">Following your default hours. Change those under <Link href="/dashboard/profile" className="font-semibold underline">Profile and availability</Link>.</p>}
              {avErr && <p role="alert" className="mt-2 text-sm text-red-700">{avErr}</p>}
            </div>
            <div className="mt-4 rounded-2xl border border-[#D9DFCB] p-4">
              <p className="font-semibold">Days off for {SERVICES[l.service]} only</p>
              <p className="mb-3 mt-0.5 text-sm text-[#5B6B5F]">Block specific dates or hours for this service. Your default hours stay as they are. Saves right away.</p>
              <TimeOffEditor providerId={providerId} listingId={l.id} />
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" onClick={saveAll} className="rounded-full bg-[#107C65] px-6 py-2.5 font-semibold text-white">Save changes</button>
              <button type="button" onClick={() => setOpen(false)} className="rounded-full border border-[#BFD3C7] px-6 py-2.5 font-semibold">Cancel</button>
              {canRemove && <button type="button" onClick={() => { if (confirm("Remove this listing? Customers will no longer see it.")) { onRemove(l.id); setOpen(false); } }} className="ml-auto rounded-full border border-[#E7B4A3] px-5 py-2.5 font-semibold text-[#B4421A]">Remove listing</button>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// Shown to the caregiver only while a job is confirmed and paid. The server hides it once the job is completed or cancelled.
function JobAddress({ bookingId }: { bookingId: string }) {
  const [info, setInfo] = useState<{ address: { label: string; street: string; city: string; state: string; zip: string } | null; phone: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    callApi<{ address: { label: string; street: string; city: string; state: string; zip: string } | null; phone: string | null }>("/api/booking/address", { booking_id: bookingId }).then((r) => { if (live && r.ok) setInfo(r.data); });
    return () => { live = false; };
  }, [bookingId]);
  if (!info || (!info.address && !info.phone)) return null;
  return (
    <div className="mt-3 rounded-xl bg-[#EEF3EE] p-3 text-sm">
      <p className="font-bold text-[#0B4F40]">Where to go</p>
      {info.address && <p className="mt-1 break-words">{info.address.street}, {info.address.city}, {info.address.state} {info.address.zip}</p>}
      {info.phone && <p className="mt-1">Phone: <a href={`tel:${info.phone}`} className="font-semibold underline">{info.phone}</a></p>}
    </div>
  );
}
